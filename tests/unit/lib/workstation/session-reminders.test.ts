import { describe, expect, it } from "vitest";
import {
  RAMADAN,
  TIMETABLE,
  clock,
  daySessions,
  dayType,
  itemTimes,
  dueSessions,
  hoursLabel,
  nearSession,
  nowAndNext,
  studyLoad,
  printedTimetable,
  sessionMessage,
  type Session,
} from "@/lib/workstation/session-reminders";
import type { TodayItem } from "@/lib/workstation/today";

const item = (
  kind: TodayItem["kind"],
  label: string,
  extra: Partial<TodayItem> = {},
): TodayItem => ({
  kind,
  label,
  cycles: kind === "daily" ? 0 : 1,
  key: `${kind}:${label}`,
  done: false,
  via: kind === "topic" ? "topic" : "check",
  ...extra,
});
const at = (h: number, m = 0) => h * 60 + m;
const session = (type: keyof typeof TIMETABLE, h: number, m = 0): Session =>
  TIMETABLE[type].find((x) => x.startMin === at(h, m))!;

const officeDay: TodayItem[] = [
  item("daily", "Words 41–44 · Vocabulary 01: Part 1"),
  item("side", "Math 05 · hour 3 of 6", { atOffice: true }),
  item("topic", "Lit 07: The Victorian Period"),
  item("side", "Math 05 · hour 4 of 6"),
  item("revision", "Question bank: Lit 07: The Victorian Period"),
];

describe("session timetable", () => {
  it("has the office-day sessions of the printed routine", () => {
    expect(TIMETABLE.office.map((x) => clock(x.startMin))).toEqual([
      "8:30 am",
      "9:00 am",
      "9:30 am",
      "4:30 pm",
      "6:30 pm",
      "8:45 pm",
      "5:20 am",
    ]);
  });

  it("has Thursday's two lectures: both videos at the office, both books at home, no Math", () => {
    expect(
      TIMETABLE.thursday
        .filter((x) => x.kind !== "exams")
        .map((x) => `${clock(x.startMin)} ${x.kind}${x.lecture ?? ""}${x.hours ?? ""}`),
    ).toEqual([
      "9:00 am vocab",
      "9:30 am video0",
      "4:30 pm video1",
      "6:30 pm book0",
      "8:50 pm book1",
      "5:20 am qbank",
    ]);
  });

  it("picks the day's timetable", () => {
    const base = {
      day: "2027-01-10",
      phase: "learning" as const,
      holiday: false,
      friday: false,
    };
    expect(dayType(base)).toBe("office");
    expect(dayType({ ...base, holiday: true })).toBe("off");
    expect(dayType({ ...base, friday: true })).toBe("friday");
    expect(dayType({ ...base, phase: "revision" })).toBe("revision");
    expect(dayType({ ...base, phase: "revision", friday: true })).toBe("revision-off");
  });

  it("switches to the Ramadan timetable for its days only", () => {
    const type = (day: string, friday = false) =>
      dayType({ day, phase: "learning", holiday: false, friday });
    expect(type("2027-02-07")).toBe("office");
    expect(type(RAMADAN.from)).toBe("ramadan-office");
    expect(type("2027-02-26", true)).toBe("ramadan-friday");
    expect(type(RAMADAN.to)).toBe("ramadan-office");
    expect(type("2027-03-10")).toBe("office");
  });

  it("keeps Ramadan free around iftar and sehri, with the same work and no overlaps", () => {
    for (const kind of [
      "office",
      "thursday",
      "off",
      "friday",
      "revision",
      "revision-off",
    ] as const) {
      const work = (type: keyof typeof TIMETABLE) =>
        TIMETABLE[type].filter((x) => x.kind !== "exams");
      const ramadan = [...work(`ramadan-${kind}`)].sort((a, b) => a.startMin - b.startMin);
      ramadan.forEach((x, i) => {
        expect(x.startMin, kind).toBeGreaterThanOrEqual(at(5, 20));
        expect(x.endMin, kind).toBeLessThanOrEqual(at(22, 50));
        expect(x.endMin <= at(17, 45) || x.startMin >= at(19), `${kind} ${x.startMin}`).toBe(true);
        if (i > 0) expect(x.startMin, kind).toBeGreaterThanOrEqual(ramadan[i - 1].endMin);
      });
      const what = (type: keyof typeof TIMETABLE) =>
        [...new Set(work(type).map((x) => `${x.kind}${x.lecture ?? ""}`))].sort();
      expect(what(`ramadan-${kind}`)).toEqual(what(kind));
      const math = (type: keyof typeof TIMETABLE) =>
        work(type).reduce((n, x) => n + (x.hours ?? 0), 0);
      expect(math(`ramadan-${kind}`)).toBe(math(kind));
    }
  });

  it("is due from its start (read 5 minutes ahead) for 10 minutes, once", () => {
    // At 8:55 the scheduler reads the plan at 9:00.
    expect(dueSessions("office", at(9), new Set()).map((x) => x.kind)).toEqual(["vocab"]);
    expect(dueSessions("office", at(9, 5), new Set()).map((x) => x.kind)).toEqual(["vocab"]);
    expect(dueSessions("office", at(9, 10), new Set())).toEqual([]);
    expect(dueSessions("office", at(9), new Set(["session-540"]))).toEqual([]);
    expect(dueSessions("office", at(5, 20), new Set()).map((x) => x.kind)).toEqual(["qbank"]);
    expect(nearSession(at(16, 30))).toBe(true);
    expect(nearSession(at(15))).toBe(false);
  });
});

describe("sessionMessage", () => {
  const ctx = { type: "office" as const, items: officeDay, dailyExamsDue: [] };

  it("says what each session of an office day is for", () => {
    const msg = (h: number, m = 0) => sessionMessage(session("office", h, m), ctx);
    expect(msg(9)).toEqual({
      title: "⏰ In 5 min: Vocabulary",
      body: "Words 41–44 · Vocabulary 01: Part 1\n9:00 am–9:30 am",
      url: "/work-station",
    });
    expect(msg(9, 30)?.title).toBe("⏰ In 5 min: Lecture video");
    expect(msg(9, 30)?.body).toContain("Lit 07: The Victorian Period");
    expect(msg(16, 30)?.title).toBe("⏰ In 5 min: Lecture book");
    // Both of the day's Math hours in the evening, at home.
    expect(msg(18, 30)?.title).toBe("⏰ In 5 min: Math");
    expect(msg(18, 30)?.body).toContain("Math 05 · hour 3 of 6\nMath 05 · hour 4 of 6");
    expect(msg(20, 45)?.title).toBe("⏰ In 5 min: Lecture book");
    expect(msg(5, 20)?.title).toBe("⏰ In 5 min: Question bank");
    expect(msg(5, 20)?.body).toBe("Lit 07: The Victorian Period\n5:20 am–8:20 am");
  });

  it("stays quiet when the session's work is already ticked or not planned", () => {
    const done = officeDay.map((i) => (i.kind === "topic" ? { ...i, done: true } : i));
    expect(sessionMessage(session("office", 16, 30), { ...ctx, items: done })).toBeNull();
    // No exam due: no exams push.
    expect(sessionMessage(session("office", 8, 30), ctx)).toBeNull();
  });

  it("announces the daily exam, and finals on days without a set exam time", () => {
    const m = sessionMessage(session("office", 8, 30), {
      ...ctx,
      dailyExamsDue: ["Lit 06: The Romantic Period"],
    });
    expect(m?.title).toBe("⏰ In 5 min: Exams open");
    expect(m?.body).toContain("Daily exam: Lit 06: The Romantic Period (20 questions, 15 min)");
    const revision = sessionMessage(session("revision", 8, 30), {
      type: "revision",
      items: [item("subject-final", "Math + Mental Ability — final exam")],
      dailyExamsDue: [],
    });
    expect(revision?.body).toContain("Math + Mental Ability — final exam");
  });

  it("on Friday, the weekly exam or the subject final at its own time", () => {
    const friday = (items: TodayItem[]) =>
      sessionMessage(session("friday", 18), {
        type: "friday",
        items,
        dailyExamsDue: [],
      });
    expect(friday([item("weekly-exam", "Weekly exam")])?.title).toBe("⏰ In 5 min: Weekly exam");
    expect(friday([item("subject-final", "English — final exam")])?.title).toBe(
      "⏰ In 5 min: Subject final",
    );
  });

  it("shares an off day's 4 Math hours over its sessions", () => {
    const items = [1, 2, 3, 4].map((h) => item("side", `Math 05 · hour ${h} of 6`));
    const msg = (h: number, m = 0) =>
      sessionMessage(session("off", h, m), { type: "off", items, dailyExamsDue: [] })?.body;
    expect(msg(9, 30)).toContain("hour 1 of 6\nMath 05 · hour 2 of 6");
    expect(msg(12, 45)).toContain("hour 3 of 6");
    expect(msg(21, 50)).toContain("hour 4 of 6");
  });
});

describe("Today's timetable", () => {
  it("gives each office-day item its time in the routine", () => {
    expect(itemTimes("office", officeDay)).toEqual([
      "9:00–9:30 am",
      "6:30–8:30 pm",
      "Video 9:30–10:30 am · Book 4:30–5:45 pm · Book 8:45–11:00 pm",
      "6:30–8:30 pm",
      "Next morning 5:20–8:20 am",
    ]);
  });

  it("lists the sessions in the study day's order, the question bank last", () => {
    const sessions = daySessions("office", officeDay);
    expect(sessions.map((x) => [clock(x.startMin), x.title])).toEqual([
      ["8:30 am", "Exams, any time until 11 pm"],
      ["9:00 am", "Vocabulary"],
      ["9:30 am", "Lecture video (1.25× speed)"],
      ["4:30 pm", "Lecture book PDF"],
      ["6:30 pm", "Math practice"],
      ["8:45 pm", "Lecture book"],
      ["5:20 am", "Question bank"],
    ]);
    expect(sessions.at(-1)).toMatchObject({ nextMorning: true, items: [4] });
  });
});

describe("printedTimetable", () => {
  const rows = (type: "office" | "thursday" | "off" | "friday") =>
    printedTimetable(type).map((r) => `${r.time} | ${r.label} | ${r.length}`);

  it("lists an office day as printed, ending with the next day's question bank and exam", () => {
    expect(rows("office")).toEqual([
      "9:00–9:30 am | Vocabulary at the office | 30 min",
      "9:30–10:30 am | Lecture video on the website, at the office, 1.25× speed | 1 h",
      "4:30–5:45 pm | Lecture book PDF on the website, at the office: first reading | 1 h 15",
      "6:30–8:30 pm | Math practice | 2 h",
      "8:45–11:00 pm | Lecture book: finish it, one-page summary sheet | 2 h 15",
      "next day 5:20–8:20 am | Question bank on the lecture | 3 h",
      "next day 8:30 am–11:00 pm | Daily exam, 20 questions | 15 min",
    ]);
  });

  it("lists Thursday with both lectures, ending before 11:15 pm", () => {
    expect(rows("thursday")).toEqual([
      "9:00–9:30 am | Vocabulary at the office | 30 min",
      "9:30–10:30 am | Lecture A video on the website, at the office, 1.25× speed | 1 h",
      "4:30–5:45 pm | Lecture B video on the website, at the office, 1.25× speed | 1 h 15",
      "6:30–8:40 pm | Lecture A book | 2 h 10",
      "8:50–11:00 pm | Lecture B book | 2 h 10",
      "next day 5:20–8:20 am | Question bank, A and B | 3 h",
      "next day 8:30 am–11:00 pm | Daily exam, 20 questions | 15 min",
    ]);
  });

  it("gives an off day two lectures and Friday one, with 4 h of weekly revision and 3 of Math", () => {
    expect(rows("off").filter((r) => r.includes("Lecture"))).toEqual([
      "11:30 am–12:45 pm | Lecture A video | 1 h 15",
      "2:30–5:30 pm | Lecture A book | 3 h",
      "5:30–6:45 pm | Lecture B video | 1 h 15",
      "6:50–9:50 pm | Lecture B book | 3 h",
    ]);
    const friday = rows("friday");
    expect(friday.filter((r) => r.includes("Lecture"))).toHaveLength(2);
    expect(friday).toContain("4:00–6:00 pm | Weekly revision (4 h in all) | 2 h");
    expect(friday).toContain("6:00–6:30 pm | Weekly exam (a subject final takes 1 h) | 30 min");
    expect(friday).toContain("9:30–11:30 am | Math videos | 2 h");
    expect(friday).toContain("10:00–11:00 pm | Math practice | 1 h");
    expect(friday.at(-1)).toBe("Sat 5:20–8:20 am | Question bank | 3 h");
  });
});

describe("Ramadan timetable, printed", () => {
  it("moves the evening after iftar", () => {
    const rows = printedTimetable("office", true).map((r) => `${r.time} | ${r.label}`);
    expect(rows).toContain("7:00–9:00 pm | Math practice");
    expect(rows).toContain("9:15–10:45 pm | Lecture book: finish it, one-page summary sheet");
    expect(printedTimetable("friday", true).map((r) => r.time)).toContain("5:00–5:30 pm");
  });
});

describe("study load and now/next", () => {
  const officeDay = [
    item("daily", "Words 9–12"),
    item("side", "Math 1", { atOffice: true }),
    item("topic", "Grammar 3"),
    item("side", "Math 2"),
    item("revision", "Question bank: Grammar 3"),
  ];

  it("counts an office day's sessions and hours, the daily exam included", () => {
    // Vocabulary 30 min, video 1 h, book PDF 1 h 15, Math 2 h, book 2 h 15,
    // question bank 3 h.
    expect(studyLoad("office", officeDay)).toEqual({ sessions: 6, minutes: 600 });
    expect(studyLoad("office", officeDay, { dailyExam: true })).toEqual({
      sessions: 7,
      minutes: 615,
    });
    expect(hoursLabel(600)).toBe("10 h");
    expect(hoursLabel(585)).toBe("9 h 45");
    expect(hoursLabel(30)).toBe("30 min");
  });

  it("finds the session going on and the next one, the next morning last", () => {
    const sessions = daySessions("office", officeDay);
    const at = (h: number, m = 0) => nowAndNext(sessions, h * 60 + m);
    expect(at(9, 10).now?.kind).toBe("vocab");
    expect(at(9, 10).next?.kind).toBe("video");
    expect(at(12).now).toBeNull();
    expect(at(12).next?.kind).toBe("book");
    expect(at(19).now?.kind).toBe("math");
    expect(at(22).now?.kind).toBe("book");
    expect(at(22).next?.kind).toBe("qbank");
    expect(at(6).now?.kind).toBe("qbank");
    expect(at(6).next).toBeNull();
  });
});
