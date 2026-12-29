/**
 * A push 5 minutes before every study session of the day, following the
 * printed timetable for the kind of day (office day, Thursday (office day
 * with an extra lecture), off day, Friday (one lecture), revision day). Pure: the scheduler route gathers the day's
 * plan and calls these.
 *
 * Times are local wall-clock minutes. A study day runs 08:30 → 08:30, so the
 * 5:20 am question bank belongs to the day before (its lectures).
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

/** The kind of day behind a timetable, Ramadan or not. */
const baseOf = (type: DayType) => type.replace(/^ramadan-/, "") as BaseDayType;

type SessionKind =
  | "vocab"
  | "math"
  | "video"
  | "book"
  | "qbank"
  | "weekly-revision"
  | "weekly-exam"
  | "exams"
  | "revision";

export type Session = {
  /** Local start minute (0–1439). */
  startMin: number;
  endMin: number;
  kind: SessionKind;
  /** Which of the day's lectures (video, book): 0 = A, 1 = B. */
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

/** The daily exam (and any final or mock without a set time): any time 8:30 am – 11 pm. */
const EXAMS = s(t(8, 30), t(23), "exams");
const QBANK = s(t(5, 20), t(8, 20), "qbank");

export const TIMETABLE: Record<DayType, readonly Session[]> = {
  // Office time is for the lecture (the video, then the book PDF, both on the
  // website); Math is the first thing at home, 6:30–8:30 pm. Sleep 11:15 pm.
  office: [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    // At 1.25× speed.
    s(t(9, 30), t(10, 30), "video", { lecture: 0 }),
    s(t(16, 30), t(17, 45), "book", { lecture: 0 }),
    s(t(18, 30), t(20, 30), "math", { hours: 2 }),
    s(t(20, 45), t(23), "book", { lecture: 0 }),
    QBANK,
  ],
  // Office day with the extra lecture: both videos at the office, no Math (its
  // hour is on Friday); the two lecture books in the evening, their question
  // banks on Friday morning.
  thursday: [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(10, 30), "video", { lecture: 0 }),
    s(t(16, 30), t(17, 45), "video", { lecture: 1 }),
    s(t(18, 30), t(20, 40), "book", { lecture: 0 }),
    s(t(20, 50), t(23), "book", { lecture: 1 }),
    QBANK,
  ],
  off: [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(11, 30), "math", { hours: 2 }),
    s(t(11, 30), t(12, 45), "video", { lecture: 0 }),
    s(t(12, 45), t(13, 45), "math", { hours: 1 }),
    s(t(14, 30), t(17, 30), "book", { lecture: 0 }),
    s(t(17, 30), t(18, 45), "video", { lecture: 1 }),
    s(t(18, 50), t(21, 50), "book", { lecture: 1 }),
    s(t(21, 50), t(22, 50), "math", { hours: 1 }),
    QBANK,
  ],
  // Three Math hours (Thursday's moved here), 4 h of weekly revision.
  friday: [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(11, 30), "math", { hours: 2 }),
    s(t(11, 30), t(12, 45), "video", { lecture: 0 }),
    s(t(14), t(16), "weekly-revision"),
    s(t(16), t(18), "weekly-revision"),
    s(t(18), t(18, 30), "weekly-exam"),
    s(t(19), t(22), "book", { lecture: 0 }),
    s(t(22), t(23), "math", { hours: 1 }),
    QBANK,
  ],
  revision: [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(10, 30), "revision"),
    s(t(16, 30), t(17, 45), "revision"),
    s(t(18, 30), t(23), "revision"),
    s(t(5, 20), t(8, 20), "revision"),
  ],
  "revision-off": [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(13), "revision"),
    s(t(14), t(18), "revision"),
    s(t(18, 50), t(22, 50), "revision"),
    s(t(5, 20), t(8, 20), "revision"),
  ],

  // Ramadan: sehri ends before 5:20 am, iftar is about 5:50–6:05 pm, so
  // nothing is set from 5:45 to 7:00 pm. Sleep 11:00 pm, up 4:30 am.
  "ramadan-office": [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(10, 30), "video", { lecture: 0 }),
    s(t(16, 30), t(17, 45), "book", { lecture: 0 }),
    s(t(19), t(21), "math", { hours: 2 }),
    s(t(21, 15), t(22, 45), "book", { lecture: 0 }),
    QBANK,
  ],
  "ramadan-thursday": [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(10, 30), "video", { lecture: 0 }),
    s(t(16, 30), t(17, 45), "video", { lecture: 1 }),
    s(t(19), t(20, 50), "book", { lecture: 0 }),
    s(t(21), t(22, 50), "book", { lecture: 1 }),
    QBANK,
  ],
  "ramadan-off": [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(11, 30), "math", { hours: 2 }),
    s(t(11, 30), t(12, 45), "video", { lecture: 0 }),
    s(t(12, 45), t(13, 45), "math", { hours: 1 }),
    s(t(14), t(16, 30), "book", { lecture: 0 }),
    s(t(16, 30), t(17, 30), "math", { hours: 1 }),
    s(t(19), t(20, 15), "video", { lecture: 1 }),
    s(t(20, 20), t(22, 20), "book", { lecture: 1 }),
    QBANK,
  ],
  // The weekly exam is over before iftar: 3 h of weekly revision.
  "ramadan-friday": [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(11, 30), "math", { hours: 2 }),
    s(t(11, 30), t(12, 45), "video", { lecture: 0 }),
    s(t(14), t(15, 30), "weekly-revision"),
    s(t(15, 30), t(17), "weekly-revision"),
    s(t(17), t(17, 30), "weekly-exam"),
    s(t(19), t(21, 30), "book", { lecture: 0 }),
    s(t(21, 45), t(22, 45), "math", { hours: 1 }),
    QBANK,
  ],
  "ramadan-revision": [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(10, 30), "revision"),
    s(t(16, 30), t(17, 45), "revision"),
    s(t(19), t(22, 45), "revision"),
    s(t(5, 20), t(8, 20), "revision"),
  ],
  "ramadan-revision-off": [
    EXAMS,
    s(t(9), t(9, 30), "vocab"),
    s(t(9, 30), t(13), "revision"),
    s(t(14), t(17, 30), "revision"),
    s(t(19), t(22, 45), "revision"),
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
  return `session-${x.startMin}`;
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
      const lecture = of("topic")[x.lecture ?? 0];
      return lecture && !lecture.done
        ? make(x.kind === "video" ? "Lecture video" : "Lecture book", [lecture.label])
        : null;
    }
    case "qbank":
      return make(
        "Question bank",
        open(of("revision")).map((i) => i.label.replace(/^Question bank: /, "")),
      );
    case "weekly-revision":
      return make(
        "Weekly revision",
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
    case "exams": {
      // Fridays have a weekly-exam session of their own; on other days finals
      // and the mock test are taken any time from 8:30.
      const timed = TIMETABLE[ctx.type].some((y) => y.kind === "weekly-exam");
      const lines = [
        ...ctx.dailyExamsDue.map((l) => `Daily exam: ${l} (${exam("DAILY")})`),
        ...(timed
          ? []
          : open(of("subject-final")).map((i) => `${i.label} (${exam("SUBJECT_FINAL")})`)),
        ...open(of("mock")).map((i) => i.label),
      ];
      return make("Exams open", lines);
    }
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
 * the weekly revision, the Friday exam or final, finals and the mock test on
 * days without a set exam time, the revision of the day's subjects.
 */
export function sessionItems(x: Session, type: DayType, items: readonly Placed[]): number[] {
  const idx = (pred: (i: Placed) => boolean) => items.flatMap((i, n) => (pred(i) ? [n] : []));
  const timedExam = TIMETABLE[type].some((y) => y.kind === "weekly-exam");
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
      return idx((i) => i.kind === "topic").slice(x.lecture ?? 0, (x.lecture ?? 0) + 1);
    case "qbank":
      return idx((i) => i.kind === "revision");
    case "weekly-revision":
      return idx((i) => i.kind === "weekly-revision");
    case "weekly-exam":
      return idx((i) => i.kind === "weekly-exam" || i.kind === "subject-final");
    case "exams":
      return idx((i) => i.kind === "mock" || (!timedExam && i.kind === "subject-final"));
    case "revision":
      return idx((i) => i.kind === "revision" || i.kind === "subject-revision");
  }
}

const SESSION_TITLE: Record<SessionKind, string> = {
  vocab: "Vocabulary",
  math: "Math",
  video: "Lecture video",
  book: "Lecture book",
  qbank: "Question bank",
  "weekly-revision": "Weekly revision",
  "weekly-exam": "Weekly exam",
  exams: "Exams, any time until 11 pm",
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
  const base = baseOf(type);
  return [...TIMETABLE[type]]
    .sort((a, b) => dayOrder(a.startMin) - dayOrder(b.startMin))
    .map((x) => {
      const mine = sessionItems(x, type, items);
      return {
        ...x,
        title:
          x.kind === "math"
            ? "Math practice"
            : x.kind === "video" && (base === "office" || base === "thursday")
              ? "Lecture video (1.25× speed)"
              : x.kind === "book" && x.startMin < t(18)
                ? "Lecture book PDF"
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
          ? `Book ${range(x)}`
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
 * The printed routine for a kind of day, in the order the work is done: the
 * day's sessions from 9:00, the next morning's question bank, then the daily
 * exam on the lecture (any time 8:30 am–11 pm the next day). The phone gets a
 * push SESSION_LEAD_MIN minutes before each.
 */
export function printedTimetable(
  kind: "office" | "thursday" | "off" | "friday",
  ramadan = false,
): TimetableRow[] {
  const type: DayType = ramadan ? `ramadan-${kind}` : kind;
  const next = kind === "friday" ? "Sat" : "next day";
  const sessions = [...TIMETABLE[type]]
    .filter((x) => x.kind !== "exams")
    .sort((a, b) => dayOrder(a.startMin) - dayOrder(b.startMin));
  const revisionHours =
    TIMETABLE[type]
      .filter((y) => y.kind === "weekly-revision")
      .reduce((sum, y) => sum + y.endMin - y.startMin, 0) / 60;
  let math = 0;
  let revision = 0;
  const workDay = kind === "office" || kind === "thursday";
  const rows = sessions.map((x): TimetableRow => {
    const ab = kind === "off" || kind === "thursday" ? ` ${"AB"[x.lecture ?? 0]}` : "";
    let label: string;
    switch (x.kind) {
      case "vocab":
        label = workDay
          ? "Vocabulary at the office"
          : kind === "friday"
            ? "Vocabulary, and the week's words"
            : "Vocabulary";
        break;
      case "math":
        math += 1;
        label = workDay
          ? "Math practice"
          : math === 1
            ? (x.hours ?? 1) > 1
              ? "Math videos"
              : "Math video"
            : "Math practice";
        break;
      case "video":
        label = workDay
          ? `Lecture${ab} video on the website, at the office, 1.25× speed`
          : `Lecture${ab} video`;
        break;
      case "book":
        label =
          workDay && x.startMin < t(18)
            ? "Lecture book PDF on the website, at the office: first reading"
            : kind === "office"
              ? "Lecture book: finish it, one-page summary sheet"
              : `Lecture${ab} book`;
        break;
      case "qbank":
        label = workDay
          ? kind === "thursday"
            ? "Question bank, A and B"
            : "Question bank on the lecture"
          : kind === "off"
            ? "Question bank, A and B"
            : "Question bank";
        break;
      case "weekly-revision":
        revision += 1;
        label =
          revision === TIMETABLE[type].filter((y) => y.kind === "weekly-revision").length
            ? `Weekly revision (${revisionHours} h in all)`
            : "Weekly revision";
        break;
      case "weekly-exam":
        label = "Weekly exam (a subject final takes 1 h)";
        break;
      default:
        label = "Revision";
    }
    const morning = x.startMin < DAY_START_MIN;
    return {
      time: `${morning ? `${next} ` : ""}${range(x.startMin, x.endMin)}`,
      label,
      length: length(x.endMin - x.startMin),
      main: ["video", "book", "qbank", "weekly-exam"].includes(x.kind),
    };
  });
  if (workDay) {
    rows.push({
      time: `next day ${range(EXAMS.startMin, EXAMS.endMin)}`,
      label: `Daily exam, ${EXAM_SPEC.DAILY.questions} questions`,
      length: length(EXAM_SPEC.DAILY.minutes),
      main: true,
    });
  }
  return rows;
}

/** A full mock test, taken in the exam window (as long as the real MCQ). */
export const MOCK_MINUTES = EXAM_SPEC.MOCK.minutes;

export type StudyLoad = { sessions: number; minutes: number };

/**
 * How much study a day holds: its timetable sessions that have work, and
 * their length (the exam window counts only the exams in it: the daily exam,
 * finals and the mock test).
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
      const finals = x.items.filter((n) => items[n].kind === "subject-final").length;
      const mocks = x.items.filter((n) => items[n].kind === "mock").length;
      const exams =
        (opts.dailyExam ? EXAM_SPEC.DAILY.minutes : 0) +
        finals * EXAM_SPEC.SUBJECT_FINAL.minutes +
        mocks * MOCK_MINUTES;
      if (exams > 0) {
        sessions += 1;
        minutes += exams;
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
