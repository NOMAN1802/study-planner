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
  item("drill", "বিরচন: এককথায় প্রকাশ"),
  item("daily", "Words 41–44 · Vocabulary 01: Part 1"),
  item("side", "Math 05 · hour 3 of 6"),
  item("topic", "Lit 07: The Victorian Period"),
  item("side", "Math 05 · hour 4 of 6"),
  item("revision", "Question bank: Lit 07: The Victorian Period"),
];

describe("session timetable", () => {
  it("has the office-day sessions of the printed routine", () => {
    expect(TIMETABLE.office.map((x) => clock(x.startMin))).toEqual([
      "8:30 am",
      "9:00 am",
      "10:00 am",
      "3:30 pm",
      "6:30 pm",
      "8:45 pm",
      "5:10 am",
    ]);
  });

  it("keeps the office to বিরচন and vocabulary, 9:00–10:30, and the video, 3:30–4:30", () => {
    for (const type of ["office", "ramadan-office"] as const) {
      const office = TIMETABLE[type].filter(
        (x) => x.kind !== "exams" && x.startMin >= at(8, 30) && x.startMin < at(18),
      );
      for (const x of office) {
        expect(["video", "drill", "vocab"], type).toContain(x.kind);
        const [from, to] = x.kind === "video" ? [at(15, 30), at(16, 30)] : [at(9), at(10, 30)];
        expect(x.startMin >= from && x.endMin <= to, `${type} ${clock(x.startMin)}`).toBe(true);
      }
    }
  });

  it("leaves 11 pm–5 am free for sleep on every day", () => {
    for (const day of Object.values(TIMETABLE))
      for (const x of day) {
        expect(x.startMin).toBeGreaterThanOrEqual(at(5));
        expect(x.endMin).toBeLessThanOrEqual(at(23));
      }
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
    for (const kind of ["office", "off", "friday", "revision", "revision-off"] as const) {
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
    expect(dueSessions("office", at(9), new Set()).map((x) => x.kind)).toEqual(["drill"]);
    expect(dueSessions("office", at(9, 5), new Set()).map((x) => x.kind)).toEqual(["drill"]);
    expect(dueSessions("office", at(9, 10), new Set())).toEqual([]);
    expect(dueSessions("office", at(9), new Set(["session-540-drill"]))).toEqual([]);
    expect(dueSessions("office", at(5, 10), new Set()).map((x) => x.kind)).toEqual(["qbank"]);
    expect(nearSession(at(15, 30))).toBe(true);
    expect(nearSession(at(14))).toBe(false);
  });
});

describe("sessionMessage", () => {
  const ctx = { type: "office" as const, items: officeDay, dailyExamsDue: [] };

  it("says what each session of an office day is for", () => {
    const msg = (h: number, m = 0) => sessionMessage(session("office", h, m), ctx);
    expect(msg(15, 30)).toEqual({
      title: "⏰ In 5 min: Lecture video",
      body: "Lit 07: The Victorian Period\n3:30 pm–4:30 pm",
      url: "/work-station",
    });
    expect(msg(9)?.title).toBe("⏰ In 5 min: বিরচন");
    expect(msg(9)?.body).toBe("এককথায় প্রকাশ\n9:00 am–10:00 am");
    expect(msg(10)?.title).toBe("⏰ In 5 min: Vocabulary");
    expect(msg(10)?.body).toContain("Words 41–44");
    // Both of the day's Math hours in the evening, at home.
    expect(msg(18, 30)?.title).toBe("⏰ In 5 min: Math");
    expect(msg(18, 30)?.body).toContain("Math 05 · hour 3 of 6\nMath 05 · hour 4 of 6");
    expect(msg(20, 45)?.title).toBe("⏰ In 5 min: Lecture book");
    expect(msg(5, 10)?.title).toBe("⏰ In 5 min: Question bank");
    expect(msg(5, 10)?.body).toBe("Lit 07: The Victorian Period\n5:10 am–8:20 am");
  });

  it("stays quiet when the session's work is already ticked or not planned", () => {
    const done = officeDay.map((i) => (i.kind === "topic" ? { ...i, done: true } : i));
    expect(sessionMessage(session("office", 20, 45), { ...ctx, items: done })).toBeNull();
    // No exam due: no exams push.
    expect(sessionMessage(session("office", 8, 30), ctx)).toBeNull();
  });

  it("says until when the daily exam is open", () => {
    const m = sessionMessage(session("office", 8, 30), {
      ...ctx,
      dailyExamsDue: ["Lit 06: The Romantic Period"],
    });
    expect(m?.title).toBe("⏰ In 5 min: Daily exam open until 10:30 pm");
    expect(m?.body).toContain("Lit 06: The Romantic Period (20 questions, 15 min)");
  });

  it("gives the mock test or the final its own time, revision when the day has none", () => {
    const slot = (type: "friday" | "revision", h: number, items: TodayItem[]) =>
      sessionMessage(session(type, h), { type, items, dailyExamsDue: [] });
    expect(slot("friday", 10, [item("mock", "Mock test 2")])?.title).toBe("⏰ In 5 min: Mock test");
    const final = slot("revision", 19, [
      item("subject-final", "Math + Mental Ability — final exam"),
      item("revision", "Revise Grammar 1–5"),
    ]);
    expect(final?.title).toBe("⏰ In 5 min: Subject final");
    expect(final?.body).toContain("Math + Mental Ability — final exam");
    expect(slot("revision", 19, [item("revision", "Revise Grammar 1–5")])?.body).toContain(
      "Grammar 1–5",
    );
    // Already taken: no push.
    expect(slot("friday", 10, [item("mock", "Mock test 2", { done: true })])).toBeNull();
  });

  it("solves the mock after it on Friday", () => {
    const m = sessionMessage(session("friday", 14, 30), {
      type: "friday",
      items: [item("weekly-revision", "Solve mock test 2")],
      dailyExamsDue: [],
    });
    expect(m?.title).toBe("⏰ In 5 min: Solve the mock");
  });
});

describe("Today's timetable", () => {
  it("gives each office-day item its time in the routine", () => {
    expect(itemTimes("office", officeDay)).toEqual([
      "9:00–10:00 am",
      "10:00–10:30 am",
      "6:30–8:30 pm",
      "Video 3:30–4:30 pm · Book 8:45–10:45 pm",
      "6:30–8:30 pm",
      "Next morning 5:10–8:20 am",
    ]);
  });

  it("lists the sessions in the study day's order, the question bank last", () => {
    const sessions = daySessions("office", officeDay);
    expect(sessions.map((x) => [clock(x.startMin), x.title])).toEqual([
      ["8:30 am", "Daily exam"],
      ["9:00 am", "বিরচন"],
      ["10:00 am", "Vocabulary"],
      ["3:30 pm", "Lecture video"],
      ["6:30 pm", "Math"],
      ["8:45 pm", "Lecture book"],
      ["5:10 am", "Question bank"],
    ]);
    expect(sessions.at(-1)).toMatchObject({ nextMorning: true, items: [5] });
  });
});

describe("printedTimetable", () => {
  const rows = (type: "office" | "off" | "friday") =>
    printedTimetable(type).map((r) => `${r.time} | ${r.label} | ${r.length}`);

  const EXAM_ROW =
    "8:30 am–10:30 pm | Daily exam on yesterday's lecture, 20 questions, any time in between | 15 min";

  it("lists an office day as printed, the daily exam first", () => {
    expect(rows("office")).toEqual([
      EXAM_ROW,
      "9:00–10:00 am | বিরচন | 1 h",
      "10:00–10:30 am | Vocabulary | 30 min",
      "3:30–4:30 pm | Lecture video | 1 h",
      "6:30–8:30 pm | Math | 2 h",
      "8:45–10:45 pm | Lecture book | 2 h",
      "next day 5:10–8:20 am | Question bank | 3 h 10",
    ]);
  });

  it("puts Friday's mock at 10:00–11:30, then solving it and the lectures", () => {
    expect(rows("friday")).toEqual([
      EXAM_ROW,
      "8:30–9:10 am | বিরচন | 40 min",
      "9:10–9:30 am | Vocabulary | 20 min",
      "10:00–11:30 am | Mock test on the week's lectures, 150 questions | 1 h 30",
      "11:30 am–12:45 pm | Mark the mock, solve the wrong ones | 1 h 15",
      "2:30–3:15 pm | Solve the blank ones | 45 min",
      "3:15–6:15 pm | Lecture videos | 3 h",
      "6:30–8:30 pm | Math | 2 h",
      "8:45–10:45 pm | Lecture books | 2 h",
      "Sat 5:10–6:20 am | Rest of the lecture books | 1 h 10",
      "Sat 6:20–8:20 am | Question bank | 2 h",
    ]);
  });

  it("moves the evening after iftar in Ramadan", () => {
    const ramadan = printedTimetable("office", true).map((r) => `${r.time} | ${r.label}`);
    expect(ramadan).toContain("7:00–9:00 pm | Math");
    expect(ramadan).toContain("9:10–10:15 pm | Lecture book");
    expect(ramadan).toContain("next day 5:20–8:20 am | Question bank");
  });
});

describe("study load and now/next", () => {
  it("counts an office day's sessions and hours, the daily exam included", () => {
    // বিরচন 1 h, vocabulary 30 min, video 1 h, Math 2 h, book 2 h, question bank 3 h 10.
    expect(studyLoad("office", officeDay)).toEqual({ sessions: 6, minutes: 580 });
    expect(studyLoad("office", officeDay, { dailyExam: true })).toEqual({
      sessions: 7,
      minutes: 595,
    });
    expect(hoursLabel(600)).toBe("10 h");
    expect(hoursLabel(585)).toBe("9 h 45");
    expect(hoursLabel(30)).toBe("30 min");
  });

  it("finds the session going on and the next one, the next morning last", () => {
    const sessions = daySessions("office", officeDay);
    const at = (h: number, m = 0) => nowAndNext(sessions, h * 60 + m);
    expect(at(9, 10).now?.kind).toBe("drill");
    expect(at(9, 10).next?.kind).toBe("vocab");
    expect(at(12).now).toBeNull();
    expect(at(12).next?.kind).toBe("video");
    expect(at(19).now?.kind).toBe("math");
    expect(at(22).now?.kind).toBe("book");
    expect(at(22).next?.kind).toBe("qbank");
    expect(at(7).now?.kind).toBe("qbank");
    expect(at(7).next).toBeNull();
  });
});
