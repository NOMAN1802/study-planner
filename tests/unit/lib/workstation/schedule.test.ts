import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/planner";
import {
  BANK_PER_LECTURE,
  DRILLS,
  FIRST_MORNING,
  FULL_SYLLABUS_MOCKS_FROM,
  LECTURE_COUNTS,
  LECTURE_ORDER,
  MATH_ORDER,
  P2A_WORDS,
  P2A_WORDS_PER_DAY,
  PLAN_FROM,
  PLAN_MOCKS,
  WORD_GROUPS_AGAIN,
  bankCap,
  MOCK_SUBJECTS,
  SET_ASIDE_SUBJECTS,
  inExam,
} from "@/lib/workstation/bcs-52-plan";
import {
  BCS_SYLLABUS,
  DEFAULT_LEARNING_DAYS,
  MOCK_REVISION_DAYS,
  REVISION_PLAN,
  REVISION_PLAN_DAYS,
  SIDE_TRACK_SUBJECTS,
} from "@/lib/workstation/bcs-syllabus";
import {
  DAILY_LECTURES,
  FRIDAY_LECTURES,
  HOLIDAY_LECTURES,
  buildSchedule,
  cycleLabels,
  subjectRoutine,
  topicFinishDays,
  type DatedPlan,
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
    vocabWordsDone: 0,
    weeklyExamDays: [],
    mockDays: [],
    ...over,
  };
}

const kinds = (s: ReturnType<typeof buildSchedule>, day: string) =>
  s.days.find((d) => d.day === day)?.items.map((i) => `${i.kind}:${i.cycles}`) ?? [];
const topicsOn = (s: ReturnType<typeof buildSchedule>, day: string) =>
  s.days
    .find((d) => d.day === day)!
    .items.filter((i) => i.kind === "topic")
    .map((i) => i.topicId);
const finalsOn = (s: ReturnType<typeof buildSchedule>, day: string) =>
  s.days
    .find((d) => d.day === day)!
    .items.filter((i) => i.kind === "subject-final")
    .map((i) => i.subjectId);

describe("buildSchedule", () => {
  it("starts each day with the vocabulary (an office session, no study cycles), then subjects in order", () => {
    const s = buildSchedule(input());
    const first = s.days[0];
    expect(first.capacity).toBe(8);
    expect(first.items[0]).toMatchObject({ kind: "daily", cycles: 0, topicId: "vocab-1" });
    // The lecture (video, then the evening's book); the next morning's question bank ends the day.
    expect(kinds(s, "2026-11-21")).toEqual(["daily:0", "topic:2", "revision:6"]);
    expect(first.items[1].topicId).toBe("eng-1");
    expect(first.items[2]).toMatchObject({
      kind: "revision",
      label: "Question bank: eng 1", // today's lecture
      subjectId: "eng",
    });
    expect(first.items.reduce((n, i) => n + i.cycles, 0)).toBe(8);
  });

  it("takes a subject's final on the next Friday, in place of the weekly exam, while lectures go on", () => {
    const s = buildSchedule(input({ subjects: [subject("eng", 3), subject("ban", 20)] }));
    // Sat–Mon: ENG 1–3; Tuesday the next subject starts at once.
    expect(topicsOn(s, "2026-11-23")).toEqual(["eng-3"]);
    expect(topicsOn(s, "2026-11-24")).toEqual(["ban-1"]);
    expect(s.days.slice(0, 6).some((d) => d.items.some((i) => i.kind === "subject-final"))).toBe(
      false,
    );
    // Friday 27 (a one-lecture Friday): BAN's lecture, then ENG's revision + final
    // instead of the weekly exam.
    expect(kinds(s, "2026-11-27")).toEqual([
      "subject-revision:2",
      "subject-final:1",
      "topic:2",
      "revision:11",
    ]);
    expect(finalsOn(s, "2026-11-27")).toEqual(["eng"]);
    const eng = s.subjects.find((p) => p.subjectId === "eng");
    expect(eng).toMatchObject({ status: "current", projectedEnd: "2026-11-27", totalTopics: 3 });
    expect(s.subjects.find((p) => p.subjectId === "ban")?.status).toBe("upcoming");
  });

  it("holds 1 lecture, 4 hours of weekly revision and the weekly exam every Friday", () => {
    const s = buildSchedule(input({ subjects: [subject("eng", 60)] }));
    // 16 cycles = 1 lecture + weekly revision 4 + exam 1 + 9 question bank, every Friday.
    for (const friday of ["2026-11-27", "2026-12-04", "2026-12-11"]) {
      expect(kinds(s, friday), friday).toEqual([
        "weekly-revision:4",
        "weekly-exam:1",
        "topic:2",
        "revision:9",
      ]);
    }
    expect(FRIDAY_LECTURES).toBe(1);
    // Friday's question bank covers the day's lecture (eng 7).
    const qbank = s.days
      .find((d) => d.day === "2026-11-27")!
      .items.find((i) => i.kind === "revision");
    expect(qbank?.label).toBe("Question bank: eng 7");
  });

  it("skips the weekly exam once it is recorded for that Friday", () => {
    const s = buildSchedule(
      input({ subjects: [subject("eng", 60)], weeklyExamDays: ["2026-11-27"] }),
    );
    expect(kinds(s, "2026-11-27").some((k) => k.startsWith("weekly"))).toBe(false);
  });

  it("counts lectures ticked done today against today's lectures", () => {
    // Lecture 1 was ticked today: Saturday's one lecture is done.
    const base = input({ subjects: [subject("eng", 10)] });
    base.subjects[0].topics[0].done = true;
    const s = buildSchedule({ ...base, lecturesDoneToday: 1 });
    expect(topicsOn(s, "2026-11-21")).toEqual([]);
    // Tomorrow (Sunday) has its usual one.
    expect(topicsOn(s, "2026-11-22")).toEqual(["eng-2"]);
    expect(DAILY_LECTURES).toBe(1);
    // Timed cycles on the same lecture do not count it twice.
    const timed = buildSchedule({ ...base, doneToday: 2, lecturesDoneToday: 1 });
    expect(topicsOn(timed, "2026-11-21")).toEqual([]);
  });

  it("removes cycles already done today and topics already done", () => {
    const base = input({ subjects: [subject("vocab", 1, { isDaily: true }), subject("eng", 10)] });
    base.subjects[1].topics[0].done = true;
    base.subjects[1].topics[1].spentCycles = 1;
    const s = buildSchedule({ ...base, doneToday: 3, dailyDoneToday: true });
    // 3 cycles done today: today's lecture (eng-2, 1 cycle left), 5 of 8 cycles left.
    expect(s.days[0].items.map((i) => `${i.topicId ?? i.kind}:${i.cycles}`)).toEqual([
      "eng-2:1",
      "revision:4",
    ]);
  });

  it("switches to rotating revision with a mock test every second day after the learning phase", () => {
    // Sat ENG, Sun BAN; their finals wait for a Friday, which is past the learning
    // phase: without a revision plan they are taken on the first revision day.
    const s = buildSchedule(
      input({ learningDays: 4, revisionDays: 4, subjects: [subject("eng", 1), subject("ban", 1)] }),
    );
    expect(s.days.map((d) => d.phase)).toEqual([
      ...Array(4).fill("learning"),
      ...Array(4).fill("revision"),
    ]);
    expect(s.learningEnd).toBe("2026-11-24");
    expect(s.planEnd).toBe("2026-11-28");
    expect(s.projectedLearningEnd).toBe("2026-11-22");
    expect(s.bufferDays).toBe(2);
    expect(finalsOn(s, "2026-11-25")).toEqual(["eng", "ban"]);
    const day5 = s.days[4].items.map((i) => i.kind);
    const day6 = s.days[5].items.map((i) => i.kind);
    expect(day5).not.toContain("mock");
    expect(day6).toContain("mock");
    expect(new Set(s.days.slice(5).flatMap((d) => d.items.map((i) => i.label)))).toEqual(
      new Set(["Revise ENG", "Revise BAN", "Full mock test (150 questions, 90 min)"]),
    );
  });

  it("reports overflow when the learning work does not fit, and keeps laying it out", () => {
    const s = buildSchedule(
      input({ learningDays: 1, revisionDays: 1, subjects: [subject("eng", 10)] }),
    );
    // 23 cycles of work (20 lecture + 2 revision + 1 final): 1 lecture a day (the
    // first Friday too): Sat 21 – Mon 30 the lectures; past the plan
    // the final comes next day.
    expect(s.remainingLearningCycles).toBe(23);
    expect(topicFinishDays(s.days).get("eng-10")).toBe("2026-11-30");
    expect(finalsOn(s, "2026-12-01")).toEqual(["eng"]);
    expect(s.projectedLearningEnd).toBe("2026-12-01");
    expect(s.bufferDays).toBe(-10);
    expect(s.days.at(-1)?.phase).toBe("overflow");
  });

  it("falling behind a day pushes projections out", () => {
    const onTime = buildSchedule(input({ subjects: [subject("eng", 19)] }));
    const late = buildSchedule(input({ subjects: [subject("eng", 19)], today: "2026-11-22" }));
    expect(topicFinishDays(onTime.days).get("eng-19")).toBe("2026-12-09");
    expect(topicFinishDays(late.days).get("eng-19")).toBe("2026-12-10");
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

  it("learns 4 new words a day, 5 on Saturday and none on Friday, outside the study cycles", () => {
    const s = buildSchedule(
      input({ subjects: [subject("vocab", 3, { isDaily: true }), subject("eng", 60)] }),
    );
    const daily = (day: string) =>
      s.days.find((d) => d.day === day)?.items.find((i) => i.kind === "daily");
    expect(daily("2026-11-21")).toMatchObject({ cycles: 0, topicId: "vocab-1" });
    expect(daily("2026-11-21")?.label).toContain("Words 1–5"); // Saturday
    expect(daily("2026-11-26")?.label).toContain("Words 22–25"); // Thursday
    expect(daily("2026-11-27")).toMatchObject({ cycles: 0, topicId: "vocab-1" }); // Friday
    expect(daily("2026-11-27")?.label).toContain("Vocabulary revision");
    expect(daily("2026-11-28")?.label).toContain("Words 26–30");
  });

  it("moves to the next vocabulary lecture every 48 words", () => {
    const s = buildSchedule(
      input({ subjects: [subject("vocab", 9, { isDaily: true }), subject("eng", 60)] }),
    );
    const topics = s.days
      .flatMap((d) => d.items)
      .filter((i) => i.kind === "daily" && i.topicId)
      .map((i) => i.topicId);
    // A day's words belong to the lecture of its first word: Thu 3 Dec learns
    // words 47–50 (lecture 1); Friday 4 Dec revises up to word 50 (lecture 2).
    expect(topics.slice(0, 13)).toEqual(Array(13).fill("vocab-1"));
    expect(topics[13]).toBe("vocab-2");
    // Already 48 words done: today's words come from lecture 2.
    const later = buildSchedule(
      input({
        subjects: [subject("vocab", 9, { isDaily: true }), subject("eng", 60)],
        vocabWordsDone: 48,
      }),
    );
    expect(later.days[0].items[0]).toMatchObject({ kind: "daily", topicId: "vocab-2" });
    // All 432 words learned: the days revise the last lecture's words.
    const past = buildSchedule(
      input({
        subjects: [subject("vocab", 9, { isDaily: true }), subject("eng", 60)],
        vocabWordsDone: 432,
      }),
    );
    expect(past.days[0].items[0]).toMatchObject({ kind: "daily", topicId: "vocab-9" });
    expect(past.days[0].items[0].label).toContain("Vocabulary revision");
  });

  it("keeps the office vocabulary on a subject's final day", () => {
    const s = buildSchedule(
      input({ subjects: [subject("vocab", 9, { isDaily: true }), subject("eng", 2)] }),
    );
    // Sat 21 and Sun 22: ENG's 2 lectures; Friday 27: ENG final, and vocabulary revision.
    const friday = s.days.find((d) => d.day === "2026-11-27")!;
    expect(friday.items.map((i) => i.kind)).toContain("subject-final");
    expect(friday.items.find((i) => i.kind === "daily")?.label).toContain("Vocabulary revision");
  });

  it("continues the word count from vocabulary days already done", () => {
    const s = buildSchedule(input({ vocabWordsDone: 16 }));
    expect(s.days[0].items[0].label).toContain("Words 17–21");
  });

  it("lays out every lecture of the real BCS syllabus (154 lectures, 164 videos)", () => {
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
    expect(lectures).toBe(154);
    const s = buildSchedule(input({ subjects, learningDays: 200 }));
    const scheduled = s.days.flatMap((d) => d.items).filter((i) => i.kind === "topic");
    expect(new Set(scheduled.map((i) => i.topicId)).size).toBe(154);
    // Every subject's final, none on a day of its own.
    const finals = s.days.filter((d) => d.items.some((i) => i.kind === "subject-final"));
    expect(finals.flatMap((d) => d.items).filter((i) => i.kind === "subject-final")).toHaveLength(
      9,
    );
  });

  describe("the 52nd BCS (Special) plan, from 1 Jan 2027", () => {
    const subjects: PlanSubject[] = BCS_SYLLABUS.filter((s) => !SET_ASIDE_SUBJECTS.has(s.name)).map(
      (sub, i) => ({
        id: `s${i}`,
        name: sub.name,
        color: sub.color,
        isDaily: Boolean(sub.isDaily),
        sideTrack: SIDE_TRACK_SUBJECTS.has(sub.name),
        finalDone: false,
        topics: sub.topics
          .filter((t) => inExam({ subject: sub.name, lecture: t.title }))
          .map((t, j) => ({
            id: `s${i}-${j}`,
            title: t.title,
            estCycles: 3,
            done: false,
            spentCycles: 0,
            questions: 150,
          })),
      }),
    );
    const id = (name: string) => subjects.find((x) => x.name === name)!.id;
    const nameOf = (subjectId?: string) => subjects.find((x) => x.id === subjectId)!.name;
    const topicId = (title: string) =>
      subjects.flatMap((x) => x.topics).find((t) => t.title === title)!.id;
    const dated = (over: Partial<DatedPlan> = {}): DatedPlan => ({
      from: PLAN_FROM,
      lectureCounts: LECTURE_COUNTS,
      sideHours: 2,
      sidePractice: "Math practice",
      drills: Object.fromEntries(Object.entries(DRILLS).map(([d, x]) => [d, x.target])),
      words: { perDay: P2A_WORDS_PER_DAY, again: WORD_GROUPS_AGAIN },
      bank: { perLecture: BANK_PER_LECTURE, cap: bankCap, opening: FIRST_MORNING, studied: [] },
      solveMock: "Solve the mock",
      ...over,
    });
    const plan = (over: Partial<ScheduleInput> = {}) =>
      buildSchedule(
        input({
          dated: dated(),
          subjects,
          startDay: PLAN_FROM,
          today: PLAN_FROM,
          learningDays: DEFAULT_LEARNING_DAYS,
          revisionDays: REVISION_PLAN_DAYS,
          mockRevisionDays: MOCK_REVISION_DAYS,
          lectureOrder: [...LECTURE_ORDER, ...MATH_ORDER],
          fridayMocks: PLAN_MOCKS,
          totalWords: P2A_WORDS,
          capacityByWeekday: [7, 7, 7, 7, 7, 13, 7],
          holidayCapacityByWeekday: [13, 13, 13, 13, 13, 13, 13],
          holidays: [
            "2027-01-01",
            "2027-01-24",
            "2027-02-21",
            ...Array.from({ length: 8 }, (_, i) => addDays("2027-03-06", i)),
          ],
          revisionPlan: REVISION_PLAN.map(({ subjects: names, ...b }) => ({
            ...b,
            subjectIds: names.map(id),
          })),
          ...over,
        }),
      );
    const s = plan();
    const on = (kind: string, x = s) =>
      x.days.flatMap((d) =>
        d.items.filter((i) => i.kind === kind).map((i) => ({ ...i, day: d.day })),
      );

    it("asks for the five subjects of the exam only", () => {
      expect(subjects.filter((x) => !x.isDaily).map((x) => [x.name, x.topics.length])).toEqual([
        ["English Literature + Grammar", 29],
        ["Bangla Literature + Grammar", 26],
        ["Math + Mental Ability", 25],
        ["International Affairs", 15],
        ["Bangladesh Affairs", 17],
      ]);
      expect([...MOCK_SUBJECTS].sort()).toEqual(
        subjects
          .filter((x) => !x.isDaily)
          .map((x) => x.name)
          .sort(),
      );
    });

    it("plans every lecture once, in order, from the very first ones", () => {
      const left = subjects.filter((x) => !x.isDaily).flatMap((x) => x.topics.map((t) => t.title));
      expect([...LECTURE_ORDER, ...MATH_ORDER].sort()).toEqual([...left].sort());
      expect(LECTURE_ORDER).toHaveLength(87);
      expect(on("topic").map((i) => i.label)).toEqual(LECTURE_ORDER);
    });

    it("follows the P2A lecture numbers within each subject", () => {
      const number = (title: string) =>
        Number(title.replace(/[০-৯]/g, (c) => String("০১২৩৪৫৬৭৮৯".indexOf(c))).match(/\d+/)![0]);
      const groups = new Map<string, number[]>();
      for (const t of [...LECTURE_ORDER, ...MATH_ORDER]) {
        const subject = subjects.find((x) => x.topics.some((y) => y.title === t))!;
        const key = `${subject.name} ${t.match(/^(ব্যাকরণ|সাহিত্য|Lit|Grammar)/)?.[0] ?? ""}`;
        groups.set(key, [...(groups.get(key) ?? []), number(t)]);
      }
      expect(groups.size).toBe(7);
      for (const [key, numbers] of groups)
        expect(numbers, key).toEqual([...numbers].sort((a, b) => a - b));
      // Bangla grammar comes before the literature.
      const bangla = LECTURE_ORDER.filter((t) => /^(ব্যাকরণ|সাহিত্য)/.test(t));
      expect(bangla.findIndex((t) => t.startsWith("সাহিত্য"))).toBe(13);
    });

    it("takes at least 8 lectures a week, one on an office day", () => {
      const titles = (day: string) =>
        on("topic")
          .filter((i) => i.day === day)
          .map((i) => i.label);
      for (let from = "2027-01-02"; from < "2027-03-06"; from = addDays(from, 7)) {
        const week = Array.from({ length: 7 }, (_, i) => addDays(from, i));
        const names = week.flatMap((d) => titles(d));
        expect(names.length, from).toBeGreaterThanOrEqual(8);
        for (const d of week.slice(0, 6))
          expect(titles(d), d).toHaveLength(["2027-01-24", "2027-02-21"].includes(d) ? 2 : 1);
        expect(titles(week[6]).length).toBeLessThanOrEqual(3);
        // English grammar twice, and one of English literature on Friday.
        expect(
          names.filter((t) => t.startsWith("Grammar")),
          from,
        ).toHaveLength(2);
        expect(titles(week[6]).filter((t) => t.startsWith("Lit"))).toHaveLength(1);
      }
      expect(titles("2027-01-01")).toEqual(LECTURE_ORDER.slice(0, 2));
    });

    it("keeps lectures of two videos off the one-hour office days", () => {
      const two = new Set(
        BCS_SYLLABUS.flatMap((x) => x.topics)
          .filter((t) => t.parts.length > 1)
          .map((t) => t.title),
      );
      const free = ["2027-01-01", "2027-01-24", "2027-02-21"];
      const days = on("topic").filter((i) => two.has(i.label));
      expect(days).toHaveLength(6);
      for (const { day } of days)
        expect(free.includes(day) || new Date(`${day}T00:00:00Z`).getUTCDay() === 5, day).toBe(
          true,
        );
    });

    it("ends the lectures on 7 Mar and Math, 2 hours every night, on 4 Mar", () => {
      expect(s.projectedLearningEnd).toBe("2027-03-07");
      expect(s.bufferDays).toBe(0);
      expect(s.planEnd).toBe("2027-03-18");
      const math = on("side").filter((i) => i.topicId);
      expect(math).toHaveLength(MATH_ORDER.length * 5);
      expect(math.at(-1)?.day).toBe("2027-03-04");
      for (const d of s.days.filter((x) => x.day <= "2027-03-03"))
        expect(
          d.items.filter((i) => i.kind === "side"),
          d.day,
        ).toHaveLength(2);
    });

    it("starts বিরচন at অ and runs the 57 targets in order, then এক কথায় প্রকাশ", () => {
      const drills = on("drill");
      expect(drills[0]).toMatchObject({ day: PLAN_FROM });
      expect(drills[0].label).toContain("প্রায় সমোচ্চারিত: অ, আ, ই");
      const lists = drills.slice(0, 57).map((i) => i.label.split(": ")[1]);
      expect([...new Set(lists)]).toEqual([
        ...["প্রায় সমোচ্চারিত", "সমার্থক", "পারিভাষিক", "বিপরীত", "বাগধারা"],
      ]);
      const first = (label: string) => label.split(": ")[2];
      for (const list of new Set(lists)) {
        const mine = drills.slice(0, 57).filter((i) => i.label.includes(`: ${list}: `));
        expect(first(mine[0].label), list).toMatch(/^অ, আ/);
        expect(first(mine.at(-1)!.label), list).toMatch(/^শ, ষ, স, হ/);
      }
      expect(drills[56].day).toBe("2027-02-26");
      expect(drills[57].label).toContain("এক কথায় প্রকাশ: 1–61");
      // Every day up to 14 Mar has one.
      expect(drills.map((i) => i.day)).toEqual(
        Array.from({ length: drills.length }, (_, i) => addDays(PLAN_FROM, i)),
      );
    });

    it("gives every day 7 words, all 442 by 5 Mar", () => {
      const words = on("daily").filter((i) => i.words);
      expect(words[0].label).toBe("Words 1–7 · P2A vocabulary");
      expect(words.at(-1)).toMatchObject({ day: "2027-03-05", words: 1 });
      expect(words.reduce((n, i) => n + (i.words ?? 0), 0)).toBe(P2A_WORDS);
      expect(on("daily").find((i) => i.day === "2027-03-06")?.label).toContain("groups 1–3");
    });

    it("has a mock every Friday from 8 Jan, then four full ones", () => {
      expect(on("mock").map((i) => i.day)).toEqual(Object.keys(PLAN_MOCKS));
      expect(on("mock").filter((i) => i.day >= FULL_SYLLABUS_MOCKS_FROM)).toHaveLength(4);
      expect(on("mock")).toHaveLength(13);
      expect(on("weekly-exam")).toHaveLength(0);
      expect(kinds(s, "2027-01-08").slice(0, 9)).toEqual([
        "drill:0",
        "daily:0",
        "mock:3",
        "weekly-revision:2",
        "topic:3",
        "topic:3",
        "topic:3",
        "side:1",
        "side:1",
      ]);
    });

    it("solves a lecture's question bank from the next morning, within the morning's limit", () => {
      const size = (i: { range?: { from: number; to: number } }) =>
        i.range ? i.range.to - i.range.from + 1 : 150;
      for (const d of s.days.filter((x) => x.day < "2027-03-07")) {
        const total = d.items.filter((i) => i.kind === "revision").reduce((n, i) => n + size(i), 0);
        const morning = addDays(d.day, 1);
        const friday = new Date(`${morning}T00:00:00Z`).getUTCDay() === 5;
        expect(total, d.day).toBeLessThan(bankCap(morning, friday) + 25);
      }
      const first = s.days[0].items.filter((i) => i.kind === "revision");
      expect(first[0].label).toContain(LECTURE_ORDER[0]);
    });

    it("carries the bank over from what was really studied", () => {
      const done = LECTURE_ORDER.slice(0, 2);
      const later = plan({
        today: "2027-01-02",
        dated: dated({
          bank: {
            ...dated().bank,
            studied: done.map((t) => ({ day: PLAN_FROM, topicId: topicId(t) })),
          },
        }),
        subjects: subjects.map((x) => ({
          ...x,
          topics: x.topics.map((t) => (done.includes(t.title) ? { ...t, done: true } : t)),
        })),
      });
      // 170 on Saturday morning: all of the first lecture's 150, the second on Sunday.
      const bank = later.days[0].items.filter((i) => i.kind === "revision");
      expect(bank[0]).toMatchObject({ topicId: topicId(LECTURE_ORDER[1]) });
    });

    it("takes the finals on their revision days, and keeps Eid to বিরচন and vocabulary", () => {
      expect(on("subject-final").map((i) => `${i.day} ${nameOf(i.subjectId)}`)).toEqual([
        "2027-03-08 Bangla Literature + Grammar",
        "2027-03-09 English Literature + Grammar",
        "2027-03-11 Bangladesh Affairs",
        "2027-03-13 International Affairs",
        "2027-03-14 Math + Mental Ability",
      ]);
      expect(kinds(s, "2027-03-10")).toEqual(["drill:0", "daily:0"]);
    });

    it("plans nothing before it starts but the first morning's question bank", () => {
      const eve = plan({ today: "2026-12-31", startDay: "2026-12-31", learningDays: 67 });
      expect(eve.days[0].items.map((i) => i.label)).toEqual([FIRST_MORNING]);
      expect(eve.projectedLearningEnd).toBe("2027-03-07");
    });

    it("does not plan Math hours already ticked today again", () => {
      const evening = plan({ dated: dated({ sideHoursToday: 2 }) });
      expect(evening.days[0].items.filter((i) => i.kind === "side")).toHaveLength(0);
      expect(evening.days[1].items.filter((i) => i.kind === "side")).toHaveLength(2);
    });

    it("runs past the learning phase when lectures are missed", () => {
      const late = plan({ today: "2027-01-05" }); // four days, five lectures missed
      expect(late.bufferDays).toBeLessThan(0);
      expect(on("topic", late).map((i) => i.label)).toEqual(LECTURE_ORDER);
    });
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
  const lectures = (s: ReturnType<typeof buildSchedule>, day: string) =>
    s.days.find((d) => d.day === day)!.items.filter((i) => i.kind === "topic").length;

  it("plans 7 lectures a week, 1 a day", () => {
    const s = buildSchedule(busy());
    for (const day of ["21", "22", "23", "24", "25"]) {
      expect(lectures(s, `2026-11-${day}`)).toBe(DAILY_LECTURES); // Saturday–Wednesday
    }
    expect(lectures(s, "2026-11-26")).toBe(DAILY_LECTURES);
    expect(lectures(s, "2026-11-27")).toBe(FRIDAY_LECTURES);
    expect(lectures(s, "2026-12-04")).toBe(FRIDAY_LECTURES);
    const week = ["21", "22", "23", "24", "25", "26", "27"].map((d) => `2026-11-${d}`);
    expect(week.reduce((n, d) => n + lectures(s, d), 0)).toBe(7);
    const friHoliday = buildSchedule({ ...busy(), holidays: ["2026-11-27"] });
    expect(lectures(friHoliday, "2026-11-27")).toBe(HOLIDAY_LECTURES); // a Friday holiday
    expect(kinds(friHoliday, "2026-11-27").some((k) => k.startsWith("weekly"))).toBe(false);
  });

  it("goes straight on to the next subject; finals wait for the Friday, one a Friday", () => {
    // From Friday 27: ENG 1 that day, ENG 2–3 Saturday–Sunday, BAN 1–3
    // Monday–Wednesday; ENG's final the next Friday, BAN's the Friday after.
    const s = buildSchedule(
      input({
        startDay: "2026-11-20",
        today: "2026-11-27",
        subjects: [subject("eng", 3), subject("ban", 3)],
      }),
    );
    expect(topicsOn(s, "2026-11-27")).toEqual(["eng-1"]);
    expect(topicsOn(s, "2026-11-29")).toEqual(["eng-3"]);
    expect(topicsOn(s, "2026-11-30")).toEqual(["ban-1"]);
    expect(topicsOn(s, "2026-12-02")).toEqual(["ban-3"]);
    expect(finalsOn(s, "2026-12-04")).toEqual(["eng"]);
    expect(kinds(s, "2026-12-04").some((k) => k.startsWith("weekly"))).toBe(false);
    expect(finalsOn(s, "2026-12-11")).toEqual(["ban"]);
  });

  it("counts lectures, not cycles: a short lecture does not let a second one in on Friday", () => {
    // Friday 27: lecture 1 has only 1 cycle left (studied earlier).
    const base = input({
      startDay: "2026-11-20",
      today: "2026-11-27",
      subjects: [subject("eng", 60)],
      learningDays: 30,
    });
    base.subjects[0].topics[0].spentCycles = 1;
    const s = buildSchedule(base);
    expect(kinds(s, "2026-11-27")).toEqual([
      "weekly-revision:4",
      "weekly-exam:1",
      "topic:1",
      "revision:10",
    ]);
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
});

describe("holidays", () => {
  it("studies a weekday holiday with 2 lectures, but no weekly exam", () => {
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
    expect(day.items.filter((i) => i.kind === "topic")).toHaveLength(HOLIDAY_LECTURES);
    expect(day.items.some((i) => i.kind.startsWith("weekly"))).toBe(false);
    expect(day.items.reduce((n, i) => n + i.cycles, 0)).toBe(14);
  });

  it("keeps finals off a Friday holiday: they wait for the next regular Friday", () => {
    const s = buildSchedule(
      input({ subjects: [subject("eng", 2), subject("ban", 30)], holidays: ["2026-11-27"] }),
    );
    expect(finalsOn(s, "2026-11-27")).toEqual([]);
    expect(topicsOn(s, "2026-11-27")).toHaveLength(2);
    expect(finalsOn(s, "2026-12-04")).toEqual(["eng"]);
  });
});

describe("rest days", () => {
  it("plans nothing on a rest day, not even vocabulary or the weekly exam, and moves the work on a day", () => {
    const base = input({ subjects: [subject("eng", 20)], learningDays: 30 });
    const without = buildSchedule(base);
    const s = buildSchedule({ ...base, restDays: ["2026-11-27"] }); // a Friday
    const rest = s.days.find((d) => d.day === "2026-11-27")!;
    expect(rest.items).toEqual([]);
    expect(rest.capacity).toBe(0);
    // That Friday's lecture is on Saturday instead, and each one after it a day later.
    expect(topicsOn(s, "2026-11-28")).toEqual(topicsOn(without, "2026-11-27"));
    expect(topicFinishDays(s.days).get("eng-20")).toBe(
      addDays(topicFinishDays(without.days).get("eng-20")!, 1),
    );
  });
});

describe("revision plan", () => {
  it("gives whole revision days to subjects in order, finals on their last day, then rotation", () => {
    // Learning: ENG Saturday, BAN Sunday; then 21–24 Nov ends with no Friday.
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
    // ENG's final on the last of its revision days.
    expect(revise("2026-11-26")).toEqual([
      "subject-revision:eng:2",
      "subject-final:eng:1",
      "revision:eng:5",
    ]);
    // A Friday shared by two subjects: BAN's final, the rest split, no weekly exam, no mock.
    expect(revise("2026-11-27")).toEqual([
      "subject-revision:ban:2",
      "subject-final:ban:1",
      "revision:eng:7",
      "revision:ban:6",
    ]);
    // Past the plan: the old rotation with a mock test every second revision day.
    expect(kinds(s, "2026-11-28")).toContain("mock:3");
  });
});

describe("subjectRoutine", () => {
  it("lists only the days a subject is studied, with its lectures, revision and final", () => {
    const s = buildSchedule(input());
    const eng = subjectRoutine(s.days, "eng");
    // Sat–Tue: one ENG lecture a day, then its question bank; Friday 27: the final.
    expect(eng[0]).toMatchObject({ day: "2026-11-21", index: 1, phase: "learning" });
    expect(eng[0].items.map((i) => i.topicId ?? i.kind)).toEqual(["eng-1", "revision"]);
    expect(eng[1].items.map((i) => i.kind)).toEqual(["topic", "revision"]);
    const final = eng.find((d) => d.day === "2026-11-27")!;
    expect(final.items.map((i) => i.kind).slice(0, 2)).toEqual([
      "subject-revision",
      "subject-final",
    ]);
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

describe("side track (Math)", () => {
  const withMath = (over: Partial<ScheduleInput> = {}) =>
    input({
      subjects: [
        subject("vocab", 3, { isDaily: true }),
        subject("eng", 40),
        subject("math", 3, { sideTrack: true }),
        subject("ban", 2),
      ],
      ...over,
    });
  const side = (s: ReturnType<typeof buildSchedule>, day: string) =>
    s.days
      .find((d) => d.day === day)
      ?.items.filter((i) => i.kind === "side")
      .map((i) => `${i.topicId}#${i.hour}${i.atOffice ? "@office" : ""}:${i.cycles}`) ?? [];

  it("is left out of the subject order: its final waits for the revision phase", () => {
    const s = buildSchedule(withMath());
    const inTurn = (phase: string) =>
      s.days
        .filter((d) => d.phase === phase)
        .flatMap((d) => d.items)
        .filter((i) => ["topic", "subject-revision", "subject-final"].includes(i.kind));
    expect(inTurn("learning").some((i) => i.subjectId === "math")).toBe(false);
    expect(inTurn("learning").some((i) => i.subjectId === "ban")).toBe(true);
    // No revision plan: the final on the first revision day.
    expect(
      s.days[80].items
        .filter((i) => i.subjectId === "math")
        .map((i) => i.kind)
        .slice(0, 2),
    ).toEqual(["subject-revision", "subject-final"]);
    expect(s.subjects.find((p) => p.subjectId === "math")?.status).toBe("current");
  });

  it("takes its final on the last of its revision days", () => {
    const s = buildSchedule(
      withMath({
        learningDays: 60,
        revisionDays: 6,
        revisionPlan: [
          { subjectIds: ["math"], days: 3 },
          { subjectIds: ["eng"], days: 3 },
        ],
      }),
    );
    const mathFinal = s.days.find((d) =>
      d.items.some((i) => i.kind === "subject-final" && i.subjectId === "math"),
    );
    expect(mathFinal).toMatchObject({ phase: "revision", index: 63 });
  });

  it("doubles to 4 hours on a holiday, all from the routine", () => {
    const s = buildSchedule(
      withMath({
        holidays: ["2026-11-25"], // a Wednesday: Sat–Tue took 8 hours
        holidayCapacityByWeekday: [14, 14, 14, 14, 14, 14, 14],
      }),
    );
    expect(side(s, "2026-11-25")).toEqual(["math-2#4:1", "math-2#5:1", "math-3#1:1", "math-3#2:1"]);
  });

  it("follows the routine: office hour first, routine hour after the lecture book", () => {
    const s = buildSchedule(withMath());
    // Vocabulary and Math at the office, the lecture (video, evening book), Math,
    // then the next morning's question bank.
    expect(s.days[0].items.map((i) => i.kind)).toEqual([
      "daily",
      "side",
      "topic",
      "side",
      "revision",
    ]);
  });

  it("takes 2 hours a day: 1 at the office (no cycles) and 1 from the routine", () => {
    const s = buildSchedule(withMath());
    // Sat 21 Nov is an office day.
    expect(side(s, "2026-11-21")).toEqual(["math-1#1@office:0", "math-1#2:1"]);
    expect(side(s, "2026-11-22")).toEqual(["math-1#3@office:0", "math-1#4:1"]);
    // The routine hour comes out of the day's study cycles.
    const day = s.days[0];
    expect(day.items.reduce((n, i) => n + i.cycles, 0)).toBe(day.capacity);
  });

  it("takes no Math on Thursday, the evening going to the two lecture books", () => {
    const s = buildSchedule(withMath());
    expect(side(s, "2026-11-26")).toEqual([]);
  });

  it("studies 3 hours at home on Fridays, Thursday's hour among them", () => {
    const s = buildSchedule(withMath());
    // Fri 27 Nov: Sat–Wed took 10 hours (lectures 1 and 2).
    expect(side(s, "2026-11-27")).toEqual(["math-3#1:1", "math-3#2:1", "math-3#3:1"]);
  });

  it("moves to the next lecture after 5 hours, mid-day if need be", () => {
    const s = buildSchedule(withMath());
    expect(side(s, "2026-11-23")).toEqual(["math-1#5@office:0", "math-2#1:1"]);
    expect(side(s, "2026-11-24")).toEqual(["math-2#2@office:0", "math-2#3:1"]);
    const partial = buildSchedule(withMath({ sideHoursDone: { "math-1": 4 } }));
    expect(side(partial, "2026-11-21")).toEqual(["math-1#5@office:0", "math-2#1:1"]);
  });

  it("goes to a whole lecture a day once the other lectures are done", () => {
    const s = buildSchedule(
      withMath({
        subjects: [subject("eng", 1), subject("math", 3, { sideTrack: true })],
      }),
    );
    // Sat: ENG's only lecture; from Sunday nothing else is left, so 5 Math hours.
    expect(side(s, "2026-11-21")).toHaveLength(2);
    expect(side(s, "2026-11-22")).toEqual([
      "math-1#3@office:0",
      "math-1#4:1",
      "math-1#5:1",
      "math-2#1:1",
      "math-2#2:1",
    ]);
    expect(topicFinishDays(s.days).get("math-3")).toBe("2026-11-24");
  });

  it("skips lectures already ticked done, or with all their hours", () => {
    const math = subject("math", 3, { sideTrack: true });
    math.topics[0].done = true;
    const s = buildSchedule(
      withMath({
        subjects: [subject("eng", 40), math],
        sideHoursDone: { "math-2": 6 },
      }),
    );
    expect(side(s, "2026-11-21")).toEqual(["math-3#1@office:0", "math-3#2:1"]);
  });

  it("puts a side lecture's finish day in topicFinishDays", () => {
    const s = buildSchedule(withMath());
    expect(topicFinishDays(s.days).get("math-1")).toBe("2026-11-23");
  });
});
