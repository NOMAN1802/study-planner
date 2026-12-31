/**
 * Study reminders pushed to the phone: which are due now, and what they say.
 * Pure: the scheduler route gathers the day's plan and calls these.
 *
 * - Morning: today's lectures (then the daily exam), a subject final, Friday's
 *   weekly revision + weekly exam, or the revision day's subjects.
 * - Evening: what is still open (lectures, daily / weekly / final exam,
 *   vocabulary), or "done for today"; on Friday also the week's progress and
 *   the weekly check-in.
 */
import { EXAM_SPEC } from "@/lib/workstation/exam";
import { FRIDAY } from "@/lib/workstation/routine";
import type { TodayItem } from "@/lib/workstation/today";

export const REMINDER_KINDS = ["morning", "evening"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** A reminder is still sent this long after its time (the scheduler runs every few minutes). */
export const REMINDER_WINDOW_MIN = 120;
export const DEFAULT_MORNING_MIN = 5 * 60 + 20;
export const DEFAULT_EVENING_MIN = 22 * 60 + 10;

export type ReminderSettings = { morningMin: number; eveningMin: number };

/** Reminders whose time has come (and not passed by more than the window) and are not sent yet. */
export function dueReminders(
  minute: number,
  settings: ReminderSettings,
  sent: ReadonlySet<string>,
): ReminderKind[] {
  const at: Record<ReminderKind, number> = {
    morning: settings.morningMin,
    evening: settings.eveningMin,
  };
  return REMINDER_KINDS.filter(
    (k) => !sent.has(k) && minute >= at[k] && minute < at[k] + REMINDER_WINDOW_MIN,
  );
}

export type ReminderContext = {
  weekday: number;
  /** Where today falls in the plan. */
  phase: "before" | "learning" | "revision" | "after";
  /** Today's planned items, each ticked done or not. */
  items: readonly TodayItem[];
  /** Yesterday's lectures still wait for their daily exam, which closes tonight. */
  dailyExamCloses: boolean;
  /** Days ahead (+) or behind (−) the planned learning end. */
  bufferDays: number;
  /** This week's lectures so far against the plan (Saturday–Friday). */
  week: { done: number; plannedToDate: number; planned: number } | null;
};

export type Reminder = { title: string; body: string; url: string };

const TODAY_URL = "/work-station";
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
const exam = (k: keyof typeof EXAM_SPEC) =>
  `${EXAM_SPEC[k].questions} questions, ${EXAM_SPEC[k].minutes} min`;

function paceLine(bufferDays: number): string | null {
  if (bufferDays < 0)
    return `${days(-bufferDays)} behind: take an extra lecture from the Today page.`;
  return null;
}

function weekLine(week: ReminderContext["week"]): string | null {
  if (!week) return null;
  return `This week: ${week.done} of ${week.plannedToDate} planned lectures done (${week.planned} in the week).`;
}

const lines = (...xs: (string | null | undefined)[]) => xs.filter(Boolean).join("\n");

export function reminderMessage(kind: ReminderKind, ctx: ReminderContext): Reminder | null {
  if (ctx.phase === "before" || ctx.phase === "after") return null;
  const of = (k: TodayItem["kind"]) => ctx.items.filter((i) => i.kind === k);
  const lectures = of("topic");
  const vocab = of("daily")[0];
  const final = of("subject-final")[0];
  const weekly = of("weekly-exam")[0];
  const mock = of("mock")[0];
  const friday = ctx.weekday === FRIDAY;
  const vocabLine = vocab ? lines(of("drill")[0]?.label, vocab.label) : null;
  const subjectOf = (label: string) => label.replace(/ — final exam$/, "");

  if (kind === "morning") {
    if (final) {
      // On a Friday the final replaces the weekly exam; the lectures still happen.
      return {
        title: `📝 Final exam today: ${subjectOf(final.label)}`,
        body: lines(
          ...lectures.map((l, i) => `${i + 1}. ${l.label}`),
          `${lectures.length > 0 ? "Then revise" : "Revise"} ${subjectOf(final.label)} and take the subject final (${exam("SUBJECT_FINAL")}).`,
          vocabLine,
        ),
        url: TODAY_URL,
      };
    }
    if (lectures.length > 0) {
      return {
        title: `📚 Today's ${lectures.length} lecture${lectures.length === 1 ? "" : "s"}`,
        body: lines(
          ...lectures.map((l, i) => `${i + 1}. ${l.label}`),
          weekly
            ? `Then the weekly revision + weekly exam (${exam("WEEKLY")}).`
            : mock
              ? `${mock.label}. Then solve what you got wrong or left blank.`
              : `Then the daily exam (${exam("DAILY")}).`,
          vocabLine,
          paceLine(ctx.bufferDays),
        ),
        url: TODAY_URL,
      };
    }
    if (weekly || (friday && ctx.phase === "learning")) {
      return {
        title: "📖 Friday: weekly revision + weekly exam",
        body: lines(
          `No lectures today. Revise this week's lectures, then the weekly exam (${exam("WEEKLY")}).`,
          weekLine(ctx.week),
          vocabLine,
        ),
        url: TODAY_URL,
      };
    }
    const revise = of("revision").map((r) => r.label.replace(/^Revise /, ""));
    return {
      title: "🔁 Revision day",
      body: lines(
        revise.length > 0
          ? `Revise: ${[...new Set(revise)].join(", ")}.`
          : "Revise today's subjects.",
        mock ? `Today: ${mock.label}.` : null,
        vocabLine,
      ),
      url: TODAY_URL,
    };
  }

  // Evening: what is still open.
  const open: string[] = [];
  for (const l of lectures) if (!l.done) open.push(`Lecture: ${l.label}`);
  if (ctx.dailyExamCloses) open.push(`Daily exam, open until 10:30 pm (${exam("DAILY")})`);
  if (weekly && !weekly.done) open.push(`Weekly exam (${exam("WEEKLY")})`);
  if (final && !final.done)
    open.push(`${subjectOf(final.label)} final exam (${exam("SUBJECT_FINAL")})`);
  if (mock && !mock.done) open.push(mock.label);
  for (const d of of("drill")) if (!d.done) open.push(d.label);
  if (vocab && !vocab.done) open.push(`Vocabulary: ${vocab.label}`);
  const checkIn = friday ? 'Weekly check-in: open Claude Code and say "weekly check-in".' : null;

  if (open.length > 0) {
    return {
      title:
        friday && weekly && !weekly.done ? "⏰ Weekly exam not taken yet" : "⏰ Still open today",
      body: lines(
        ...open.map((o) => `• ${o}`),
        paceLine(ctx.bufferDays),
        friday ? weekLine(ctx.week) : null,
        checkIn,
      ),
      url: TODAY_URL,
    };
  }
  return {
    title: !friday
      ? "✅ Done for today"
      : `✅ Week done: ${mock ? "mock test" : "weekly exam"} taken`,
    body: lines(
      friday ? weekLine(ctx.week) : "Lectures, exams and vocabulary all ticked. Well done.",
      paceLine(ctx.bufferDays),
      checkIn,
    ),
    url: TODAY_URL,
  };
}
