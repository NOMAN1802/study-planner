import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WeeklyProgress } from "@/components/workstation/weekly-progress";
import { NO_METRICS, weeklyProgress, type ExamResult } from "@/lib/workstation/progress";

/** The plan's first two weeks, with a mock planned on each Friday. */
const scores = (today: string, exams: ExamResult[]) => {
  const mock = { ...NO_METRICS, exams: 1 };
  render(
    <WeeklyProgress
      weeks={weeklyProgress({
        startDay: "2026-12-30",
        lastDay: "2027-01-08",
        today,
        plannedByDay: new Map(),
        doneByDay: new Map(),
        exams,
        plannedMetrics: new Map([
          ["2027-01-01", mock],
          ["2027-01-08", mock],
        ]),
      })}
    />,
  );
  return screen
    .getAllByTestId("ws-progress-week")
    .map((row) => within(row).getAllByRole("cell").at(-1)?.textContent);
};

describe("WeeklyProgress mock score", () => {
  it("shows Friday's mock score", () => {
    expect(
      scores("2027-01-02", [{ kind: "MOCK", day: "2027-01-01", score: 87.5, total: 150 }]),
    ).toEqual(["87.5/150", ""]);
  });

  it("shows every mock of a week with several, in day order", () => {
    expect(
      scores("2027-01-08", [
        { kind: "MOCK", day: "2027-01-06", score: 100, total: 150 },
        { kind: "MOCK", day: "2027-01-04", score: 90, total: 150 },
        { kind: "SUBJECT_FINAL", day: "2027-01-05", score: 60, total: 100 },
      ]),
    ).toEqual(["Not taken", "90/150 · 100/150"]);
  });

  it("says not taken only from the day the mock is due", () => {
    expect(scores("2026-12-30", [])).toEqual(["", ""]);
  });
});
