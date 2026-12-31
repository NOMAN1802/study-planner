/**
 * Question-bank exams taken in the app (BCS Preliminary standard). Pure rules:
 * exam sizes, which questions to ask, marking and result statistics.
 *
 * | Exam          | Questions | Time   | Drawn from                                         |
 * | Daily         | 20        | 15 min | topics picked (default: lectures just finished)    |
 * | Weekly        | 50        | 30 min | topics picked (default: lectures done this week)   |
 * | Subject final | 100       | 60 min | every lecture of the subject                       |
 * | Mock          | 150 or 75 | 90, 45 | the five subjects equally, from this week's lectures |
 *
 * Practice exams (any topics, no timer, checked as you go) are never saved, so
 * only real exams reach Exams and the dashboard.
 *
 * Marking: +1 correct, −0.5 wrong, 0 unanswered (totals can be negative).
 * Questions not seen before come first, then ones last answered wrong, then the rest.
 */

export const TAKEN_EXAM_KINDS = ["DAILY", "WEEKLY", "SUBJECT_FINAL", "MOCK"] as const;
export type TakenExamKind = (typeof TAKEN_EXAM_KINDS)[number];

export const EXAM_SPEC: Record<TakenExamKind, { questions: number; minutes: number }> = {
  DAILY: { questions: 20, minutes: 15 },
  WEEKLY: { questions: 50, minutes: 30 },
  SUBJECT_FINAL: { questions: 100, minutes: 60 },
  MOCK: { questions: 150, minutes: 90 },
};

/** A mock test: the real paper of the 52nd BCS (Special), or half of it at the same pace. */
export const MOCK_SIZES = ["FULL", "HALF"] as const;
export type MockSize = (typeof MOCK_SIZES)[number];
export const MOCK_SPEC: Record<MockSize, { questions: number; minutes: number }> = {
  FULL: EXAM_SPEC.MOCK,
  HALF: { questions: 75, minutes: 45 },
};

/** The daily exam's window, local minutes: 8:30 am to 10:30 pm, any time in between. */
export const DAILY_EXAM_OPENS_MIN = 8 * 60 + 30;
export const DAILY_EXAM_CLOSES_MIN = 22 * 60 + 30;
export const dailyExamOpen = (minute: number) =>
  minute >= DAILY_EXAM_OPENS_MIN && minute < DAILY_EXAM_CLOSES_MIN;

/**
 * The study day whose lectures are due for the daily exam: yesterday, once its
 * question bank is solved in the morning, unless its exam is already taken.
 */
export function dailyExamDueDay(
  doneDays: Iterable<string | null>,
  yesterday: string,
  dailyExamDays: ReadonlySet<string>,
): string | null {
  return new Set(doneDays).has(yesterday) && !dailyExamDays.has(yesterday) ? yesterday : null;
}

/** The study day a daily exam counts for: the latest one its lectures were finished in. */
export function dailyExamDay(today: string, doneDays: readonly (string | null)[]): string {
  return (
    doneDays
      .filter((d) => d !== null)
      .sort()
      .at(-1) ?? today
  );
}

export const MARK_CORRECT = 1;
export const MARK_WRONG = -0.5;
/** An answer sheet sent this long after the time is up still counts (slow networks). */
export const SUBMIT_GRACE_MS = 2 * 60_000;

export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

/** One question of an exam as stored: its id and the option chosen (0–3), if any. */
export type AnswerRecord = { id: string; chosen: number | null };

const isChoice = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 3;

/** The answer records stored on an exam row (JSON), or null when there are none. */
export function parseRecords(value: unknown): AnswerRecord[] | null {
  if (!Array.isArray(value)) return null;
  const out: AnswerRecord[] = [];
  for (const v of value) {
    if (typeof v !== "object" || v === null) return null;
    const { id, chosen } = v as { id?: unknown; chosen?: unknown };
    if (typeof id !== "string") return null;
    out.push({ id, chosen: isChoice(chosen) ? chosen : null });
  }
  return out;
}

/** Applies a submitted answer sheet (question id → option) to the exam's questions. */
export function applyAnswers(
  records: readonly AnswerRecord[],
  answers: Readonly<Record<string, unknown>>,
): AnswerRecord[] {
  return records.map((r) => {
    const chosen = answers[r.id];
    return { id: r.id, chosen: isChoice(chosen) ? chosen : null };
  });
}

export type Marking = {
  score: number;
  correct: number;
  wrong: number;
  unanswered: number;
  total: number;
};

export function markExam(
  records: readonly AnswerRecord[],
  answerOf: (id: string) => number | undefined,
): Marking {
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;
  for (const r of records) {
    if (r.chosen === null) unanswered += 1;
    else if (r.chosen === answerOf(r.id)) correct += 1;
    else wrong += 1;
  }
  return {
    score: correct * MARK_CORRECT + wrong * MARK_WRONG,
    correct,
    wrong,
    unanswered,
    total: records.length,
  };
}

/** Whether each question was answered correctly the last time it was asked. */
export type QuestionHistory = Map<string, { lastCorrect: boolean }>;

export function questionHistory(
  exams: readonly { submittedAt: Date | null; records: readonly AnswerRecord[] }[],
  answerOf: (id: string) => number | undefined,
): QuestionHistory {
  const history: QuestionHistory = new Map();
  const submitted = exams
    .filter((e): e is { submittedAt: Date; records: readonly AnswerRecord[] } => !!e.submittedAt)
    .sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
  for (const exam of submitted) {
    for (const r of exam.records) {
      history.set(r.id, { lastCorrect: r.chosen !== null && r.chosen === answerOf(r.id) });
    }
  }
  return history;
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Picks up to `count` question ids from the pool: never-seen questions first,
 * then ones answered wrong (or left blank) last time, then the rest — each
 * group in random order.
 */
export function pickQuestions(
  pool: readonly string[],
  history: QuestionHistory,
  count: number,
  random: () => number = Math.random,
): string[] {
  const unseen: string[] = [];
  const wrong: string[] = [];
  const right: string[] = [];
  for (const id of new Set(pool)) {
    const h = history.get(id);
    if (!h) unseen.push(id);
    else if (!h.lastCorrect) wrong.push(id);
    else right.push(id);
  }
  return [...shuffle(unseen, random), ...shuffle(wrong, random), ...shuffle(right, random)].slice(
    0,
    Math.max(0, count),
  );
}

/**
 * One subject's questions of a mock test: from the week's lectures, then from
 * earlier ones when those are too few, and only then from the whole subject.
 */
export function pickMockShare(
  pools: { week: readonly string[]; earlier: readonly string[]; all: readonly string[] },
  history: QuestionHistory,
  share: number,
  random: () => number = Math.random,
): string[] {
  const picked: string[] = [];
  for (const pool of [pools.week, pools.earlier, pools.all]) {
    const taken = new Set(picked);
    picked.push(
      ...pickQuestions(
        pool.filter((id) => !taken.has(id)),
        history,
        share - picked.length,
        random,
      ),
    );
  }
  return picked;
}

export type ArchiveKind = "wrong" | "blank" | "correct";

/**
 * Every question asked in a real exam, by its latest answer: wrong, left
 * blank, or correct. Answering it correctly afterwards (in a later exam, or in
 * the archive itself: `clearedAt`) moves it to the correct ones. Newest exam first.
 */
export function archivedQuestions(
  exams: readonly { submittedAt: Date | null; records: readonly AnswerRecord[] }[],
  answerOf: (id: string) => number | undefined,
  clearedAt: ReadonlyMap<string, Date>,
): Record<ArchiveKind, string[]> {
  const latest = new Map<string, { at: Date; kind: ArchiveKind }>();
  const submitted = exams
    .flatMap((e) => (e.submittedAt ? [{ at: e.submittedAt, records: e.records }] : []))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const { at, records } of submitted) {
    for (const r of records) {
      const answer = answerOf(r.id);
      if (answer === undefined) continue;
      latest.set(r.id, {
        at,
        kind: r.chosen === null ? "blank" : r.chosen === answer ? "correct" : "wrong",
      });
    }
  }
  const out: Record<ArchiveKind, string[]> = { wrong: [], blank: [], correct: [] };
  const newestFirst = [...latest].sort((a, b) => b[1].at.getTime() - a[1].at.getTime());
  for (const [id, { at, kind }] of newestFirst) {
    const cleared = clearedAt.get(id);
    out[cleared && cleared > at ? "correct" : kind].push(id);
  }
  return out;
}

/** A lecture as the question bank names it: subject and lecture titles. */
export type LectureRef = { subject: string; lecture: string };

/** What an exam's note says about its marking, and back (null for a note of the user's own). */
export const markingNote = (m: Pick<Marking, "correct" | "wrong" | "unanswered">) =>
  `${m.correct} correct · ${m.wrong} wrong · ${m.unanswered} unanswered`;
export function parseMarkingNote(note: string | null) {
  const m = note?.match(/^(\d+) correct · (\d+) wrong · (\d+) unanswered$/);
  return m ? { correct: Number(m[1]), wrong: Number(m[2]), unanswered: Number(m[3]) } : null;
}

/** When an exam's time is up. */
export function deadlineOf(startedAt: Date, durationSec: number): Date {
  return new Date(startedAt.getTime() + durationSec * 1000);
}

/** A score as a percentage of the total (negative scores count as 0%). */
export function scorePct(score: number, total: number): number {
  return total > 0 ? Math.round((Math.max(0, score) / total) * 100) : 0;
}

export type StatsExam = {
  id: string;
  kind: string;
  day: string;
  /** Tie-break for exams on the same day. */
  at: Date;
  score: number | null;
  total: number | null;
  /** Answer records for exams taken in the app; null for results recorded by hand. */
  records: AnswerRecord[] | null;
};

export type QuestionInfo = { answer: number; section: string; lecture: string };

export type ExamStats = {
  count: number;
  averagePct: number | null;
  byKind: { kind: string; count: number; averagePct: number }[];
  /** Newest first. */
  recent: { id: string; kind: string; day: string; score: number; total: number; pct: number }[];
  /** Oldest first, for the chart. */
  trend: { id: string; day: string; kind: string; pct: number }[];
  /** Topics (question-bank sections) with the lowest share answered correctly. */
  weakTopics: { topic: string; lecture: string; correct: number; asked: number; pct: number }[];
};

/** Topics need this many questions asked before they can count as weak. */
export const WEAK_TOPIC_MIN_ASKED = 3;

/** Real (not practice) exam results: averages, recent scores, trend and weak topics. */
export function examStats(
  exams: readonly StatsExam[],
  questionInfo: ReadonlyMap<string, QuestionInfo>,
  limits = { recent: 5, weak: 5 },
): ExamStats {
  const scored = exams
    .filter(
      (e): e is StatsExam & { score: number; total: number } =>
        e.score !== null && e.total !== null && e.total > 0,
    )
    .sort((a, b) => a.day.localeCompare(b.day) || a.at.getTime() - b.at.getTime());
  const rows = scored.map((e) => ({
    id: e.id,
    kind: e.kind,
    day: e.day,
    score: e.score,
    total: e.total,
    pct: scorePct(e.score, e.total),
  }));
  const average = (list: { pct: number }[]) =>
    list.length ? Math.round(list.reduce((n, r) => n + r.pct, 0) / list.length) : null;

  const kinds = [...new Set(rows.map((r) => r.kind))];
  const topics = new Map<
    string,
    { topic: string; lecture: string; correct: number; asked: number }
  >();
  for (const e of scored) {
    for (const r of e.records ?? []) {
      const q = questionInfo.get(r.id);
      if (!q) continue;
      const key = `${q.lecture}\u0000${q.section}`;
      const t = topics.get(key) ?? { topic: q.section, lecture: q.lecture, correct: 0, asked: 0 };
      t.asked += 1;
      if (r.chosen === q.answer) t.correct += 1;
      topics.set(key, t);
    }
  }

  return {
    count: rows.length,
    averagePct: average(rows),
    byKind: kinds.map((kind) => {
      const of = rows.filter((r) => r.kind === kind);
      return { kind, count: of.length, averagePct: average(of) ?? 0 };
    }),
    recent: rows.slice(-limits.recent).reverse(),
    trend: rows.map(({ id, day, kind, pct }) => ({ id, day, kind, pct })),
    weakTopics: [...topics.values()]
      .filter((t) => t.asked >= WEAK_TOPIC_MIN_ASKED)
      .map((t) => ({ ...t, pct: Math.round((t.correct / t.asked) * 100) }))
      .sort((a, b) => a.pct - b.pct || b.asked - a.asked)
      .slice(0, limits.weak),
  };
}

export function formatScore(score: number): string {
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}
