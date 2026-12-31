"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  EXAM_SPEC,
  MOCK_SIZES,
  MOCK_SPEC,
  SUBMIT_GRACE_MS,
  TAKEN_EXAM_KINDS,
  applyAnswers,
  dailyExamDay,
  dailyExamOpen,
  markingNote,
  deadlineOf,
  markExam,
  parseRecords,
} from "@/lib/workstation/exam";
import {
  clearedKey,
  examScope,
  lecturesOf,
  pickExamQuestions,
  pickMockQuestions,
  subjectLectures,
} from "@/lib/workstation/exam-server";

export type StartExamState = { error?: string };

const startSchema = z.object({
  kind: z.enum(TAKEN_EXAM_KINDS),
  subjectId: z.preprocess((v) => (v === "" ? undefined : v), z.uuid().optional()),
  /** Daily and weekly exams: the lectures (topic ids) picked. */
  topicIds: z.array(z.uuid()).max(500),
  /** Mock tests: the whole paper or half of it. */
  size: z.enum(MOCK_SIZES).default("FULL"),
});

function revalidate() {
  revalidatePath("/work-station", "layout");
  revalidatePath("/dashboard");
}

/** Marks an exam with the answers given and closes it. */
async function finish(
  exam: { id: string; questions: unknown },
  answers: Readonly<Record<string, unknown>> | null,
  at: Date,
) {
  const records = parseRecords(exam.questions) ?? [];
  const final = answers ? applyAnswers(records, answers) : records;
  const keys = await prisma.question.findMany({
    where: { id: { in: final.map((r) => r.id) } },
    select: { id: true, answer: true },
  });
  const answerOf = new Map(keys.map((k) => [k.id, k.answer]));
  const marking = markExam(final, (id) => answerOf.get(id));
  await prisma.studyExam.update({
    where: { id: exam.id },
    data: {
      questions: final,
      score: marking.score,
      total: marking.total,
      submittedAt: at,
      note: markingNote(marking),
    },
  });
}

/** Starts a daily, weekly, subject-final or mock exam and opens it. */
export async function startExam(
  _prev: StartExamState,
  formData: FormData,
): Promise<StartExamState> {
  const user = await requireUser();
  const parsed = startSchema.safeParse({
    kind: formData.get("kind"),
    subjectId: formData.get("subjectId") ?? undefined,
    topicIds: formData.getAll("topicId"),
    size: formData.get("size") ?? undefined,
  });
  if (!parsed.success) return { error: "Pick an exam." };
  const { kind, subjectId, topicIds, size } = parsed.data;
  if ((kind === "DAILY" || kind === "WEEKLY") && topicIds.length === 0) {
    return { error: "Pick at least one topic." };
  }

  const now = new Date();
  const scope = examScope(user, now);
  if (kind === "DAILY" && !dailyExamOpen(scope.minute)) {
    return { error: "The daily exam is open from 8:30 am to 10:30 pm." };
  }

  const plan = await prisma.studyPlan.findUnique({
    where: { userId: user.id },
    select: { id: true, subjects: { select: { id: true, name: true } } },
  });
  if (!plan) return { error: "Set up your study plan first." };
  const subject = subjectId ? plan.subjects.find((s) => s.id === subjectId) : undefined;
  if (kind === "SUBJECT_FINAL" && !subject) return { error: "Pick the subject." };

  // One exam at a time: finish one whose time is up, or go back to one still running.
  const open = await prisma.studyExam.findFirst({
    where: { planId: plan.id, startedAt: { not: null }, submittedAt: null },
    select: { id: true, questions: true, startedAt: true, durationSec: true },
  });
  if (open?.startedAt && open.durationSec) {
    const closes = deadlineOf(open.startedAt, open.durationSec).getTime() + SUBMIT_GRACE_MS;
    if (closes > now.getTime()) redirect(`/work-station/exam/${open.id}`);
    await finish(open, null, now);
  }

  // A final covers every lecture of its subject, a mock test all the subjects of
  // the exam; daily and weekly exams the topics picked.
  const picked =
    kind === "DAILY" || kind === "WEEKLY" ? await lecturesOf(user, plan.id, topicIds) : [];
  const lectures =
    kind === "SUBJECT_FINAL" && subject ? await subjectLectures(user, plan.id, subject.id) : picked;
  const ids =
    kind === "MOCK"
      ? await pickMockQuestions(user, plan.id, size)
      : await pickExamQuestions(user, plan.id, kind, lectures);
  if (ids.length === 0) {
    return {
      error:
        kind === "SUBJECT_FINAL"
          ? `No questions in the bank for ${subject?.name} yet.`
          : kind === "MOCK"
            ? "No questions in the bank yet."
            : "No questions in the bank for the topics you picked yet.",
    };
  }

  const exam = await prisma.studyExam.create({
    data: {
      planId: plan.id,
      kind,
      subjectId: kind === "MOCK" ? null : (subject?.id ?? null),
      // A daily exam counts for the day its lectures were finished (their book is
      // done the next morning, before the day turns); other exams for today.
      day:
        kind === "DAILY"
          ? dailyExamDay(
              scope.today,
              picked.map((t) => t.doneDay),
            )
          : scope.today,
      questions: ids.map((id) => ({ id, chosen: null })),
      total: ids.length,
      startedAt: now,
      durationSec: (kind === "MOCK" ? MOCK_SPEC[size] : EXAM_SPEC[kind]).minutes * 60,
    },
    select: { id: true },
  });
  revalidate();
  redirect(`/work-station/exam/${exam.id}`);
}

/**
 * An answer given in an archive. A correct one takes the question out; nothing
 * else changes. The page is not refreshed, so the list stays put while solving.
 */
export async function answerArchived(
  questionId: string,
  chosen: number,
): Promise<{ error?: string }> {
  const user = await requireUser();
  const parsed = z
    .object({ id: z.string().min(1).max(200), chosen: z.number().int().min(0).max(3) })
    .safeParse({ id: questionId, chosen });
  if (!parsed.success) return { error: "Could not read your answer." };
  const [plan, question] = await Promise.all([
    prisma.studyPlan.findUnique({ where: { userId: user.id }, select: { id: true } }),
    prisma.question.findFirst({
      where: { id: parsed.data.id, OR: [{ ownerId: null }, { ownerId: user.id }] },
      select: { answer: true },
    }),
  ]);
  if (!plan || !question) return { error: "Question not found." };
  if (question.answer !== parsed.data.chosen) return {};
  const at = new Date();
  const day = examScope(user, at).today;
  const key = clearedKey(parsed.data.id);
  await prisma.studyCheck.upsert({
    where: { planId_day_key: { planId: plan.id, day, key } },
    create: { planId: plan.id, day, key, cycles: 0, createdAt: at },
    update: { createdAt: at },
  });
  return {};
}

const answersSchema = z.record(z.string(), z.number().int().min(0).max(3).nullable());

/**
 * Submits an exam's answer sheet and marks it. Answers sent after the time is up
 * (plus a short grace for slow networks) are not counted.
 */
export async function submitExam(examId: string, answers: unknown): Promise<{ error?: string }> {
  const user = await requireUser();
  if (!z.uuid().safeParse(examId).success) return { error: "Exam not found." };
  const sheet = answersSchema.safeParse(answers);
  if (!sheet.success) return { error: "Could not read your answers." };

  const exam = await prisma.studyExam.findFirst({
    where: { id: examId, plan: { userId: user.id } },
    select: { id: true, questions: true, startedAt: true, durationSec: true, submittedAt: true },
  });
  if (!exam || !exam.startedAt || !exam.durationSec) return { error: "Exam not found." };
  if (exam.submittedAt) {
    refresh();
    return {};
  }

  const now = new Date();
  const closes = deadlineOf(exam.startedAt, exam.durationSec).getTime() + SUBMIT_GRACE_MS;
  await finish(exam, now.getTime() <= closes ? sheet.data : null, now);
  revalidate();
  refresh();
  return {};
}
