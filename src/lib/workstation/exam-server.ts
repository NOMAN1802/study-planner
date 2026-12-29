import type { CurrentUser } from "@/lib/auth";
import { addDays, startOfWeekKey } from "@/lib/planner";
import { prisma } from "@/lib/prisma";
import {
  EXAM_SPEC,
  MOCK_SPEC,
  dailyExamDueDay,
  deadlineOf,
  examStats,
  archivedQuestions,
  parseRecords,
  pickMockShare,
  pickQuestions,
  questionHistory,
  type AnswerRecord,
  type ArchiveKind,
  type ExamStats,
  type LectureRef,
  type MockSize,
  type QuestionInfo,
  type TakenExamKind,
} from "@/lib/workstation/exam";
import {
  FULL_SYLLABUS_MOCKS_FROM,
  MOCK_SUBJECTS,
  inExam,
  isReread,
} from "@/lib/workstation/bcs-52-plan";
import { expandQuestionSources, questionCount } from "@/lib/workstation/question-sources";
import { localNow, studyDayKeyOf } from "@/lib/workstation/routine";
import type { ExamKind } from "@/schemas/workstation";

/** Questions visible to a user: the shared bank plus any of their own. */
const visibleTo = (userId: string) => ({ OR: [{ ownerId: null }, { ownerId: userId }] });

/** The current study day, the two before and the week, in the user's timezone. */
export function examScope(user: CurrentUser, at = new Date()) {
  const today = localNow(at, user.timezone).dayKey;
  const weekStart = startOfWeekKey(today, user.weekStartsOn);
  return {
    today,
    yesterday: addDays(today, -1),
    dayBefore: addDays(today, -2),
    week: Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
  };
}

type PlanTopic = LectureRef & { id: string; subjectId: string; doneDay: string | null };

async function planTopics(planId: string, timezone: string): Promise<PlanTopic[]> {
  const topics = await prisma.topic.findMany({
    where: { subject: { planId, isDaily: false } },
    orderBy: [{ subject: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    select: {
      id: true,
      title: true,
      doneAt: true,
      subject: { select: { id: true, name: true } },
    },
  });
  return topics
    .map((t) => ({
      id: t.id,
      subjectId: t.subject.id,
      subject: t.subject.name,
      lecture: t.title,
      doneDay: t.doneAt ? studyDayKeyOf(t.doneAt, timezone) : null,
    }))
    .filter(inExam);
}

/** The lectures of one of the plan's subjects that are in the exam (for its final). */
export async function subjectLectures(user: CurrentUser, planId: string, subjectId: string) {
  return (await planTopics(planId, user.timezone)).filter((t) => t.subjectId === subjectId);
}

const keyOf = (l: LectureRef) => `${l.subject}\u0000${l.lecture}`;

/** A lecture that has questions in the bank, as offered in the topic pickers. */
export type TopicChoice = {
  id: string;
  subject: string;
  lecture: string;
  questions: number;
  done: boolean;
  doneToday: boolean;
  /** One of the lectures the next daily exam is about (see dailyExamDueDay). */
  dailyDue: boolean;
  doneThisWeek: boolean;
};

export type FinalChoice = {
  subjectId: string;
  subject: string;
  lectures: number;
  available: number;
  questions: number;
  minutes: number;
};

export type ExamChoices = {
  topics: TopicChoice[];
  finals: FinalChoice[];
  /** Last study day the due daily exam can be taken in (until bedtime), if one is due. */
  dailyClosesOn: string | null;
  /** Question-bank size, all subjects. */
  bankSize: number;
  inProgress: { id: string; kind: ExamKind; deadline: string } | null;
};

/** What can be taken now: lectures with questions (for daily, weekly and practice) and finals. */
export async function getExamChoices(
  user: CurrentUser,
  planId: string,
  at = new Date(),
): Promise<ExamChoices> {
  const scope = examScope(user, at);
  const week = new Set(scope.week);
  const [topics, counts, open, dailies] = await Promise.all([
    planTopics(planId, user.timezone),
    prisma.question.groupBy({
      by: ["subject", "lecture"],
      where: visibleTo(user.id),
      _count: { _all: true },
    }),
    prisma.studyExam.findFirst({
      where: { planId, startedAt: { not: null }, submittedAt: null },
      orderBy: { startedAt: "desc" },
      select: { id: true, kind: true, startedAt: true, durationSec: true },
    }),
    prisma.studyExam.findMany({
      where: {
        planId,
        kind: "DAILY",
        day: { in: [scope.today, scope.yesterday, scope.dayBefore] },
      },
      select: { day: true },
    }),
  ]);
  const dailyExamDays = new Set(dailies.map((e) => e.day));
  const perLecture = new Map(counts.map((c) => [keyOf(c), c._count._all]));
  // Lectures that borrow another lecture's questions count those (finals do not, to avoid doubling).
  const countOf = (l: LectureRef) => perLecture.get(keyOf(l)) ?? 0;

  const dueDay = dailyExamDueDay(
    topics.filter((t) => questionCount(t, countOf) > 0).map((t) => t.doneDay),
    scope,
    dailyExamDays,
  );

  const finals = new Map<string, FinalChoice>();
  for (const t of topics) {
    const f = finals.get(t.subjectId) ?? {
      subjectId: t.subjectId,
      subject: t.subject,
      lectures: 0,
      available: 0,
      questions: 0,
      minutes: EXAM_SPEC.SUBJECT_FINAL.minutes,
    };
    f.lectures += 1;
    f.available += perLecture.get(keyOf(t)) ?? 0;
    f.questions = Math.min(f.available, EXAM_SPEC.SUBJECT_FINAL.questions);
    finals.set(t.subjectId, f);
  }

  return {
    topics: topics
      .filter((t) => questionCount(t, countOf) > 0)
      .map((t) => ({
        id: t.id,
        subject: t.subject,
        lecture: t.lecture,
        questions: questionCount(t, countOf),
        done: t.doneDay !== null,
        doneToday: t.doneDay === scope.today,
        dailyDue: dueDay !== null && t.doneDay === dueDay,
        doneThisWeek: t.doneDay !== null && week.has(t.doneDay),
      })),
    dailyClosesOn: dueDay && addDays(dueDay, 2),
    finals: [...finals.values()],
    bankSize: counts.reduce((n, c) => n + c._count._all, 0),
    inProgress:
      open?.startedAt && open.durationSec
        ? {
            id: open.id,
            kind: open.kind as ExamKind,
            deadline: deadlineOf(open.startedAt, open.durationSec).toISOString(),
          }
        : null,
  };
}

/** The plan's lectures by id (only the given ids that belong to the plan). */
export async function lecturesOf(user: CurrentUser, planId: string, topicIds: readonly string[]) {
  const wanted = new Set(topicIds);
  return (await planTopics(planId, user.timezone)).filter((t) => wanted.has(t.id));
}

async function poolFor(userId: string, picked: readonly LectureRef[]) {
  const lectures = expandQuestionSources(picked);
  if (lectures.length === 0) return [];
  const bySubject = new Map<string, string[]>();
  for (const l of lectures) {
    bySubject.set(l.subject, [...(bySubject.get(l.subject) ?? []), l.lecture]);
  }
  return prisma.question.findMany({
    where: {
      AND: [
        visibleTo(userId),
        { OR: [...bySubject].map(([subject, titles]) => ({ subject, lecture: { in: titles } })) },
      ],
    },
  });
}

/**
 * The question ids for a new exam: the chosen lectures (or all of a subject's
 * for a final), never-seen questions first, then ones missed last time.
 */
export async function pickExamQuestions(
  user: CurrentUser,
  planId: string,
  kind: TakenExamKind,
  lectures: readonly LectureRef[],
): Promise<string[]> {
  const [pool, past] = await Promise.all([
    poolFor(user.id, lectures),
    prisma.studyExam.findMany({
      where: { planId, submittedAt: { not: null } },
      select: { submittedAt: true, questions: true },
    }),
  ]);
  const answers = new Map(pool.map((q) => [q.id, q.answer]));
  const history = questionHistory(
    past.map((e) => ({ submittedAt: e.submittedAt, records: parseRecords(e.questions) ?? [] })),
    (id) => answers.get(id),
  );
  return pickQuestions(
    pool.map((q) => q.id),
    history,
    EXAM_SPEC[kind].questions,
  );
}

/**
 * The question ids of a mock test, subject by subject like the real paper, each
 * with an equal share. A weekly mock is mostly about the lectures finished
 * since last Friday; from FULL_SYLLABUS_MOCKS_FROM on, about every lecture done.
 */
export async function pickMockQuestions(
  user: CurrentUser,
  planId: string,
  size: MockSize,
  at = new Date(),
): Promise<string[]> {
  const share = MOCK_SPEC[size].questions / MOCK_SUBJECTS.length;
  const { today } = examScope(user, at);
  const since = addDays(today, -7);
  const topics = await planTopics(planId, user.timezone);
  const pools = await Promise.all(
    MOCK_SUBJECTS.map(async (subject) => {
      const all = topics.filter((t) => t.subject === subject);
      const isWeek = (t: PlanTopic) =>
        today < FULL_SYLLABUS_MOCKS_FROM && t.doneDay !== null && t.doneDay >= since;
      const isDone = (t: PlanTopic) => t.doneDay !== null || isReread(t.lecture);
      const [week, earlier, whole] = await Promise.all([
        poolFor(user.id, all.filter(isWeek)),
        poolFor(
          user.id,
          all.filter((t) => isDone(t) && !isWeek(t)),
        ),
        poolFor(user.id, all),
      ]);
      return { week, earlier, whole };
    }),
  );
  const past = await prisma.studyExam.findMany({
    where: { planId, submittedAt: { not: null } },
    select: { submittedAt: true, questions: true },
  });
  const answers = new Map(pools.flatMap((p) => p.whole).map((q) => [q.id, q.answer]));
  const history = questionHistory(
    past.map((e) => ({ submittedAt: e.submittedAt, records: parseRecords(e.questions) ?? [] })),
    (id) => answers.get(id),
  );
  const ids = (list: readonly { id: string }[]) => list.map((q) => q.id);
  return pools.flatMap((p) =>
    pickMockShare(
      { week: ids(p.week), earlier: ids(p.earlier), all: ids(p.whole) },
      history,
      share,
    ),
  );
}

/** StudyCheck key of an archived question answered correctly in the archive. */
export const clearedKey = (questionId: string) => `cleared:${questionId}`;

export type ArchivedQuestion = ExamQuestion & { subject: string; answer: number };

/** Both archives, newest first, with the answers: they are checked as you go. */
export async function getArchives(
  user: CurrentUser,
  planId: string,
): Promise<Record<ArchiveKind, ArchivedQuestion[]>> {
  const [past, checks] = await Promise.all([
    prisma.studyExam.findMany({
      where: { planId, submittedAt: { not: null } },
      select: { submittedAt: true, questions: true },
    }),
    prisma.studyCheck.findMany({
      where: { planId, key: { startsWith: "cleared:" } },
      select: { key: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const exams = past.map((e) => ({
    submittedAt: e.submittedAt,
    records: parseRecords(e.questions) ?? [],
  }));
  const ids = [...new Set(exams.flatMap((e) => e.records.map((r) => r.id)))];
  if (ids.length === 0) return { wrong: [], blank: [] };
  const rows = await prisma.question.findMany({
    where: { AND: [visibleTo(user.id), { id: { in: ids } }] },
  });
  const byId = new Map(rows.filter((q) => inExam(q)).map((q) => [q.id, q]));
  const archives = archivedQuestions(
    exams,
    (id) => byId.get(id)?.answer,
    new Map(checks.map((c) => [c.key.slice("cleared:".length), c.createdAt])),
  );
  const full = (list: readonly string[]) =>
    list.map((id): ArchivedQuestion => {
      const q = byId.get(id)!;
      return {
        id: q.id,
        text: q.text,
        options: q.options,
        section: q.section,
        subject: q.subject,
        lecture: q.lecture,
        answer: q.answer,
        explanation: q.explanation,
        source: q.source,
      };
    });
  return { wrong: full(archives.wrong), blank: full(archives.blank) };
}

export type ExamQuestion = {
  id: string;
  text: string;
  options: string[];
  section: string;
  lecture: string;
  /** Only once the exam is submitted (always for practice). */
  answer: number | null;
  explanation: string | null;
  source: string | null;
};

/**
 * Questions from the chosen lectures, with answers: practice is checked as you
 * go. A number picks that many at random; "all" is the whole bank in book order.
 */
export async function getPracticeQuestions(
  user: CurrentUser,
  lectures: readonly LectureRef[],
  count: number | "all",
): Promise<ExamQuestion[]> {
  const pool = await poolFor(user.id, lectures);
  const byId = new Map(pool.map((q) => [q.id, q]));
  const ids =
    count === "all"
      ? pool.map((q) => q.id).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
      : pickQuestions(
          pool.map((q) => q.id),
          new Map(),
          count,
        );
  return ids.map((id) => {
    const q = byId.get(id)!;
    return {
      id: q.id,
      text: q.text,
      options: q.options,
      section: q.section,
      lecture: q.lecture,
      answer: q.answer,
      explanation: q.explanation,
      source: q.source,
    };
  });
}

export type ExamSheet = {
  id: string;
  kind: ExamKind;
  subjectName: string | null;
  day: string;
  startedAt: string;
  deadline: string;
  submittedAt: string | null;
  score: number | null;
  records: AnswerRecord[];
  questions: ExamQuestion[];
};

/** An exam taken in the app, owned by the user; answers are left out until it is submitted. */
export async function getExamSheet(user: CurrentUser, examId: string): Promise<ExamSheet | null> {
  const exam = await prisma.studyExam.findFirst({
    where: { id: examId, plan: { userId: user.id } },
    include: { subject: { select: { name: true } } },
  });
  const records = parseRecords(exam?.questions);
  if (!exam || !records || !exam.startedAt || !exam.durationSec) return null;

  const rows = await prisma.question.findMany({
    where: { id: { in: records.map((r) => r.id) } },
  });
  const byId = new Map(rows.map((q) => [q.id, q]));
  const submitted = exam.submittedAt !== null;
  return {
    id: exam.id,
    kind: exam.kind as ExamKind,
    subjectName: exam.subject?.name ?? null,
    day: exam.day,
    startedAt: exam.startedAt.toISOString(),
    deadline: deadlineOf(exam.startedAt, exam.durationSec).toISOString(),
    submittedAt: exam.submittedAt?.toISOString() ?? null,
    score: exam.score,
    records,
    questions: records.flatMap((r) => {
      const q = byId.get(r.id);
      if (!q) return [];
      return [
        {
          id: q.id,
          text: q.text,
          options: q.options,
          section: q.section,
          lecture: q.lecture,
          answer: submitted ? q.answer : null,
          explanation: submitted ? q.explanation : null,
          source: q.source,
        },
      ];
    }),
  };
}

/** Real exam results for the dashboard (exams still running are left out). */
export async function getExamStats(user: CurrentUser): Promise<ExamStats | null> {
  const plan = await prisma.studyPlan.findUnique({
    where: { userId: user.id },
    select: {
      exams: {
        where: { OR: [{ startedAt: null }, { submittedAt: { not: null } }] },
        select: {
          id: true,
          kind: true,
          day: true,
          score: true,
          total: true,
          questions: true,
          createdAt: true,
        },
      },
    },
  });
  if (!plan) return null;
  const exams = plan.exams.map((e) => ({
    id: e.id,
    kind: e.kind,
    day: e.day,
    at: e.createdAt,
    score: e.score,
    total: e.total,
    records: parseRecords(e.questions),
  }));
  const ids = [...new Set(exams.flatMap((e) => (e.records ?? []).map((r) => r.id)))];
  const questions = ids.length
    ? await prisma.question.findMany({
        where: { id: { in: ids } },
        select: { id: true, answer: true, section: true, lecture: true },
      })
    : [];
  const info = new Map<string, QuestionInfo>(questions.map((q) => [q.id, q]));
  return examStats(exams, info);
}
