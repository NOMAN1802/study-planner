/**
 * The study plan, computed — never stored. Remaining work is laid out from
 * today across the routine's study cycles, so missed days push projections
 * out instead of leaving a stale timetable.
 *
 * Days 1…learningDays: subjects one at a time (in order), new vocabulary words
 * in a 30-minute office session (no study cycles; see wordsFor), one lecture a
 * day, two on Thursdays and holidays (lecturesFor), with the rest of the study
 * session spent on the question bank of the day's lectures. Fridays also hold the weekly revision (4 h) + exam,
 * except on a holiday. Revision-only lectures (PlanTopic.revisionOnly) wait for
 * their subject's revision days.
 * A subject's final takes no day of its own: it replaces the weekly exam on
 * the first regular Friday after its last lecture (one final a Friday; the
 * next waits for the following Friday), and the next subject's
 * lectures go on meanwhile. Finals still waiting when the learning phase ends
 * are taken on the last of the subject's revision days.
 * With a lectureOrder the subjects move forward together instead, in that
 * order, and every final waits for its revision day (RevisionBlock.final).
 * The next revisionDays: whole days per subject following the revision plan
 * when one is given, otherwise (and after it) rotating revision with a mock
 * test every second day. Learning work that does not fit spills into the
 * revision phase (and beyond) and is reported as overflow.
 *
 * Side-track subjects (Math + Mental Ability) run alongside, outside the
 * subject order: SIDE_DAY_HOURS a day, every day (an hour at the office on
 * office days, the rest from the study routine, at the end of the day),
 * SIDE_HOLIDAY_HOURS on holidays, SIDE_LECTURE_HOURS a lecture, and
 * SIDE_FULL_DAY_HOURS a day (one lecture) once the other lectures are done.
 * Their final is taken on the last of their revision days.
 */
import { addDays, weekdayOf } from "@/lib/planner";
import { FRIDAY, SATURDAY, THURSDAY } from "@/lib/workstation/routine";

/**
 * Study cycles the daily vocabulary takes: none. It is a 30-minute session
 * done at the office (VOCAB_MINUTES), outside the study session.
 */
export const DAILY_CYCLES = 0;
/** Length of the daily vocabulary session, done at the office. */
export const VOCAB_MINUTES = 30;
/** Weekly revision on a Friday: the whole week's lectures. */
export const WEEKLY_REVISION_CYCLES = 4;
export const WEEKLY_EXAM_CYCLES = 1;
export const FINAL_REVISION_CYCLES = 2;
export const FINAL_EXAM_CYCLES = 1;
export const MOCK_CYCLES = 3;
/** Lectures Saturday–Thursday, however long each lecture is. */
export const DAILY_LECTURES = 1;
/** Lectures on a Friday: one, keeping 4 hours for the weekly revision and the exam. */
export const FRIDAY_LECTURES = 1;
/** Holidays (a Friday one too): two lectures and no weekly exam. */
export const HOLIDAY_LECTURES = 2;
/** Thursday, an office day: an extra lecture (user's choice, 23 Dec 2026). */
export const THURSDAY_LECTURES = 2;

/**
 * Planned lectures for a day. Extra ones done with spare time move the plan
 * forward; missed ones push it out until caught up with extra lectures.
 */
export function lecturesFor(weekday: number, holiday = false): number {
  if (holiday) return HOLIDAY_LECTURES;
  if (weekday === THURSDAY) return THURSDAY_LECTURES;
  return weekday === FRIDAY ? FRIDAY_LECTURES : DAILY_LECTURES;
}
/** New vocabulary words a day from FIVE_WORDS_FROM (user, 29 Dec 2026): all 420 by 16 Mar 2027. */
export const WORDS_PER_DAY = 5;
export const FIVE_WORDS_FROM = "2026-12-30";
/** New words a day before that. */
export const WORDS_PER_DAY_BEFORE = 4;
/** New words on Saturday before WORDS_EVERY_DAY_FROM, making up for Friday. */
export const SATURDAY_WORDS = 5;
/** Words each vocabulary lecture is the reference for. */
export const WORDS_PER_VOCAB_LECTURE = 48;

/** From this day, new words every day, Friday and Saturday included (user, 23 Dec 2026). */
export const WORDS_EVERY_DAY_FROM = "2026-12-24";

/**
 * New vocabulary words on a day: WORDS_PER_DAY from FIVE_WORDS_FROM; before
 * it 4, and before WORDS_EVERY_DAY_FROM none on Friday and more on Saturday.
 */
export function wordsFor(weekday: number, day?: string): number {
  if (!day || day >= FIVE_WORDS_FROM) return WORDS_PER_DAY;
  if (day >= WORDS_EVERY_DAY_FROM) return WORDS_PER_DAY_BEFORE;
  if (weekday === FRIDAY) return 0;
  if (weekday === SATURDAY) return SATURDAY_WORDS;
  return WORDS_PER_DAY_BEFORE;
}
/** Hours of study each side-track lecture takes (lecture + practice; 6 before 23 Dec 2026). */
export const SIDE_LECTURE_HOURS = 5;
/** Side-track hours a day while the other subjects still have lectures. */
export const SIDE_DAY_HOURS = 2;
/** Side-track hours on a holiday (double volume). */
export const SIDE_HOLIDAY_HOURS = 4;
/** Of those, hours studied at the office on office days (no study cycles). */
export const SIDE_OFFICE_HOURS = 1;
/** Side-track hours on a Thursday (office day with an extra lecture): none, the evening is for the two books. */
export const SIDE_THURSDAY_HOURS = 0;
/** Side-track hours on a Friday: Thursday's hour moves here (2 in the morning, 1 at night). */
export const SIDE_FRIDAY_HOURS = 3;
/** Side-track hours a day once the other subjects' lectures are done. */
export const SIDE_FULL_DAY_HOURS = SIDE_LECTURE_HOURS;
/** Revision days give each subject a block of this many cycles before rotating. */
export const REVISION_BLOCK = 4;
/** How far past the planned end overflowing work is still laid out. */
const MAX_OVERFLOW_DAYS = 180;

export type PlanTopic = {
  id: string;
  title: string;
  estCycles: number;
  done: boolean;
  /** Focus cycles already spent on this topic. */
  spentCycles: number;
  /** Studied on the subject's revision days, not in the lecture order. */
  revisionOnly?: boolean;
};

export type PlanSubject = {
  id: string;
  name: string;
  color: string;
  isDaily: boolean;
  /** Studied alongside the subject order, a few hours a day (see SIDE_DAY_HOURS). */
  sideTrack?: boolean;
  topics: PlanTopic[];
  finalDone: boolean;
};

/** Whole revision days for some subjects, or (label) for something else. */
export type PlanBlock = {
  subjectIds: readonly string[];
  days: number;
  /** The subjects' finals are due on the last day of this block (default: of their first block). */
  final?: boolean;
  /** Work of a block without subjects, taking `cycles` (default: the whole day). */
  label?: string;
  cycles?: number;
};

export type ScheduleInput = {
  startDay: string;
  learningDays: number;
  revisionDays: number;
  /** Study cycles per weekday, index 0 (Sun) … 6 (Sat). */
  capacityByWeekday: readonly number[];
  /** Extra off days (`YYYY-MM-DD`), studied like a Friday. */
  holidays?: readonly string[];
  /** Study cycles on a holiday falling on each weekday (defaults to capacityByWeekday). */
  holidayCapacityByWeekday?: readonly number[];
  /** Days with no study at all (`YYYY-MM-DD`): nothing is planned and the work moves on a day. */
  restDays?: readonly string[];
  /** In study order; the daily subject (vocabulary) may appear anywhere. */
  subjects: readonly PlanSubject[];
  today: string;
  /** Study cycles already completed today (any subject). */
  doneToday: number;
  /**
   * Lectures studied today (ticked done, or worked on with the old timer).
   * They use up today's lecture allowance, so ticking a lecture never makes
   * room for an extra one.
   */
  lecturesDoneToday?: number;
  /** A cycle on the daily subject was already completed today. */
  dailyDoneToday: boolean;
  /** Vocabulary words already learned (see wordsFor), today included. */
  vocabWordsDone: number;
  /**
   * Revision days by subject, in order (subject ids). When given, revision day N
   * goes wholly to its block's subjects (no mock test); days past the plan fall
   * back to rotating revision with mock tests.
   */
  revisionPlan?: readonly PlanBlock[];
  /**
   * Lecture titles in study order, across subjects: the subjects move forward
   * together, and finals wait for the revision days. A lecture not listed
   * comes first. Without it, subjects are studied one at a time.
   */
  lectureOrder?: readonly string[];
  /** Extra work of a Friday's weekly revision, by day. */
  fridayReview?: Readonly<Record<string, string>>;
  /** Fridays of the learning phase with a mock test instead of the weekly exam: its label, by day. */
  fridayMocks?: Readonly<Record<string, { label: string }>>;
  /** Days that already have a recorded weekly exam / mock test. */
  weeklyExamDays: readonly string[];
  mockDays: readonly string[];
  /**
   * Revision days (1-based) that hold a mock test, subject block or not. When
   * given, they replace the default (a mock every second day without a block).
   */
  mockRevisionDays?: readonly number[];
  /** Hours already studied on side-track lectures, by topic id. */
  sideHoursDone?: Readonly<Record<string, number>>;
  /** Vocabulary words in all (default: WORDS_PER_VOCAB_LECTURE per vocabulary lecture). */
  totalWords?: number;
};

export type ItemKind =
  | "topic"
  | "side"
  | "daily"
  | "weekly-revision"
  | "weekly-exam"
  | "subject-revision"
  | "subject-final"
  | "revision"
  | "mock";

export type PlanItem = {
  kind: ItemKind;
  cycles: number;
  label: string;
  subjectId?: string;
  topicId?: string;
  /** Side-track hour: which hour of the lecture (1-based), and whether it is at the office. */
  hour?: number;
  atOffice?: boolean;
};

export type Phase = "learning" | "revision" | "overflow";

export type PlanDay = {
  day: string;
  phase: Phase;
  /** Day number in the plan, 1-based. */
  index: number;
  capacity: number;
  items: PlanItem[];
};

export type SubjectProjection = {
  subjectId: string;
  status: "done" | "current" | "upcoming";
  doneTopics: number;
  totalTopics: number;
  remainingCycles: number;
  projectedStart: string | null;
  /** Day of the subject final (or last topic when the final is already done). */
  projectedEnd: string | null;
};

export type Schedule = {
  days: PlanDay[];
  subjects: SubjectProjection[];
  planEnd: string;
  learningEnd: string;
  /** Day the last learning-phase item lands on (null when nothing is left). */
  projectedLearningEnd: string | null;
  remainingLearningCycles: number;
  /** Days between the projected and planned learning end: positive = spare, negative = late. */
  bufferDays: number;
};

type Work = PlanItem & { learning: true };

/** Whether a topic waits for its subject's revision days (it has some). */
function inRevision(t: PlanTopic, subjectId: string, revisionSubjects: ReadonlySet<string>) {
  return Boolean(t.revisionOnly) && revisionSubjects.has(subjectId);
}

/** The ordered queue of learning work still to do. */
function learningQueue(
  subjects: readonly PlanSubject[],
  revisionSubjects: ReadonlySet<string>,
  lectureOrder?: readonly string[],
): Work[] {
  const queue: Work[] = [];
  const finals: Work[] = [];
  for (const s of subjects) {
    if (s.isDaily || s.sideTrack) continue;
    for (const t of s.topics) {
      if (t.done || inRevision(t, s.id, revisionSubjects)) continue;
      queue.push({
        learning: true,
        kind: "topic",
        cycles: Math.max(1, t.estCycles - t.spentCycles),
        label: t.title,
        subjectId: s.id,
        topicId: t.id,
      });
    }
    (lectureOrder ? finals : queue).push(...finalWork(s));
  }
  if (lectureOrder) {
    const place = new Map(lectureOrder.map((title, i) => [title, i]));
    queue.sort((a, b) => (place.get(a.label) ?? -1) - (place.get(b.label) ?? -1));
  }
  return [...queue, ...finals];
}

/** A subject's revision + final exam, unless the final is done. */
function finalWork(s: PlanSubject): Work[] {
  if (s.finalDone || s.topics.length === 0) return [];
  return [
    {
      learning: true,
      kind: "subject-revision",
      cycles: FINAL_REVISION_CYCLES,
      label: `${s.name} — revision`,
      subjectId: s.id,
    },
    {
      learning: true,
      kind: "subject-final",
      cycles: FINAL_EXAM_CYCLES,
      label: `${s.name} — final exam`,
      subjectId: s.id,
    },
  ];
}

type SideWork = { subjectId: string; topicId: string; title: string; hoursDone: number };

/** The side-track lectures still to study, in order, with the hours already spent. */
function sideQueue(subjects: readonly PlanSubject[], hoursDone: ScheduleInput["sideHoursDone"]) {
  const queue: SideWork[] = [];
  for (const s of subjects) {
    if (!s.sideTrack || s.isDaily) continue;
    for (const t of s.topics) {
      const spent = hoursDone?.[t.id] ?? 0;
      if (t.done || spent >= SIDE_LECTURE_HOURS) continue;
      queue.push({ subjectId: s.id, topicId: t.id, title: t.title, hoursDone: spent });
    }
  }
  return queue;
}

/**
 * The vocabulary lecture behind a word (1-based): each lecture covers
 * WORDS_PER_VOCAB_LECTURE words in order (the last one keeps any extra).
 */
function dailyTopicFor(subject: PlanSubject | undefined, word: number) {
  if (!subject || subject.topics.length === 0) return undefined;
  const i = Math.min(subject.topics.length - 1, Math.floor((word - 1) / WORDS_PER_VOCAB_LECTURE));
  return subject.topics[i];
}

const RANK: Record<ItemKind, number> = {
  daily: 0,
  side: 8,
  "subject-revision": 2,
  "subject-final": 3,
  "weekly-revision": 4,
  "weekly-exam": 5,
  mock: 6,
  topic: 7,
  revision: 9,
};
/** Where an item goes in the day (Array.prototype.sort is stable). */
function itemRank(item: PlanItem): number {
  return item.kind === "side" && item.atOffice ? 1 : RANK[item.kind];
}

/**
 * The revision-plan block covering revision day `n` (1-based), if any, with
 * the days of it left from day `n` on (n included).
 */
function revisionBlock(plan: ScheduleInput["revisionPlan"], n: number) {
  let end = 0;
  for (const block of plan ?? []) {
    end += block.days;
    if (n <= end)
      return block.subjectIds.length > 0 || block.label !== undefined
        ? { ...block, daysLeft: end - n + 1 }
        : undefined;
  }
  return undefined;
}

/**
 * Revision day (1-based) a subject's pending final is due: the last of its
 * block marked `final`, or of its first block when none is.
 */
function finalRevisionDay(plan: ScheduleInput["revisionPlan"], subjectId: string | undefined) {
  let end = 0;
  let first: number | undefined;
  for (const block of plan ?? []) {
    end += block.days;
    if (!subjectId || !block.subjectIds.includes(subjectId)) continue;
    if (block.final) return end;
    first ??= end;
  }
  return first ?? 1;
}

function phaseOf(index: number, learningDays: number, revisionDays: number): Phase {
  if (index <= learningDays) return "learning";
  if (index <= learningDays + revisionDays) return "revision";
  return "overflow";
}

export function buildSchedule(input: ScheduleInput): Schedule {
  const { startDay, learningDays, revisionDays, subjects, today } = input;
  const learningEnd = addDays(startDay, learningDays - 1);
  const planEnd = addDays(startDay, learningDays + revisionDays - 1);
  const from = today > startDay ? today : startDay;
  const weeklyDone = new Set(input.weeklyExamDays);
  const holidays = new Set(input.holidays ?? []);
  const restDays = new Set(input.restDays ?? []);
  const mockDone = new Set(input.mockDays);

  const daily = subjects.find((s) => s.isDaily);
  const study = subjects.filter((s) => !s.isDaily);
  const revisionSubjects = new Set((input.revisionPlan ?? []).flatMap((b) => b.subjectIds));
  const queue = learningQueue(subjects, revisionSubjects, input.lectureOrder);
  // Revision-only lectures still to do, by subject, for its revision days.
  const revisionLectures = new Map<string, Work[]>();
  for (const s of subjects) {
    for (const t of s.topics) {
      if (t.done || !inRevision(t, s.id, revisionSubjects)) continue;
      const list = revisionLectures.get(s.id) ?? [];
      list.push({
        learning: true,
        kind: "topic",
        cycles: Math.max(1, t.estCycles - t.spentCycles),
        label: t.title,
        subjectId: s.id,
        topicId: t.id,
      });
      revisionLectures.set(s.id, list);
    }
  }
  const side = sideQueue(subjects, input.sideHoursDone);
  // Finals (revision + exam) waiting for their day; side-track finals wait for
  // the subject's revision days.
  const pendingFinals: Work[] = subjects
    .filter((s) => s.sideTrack && !s.isDaily)
    .flatMap((s) => finalWork(s));
  const remainingLearningCycles =
    queue.reduce((n, w) => n + w.cycles, 0) + pendingFinals.reduce((n, w) => n + w.cycles, 0);
  /** Moves the finals at the head of the queue (their subject's lectures are done) aside. */
  const setFinalsAside = () => {
    while (queue.length > 0 && queue[0].kind !== "topic") pendingFinals.push(queue.shift()!);
  };

  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const days: PlanDay[] = [];
  let projectedLearningEnd: string | null = null;
  let revisionTurn = 0;
  let words = input.vocabWordsDone;
  const totalWords = input.totalWords ?? (daily?.topics.length ?? 0) * WORDS_PER_VOCAB_LECTURE;

  for (let day = from; ; day = addDays(day, 1)) {
    const index = Math.round((Date.parse(day) - Date.parse(startDay)) / 86_400_000) + 1;
    const phase = phaseOf(index, learningDays, revisionDays);
    if (
      phase === "overflow" &&
      ((queue.length === 0 && side.length === 0 && pendingFinals.length === 0) ||
        index > learningDays + revisionDays + MAX_OVERFLOW_DAYS)
    )
      break;

    // A rest day: no study, not even vocabulary or the weekly exam.
    if (restDays.has(day)) {
      days.push({ day, phase, index, capacity: 0, items: [] });
      continue;
    }

    const weekday = weekdayOf(day);
    const holiday = holidays.has(day);
    // A regular Friday (not a holiday): the weekly exam, or a subject final instead.
    const regularFriday = weekday === FRIDAY && !holiday;
    const fullCapacity =
      (holiday ? input.holidayCapacityByWeekday : input.capacityByWeekday)?.[weekday] ??
      input.capacityByWeekday[weekday] ??
      0;
    const isToday = day === today;
    let free = isToday ? Math.max(0, fullCapacity - input.doneToday) : fullCapacity;
    const items: PlanItem[] = [];
    const take = (item: PlanItem) => {
      const cycles = Math.min(item.cycles, free);
      if (cycles <= 0) return 0;
      items.push({ ...item, cycles });
      free -= cycles;
      return cycles;
    };

    // Daily subject (vocabulary) first, every day of the plan: new words
    // (wordsFor) in a 30-minute office session, so it takes no study cycles.
    // Fridays, and every day once all the words are learned, are for revising them.
    if (daily && !(isToday && input.dailyDoneToday)) {
      const count = Math.min(wordsFor(weekday, day), Math.max(0, totalWords - words));
      const first = words + 1;
      const topic = dailyTopicFor(daily, count > 0 ? first : Math.max(1, words));
      items.push({
        kind: "daily",
        cycles: DAILY_CYCLES,
        label:
          count > 0
            ? `Words ${first}–${first + count - 1} · ${topic ? topic.title : daily.name}`
            : `Vocabulary revision · ${topic ? topic.title : daily.name}`,
        subjectId: daily.id,
        topicId: topic?.id,
      });
      words += count;
    }

    // Side track (Math): an hour at the office on office days, the rest from
    // the routine; double on holidays; a whole lecture a day once the other
    // lectures are done.
    const sideItems: PlanItem[] = [];
    if (side.length > 0) {
      let hours =
        queue.length === 0
          ? SIDE_FULL_DAY_HOURS
          : holiday
            ? SIDE_HOLIDAY_HOURS
            : weekday === THURSDAY
              ? SIDE_THURSDAY_HOURS
              : weekday === FRIDAY
                ? SIDE_FRIDAY_HOURS
                : SIDE_DAY_HOURS;
      let office = weekday !== FRIDAY && !holiday ? SIDE_OFFICE_HOURS : 0;
      while (hours > 0 && side.length > 0) {
        const atOffice = office > 0;
        if (!atOffice && free <= 0) break;
        const head = side[0];
        head.hoursDone += 1;
        (atOffice ? items : sideItems).push({
          kind: "side",
          cycles: atOffice ? 0 : 1,
          label: `${head.title} · hour ${head.hoursDone} of ${SIDE_LECTURE_HOURS}`,
          subjectId: head.subjectId,
          topicId: head.topicId,
          hour: head.hoursDone,
          atOffice,
        });
        if (atOffice) office -= 1;
        else free -= 1;
        hours -= 1;
        if (head.hoursDone >= SIDE_LECTURE_HOURS) side.shift();
      }
    }

    // Finals due today: on a regular Friday of the learning phase, one subject
    // finished before today (the earliest; side tracks wait for revision); in
    // the revision phase, on the last of the subject's revision days; past the
    // plan, at once.
    setFinalsAside();
    const revisionDay = index - learningDays;
    const finalsToday: Work[] = [];
    let fridayFinal: string | undefined;
    for (let i = 0; i < pendingFinals.length;) {
      const w = pendingFinals[i];
      const isSide = subjects.some((s) => s.id === w.subjectId && s.sideTrack);
      const onFriday =
        phase === "learning" &&
        regularFriday &&
        !input.lectureOrder &&
        !isSide &&
        (fridayFinal === undefined || fridayFinal === w.subjectId);
      if (onFriday) fridayFinal = w.subjectId;
      const due =
        phase === "overflow" ||
        onFriday ||
        (phase === "revision" && revisionDay >= finalRevisionDay(input.revisionPlan, w.subjectId));
      if (due) finalsToday.push(...pendingFinals.splice(i, 1));
      else i += 1;
    }

    // Reservations, taken back after the lectures.
    const fridayReserve =
      phase === "learning" && regularFriday && finalsToday.length === 0 && !weeklyDone.has(day)
        ? WEEKLY_REVISION_CYCLES + WEEKLY_EXAM_CYCLES
        : 0;
    const finalsReserve = finalsToday.reduce((n, w) => n + w.cycles, 0);
    const block = phase === "revision" ? revisionBlock(input.revisionPlan, revisionDay) : undefined;
    // The plan's mock days, or else, without a subject block: a mock test
    // every second day and on the last day.
    const fridayMock =
      fridayReserve > 0 && !mockDone.has(day) ? input.fridayMocks?.[day] : undefined;
    const mockDay =
      phase === "revision" &&
      (input.mockRevisionDays
        ? input.mockRevisionDays.includes(revisionDay)
        : !block && (revisionDay % 2 === 0 || revisionDay === revisionDays));
    const mockReserve = mockDay && !mockDone.has(day) ? MOCK_CYCLES : 0;
    const reserve = Math.min(free, fridayReserve + finalsReserve + mockReserve);
    free -= reserve;

    // Lectures: always first in line, even after the learning phase (overflow).
    // The cap counts lectures, not cycles: a lecture with little left still counts as one.
    const lectureCap = lecturesFor(weekday, holiday);
    const doneLectures = isToday ? (input.lecturesDoneToday ?? 0) : 0;
    let lectureLeft = Math.max(0, lectureCap - doneLectures);
    let lecturedOn: string | undefined;
    const lectured: string[] = [];
    while (free > 0 && lectureLeft > 0 && queue.length > 0) {
      const head = queue[0];
      const used = take(head);
      lectureLeft -= 1;
      lecturedOn = head.subjectId;
      lectured.push(head.label);
      head.cycles -= used;
      if (head.cycles <= 0) queue.shift();
      projectedLearningEnd = day;
      // A subject's last lecture: its final waits for a later day.
      setFinalsAside();
    }

    free += reserve;
    for (const w of finalsToday) {
      if (take(w) > 0 && phase !== "revision") projectedLearningEnd = day;
    }
    if (fridayReserve > 0) {
      take({
        kind: "weekly-revision",
        // A mock test and going through it take two of the revision hours.
        cycles: fridayMock
          ? WEEKLY_REVISION_CYCLES + WEEKLY_EXAM_CYCLES - MOCK_CYCLES
          : WEEKLY_REVISION_CYCLES,
        label: `Weekly revision: this week's lectures${
          input.fridayReview?.[day] ? `, ${input.fridayReview[day]}, current affairs` : ""
        }`,
      });
      take(
        fridayMock
          ? { kind: "mock", cycles: MOCK_CYCLES, label: fridayMock.label }
          : { kind: "weekly-exam", cycles: WEEKLY_EXAM_CYCLES, label: "Weekly exam" },
      );
    }
    if (mockReserve > 0) {
      take({ kind: "mock", cycles: MOCK_CYCLES, label: "Full mock test (150 questions, 90 min)" });
    }

    // The rest of a lecture day's session: the question bank on the day's
    // lectures, the next morning (the workflow: video at the office → lecture
    // book in the evening → question bank next morning → daily exam).
    const reviseId = lecturedOn ?? queue[0]?.subjectId;
    if (phase !== "revision" && queue.length > 0 && reviseId && free > 0) {
      take({
        kind: "revision",
        cycles: free,
        label: `Question bank: ${
          lectured.length > 0
            ? lectured.join(" + ")
            : (subjectName.get(reviseId) ?? "covered lectures")
        }`,
        subjectId: reviseId,
      });
    }

    // Revision phase by subject: its revision-only lectures first, spread over
    // the block's days, then the day is split evenly between the block's subjects.
    if (block) {
      for (const id of block.subjectIds) {
        const list = revisionLectures.get(id) ?? [];
        let count = Math.ceil(list.length / block.daysLeft);
        while (count > 0 && list.length > 0 && free > 0) {
          const head = list[0];
          head.cycles -= take(head);
          if (head.cycles <= 0) {
            list.shift();
            count -= 1;
          }
        }
      }
    }
    if (block?.label !== undefined) {
      take({ kind: "revision", cycles: block.cycles ?? free, label: block.label });
      free = 0;
    } else if (block && free > 0) {
      const ids = block.subjectIds;
      const share = Math.floor(free / ids.length);
      const extra = free % ids.length;
      ids.forEach((id, i) =>
        take({
          kind: "revision",
          cycles: share + (i < extra ? 1 : 0),
          label: `Revise ${subjectName.get(id) ?? "subject"}`,
          subjectId: id,
        }),
      );
    }

    // Revision phase (or learning finished early): rotate through subjects in blocks.
    if ((phase === "revision" || queue.length === 0) && study.length > 0) {
      while (free > 0) {
        const s = study[revisionTurn % study.length];
        revisionTurn += 1;
        take({
          kind: "revision",
          cycles: REVISION_BLOCK,
          label: `Revise ${s.name}`,
          subjectId: s.id,
        });
      }
    }

    items.push(...sideItems);
    // The day's order: office first (vocabulary, Math video), exams, the
    // lectures (video, then the evening's lecture book), Math, and last the
    // next morning's question bank.
    items.sort((a, b) => itemRank(a) - itemRank(b));
    days.push({ day, phase, index, capacity: fullCapacity, items });
  }

  return {
    days,
    subjects: projectSubjects(subjects, days, input.lectureOrder !== undefined),
    planEnd,
    learningEnd,
    projectedLearningEnd,
    remainingLearningCycles,
    bufferDays: Math.round(
      (Date.parse(learningEnd) - Date.parse(projectedLearningEnd ?? addDays(from, -1))) /
        86_400_000,
    ),
  };
}

/** Together: every unfinished subject is current, not only the first one. */
function projectSubjects(
  subjects: readonly PlanSubject[],
  days: readonly PlanDay[],
  together: boolean,
) {
  const first = new Map<string, string>();
  const last = new Map<string, string>();
  const remaining = new Map<string, number>();
  for (const d of days) {
    for (const item of d.items) {
      if (!item.subjectId) continue;
      if (
        item.kind !== "topic" &&
        item.kind !== "side" &&
        item.kind !== "subject-revision" &&
        item.kind !== "subject-final"
      )
        continue;
      if (!first.has(item.subjectId)) first.set(item.subjectId, d.day);
      last.set(item.subjectId, d.day);
      remaining.set(item.subjectId, (remaining.get(item.subjectId) ?? 0) + item.cycles);
    }
  }
  let currentFound = false;
  return subjects
    .filter((s) => !s.isDaily)
    .map((s): SubjectProjection => {
      const doneTopics = s.topics.filter((t) => t.done).length;
      const finished = (s.finalDone || s.sideTrack) && doneTopics === s.topics.length;
      let status: SubjectProjection["status"] = "upcoming";
      if (finished) status = "done";
      // A side track runs alongside the subject order: always current until done.
      else if (s.sideTrack || together) status = "current";
      else if (!currentFound) {
        status = "current";
        currentFound = true;
      }
      return {
        subjectId: s.id,
        status,
        doneTopics,
        totalTopics: s.topics.length,
        remainingCycles: remaining.get(s.id) ?? 0,
        projectedStart: first.get(s.id) ?? null,
        projectedEnd: last.get(s.id) ?? null,
      };
    });
}

/** The study items of one day, expanded to one label per cycle (for the timeline). */
export function cycleLabels<T extends PlanItem>(items: readonly T[]): T[] {
  return items.flatMap((item) =>
    Array.from({ length: item.cycles }, () => ({ ...item, cycles: 1 })),
  );
}

export type SubjectRoutineDay = {
  day: string;
  index: number;
  phase: Phase;
  items: PlanItem[];
};

const SUBJECT_KINDS: ReadonlySet<ItemKind> = new Set([
  "topic",
  "side",
  "subject-revision",
  "subject-final",
  "revision",
]);

/** One subject's slice of the schedule: the days it is studied and what on each. */
export function subjectRoutine(days: readonly PlanDay[], subjectId: string): SubjectRoutineDay[] {
  const out: SubjectRoutineDay[] = [];
  for (const d of days) {
    const items = d.items.filter((i) => i.subjectId === subjectId && SUBJECT_KINDS.has(i.kind));
    if (items.length > 0) out.push({ day: d.day, index: d.index, phase: d.phase, items });
  }
  return out;
}

/** Day each lecture is planned to be finished on: the last plan day it appears on. */
export function topicFinishDays(days: readonly PlanDay[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const d of days) {
    for (const i of d.items) {
      if ((i.kind === "topic" || i.kind === "side") && i.topicId) out.set(i.topicId, d.day);
    }
  }
  return out;
}
