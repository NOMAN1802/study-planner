import { describe, expect, it } from "vitest";
import { weekEnd, weeklyProgress } from "@/lib/workstation/progress";

// 2026-12-01 is a Tuesday; weeks end on Friday 4, 11, 18 Dec.
const planned = new Map<string, number>();
for (let d = 1; d <= 18; d++) {
  const day = `2026-12-${String(d).padStart(2, "0")}`;
  const friday = new Date(`${day}T00:00:00Z`).getUTCDay() === 5;
  if (!friday) planned.set(day, 2);
}

describe("weekEnd", () => {
  it("is the Friday that ends the week", () => {
    expect(weekEnd("2026-12-01")).toBe("2026-12-04");
    expect(weekEnd("2026-12-04")).toBe("2026-12-04");
    expect(weekEnd("2026-12-05")).toBe("2026-12-11");
  });
});

describe("weeklyProgress", () => {
  const run = (today: string, done: Record<string, number>, exams = []) =>
    weeklyProgress({
      startDay: "2026-12-01",
      lastDay: "2026-12-18",
      today,
      plannedByDay: planned,
      doneByDay: new Map(Object.entries(done)),
      exams,
    });

  it("splits the plan into Saturday–Friday weeks, the first one short", () => {
    const weeks = run("2026-12-02", {});
    expect(weeks.map((w) => [w.start, w.end, w.planned])).toEqual([
      ["2026-12-01", "2026-12-04", 6],
      ["2026-12-05", "2026-12-11", 12],
      ["2026-12-12", "2026-12-18", 12],
    ]);
    expect(weeks.map((w) => w.status)).toEqual(["current", "upcoming", "upcoming"]);
  });

  it("counts the current week only up to today, with running totals", () => {
    const weeks = run("2026-12-02", { "2026-12-01": 2, "2026-12-02": 2 });
    expect(weeks[0]).toMatchObject({ plannedToDate: 4, done: 4, totalPlanned: 4, totalDone: 4 });
  });

  it("shows a behind week and carries the gap forward", () => {
    const weeks = run("2026-12-07", {
      "2026-12-01": 2,
      "2026-12-02": 2,
      "2026-12-03": 1,
      "2026-12-05": 2,
      "2026-12-06": 3,
    });
    expect(weeks[0]).toMatchObject({ status: "past", planned: 6, done: 5, totalDone: 5 });
    // Sat 5 – Mon 7 planned 6 by today; 5 done this week → 10 of 12 overall.
    expect(weeks[1]).toMatchObject({ status: "current", plannedToDate: 6, done: 5 });
    expect(weeks[1].totalDone - weeks[1].totalPlanned).toBe(-2);
  });

  it("lists the week's daily exams and its weekly exam score", () => {
    const weeks = weeklyProgress({
      startDay: "2026-12-01",
      lastDay: "2026-12-18",
      today: "2026-12-05",
      plannedByDay: planned,
      doneByDay: new Map(),
      exams: [
        { kind: "DAILY", day: "2026-12-02", score: 15, total: 20 },
        { kind: "DAILY", day: "2026-12-03", score: 12, total: 20 },
        { kind: "WEEKLY", day: "2026-12-04", score: 38.5, total: 50 },
      ],
    });
    expect(weeks[0]).toMatchObject({ dailyExams: 2, weeklyExam: { score: 38.5, total: 50 } });
    expect(weeks[1]).toMatchObject({ dailyExams: 0, weeklyExam: null });
  });

  it("compares each week's plan with what was done", () => {
    const m = (lectures: number, minutes: number) => ({
      lectures,
      mathHours: 2,
      words: 4,
      dailyExams: lectures > 0 ? 1 : 0,
      exams: 0,
      minutes,
    });
    const weeks = weeklyProgress({
      startDay: "2026-12-01",
      lastDay: "2026-12-11",
      today: "2026-12-08",
      plannedByDay: new Map(),
      doneByDay: new Map(),
      exams: [],
      plannedMetrics: new Map([
        ["2026-12-05", m(1, 600)],
        ["2026-12-08", m(1, 600)],
        ["2026-12-10", m(1, 600)],
      ]),
      doneMetrics: new Map([["2026-12-05", m(1, 540)]]),
    });
    expect(weeks[1].compare.planned).toMatchObject({ lectures: 3, mathHours: 6, minutes: 1800 });
    expect(weeks[1].compare.plannedToDate).toMatchObject({ lectures: 2, minutes: 1200 });
    expect(weeks[1].compare.done).toMatchObject({ lectures: 1, words: 4, minutes: 540 });
  });
});
