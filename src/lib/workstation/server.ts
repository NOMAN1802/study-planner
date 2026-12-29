import type { CurrentUser } from "@/lib/auth";
import { parseLocalDateTime } from "@/lib/dates";
import { addDays, startOfWeekKey, weekdayOf } from "@/lib/planner";
import { prisma } from "@/lib/prisma";
import {
  DAY_START_MIN,
  FRIDAY,
  THURSDAY,
  formatMinute,
  localNow,
  studyCyclesByWeekday,
  studyDayKeyOf,
  type LocalNow,
  type RoutineKind,
  type Slot,
} from "@/lib/workstation/routine";
import {
  buildSchedule,
  topicFinishDays,
  wordsFor,
  WORDS_PER_DAY_BEFORE,
  P2A_WORDS_FROM,
  type DatedPlan,
  type PlanItem,
  type PlanSubject,
  type Schedule,
} from "@/lib/workstation/schedule";
import type { ExamKind } from "@/schemas/workstation";
import {
  MOCK_REVISION_DAYS,
  REVISION_PLAN,
  SIDE_TRACK_SUBJECTS,
  type LecturePart,
} from "@/lib/workstation/bcs-syllabus";
import {
  BANK_PER_LECTURE,
  DRILLS,
  FIRST_MORNING,
  FRIDAY_REVIEW,
  LECTURE_COUNTS,
  LECTURE_ORDER,
  MATH_ORDER,
  P2A_WORDS,
  P2A_WORDS_PER_DAY,
  PLAN_FROM,
  PLAN_MOCKS,
  SET_ASIDE_SUBJECTS,
  WORD_GROUPS_AGAIN,
  bankCap,
  inExam,
  isReread,
} from "@/lib/workstation/bcs-52-plan";
import { weeklyProgress, type DayMetrics, type WeekProgress } from "@/lib/workstation/progress";
import { dayType, studyLoad } from "@/lib/workstation/session-reminders";
import { questionCount } from "@/lib/workstation/question-sources";
import { LECTURE_BOOK_SLICES } from "@/lib/workstation/lecture-books";
import { lectureParts } from "@/lib/workstation/lecture-parts";
import { EXAM_CYCLES, todayItems, type ExamDone, type TodayItem } from "@/lib/workstation/today";

/** First day of the vocabulary rule: no new words on Friday, 5 on Saturday. Before it, 4 every day. */
const WORD_RULE_FROM = "2026-12-07";
/** Vocabulary started over on this day (word 1): earlier ticked days do not count. */
const WORDS_FROM = "2026-12-05";

export type WsTopic = {
  id: string;
  title: string;
  parts: LecturePart[];
  estCycles: number;
  done: boolean;
  /** Study day the lecture was marked done, when it is done. */
  doneDay: string | null;
  spentCycles: number;
  /** Chapters of the lecture book covering this lecture, when there is one. */
  book: string | null;
  /** Questions in the bank for this lecture, offered as "Question Bank" practice (0 = no link). */
  questions: number;
};
export type WsSubject = {
  id: string;
  taskId: string;
  name: string;
  color: string;
  isDaily: boolean;
  resourceFile: string | null;
  topics: WsTopic[];
};
export type WsExam = {
  id: string;
  kind: ExamKind;
  day: string;
  subjectId: string | null;
  score: number | null;
  total: number | null;
  note: string | null;
  /** Taken in the app (questions, timer, marking) rather than recorded by hand. */
  taken: boolean;
  /** Taken in the app and not submitted yet. */
  inProgress: boolean;
};
export type WsSlot = Slot & { id: string };

export type WorkstationData = {
  plan: {
    id: string;
    name: string;
    startDay: string;
    learningDays: number;
    revisionDays: number;
    holidays: string[];
    restDays: string[];
  };
  /** The current study day is a holiday (studied like a Friday). */
  isHoliday: boolean;
  /** The current study day is a rest day: no study. */
  isRestDay: boolean;
  subjects: WsSubject[];
  slots: WsSlot[];
  exams: WsExam[];
  schedule: Schedule;
  now: LocalNow;
  /** Completed study cycles per local day (only days with any). */
  cyclesByDay: Record<string, number>;
  doneToday: number;
  /** Lectures ticked done today on top of today's plan, in study order. */
  extraToday: string[];
  /** The next lecture in the plan after today's, offered as extra study once today is done. */
  nextLectureId: string | null;
  /** Today's planned items, each ticked done or not (empty before the plan starts). */
  today: TodayItem[];
  /** The 7 days of the current week, in order. */
  week: string[];
  /** Lectures done against the plan as made on the start day, week by week (Saturday–Friday). */
  progress: WeekProgress[];
};

export async function getRoutineSlots(userId: string): Promise<WsSlot[]> {
  const rows = await prisma.routineSlot.findMany({
    where: { userId },
    orderBy: [{ weekday: "asc" }, { startMin: "asc" }],
  });
  return rows.map((r) => ({
    id: r.id,
    weekday: r.weekday,
    startMin: r.startMin,
    endMin: r.endMin,
    kind: r.kind as RoutineKind,
    label: r.label,
  }));
}

export async function hasStudyPlan(userId: string) {
  return (await prisma.studyPlan.count({ where: { userId } })) > 0;
}

/** Plan items that are exams of their own day (weekly exam, final, mock). */
const EXAM_KIND_OF_ITEM = { "weekly-exam": 1, "subject-final": 1, mock: 1 } as const;

const daysBetweenKeys = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export async function getWorkstationData(
  user: CurrentUser,
  at = new Date(),
): Promise<WorkstationData | null> {
  const plan = await prisma.studyPlan.findUnique({
    where: { userId: user.id },
    include: {
      subjects: {
        orderBy: { sortOrder: "asc" },
        include: { topics: { orderBy: { sortOrder: "asc" } } },
      },
      exams: { orderBy: [{ day: "desc" }, { createdAt: "desc" }] },
      checks: { select: { day: true, key: true, cycles: true } },
    },
  });
  if (!plan) return null;

  const tz = user.timezone;
  const taskIds = plan.subjects.map((s) => s.taskId);
  const since = parseLocalDateTime(`${addDays(plan.startDay, -7)}T00:00`, tz) ?? at;
  const [slots, sessions, bankCounts] = await Promise.all([
    getRoutineSlots(user.id),
    // Cycles from the study timer, which is gone: kept so earlier days keep their totals.
    prisma.pomodoroSession.findMany({
      where: {
        userId: user.id,
        taskId: { in: taskIds },
        type: "FOCUS",
        completed: true,
        startedAt: { gte: since },
      },
      select: { taskId: true, topicId: true, startedAt: true },
    }),
    prisma.question.groupBy({
      by: ["subject", "lecture"],
      where: { OR: [{ ownerId: null }, { ownerId: user.id }] },
      _count: { _all: true },
    }),
  ]);
  const bankCount = new Map(
    bankCounts.map((c) => [`${c.subject}\u0000${c.lecture}`, c._count._all]),
  );

  const now = localNow(at, tz);
  const today = now.dayKey;
  const spent = new Map<string, number>();
  for (const s of sessions) {
    if (s.topicId) spent.set(s.topicId, (spent.get(s.topicId) ?? 0) + 1);
  }

  // Only what the current exam asks for; the rest is set aside, not deleted.
  const examSubjects = plan.subjects
    .filter((s) => !SET_ASIDE_SUBJECTS.has(s.name))
    .map((s) => ({
      ...s,
      topics: s.topics.filter((t) => inExam({ subject: s.name, lecture: t.title })),
    }));
  const subjects: WsSubject[] = examSubjects.map((s) => ({
    id: s.id,
    taskId: s.taskId,
    name: s.name,
    color: s.color,
    isDaily: s.isDaily,
    resourceFile: s.resourceFile,
    topics: s.topics.map((t) => ({
      id: t.id,
      title: t.title,
      parts: lectureParts(t.parts, t.url),
      estCycles: t.estCycles,
      done: t.doneAt !== null,
      doneDay: t.doneAt ? studyDayKeyOf(t.doneAt, tz) : null,
      spentCycles: spent.get(t.id) ?? 0,
      reread: isReread(t.title),
      book: LECTURE_BOOK_SLICES[t.title]?.chapters ?? null,
      questions: questionCount(
        { subject: s.name, lecture: t.title },
        (l) => bankCount.get(`${l.subject}\u0000${l.lecture}`) ?? 0,
      ),
    })),
  }));

  const exams: WsExam[] = plan.exams.map((e) => ({
    id: e.id,
    kind: e.kind as ExamKind,
    day: e.day,
    subjectId: e.subjectId,
    score: e.score,
    total: e.total,
    note: e.note,
    taken: e.questions !== null,
    inProgress: e.startedAt !== null && e.submittedAt === null,
  }));
  // An exam still being taken does not count as done for the plan yet.
  const finished = exams.filter((e) => !e.inProgress);

  const lectures = subjects.filter((s) => !s.isDaily).flatMap((s) => s.topics);
  // Side-track lectures (Math) are timed by their ticked hours, not their
  // estimate, and do not use up the day's lecture allowance.
  const mainLectures = subjects
    .filter((s) => !s.isDaily && !SIDE_TRACK_SUBJECTS.has(s.name))
    .flatMap((s) => s.topics);
  const dailyTaskIds = new Set(plan.subjects.filter((s) => s.isDaily).map((s) => s.taskId));
  const cyclesByDay = countCyclesByDay({
    timezone: tz,
    sessions,
    lectures: mainLectures,
    checks: plan.checks,
    exams: finished,
  });
  const doneToday = cyclesByDay[today] ?? 0;

  // Lectures studied today: ticked done today, plus older timer cycles on a lecture.
  // A lecture that is only read again uses up none of the day's lectures.
  const studiedToday = new Set(
    mainLectures.filter((t) => t.doneDay === today && !isReread(t.title)).map((t) => t.id),
  );
  for (const s of sessions) {
    if (s.topicId && !dailyTaskIds.has(s.taskId) && studyDayKeyOf(s.startedAt, tz) === today) {
      studiedToday.add(s.topicId);
    }
  }
  const lecturesDoneToday = studiedToday.size;

  // Vocabulary: ticked on its own check, or (before) studied with the timer.
  const vocabDays = new Set<string>();
  for (const s of sessions) {
    if (dailyTaskIds.has(s.taskId)) vocabDays.add(studyDayKeyOf(s.startedAt, tz));
  }
  for (const c of plan.checks) if (c.key.startsWith("daily:")) vocabDays.add(c.day);
  const wordDays = [...vocabDays].filter((d) => d >= plan.startDay && d >= WORDS_FROM);
  /** New words learned on these days: 4 a day before the Friday/Saturday rule, then wordsFor. */
  const wordsOn = (days: readonly string[]) =>
    days.reduce(
      (n, d) => n + (d < WORD_RULE_FROM ? WORDS_PER_DAY_BEFORE : wordsFor(weekdayOf(d), d)),
      0,
    );

  // Side-track hours (Math): one StudyCheck per hour, keyed `side:<topicId>:<hour>`.
  const sideHours = (counts: (day: string) => boolean) => {
    const out: Record<string, number> = {};
    for (const c of plan.checks) {
      if (!c.key.startsWith("side:") || !counts(c.day)) continue;
      const topicId = c.key.split(":")[1];
      out[topicId] = (out[topicId] ?? 0) + 1;
    }
    return out;
  };

  // P2A words: every ticked day from P2A_WORDS_FROM (the video course's words before it are history).
  const p2aWords = (days: readonly string[]) =>
    days.filter((d) => d >= P2A_WORDS_FROM).length * P2A_WORDS_PER_DAY;
  const dated: DatedPlan = {
    from: PLAN_FROM,
    lectureCounts: LECTURE_COUNTS,
    sideHours: 2,
    sidePractice: "Math practice: wrong answers, one mixed set (2 h)",
    drills: Object.fromEntries(Object.entries(DRILLS).map(([day, d]) => [day, d.target])),
    words: { perDay: P2A_WORDS_PER_DAY, again: WORD_GROUPS_AGAIN },
    bank: {
      perLecture: BANK_PER_LECTURE,
      cap: bankCap,
      opening: FIRST_MORNING,
      studied: mainLectures.flatMap((t) =>
        t.doneDay && t.doneDay >= PLAN_FROM && !isReread(t.title)
          ? [{ day: t.doneDay, topicId: t.id }]
          : [],
      ),
    },
    solveMock: "Mark the mock, then solve every wrong and unanswered question",
    reading: FRIDAY_REVIEW,
  };
  const withStudied = (sideHoursToday: number, counts: (day: string) => boolean): DatedPlan => ({
    ...dated,
    sideHoursToday,
    bank: { ...dated.bank, studied: dated.bank.studied.filter((x) => counts(x.day)) },
  });
  const sideTickedToday = plan.checks.filter(
    (c) => c.day === today && c.key.startsWith("side:"),
  ).length;

  const planSubjects: PlanSubject[] = subjects.map((s) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    isDaily: s.isDaily,
    sideTrack: SIDE_TRACK_SUBJECTS.has(s.name),
    topics: s.topics,
    finalDone: finished.some((e) => e.kind === "SUBJECT_FINAL" && e.subjectId === s.id),
  }));

  const base = {
    startDay: plan.startDay,
    learningDays: plan.learningDays,
    revisionDays: plan.revisionDays,
    capacityByWeekday: studyCyclesByWeekday(slots),
    holidayCapacityByWeekday: studyCyclesByWeekday(slots, true),
    holidays: plan.holidays,
    restDays: plan.restDays,
    totalWords: P2A_WORDS,
    mockRevisionDays: MOCK_REVISION_DAYS,
    lectureOrder: [...LECTURE_ORDER, ...MATH_ORDER],
    fridayMocks: PLAN_MOCKS,
    revisionPlan: REVISION_PLAN.map((block) => ({
      days: block.days,
      final: block.final,
      label: block.label,
      cycles: block.cycles,
      subjectIds: block.subjects.flatMap((name) => {
        const s = planSubjects.find((x) => x.name === name);
        return s ? [s.id] : [];
      }),
    })),
    today,
  };
  const daysOf = (kind: ExamKind, keepToday: boolean) =>
    finished.filter((e) => e.kind === kind && (keepToday || e.day !== today)).map((e) => e.day);

  // What is left, from now on: drives the projections and the days after today.
  const schedule = buildSchedule({
    ...base,
    dated: withStudied(sideTickedToday, () => true),
    subjects: planSubjects,
    doneToday,
    lecturesDoneToday,
    dailyDoneToday: vocabDays.has(today),
    vocabWordsDone: p2aWords(wordDays),
    weeklyExamDays: daysOf("WEEKLY", true),
    mockDays: daysOf("MOCK", true),
    sideHoursDone: sideHours(() => true),
  });

  // Today as it was planned this morning, before anything was ticked, so done
  // items stay on the list (ticked) instead of dropping off it.
  let todayList: TodayItem[] = [];
  let extraToday: string[] = [];
  // From what is left now: the first lecture planned after today.
  const nextLectureId =
    schedule.days
      .filter((d) => d.day > today)
      .flatMap((d) => d.items)
      .find((i) => i.kind === "topic" && i.topicId)?.topicId ?? null;
  if (today >= plan.startDay) {
    const doneTodayIds = new Set(
      subjects.flatMap((s) => s.topics.filter((t) => t.doneDay === today).map((t) => t.id)),
    );
    const morning = buildSchedule({
      ...base,
      dated: withStudied(0, (day) => day < today),
      subjects: planSubjects.map((s) => ({
        ...s,
        topics: s.topics.map((t) => (doneTodayIds.has(t.id) ? { ...t, done: false } : t)),
        finalDone: finished.some(
          (e) => e.kind === "SUBJECT_FINAL" && e.subjectId === s.id && e.day !== today,
        ),
      })),
      doneToday: 0,
      lecturesDoneToday: 0,
      dailyDoneToday: false,
      vocabWordsDone: p2aWords(wordDays.filter((d) => d !== today)),
      weeklyExamDays: daysOf("WEEKLY", false),
      mockDays: daysOf("MOCK", false),
      sideHoursDone: sideHours((day) => day !== today),
    });
    const planned = morning.days[0]?.day === today ? morning.days[0] : undefined;
    if (planned) {
      schedule.days = schedule.days.map((d) => (d.day === today ? planned : d));
      const plannedIds = new Set(planned.items.map((i) => i.topicId));
      extraToday = subjects.flatMap((s) =>
        s.topics.filter((t) => t.doneDay === today && !plannedIds.has(t.id)).map((t) => t.id),
      );
      todayList = todayItems(planned.items, {
        doneTopicIds: new Set(
          subjects.flatMap((s) => s.topics.filter((t) => t.done).map((t) => t.id)),
        ),
        checkedKeys: new Set(plan.checks.filter((c) => c.day === today).map((c) => c.key)),
        examsToday: finished
          .filter((e) => e.day === today && e.kind !== "DAILY")
          .map((e) => ({ kind: e.kind as ExamDone["kind"], subjectId: e.subjectId })),
      });
    }
  }

  // The plan as it was made on the day it was last laid out (the start day, or
  // the day it was re-laid out), to measure progress against: what was done
  // before that day counts as done, and those earlier days plan what was done.
  const rebaseDay =
    plan.rebasedOn && plan.rebasedOn > plan.startDay ? plan.rebasedOn : plan.startDay;
  const before = (day: string | null) => day !== null && day < rebaseDay;
  const doneBefore = new Set(
    subjects.flatMap((s) => s.topics.filter((t) => before(t.doneDay)).map((t) => t.id)),
  );
  const baseline = buildSchedule({
    ...base,
    dated: withStudied(0, (day) => before(day)),
    subjects: planSubjects.map((s) => ({
      ...s,
      finalDone: finished.some(
        (e) => e.kind === "SUBJECT_FINAL" && e.subjectId === s.id && before(e.day),
      ),
      topics: s.topics.map((t) =>
        doneBefore.has(t.id) ? t : { ...t, done: false, spentCycles: 0 },
      ),
    })),
    today: rebaseDay,
    doneToday: 0,
    lecturesDoneToday: 0,
    dailyDoneToday: false,
    vocabWordsDone: p2aWords(wordDays.filter(before)),
    weeklyExamDays: finished.filter((e) => e.kind === "WEEKLY" && before(e.day)).map((e) => e.day),
    mockDays: finished.filter((e) => e.kind === "MOCK" && before(e.day)).map((e) => e.day),
    sideHoursDone: sideHours((day) => before(day)),
  });
  const doneByDay = new Map<string, number>();
  for (const t of lectures) {
    if (t.doneDay) doneByDay.set(t.doneDay, (doneByDay.get(t.doneDay) ?? 0) + 1);
  }
  const plannedByDay = new Map<string, number>([...doneByDay].filter(([day]) => before(day)));
  for (const day of topicFinishDays(baseline.days).values()) {
    plannedByDay.set(day, (plannedByDay.get(day) ?? 0) + 1);
  }
  // Week by week, planned against done: lectures, Math hours, words, exams and
  // study time. Days before the baseline plan what was done on them.
  const holidaySet = new Set(plan.holidays);
  const typeOf = (day: string) =>
    dayType({
      day,
      phase: daysBetweenKeys(plan.startDay, day) < plan.learningDays ? "learning" : "revision",
      holiday: holidaySet.has(day),
      friday: weekdayOf(day) === FRIDAY,
      thursday: weekdayOf(day) === THURSDAY,
    });
  const mainIds = new Set(mainLectures.map((t) => t.id));
  const doneMetrics = new Map<string, DayMetrics>();
  const doneItems = new Map<string, Pick<PlanItem, "kind">[]>();
  const put = (day: string, kind: PlanItem["kind"]) =>
    doneItems.set(day, [...(doneItems.get(day) ?? []), { kind }]);
  for (const t of lectures) if (t.doneDay && mainIds.has(t.id)) put(t.doneDay, "topic");
  for (const d of vocabDays) put(d, "daily");
  for (const c of plan.checks) {
    const kind = c.key.split(":")[0];
    if (
      kind === "side" ||
      kind === "drill" ||
      kind === "reading" ||
      kind === "revision" ||
      kind === "weekly-revision" ||
      kind === "subject-revision"
    )
      put(c.day, kind);
  }
  const EXAM_ITEM = {
    WEEKLY: "weekly-exam",
    SUBJECT_FINAL: "subject-final",
    MOCK: "mock",
  } as const;
  for (const e of finished) if (e.kind !== "DAILY") put(e.day, EXAM_ITEM[e.kind]);
  for (const [day, items] of doneItems) {
    const dailyExams = finished.filter((e) => e.kind === "DAILY" && e.day === day).length;
    doneMetrics.set(day, {
      lectures: items.filter((i) => i.kind === "topic").length,
      mathHours: items.filter((i) => i.kind === "side").length,
      words: wordDays.includes(day) ? wordsOn([day]) : 0,
      dailyExams,
      exams: items.filter((i) => i.kind in EXAM_KIND_OF_ITEM).length,
      minutes: studyLoad(typeOf(day), items, { dailyExam: dailyExams > 0 }).minutes,
    });
  }
  const plannedMetrics = new Map<string, DayMetrics>(
    [...doneMetrics].filter(([day]) => before(day)),
  );
  for (const d of baseline.days) {
    const topics = d.items.filter((i) => i.kind === "topic").length;
    const words = d.items.reduce((n, i) => n + (i.words ?? 0), 0);
    plannedMetrics.set(d.day, {
      lectures: topics,
      mathHours: d.items.filter((i) => i.kind === "side").length,
      words,
      dailyExams: topics > 0 ? 1 : 0,
      exams: d.items.filter((i) => i.kind in EXAM_KIND_OF_ITEM).length,
      minutes: d.items.length
        ? studyLoad(typeOf(d.day), d.items, { dailyExam: topics > 0 }).minutes
        : 0,
    });
  }
  const progress = weeklyProgress({
    startDay: plan.startDay,
    lastDay: baseline.planEnd > today ? baseline.planEnd : today,
    today,
    plannedByDay,
    doneByDay,
    exams: finished,
    plannedMetrics,
    doneMetrics,
  });

  const weekStart = startOfWeekKey(today, user.weekStartsOn);
  return {
    plan: {
      id: plan.id,
      name: plan.name,
      startDay: plan.startDay,
      learningDays: plan.learningDays,
      revisionDays: plan.revisionDays,
      holidays: plan.holidays,
      restDays: plan.restDays,
    },
    isHoliday: plan.holidays.includes(today),
    isRestDay: plan.restDays.includes(today),
    subjects,
    slots,
    exams,
    schedule,
    now,
    cyclesByDay,
    doneToday,
    today: todayList,
    extraToday,
    nextLectureId,
    week: Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    progress,
  };
}

/**
 * Study cycles done per study day: ticked lectures (their estimate), ticked
 * vocabulary and revision, recorded exams, and older timer cycles. A timer
 * cycle on a lecture ticked the same day is the same work, so it is not added.
 */
function countCyclesByDay(input: {
  timezone: string;
  sessions: readonly { startedAt: Date; topicId: string | null }[];
  lectures: readonly { id: string; estCycles: number; doneDay: string | null }[];
  checks: readonly { day: string; cycles: number }[];
  exams: readonly { day: string; kind: string }[];
}): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (day: string, n: number) => {
    if (n > 0) out[day] = (out[day] ?? 0) + n;
  };
  const tickedOn = new Map<string, string>();
  for (const t of input.lectures) {
    if (!t.doneDay) continue;
    tickedOn.set(t.id, t.doneDay);
    add(t.doneDay, t.estCycles);
  }
  for (const s of input.sessions) {
    const day = studyDayKeyOf(s.startedAt, input.timezone);
    if (s.topicId && tickedOn.get(s.topicId) === day) continue;
    add(day, 1);
  }
  for (const c of input.checks) add(c.day, c.cycles);
  for (const e of input.exams) add(e.day, EXAM_CYCLES[e.kind] ?? 0);
  return out;
}

/**
 * Study cycles (hours) done per study day from `fromDay` to `toDay`, or null
 * without a study plan. Shared by the dashboard card and the daily study habit.
 */
export async function getStudyCyclesByDay(
  user: Pick<CurrentUser, "id" | "timezone">,
  fromDay: string,
  toDay: string,
): Promise<{ byDay: Record<string, number>; holidays: string[]; restDays: string[] } | null> {
  const plan = await prisma.studyPlan.findUnique({
    where: { userId: user.id },
    select: {
      holidays: true,
      restDays: true,
      subjects: {
        select: {
          taskId: true,
          name: true,
          isDaily: true,
          topics: {
            where: { doneAt: { not: null } },
            select: { id: true, estCycles: true, doneAt: true },
          },
        },
      },
      checks: {
        where: { day: { gte: fromDay, lte: toDay } },
        select: { day: true, cycles: true },
      },
      exams: {
        where: { day: { gte: fromDay, lte: toDay } },
        select: { day: true, kind: true, startedAt: true, submittedAt: true },
      },
    },
  });
  if (!plan) return null;
  // A study day starts at DAY_START_MIN on its own date.
  const since =
    parseLocalDateTime(`${fromDay}T${formatMinute(DAY_START_MIN)}`, user.timezone) ?? new Date(0);
  const sessions = await prisma.pomodoroSession.findMany({
    where: {
      userId: user.id,
      taskId: { in: plan.subjects.map((s) => s.taskId) },
      type: "FOCUS",
      completed: true,
      startedAt: { gte: since },
    },
    select: { startedAt: true, topicId: true },
  });
  const all = countCyclesByDay({
    timezone: user.timezone,
    sessions,
    lectures: plan.subjects
      .filter((s) => !s.isDaily && !SIDE_TRACK_SUBJECTS.has(s.name))
      .flatMap((s) => s.topics)
      .map((t) => ({
        id: t.id,
        estCycles: t.estCycles,
        doneDay: t.doneAt ? studyDayKeyOf(t.doneAt, user.timezone) : null,
      })),
    checks: plan.checks,
    exams: plan.exams.filter((e) => !(e.startedAt !== null && e.submittedAt === null)),
  });
  const byDay = Object.fromEntries(Object.entries(all).filter(([d]) => d >= fromDay && d <= toDay));
  return { byDay, holidays: plan.holidays, restDays: plan.restDays };
}

/** Today's and this week's study cycles, for the dashboard card. */
export async function getStudySummary(user: CurrentUser, at = new Date()) {
  const now = localNow(at, user.timezone);
  const weekStart = startOfWeekKey(now.dayKey, user.weekStartsOn);
  const weekEnd = addDays(weekStart, 6);
  const [study, slots] = await Promise.all([
    getStudyCyclesByDay(user, weekStart, weekEnd),
    getRoutineSlots(user.id),
  ]);
  if (!study) return null;
  const byDay = study.byDay;
  const holiday = study.holidays.includes(now.dayKey);
  const capacity = studyCyclesByWeekday(slots);
  const todayCapacity = studyCyclesByWeekday(slots, holiday);
  const week = Object.entries(byDay)
    .filter(([d]) => d >= weekStart && d <= weekEnd)
    .reduce((n, [, c]) => n + c, 0);
  return {
    today: byDay[now.dayKey] ?? 0,
    todayTarget: study.restDays.includes(now.dayKey) ? 0 : todayCapacity[now.weekday],
    week,
    weekTarget: capacity.reduce((a, b) => a + b, 0),
  };
}
