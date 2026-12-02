import { describe, expect, it } from "vitest";
import { BCS_SYLLABUS } from "@/lib/workstation/bcs-syllabus";
import {
  WEEKDAY_LECTURES,
  WEEKEND_LECTURES,
  buildSchedule,
  cycleLabels,
  subjectRoutine,
  topicFinishDays,
  type PlanSubject,
  type ScheduleInput,
} from "@/lib/workstation/schedule";

/** Fixed so these tests do not follow routine changes: 8 a day, 16 on Friday. */
const CAPACITY = [8, 8, 8, 8, 8, 16, 8];

function subject(id: string, topics: number, extra: Partial<PlanSubject> = {}): PlanSubject {
  return {
    id,
    name: id.toUpperCase(),
    color: "#000",
    isDaily: false,
    finalDone: false,
    topics: Array.from({ length: topics }, (_, i) => ({
      id: `${id}-${i + 1}`,
      title: `${id} ${i + 1}`,
      estCycles: 2,
      done: false,
      spentCycles: 0,
    })),
    ...extra,
  };
}

// 2026-11-21 is a Saturday.
function input(over: Partial<ScheduleInput> = {}): ScheduleInput {
  return {
    startDay: "2026-11-21",
    learningDays: 80,
    revisionDays: 20,
    capacityByWeekday: CAPACITY,
    subjects: [subject("vocab", 3, { isDaily: true }), subject("eng", 4), subject("ban", 2)],
    today: "2026-11-21",
    doneToday: 0,
    dailyDoneToday: false,
    vocabDaysDone: 0,
    weeklyExamDays: [],
    mockDays: [],
    ...over,
  };
}

/** The live plan's holidays: 16 Dec, 24 Dec, 6 Jan, 8 Feb, 21 Feb, Eid 7–14 Mar, 26 Mar. */
const HOLIDAYS = [
  "2026-12-16",
  "2026-12-24",
  "2027-01-06",
  "2027-02-08",
  "2027-02-21",
  ...["07", "08", "09", "10", "11", "12", "13", "14"].map((d) => `2027-03-${d}`),
  "2027-03-26",
];

const kinds = (s: ReturnType<typeof buildSchedule>, day: string) =>
  s.days.find((d) => d.day === day)?.items.map((i) => `${i.kind}:${i.cycles}`) ?? [];

describe("buildSchedule", () => {
  it("starts each day with one vocabulary cycle, then subjects in order", () => {
    const s = buildSchedule(input());
    const first = s.days[0];
    expect(first.capacity).toBe(8);
    expect(first.items[0]).toMatchObject({ kind: "daily", cycles: 1, topicId: "vocab-1" });
    // 2 lectures (4 cycles), then the rest of the session revises ENG.
    expect(kinds(s, "2026-11-21")).toEqual(["daily:1", "topic:2", "topic:2", "revision:3"]);
    expect(first.items.slice(1, 3).map((i) => i.topicId)).toEqual(["eng-1", "eng-2"]);
    expect(first.items[3]).toMatchObject({
      kind: "revision",
      label: "Revise ENG",
      subjectId: "eng",
    });
    expect(first.items.reduce((n, i) => n + i.cycles, 0)).toBe(8);
  });

  it("gives a subject's revision and final exam a day of their own, with no lectures", () => {
    const s = buildSchedule(input());
    // Sunday and Monday: one lecture each (ENG's last two), then revision.
    expect(kinds(s, "2026-11-22")).toEqual(["daily:1", "topic:2", "revision:5"]);
    expect(kinds(s, "2026-11-23")).toEqual(["daily:1", "topic:2", "revision:5"]);
    // Tuesday: ENG final day; no vocabulary either, the rest of the day is free.
    expect(kinds(s, "2026-11-24")).toEqual(["subject-revision:2", "subject-final:1"]);
    // Wednesday: the next subject starts.
    expect(s.days[4].items[1]).toMatchObject({ kind: "topic", topicId: "ban-1" });
    const eng = s.subjects.find((p) => p.subjectId === "eng");
    expect(eng).toMatchObject({ status: "current", projectedEnd: "2026-11-24", totalTopics: 4 });
    expect(s.subjects.find((p) => p.subjectId === "ban")?.status).toBe("upcoming");
  });

  it("reserves weekly revision and exam on Fridays", () => {
    const big = input({ subjects: [subject("eng", 60)] });
    const s = buildSchedule(big);
    // 2026-11-27 is the first Friday: 16 cycles = 2 lectures + weekly revision 3 + exam 1 + 8 revision.
    expect(kinds(s, "2026-11-27")).toEqual([
      "topic:2",
      "topic:2",
      "weekly-revision:3",
      "weekly-exam:1",
      "revision:8",
    ]);
  });

  it("skips the weekly exam once it is recorded for that Friday", () => {
    const s = buildSchedule(
      input({ subjects: [subject("eng", 60)], weeklyExamDays: ["2026-11-27"] }),
    );
    expect(kinds(s, "2026-11-27").some((k) => k.startsWith("weekly"))).toBe(false);
  });

  it("counts lectures ticked done today against today's lectures", () => {
    // Lecture 1 was ticked today without the timer: only one more lecture today.
    const base = input({ subjects: [subject("eng", 10)] });
    base.subjects[0].topics[0].done = true;
    const s = buildSchedule({ ...base, lecturesDoneToday: 1 });
    expect(s.days[0].items.filter((i) => i.kind === "topic").map((i) => i.topicId)).toEqual([
      "eng-2",
    ]);
    // Tomorrow (Sunday) has its usual one.
    expect(s.days[1].items.filter((i) => i.kind === "topic")).toHaveLength(WEEKDAY_LECTURES);
    // Timed cycles on the same lecture do not count it twice.
    const timed = buildSchedule({ ...base, doneToday: 2, lecturesDoneToday: 1 });
    expect(timed.days[0].items.filter((i) => i.kind === "topic")).toHaveLength(1);
  });

  it("removes cycles already done today and topics already done", () => {
    const base = input({ subjects: [subject("vocab", 1, { isDaily: true }), subject("eng", 10)] });
    base.subjects[1].topics[0].done = true;
    base.subjects[1].topics[1].spentCycles = 1;
    const s = buildSchedule({ ...base, doneToday: 3, dailyDoneToday: true, lecturesDoneToday: 1 });
    // 3 done today (1 vocabulary + lecture 1): one more lecture (eng-2, 1 cycle left), 5 of 8 cycles left.
    expect(s.days[0].items.map((i) => `${i.topicId ?? i.kind}:${i.cycles}`)).toEqual([
      "eng-2:1",
      "revision:4",
    ]);
  });

  it("switches to rotating revision with a mock test every second day after the learning phase", () => {
    // Day 1: ENG lecture + BAN lecture (the spare slot); day 2 ENG final; day 3 BAN final;
    // day 4 is a spare learning day; then 4 revision days.
    const s = buildSchedule(
      input({ learningDays: 4, revisionDays: 4, subjects: [subject("eng", 1), subject("ban", 1)] }),
    );
    expect(s.days.map((d) => d.phase)).toEqual([
      ...Array(4).fill("learning"),
      ...Array(4).fill("revision"),
    ]);
    expect(s.learningEnd).toBe("2026-11-24");
    expect(s.planEnd).toBe("2026-11-28");
    expect(s.projectedLearningEnd).toBe("2026-11-23");
    expect(s.bufferDays).toBe(1);
    expect(kinds(s, "2026-11-21").filter((k) => k.startsWith("topic"))).toHaveLength(2);
    expect(s.days[1].items.filter((i) => i.kind === "subject-final")).toHaveLength(1);
    expect(s.days[2].items.filter((i) => i.kind === "subject-final")).toHaveLength(1);
    const day5 = s.days[4].items.map((i) => i.kind);
    const day6 = s.days[5].items.map((i) => i.kind);
    expect(day5).not.toContain("mock");
    expect(day6).toContain("mock");
    expect(s.days[4].items[0].kind).toBe("revision");
    expect(new Set(s.days.slice(4).flatMap((d) => d.items.map((i) => i.label)))).toEqual(
      new Set(["Revise ENG", "Revise BAN", "Mock test (full syllabus)"]),
    );
  });

  it("reports overflow when the learning work does not fit, and keeps laying it out", () => {
    const s = buildSchedule(
      input({ learningDays: 1, revisionDays: 1, subjects: [subject("eng", 10)] }),
    );
    // 23 cycles of work (20 lecture + 2 revision + 1 final) at 11 lectures a week:
    // Sat 21 – Fri 27 lectures, Saturday 28 the final, 7 days past the 1-day phase.
    expect(s.remainingLearningCycles).toBe(23);
    expect(s.projectedLearningEnd).toBe("2026-11-28");
    expect(s.bufferDays).toBe(-7);
    expect(s.projectedLearningEnd! > s.learningEnd).toBe(true);
    expect(s.days.at(-1)?.phase).toBe("overflow");
  });

  it("falling behind a day pushes projections out", () => {
    // 19 topics at 11 a week: 21 Nov – 3 Dec cover 19, Friday 4 Dec the final.
    const onTime = buildSchedule(input({ subjects: [subject("eng", 19)] }));
    const late = buildSchedule(input({ subjects: [subject("eng", 19)], today: "2026-11-22" }));
    expect(onTime.projectedLearningEnd).toBe("2026-12-04");
    expect(late.projectedLearningEnd).toBe("2026-12-05");
    expect(late.bufferDays).toBe(onTime.bufferDays - 1); // the missed Saturday
  });

  it("starts the layout on the start day when today is earlier", () => {
    const s = buildSchedule(input({ today: "2026-11-17" }));
    expect(s.days[0]).toMatchObject({ day: "2026-11-21", index: 1 });
  });

  it("marks a subject done once all topics and its final are done", () => {
    const eng = subject("eng", 1, { finalDone: true });
    eng.topics[0].done = true;
    const s = buildSchedule(input({ subjects: [eng, subject("ban", 1)] }));
    expect(s.subjects.map((p) => p.status)).toEqual(["done", "current"]);
  });

  it("learns 10 new words Saturday–Thursday and revises the week's words on Friday", () => {
    const s = buildSchedule(
      input({ subjects: [subject("vocab", 3, { isDaily: true }), subject("eng", 60)] }),
    );
    const daily = (day: string) =>
      s.days.find((d) => d.day === day)?.items.find((i) => i.kind === "daily");
    // Sat 21 … Thu 26 = six word days, Fri 27 = revision, Sat 28 continues the count.
    expect(daily("2026-11-21")).toMatchObject({ cycles: 1, topicId: "vocab-1" });
    expect(daily("2026-11-21")?.label).toContain("Words 1–10");
    expect(daily("2026-11-26")?.label).toContain("Words 51–60");
    expect(daily("2026-11-27")?.cycles).toBe(1);
    expect(daily("2026-11-27")?.topicId).toBeUndefined();
    expect(daily("2026-11-27")?.label).toBe("Vocabulary revision: this week's 60 words");
    expect(daily("2026-11-28")?.label).toContain("Words 61–70");
  });

  it("moves to the next vocabulary lecture every 10 word days", () => {
    const s = buildSchedule(
      input({ subjects: [subject("vocab", 9, { isDaily: true }), subject("eng", 60)] }),
    );
    const topics = s.days
      .flatMap((d) => d.items)
      .filter((i) => i.kind === "daily" && i.topicId)
      .map((i) => i.topicId);
    // Word days 1–10 → lecture 1, 11–20 → lecture 2, …; Fridays (revision) have none.
    expect(topics.slice(0, 10)).toEqual(Array(10).fill("vocab-1"));
    expect(topics[10]).toBe("vocab-2");
    expect(topics[20]).toBe("vocab-3");
    expect(topics[80]).toBe("vocab-9");
    // Already 12 word days done: today's words come from lecture 2.
    const later = buildSchedule(
      input({
        subjects: [subject("vocab", 9, { isDaily: true }), subject("eng", 60)],
        vocabDaysDone: 12,
      }),
    );
    expect(later.days[0].items[0]).toMatchObject({ kind: "daily", topicId: "vocab-2" });
    // Past the last lecture's word days, the last lecture keeps any extra days.
    const past = buildSchedule(
      input({
        subjects: [subject("vocab", 9, { isDaily: true }), subject("eng", 60)],
        vocabDaysDone: 120,
      }),
    );
    expect(past.days[0].items[0]).toMatchObject({ kind: "daily", topicId: "vocab-9" });
  });

  it("has no vocabulary on a subject's final day", () => {
    const s = buildSchedule(
      input({ subjects: [subject("vocab", 9, { isDaily: true }), subject("eng", 2)] }),
    );
    // Sat 21: ENG's 2 lectures; Sun 22: ENG final, with no words that day.
    expect(kinds(s, "2026-11-22")).toEqual(["subject-revision:2", "subject-final:1"]);
    expect(s.days[2].items.find((i) => i.kind === "daily")?.label).toContain("Words 11–20");
  });

  it("continues the word count from vocabulary days already done", () => {
    const s = buildSchedule(input({ vocabDaysDone: 4 }));
    expect(s.days[0].items[0].label).toContain("Words 41–50");
  });

  it("lays out the real BCS syllabus (164 videos) at 11 lectures a week", () => {
    const subjects: PlanSubject[] = BCS_SYLLABUS.map((sub, i) => ({
      id: `s${i}`,
      name: sub.name,
      color: sub.color,
      isDaily: Boolean(sub.isDaily),
      finalDone: false,
      topics: sub.topics.map((t, j) => ({
        id: `s${i}-${j}`,
        title: t.title,
        estCycles: 2,
        done: false,
        spentCycles: 0,
      })),
    }));
    const lectures = subjects.filter((x) => !x.isDaily).reduce((n, x) => n + x.topics.length, 0);
    // One lecture per video; with no holidays, 164 lectures + 9 final days take 114 days.
    expect(lectures).toBe(164);
    const short = buildSchedule(input({ subjects }));
    expect(short.bufferDays).toBe(80 - 114);
    const s = buildSchedule(input({ subjects, learningDays: 114, revisionDays: 14 }));
    expect(s.bufferDays).toBe(0);
    const scheduled = s.days.flatMap((d) => d.items).filter((i) => i.kind === "topic");
    expect(new Set(scheduled.map((i) => i.topicId)).size).toBe(164);
    expect(s.days.filter((d) => d.phase !== "overflow")).toHaveLength(128);
  });

  it("runs the BCS plan from 1 Dec with 4 lectures done: 109 learning + 11 revision days, exam-ready 30 Mar", () => {
    const subjects: PlanSubject[] = BCS_SYLLABUS.map((sub, i) => ({
      id: `s${i}`,
      name: sub.name,
      color: sub.color,
      isDaily: Boolean(sub.isDaily),
      finalDone: false,
      topics: sub.topics.map((t, j) => ({
        id: `s${i}-${j}`,
        title: t.title,
        estCycles: 2,
        done: i === 0 && j < 4, // Lit 01–04
        spentCycles: 0,
      })),
    }));
    const s = buildSchedule(
      input({
        subjects,
        startDay: "2026-12-01",
        today: "2026-12-01",
        learningDays: 109,
        revisionDays: 11,
        holidays: HOLIDAYS,
      }),
    );
    const finals = s.days
      .filter((d) => d.items.some((i) => i.kind === "subject-final"))
      .map((d) => d.day);
    expect(finals).toEqual([
      "2026-12-18",
      "2027-01-08",
      "2027-01-31",
      "2027-02-11",
      "2027-02-23",
      "2027-03-04",
      "2027-03-09",
      "2027-03-14",
      "2027-03-18",
    ]);
    // Learning days have 1 lecture, 2 on Wednesday–Saturday and holidays, 3 on
    // Eid's first day, except the lecture-free final days and the last lecture day.
    const lastLectureDay = "2027-03-17";
    for (const d of s.days.filter((x) => x.phase === "learning" && x.day < lastLectureDay)) {
      const lectures = d.items.filter((i) => i.kind === "topic").length;
      const weekday = new Date(`${d.day}T00:00:00Z`).getUTCDay();
      const big = weekday >= 3 || HOLIDAYS.includes(d.day);
      const planned = d.day === "2027-03-07" ? 3 : big ? 2 : 1;
      expect(lectures, d.day).toBe(finals.includes(d.day) ? 0 : planned);
    }
    // One day to spare before the 11 revision days (20–30 Mar).
    expect(s.projectedLearningEnd).toBe("2027-03-18");
    expect(s.learningEnd).toBe("2027-03-19");
    expect(s.planEnd).toBe("2027-03-30");
    expect(s.bufferDays).toBe(1);
  });
});

describe("cycleLabels", () => {
  it("expands items into one entry per cycle", () => {
    expect(
      cycleLabels([
        { kind: "daily", cycles: 1, label: "v" },
        { kind: "topic", cycles: 2, label: "t" },
      ]).map((i) => i.label),
    ).toEqual(["v", "t", "t"]);
  });
});

describe("daily lecture limit", () => {
  const busy = () => input({ subjects: [subject("eng", 60)], learningDays: 30 });
  const lectureCycles = (s: ReturnType<typeof buildSchedule>, day: string) =>
    s.days
      .find((d) => d.day === day)!
      .items.filter((i) => i.kind === "topic")
      .reduce((n, i) => n + i.cycles, 0);

  const lectures = (s: ReturnType<typeof buildSchedule>, day: string) =>
    s.days.find((d) => d.day === day)!.items.filter((i) => i.kind === "topic").length;

  it("plans 11 lectures a week: 1 Sunday–Tuesday, 2 on Wednesday–Saturday", () => {
    const s = buildSchedule(busy());
    expect(lectures(s, "2026-11-21")).toBe(WEEKEND_LECTURES); // Saturday
    expect(lectures(s, "2026-11-22")).toBe(WEEKDAY_LECTURES); // Sunday
    expect(lectures(s, "2026-11-24")).toBe(WEEKDAY_LECTURES); // Tuesday
    expect(lectures(s, "2026-11-25")).toBe(WEEKEND_LECTURES); // Wednesday
    expect(lectures(s, "2026-11-26")).toBe(WEEKEND_LECTURES); // Thursday
    expect(lectures(s, "2026-11-27")).toBe(WEEKEND_LECTURES); // Friday
    expect(lectureCycles(s, "2026-11-21")).toBe(4);
    const week = ["21", "22", "23", "24", "25", "26", "27"].map((d) => `2026-11-${d}`);
    expect(week.reduce((n, d) => n + lectures(s, d), 0)).toBe(11);
    const friHoliday = buildSchedule({ ...busy(), holidays: ["2026-11-27"] });
    expect(lectures(friHoliday, "2026-11-27")).toBe(WEEKEND_LECTURES); // a Friday holiday
  });

  it("starts the next subject in a spare slot, but keeps its final on a day of its own", () => {
    // From Friday 27: ENG has 3 lectures: Fri 2, Sat 1 + BAN's first; Sun ENG final;
    // Mon and Tue BAN's last 2, one a day.
    const s = buildSchedule(
      input({
        startDay: "2026-11-27",
        today: "2026-11-27",
        subjects: [subject("eng", 3), subject("ban", 3)],
      }),
    );
    const topics = (day: string) =>
      s.days
        .find((d) => d.day === day)!
        .items.filter((i) => i.kind === "topic")
        .map((i) => i.topicId);
    expect(topics("2026-11-28")).toEqual(["eng-3", "ban-1"]);
    expect(kinds(s, "2026-11-29")).toEqual(["subject-revision:2", "subject-final:1"]);
    expect(topics("2026-11-30")).toEqual(["ban-2"]);
    expect(topics("2026-12-01")).toEqual(["ban-3"]);
  });

  it("counts lectures, not cycles: short lectures do not let a third one in on an office day", () => {
    // Lit 01 has 2 cycles left, Lit 02 and Lit 03 only 1 each (studied earlier).
    const base = busy();
    base.subjects[0].topics[1].spentCycles = 1;
    base.subjects[0].topics[2].spentCycles = 1;
    const s = buildSchedule(base);
    expect(
      s.days[0].items.filter((i) => i.kind === "topic").map((i) => `${i.topicId}:${i.cycles}`),
    ).toEqual(["eng-1:2", "eng-2:1"]);
    expect(kinds(s, "2026-11-21")).toEqual(["topic:2", "topic:1", "revision:5"]);
  });

  it("fills the rest of a lecture day's session with revision of the current subject", () => {
    const s = buildSchedule(busy());
    for (const d of s.days.filter((x) => x.phase === "learning").slice(0, 7)) {
      expect(d.items.reduce((n, i) => n + i.cycles, 0)).toBe(d.capacity);
      expect(d.items.filter((i) => i.kind === "revision").every((i) => i.subjectId === "eng")).toBe(
        true,
      );
    }
  });

  it("keeps the subject final day free of lectures and revision blocks", () => {
    const s = buildSchedule(input({ subjects: [subject("eng", 2), subject("ban", 4)] }));
    const final = s.days.find((d) => d.items.some((i) => i.kind === "subject-final"))!;
    expect(final.items.map((i) => i.kind)).toEqual(["subject-revision", "subject-final"]);
    expect(final.items.reduce((n, i) => n + i.cycles, 0)).toBeLessThan(final.capacity);
  });
});

describe("holidays", () => {
  it("studies a weekday holiday like a Friday: 2 lectures, but no weekly exam", () => {
    const s = buildSchedule(
      input({
        subjects: [subject("eng", 60)],
        learningDays: 30,
        holidays: ["2026-11-25"], // a Wednesday
        holidayCapacityByWeekday: [14, 14, 14, 14, 14, 14, 14],
      }),
    );
    const day = s.days.find((d) => d.day === "2026-11-25")!;
    expect(day.capacity).toBe(14);
    expect(day.items.filter((i) => i.kind === "topic")).toHaveLength(WEEKEND_LECTURES);
    expect(day.items.some((i) => i.kind.startsWith("weekly"))).toBe(false);
    expect(day.items.reduce((n, i) => n + i.cycles, 0)).toBe(14);
  });

  it("keeps a holiday that is a subject's final day free of lectures", () => {
    const s = buildSchedule(
      input({ subjects: [subject("eng", 2), subject("ban", 4)], holidays: ["2026-11-22"] }),
    );
    // ENG's 2 lectures fill Saturday; the Sunday holiday is ENG's final day.
    expect(kinds(s, "2026-11-22")).toEqual(["subject-revision:2", "subject-final:1"]);
  });
});

describe("revision plan", () => {
  it("gives whole revision days to subjects in order, then falls back to rotation", () => {
    // Learning: ENG lecture, ENG final, BAN lecture, BAN final (21–24 Nov).
    const s = buildSchedule(
      input({
        learningDays: 4,
        revisionDays: 4,
        subjects: [subject("eng", 1), subject("ban", 1)],
        revisionPlan: [
          { subjectIds: ["eng"], days: 2 },
          { subjectIds: ["eng", "ban"], days: 1 },
        ],
      }),
    );
    const revise = (day: string) =>
      s.days
        .find((d) => d.day === day)!
        .items.map((i) => `${i.kind}:${i.subjectId ?? "-"}:${i.cycles}`);
    expect(revise("2026-11-25")).toEqual(["revision:eng:8"]);
    expect(revise("2026-11-26")).toEqual(["revision:eng:8"]);
    // A Friday shared by two subjects: 16 cycles split evenly, no weekly exam, no mock.
    expect(revise("2026-11-27")).toEqual(["revision:eng:8", "revision:ban:8"]);
    // Past the plan: the old rotation with a mock test every second revision day.
    expect(kinds(s, "2026-11-28")).toContain("mock:3");
  });
});

describe("subjectRoutine", () => {
  it("lists only the days a subject is studied, with its lectures, revision and final", () => {
    const s = buildSchedule(input());
    const eng = subjectRoutine(s.days, "eng");
    // Day 1 (Sat): eng-1, eng-2 then revision; days 2–3: eng-3, eng-4 one a day; day 4: the final.
    expect(eng[0]).toMatchObject({ day: "2026-11-21", index: 1, phase: "learning" });
    expect(eng[0].items.filter((i) => i.kind === "topic").map((i) => i.topicId)).toEqual([
      "eng-1",
      "eng-2",
    ]);
    expect(eng[1].items.map((i) => i.kind)).toEqual(["topic", "revision"]);
    expect(eng[2].items.map((i) => i.kind)).toEqual(["topic", "revision"]);
    expect(eng[3].items.map((i) => i.kind)).toEqual(["subject-revision", "subject-final"]);
    expect(eng.flatMap((d) => d.items).some((i) => i.kind === "daily")).toBe(false);
    expect(eng.flatMap((d) => d.items).every((i) => i.subjectId === "eng")).toBe(true);
  });

  it("includes the subject's revision-phase blocks", () => {
    const s = buildSchedule(input());
    const eng = subjectRoutine(s.days, "eng");
    expect(eng.some((d) => d.items.some((i) => i.kind === "revision"))).toBe(true);
  });

  it("is empty for an unknown subject", () => {
    expect(subjectRoutine(buildSchedule(input()).days, "nope")).toEqual([]);
  });
});

describe("topicFinishDays", () => {
  it("maps each lecture to the last day it is planned on", () => {
    const days = [
      {
        day: "2026-11-23",
        phase: "learning",
        index: 1,
        capacity: 8,
        items: [
          { kind: "topic", cycles: 2, label: "A", subjectId: "s", topicId: "a" },
          { kind: "topic", cycles: 1, label: "B", subjectId: "s", topicId: "b" },
        ],
      },
      {
        day: "2026-11-24",
        phase: "learning",
        index: 2,
        capacity: 8,
        items: [
          { kind: "topic", cycles: 1, label: "B", subjectId: "s", topicId: "b" },
          { kind: "daily", cycles: 1, label: "V", subjectId: "d" },
        ],
      },
    ] as const;
    const m = topicFinishDays(days as never);
    expect(m.get("a")).toBe("2026-11-23");
    expect(m.get("b")).toBe("2026-11-24");
    expect(m.size).toBe(2);
  });
});
