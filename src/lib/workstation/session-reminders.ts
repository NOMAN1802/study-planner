/**
 * A push 5 minutes before every study session of the day, following the
 * printed timetable for the kind of day (office day, Thursday (office day
 * with an extra lecture), off day, Friday (one lecture), revision day). Pure: the scheduler route gathers the day's
 * plan and calls these.
 *
 * Times are local wall-clock minutes. A study day runs 08:30 → 08:30, so the
 * morning's rest of the lecture book and question bank belong to the day before
 * (its lectures).
 */
import { EXAM_SPEC } from "@/lib/workstation/exam";
import type { Reminder } from "@/lib/workstation/reminders";
import { DAY_START_MIN } from "@/lib/workstation/routine";
import type { PlanItem } from "@/lib/workstation/schedule";
import type { TodayItem } from "@/lib/workstation/today";

/** How long before a session its push goes out. */
export const SESSION_LEAD_MIN = 5;
/** A push is still sent this long after its time, if a scheduler run was missed. */
export const SESSION_WINDOW_MIN = 10;

type BaseDayType = "office" | "thursday" | "off" | "friday" | "revision" | "revision-off";
export type DayType = BaseDayType | `ramadan-${BaseDayType}`;

/**
 * Ramadan 2027 (expected; both ends depend on the moon): study days that use
 * the `ramadan-` timetables, so nothing is planned around sehri or iftar.
 */
export const RAMADAN = { from: "2027-02-08", to: "2027-03-09" } as const;

type SessionKind =
  | "vocab"
  | "drill"
  | "math"
  | "video"
  | "book"
  | "qbank"
  | "weekly-revision"
  | "weekly-exam"
  | "reading"
  | "exam-slot"
  | "exams"
  | "revision";

export type Session = {
  /** Local start minute (0–1439). */
  startMin: number;
  endMin: number;
  kind: SessionKind;
  /** Which of the day's lectures (video, book): 0 = A, 1 = B, none = all of them. */
  lecture?: number;
  /** Math hours this session takes from the day's Math items, in order. */
  hours?: number;
};

const t = (h: number, m = 0) => h * 60 + m;
const s = (from: number, to: number, kind: SessionKind, extra: Partial<Session> = {}) => ({
  startMin: from,
  endMin: to,
  kind,
  ...extra,
});

/** The daily exam has no fixed time (see dailyExamDueDay): one push a day while one is open. */
const EXAMS = s(t(8, 30), t(23), "exams");

/** At the office, one lecture: only what needs no book. */
const OFFICE = [
  s(t(9), t(10, 30), "video", { lecture: 0 }),
  s(t(15, 30), t(16, 10), "drill"),
  s(t(16, 10), t(16, 30), "vocab"),
];
/** At the office, two lectures: a video in each session. */
const OFFICE_TWO = [
  s(t(9), t(10), "video", { lecture: 0 }),
  s(t(10), t(10, 20), "drill"),
  s(t(10, 20), t(10, 30), "vocab"),
  s(t(15, 30), t(16, 30), "video", { lecture: 1 }),
];
/** The next morning: the rest of the day's lecture books, then their question bank. */
const MORNING = [s(t(5, 10), t(6, 20), "book"), s(t(6, 20), t(8, 20), "qbank")];
const EVENING = [
  s(t(18, 30), t(20, 30), "math", { hours: 2 }),
  s(t(20, 45), t(22, 45), "book"),
  ...MORNING,
];
// Ramadan: up at 4:30 am for sehri, which ends before 5:20; iftar is about
// 5:50–6:05 pm, so nothing is set from 5:45 to 7:00 pm. Sleep 10:30 pm.
const RAMADAN_MORNING = [s(t(5, 20), t(6, 20), "book"), s(t(6, 20), t(8, 20), "qbank")];
const RAMADAN_EVENING = [
  s(t(19), t(21), "math", { hours: 2 }),
  s(t(21, 10), t(22, 15), "book"),
  ...RAMADAN_MORNING,
];
/** At home, before the mock: the bank and book of Thursday's lectures are already done. */
const FRIDAY_DAY = [
  s(t(8, 30), t(9, 10), "drill"),
  s(t(9, 10), t(9, 30), "vocab"),
  s(t(10), t(11, 30), "exam-slot"),
  s(t(11, 30), t(12, 30), "weekly-revision"),
  s(t(14, 30), t(16), "weekly-revision"),
  s(t(16), t(17, 15), "video"),
  s(t(17, 15), t(17, 45), "reading"),
];
/** A holiday that is not a Friday: the office work, at home. */
const HOLIDAY_DAY = [
  s(t(9), t(10), "video", { lecture: 0 }),
  s(t(10), t(10, 40), "drill"),
  s(t(10, 40), t(11), "vocab"),
  s(t(11, 30), t(13), "book", { lecture: 0 }),
  s(t(15, 30), t(16, 30), "video", { lecture: 1 }),
];
const REVISION_OFF_DAY = [
  s(t(8, 30), t(9, 10), "drill"),
  s(t(9, 10), t(9, 30), "vocab"),
  s(t(10), t(11, 30), "exam-slot"),
  s(t(14, 30), t(17, 30), "revision"),
];
const REVISION_OFFICE = [
  s(t(9), t(10, 30), "revision"),
  s(t(15, 30), t(16, 10), "drill"),
  s(t(16, 10), t(16, 30), "vocab"),
];

/**
 * The routine (user, 29 Dec 2026): sleep 11 pm–5 am; at the office the lecture
 * video, বিরচন and vocabulary, 9:00–10:30 and 3:30–4:30; Math at 6:30 pm, then
 * the lecture book; the next morning the rest of the book and its question bank.
 */
export const TIMETABLE: Record<DayType, readonly Session[]> = {
  office: [EXAMS, ...OFFICE, ...EVENING],
  thursday: [EXAMS, ...OFFICE_TWO, ...EVENING],
  off: [EXAMS, ...HOLIDAY_DAY, ...EVENING],
  friday: [EXAMS, ...FRIDAY_DAY, ...EVENING],
  revision: [
    EXAMS,
    ...REVISION_OFFICE,
    s(t(19), t(20, 30), "exam-slot"),
    s(t(20, 45), t(22, 45), "revision"),
    s(t(5, 10), t(8, 20), "revision"),
  ],
  "revision-off": [
    EXAMS,
    ...REVISION_OFF_DAY,
    s(t(18, 30), t(20, 30), "revision"),
    s(t(20, 45), t(22, 45), "revision"),
    s(t(5, 10), t(8, 20), "revision"),
  ],
  "ramadan-office": [EXAMS, ...OFFICE, ...RAMADAN_EVENING],
  "ramadan-thursday": [EXAMS, ...OFFICE_TWO, ...RAMADAN_EVENING],
  "ramadan-off": [EXAMS, ...HOLIDAY_DAY, ...RAMADAN_EVENING],
  "ramadan-friday": [EXAMS, ...FRIDAY_DAY, ...RAMADAN_EVENING],
  "ramadan-revision": [
    EXAMS,
    ...REVISION_OFFICE,
    s(t(19), t(20, 30), "exam-slot"),
    s(t(20, 40), t(22, 15), "revision"),
    s(t(5, 20), t(8, 20), "revision"),
  ],
  "ramadan-revision-off": [
    EXAMS,
    ...REVISION_OFF_DAY,
    s(t(19), t(22, 15), "revision"),
    s(t(5, 20), t(8, 20), "revision"),
  ],
};

/** Every start minute in any timetable: the scheduler loads the plan only near one of them. */
const SESSION_STARTS: readonly number[] = [
  ...new Set(Object.values(TIMETABLE).flatMap((d) => d.map((x) => x.startMin))),
];

/** Whether some session starts within the window at this minute (the minute a session would start now). */
export function nearSession(minute: number): boolean {
  return SESSION_STARTS.some((m) => minute >= m && minute < m + SESSION_WINDOW_MIN);
}

export function dayType(input: {
  /** The study day, `YYYY-MM-DD`: Ramadan has its own timetables. */
  day: string;
  phase: "learning" | "revision";
  holiday: boolean;
  friday: boolean;
  thursday?: boolean;
}): DayType {
  const base = baseDayType(input);
  return input.day >= RAMADAN.from && input.day <= RAMADAN.to ? `ramadan-${base}` : base;
}

function baseDayType(input: Omit<Parameters<typeof dayType>[0], "day">): BaseDayType {
  if (input.phase === "revision")
    return input.holiday || input.friday ? "revision-off" : "revision";
  if (input.holiday) return "off";
  if (input.friday) return "friday";
  if (input.thursday) return "thursday";
  return "office";
}

/** ReminderSent.kind of a session (one per study day). */
export function sessionKey(x: Session): string {
  return `session-${x.startMin}-${x.kind}`;
}

/** Sessions starting within the window, at `minute` (the minute a session would start now). */
export function dueSessions(type: DayType, minute: number, sent: ReadonlySet<string>): Session[] {
  return TIMETABLE[type].filter(
    (x) =>
      minute >= x.startMin && minute < x.startMin + SESSION_WINDOW_MIN && !sent.has(sessionKey(x)),
  );
}

export function clock(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export type SessionContext = {
  type: DayType;
  /** The study day's planned items, each ticked done or not. */
  items: readonly TodayItem[];
  /** Lectures waiting for their daily exam ("Lit 07: …"). */
  dailyExamsDue: readonly string[];
};

const exam = (k: keyof typeof EXAM_SPEC) =>
  `${EXAM_SPEC[k].questions} questions, ${EXAM_SPEC[k].minutes} min`;

/** Order within the study day: 08:30 first, the next morning last. */
const dayOrder = (min: number) => (min < DAY_START_MIN ? min + 24 * 60 : min);

/**
 * The push for a session, or null when there is nothing to do in it (no such
 * item that day, or already ticked: a lecture studied ahead, Math finished, …).
 */
export function sessionMessage(x: Session, ctx: SessionContext): Reminder | null {
  const of = (k: TodayItem["kind"]) => ctx.items.filter((i) => i.kind === k);
  const open = (xs: readonly TodayItem[]) => xs.filter((i) => !i.done);
  const make = (title: string, lines: readonly string[]): Reminder | null =>
    lines.length === 0
      ? null
      : {
          title: `⏰ In ${SESSION_LEAD_MIN} min: ${title}`,
          body: [...lines, `${clock(x.startMin)}–${clock(x.endMin)}`].join("\n"),
          url: "/work-station",
        };

  switch (x.kind) {
    case "vocab":
      return make(
        "Vocabulary",
        open(of("daily")).map((i) => i.label),
      );
    case "drill":
      return make(
        "বিরচন",
        open(of("drill")).map((i) => i.label.replace(/^বিরচন: /, "")),
      );
    case "reading":
      return make(
        "Read again",
        open(of("reading")).map((i) => i.label.replace(/^Read again: /, "")),
      );
    case "exam-slot": {
      const exams = open([...of("mock"), ...of("subject-final")]);
      if (exams.length > 0)
        return make(
          exams[0].kind === "mock" ? "Mock test" : "Subject final",
          exams.map((i) => (i.kind === "mock" ? i.label : `${i.label} (${exam("SUBJECT_FINAL")})`)),
        );
      if ([...of("mock"), ...of("subject-final")].length > 0) return null;
      return make("Revision", [
        ...new Set(open(of("revision")).map((i) => i.label.replace(/^Revise /, ""))),
      ]);
    }
    case "math": {
      // The day's Math hours in order, shared out over its Math sessions.
      const before = TIMETABLE[ctx.type]
        .filter((y) => y.kind === "math" && dayOrder(y.startMin) < dayOrder(x.startMin))
        .reduce((n, y) => n + (y.hours ?? 0), 0);
      const mine = open(of("side").slice(before, before + (x.hours ?? 1)));
      return make(
        "Math",
        mine.map((i) => i.label),
      );
    }
    case "video":
    case "book": {
      const lectures =
        x.lecture === undefined ? of("topic") : of("topic").slice(x.lecture, x.lecture + 1);
      return make(
        x.kind === "video"
          ? "Lecture video"
          : x.startMin < DAY_START_MIN
            ? "Rest of the lecture book"
            : "Lecture book",
        open(lectures).map((i) => i.label),
      );
    }
    case "qbank":
      return make(
        "Question bank",
        open(of("revision")).map((i) => i.label.replace(/^Question bank: /, "")),
      );
    case "weekly-revision":
      return make(
        "Solve the mock",
        open(of("weekly-revision")).map((i) => i.label),
      );
    case "weekly-exam": {
      const finals = open(of("subject-final"));
      if (finals.length > 0)
        return make(
          "Subject final",
          finals.map((i) => `${i.label} (${exam("SUBJECT_FINAL")})`),
        );
      return make(
        "Weekly exam",
        open(of("weekly-exam")).map(() => `This week's lectures (${exam("WEEKLY")})`),
      );
    }
    case "exams":
      return make(
        "Daily exam open, any time",
        ctx.dailyExamsDue.map((l) => `${l} (${exam("DAILY")})`),
      );
    case "revision":
      return make("Revision", [
        ...new Set(
          open([...of("subject-revision"), ...of("revision")]).map((i) =>
            i.label.replace(/^Revise /, ""),
          ),
        ),
      ]);
  }
}

type Placed = Pick<PlanItem, "kind" | "atOffice">;

/**
 * Indices of the day's items a session works on: the vocabulary, its share of
 * the day's Math hours, lecture A or B (video, then book), the question bank,
 * solving the mock, the Friday exam or final, finals and the mock test in
 * their slot (revision when the day has none), the revision of the day's subjects.
 */
export function sessionItems(x: Session, type: DayType, items: readonly Placed[]): number[] {
  const idx = (pred: (i: Placed) => boolean) => items.flatMap((i, n) => (pred(i) ? [n] : []));
  switch (x.kind) {
    case "vocab":
      return idx((i) => i.kind === "daily");
    case "math": {
      const before = TIMETABLE[type]
        .filter((y) => y.kind === "math" && dayOrder(y.startMin) < dayOrder(x.startMin))
        .reduce((n, y) => n + (y.hours ?? 0), 0);
      return idx((i) => i.kind === "side").slice(before, before + (x.hours ?? 1));
    }
    case "video":
    case "book":
      return x.lecture === undefined
        ? idx((i) => i.kind === "topic")
        : idx((i) => i.kind === "topic").slice(x.lecture, x.lecture + 1);
    case "drill":
      return idx((i) => i.kind === "drill");
    case "reading":
      return idx((i) => i.kind === "reading");
    case "exam-slot": {
      const exams = idx((i) => i.kind === "mock" || i.kind === "subject-final");
      return exams.length > 0 ? exams : idx((i) => i.kind === "revision");
    }
    case "qbank":
      return idx((i) => i.kind === "revision");
    case "weekly-revision":
      return idx((i) => i.kind === "weekly-revision");
    case "weekly-exam":
      return idx((i) => i.kind === "weekly-exam" || i.kind === "subject-final");
    case "exams":
      return [];
    case "revision":
      return idx((i) => i.kind === "revision" || i.kind === "subject-revision");
  }
}

const SESSION_TITLE: Record<SessionKind, string> = {
  vocab: "Vocabulary",
  drill: "বিরচন",
  math: "Math",
  video: "Lecture video",
  book: "Lecture book",
  qbank: "Question bank",
  "weekly-revision": "Solve the mock",
  "weekly-exam": "Weekly exam",
  reading: "Read again",
  "exam-slot": "Exam",
  exams: "Daily exam, any time",
  revision: "Revision",
};

export type PlannedSession = Session & {
  title: string;
  /** The day's items this session works on (indices). */
  items: number[];
  /** Starts the next morning (before 08:30), still part of this study day. */
  nextMorning: boolean;
};

/** The study day's sessions in order (08:30 first, the next morning last), with their items. */
export function daySessions(type: DayType, items: readonly Placed[]): PlannedSession[] {
  return [...TIMETABLE[type]]
    .sort((a, b) => dayOrder(a.startMin) - dayOrder(b.startMin))
    .map((x) => {
      const mine = sessionItems(x, type, items);
      return {
        ...x,
        title:
          x.kind === "exam-slot"
            ? mine.some((n) => items[n].kind === "mock")
              ? "Mock test"
              : mine.some((n) => items[n].kind === "subject-final")
                ? "Subject final"
                : "Revision"
            : x.kind === "book" && x.startMin < DAY_START_MIN
              ? "Rest of the lecture book"
              : SESSION_TITLE[x.kind],
        items: mine,
        nextMorning: x.startMin < DAY_START_MIN,
      };
    });
}

/** When each of the day's items is studied, e.g. "Video 4:30–5:45 pm · Book 6:50–9:50 pm". */
export function itemTimes(type: DayType, items: readonly Placed[]): string[] {
  const out = items.map(() => [] as string[]);
  const range = (x: Session) =>
    `${clock(x.startMin)}–${clock(x.endMin)}`
      .replace(/ am–(.*) am$/, "–$1 am")
      .replace(/ pm–(.*) pm$/, "–$1 pm");
  for (const x of daySessions(type, items)) {
    const when =
      x.kind === "video"
        ? `Video ${range(x)}`
        : x.kind === "book"
          ? `Book ${x.nextMorning ? "next morning " : ""}${range(x)}`
          : x.nextMorning
            ? `Next morning ${range(x)}`
            : range(x);
    for (const n of x.items) if (!out[n].includes(when)) out[n].push(when);
  }
  return out.map((xs) => xs.join(" · "));
}

export type TimetableRow = {
  /** e.g. "9:00–9:30 am", "next day 5:20–8:20 am". */
  time: string;
  label: string;
  /** e.g. "30 min", "1 h 15". */
  length: string;
  /** The lecture's own work (video, book, question bank) and the exams. */
  main: boolean;
};

const length = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ""}`;

const range = (from: number, to: number) =>
  `${clock(from)}–${clock(to)}`.replace(/ am–(.*) am$/, "–$1 am").replace(/ pm–(.*) pm$/, "–$1 pm");

/**
 * The routine for a kind of day, in the order the work is done: the day's
 * sessions from 8:30, the next morning's lecture book and question bank, then
 * the daily exam, which has no fixed time. The phone gets a push
 * SESSION_LEAD_MIN minutes before each.
 */
export function printedTimetable(
  kind: "office" | "thursday" | "off" | "friday",
  ramadan = false,
): TimetableRow[] {
  const type: DayType = ramadan ? `ramadan-${kind}` : kind;
  const next = kind === "friday" ? "Sat" : "next day";
  const two = kind === "thursday" || kind === "off";
  let solving = 0;
  const rows = [...TIMETABLE[type]]
    .filter((x) => x.kind !== "exams")
    .sort((a, b) => dayOrder(a.startMin) - dayOrder(b.startMin))
    .map((x): TimetableRow => {
      const morning = x.startMin < DAY_START_MIN;
      const nth = two && x.lecture !== undefined ? ["First l", "Second l"][x.lecture] : "L";
      const books = two ? "lecture books" : "lecture book";
      const label = (): string => {
        switch (x.kind) {
          case "video":
            return `${nth}ecture video`;
          case "book":
            if (morning) return `Rest of the ${books}`;
            return x.lecture === undefined ? books.replace(/^l/, "L") : `${nth}ecture book`;
          case "math":
            return "Math";
          case "exam-slot":
            return "Mock test, 150 questions";
          case "weekly-revision":
            solving += 1;
            return solving === 1 ? "Mark the mock" : "Solve every wrong and blank question";
          case "reading":
            return "One English literature lecture again";
          default:
            return SESSION_TITLE[x.kind];
        }
      };
      return {
        time: `${morning ? `${next} ` : ""}${range(x.startMin, x.endMin)}`,
        label: label(),
        length: length(x.endMin - x.startMin),
        main: ["video", "book", "qbank", "exam-slot"].includes(x.kind),
      };
    });
  rows.push({
    time: "any time",
    label: `Daily exam, ${EXAM_SPEC.DAILY.questions} questions: after the question bank, until you sleep the day after`,
    length: length(EXAM_SPEC.DAILY.minutes),
    main: true,
  });
  return rows;
}

export type StudyLoad = { sessions: number; minutes: number };

/**
 * How much study a day holds: its timetable sessions that have work, and
 * their length (the open daily exam counts its own length).
 */
export function studyLoad(
  type: DayType,
  items: readonly Placed[],
  opts: { dailyExam?: boolean } = {},
): StudyLoad {
  let sessions = 0;
  let minutes = 0;
  for (const x of daySessions(type, items)) {
    if (x.kind === "exams") {
      if (opts.dailyExam) {
        sessions += 1;
        minutes += EXAM_SPEC.DAILY.minutes;
      }
      continue;
    }
    if (x.items.length === 0) continue;
    sessions += 1;
    minutes += x.endMin - x.startMin + (x.endMin < x.startMin ? 24 * 60 : 0);
  }
  return { sessions, minutes };
}

/** "10 h", "9 h 45", "45 min". */
export function hoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/**
 * Where the study day stands at `minute`: the session going on (if any) and
 * the next one with work in it. Sessions without work and the open exam
 * window are skipped.
 */
export function nowAndNext(
  sessions: readonly PlannedSession[],
  minute: number,
): { now: PlannedSession | null; next: PlannedSession | null } {
  const at = dayOrder(minute);
  const work = sessions.filter((x) => x.kind !== "exams" && x.items.length > 0);
  const now = work.find((x) => dayOrder(x.startMin) <= at && at < dayOrder(x.endMin)) ?? null;
  const next = work.find((x) => dayOrder(x.startMin) > at) ?? null;
  return { now, next };
}
