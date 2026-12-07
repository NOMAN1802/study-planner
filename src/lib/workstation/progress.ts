/**
 * Weekly progress against the plan as it was last laid out (the start day, or
 * the plan's rebasedOn day). Weeks run Saturday–Friday, so each ends on its
 * weekly-exam day. "Planned" comes from a baseline schedule laid out from that
 * day with what was done before it (days before it plan what was done);
 * "done" is the lectures ticked done on each day. Pure, so it is unit-tested
 * directly.
 */
import { addDays, weekdayOf } from "@/lib/planner";
import { FRIDAY } from "@/lib/workstation/routine";

export type ExamResult = {
  kind: string;
  day: string;
  score: number | null;
  total: number | null;
};

export type WeekProgress = {
  /** First and last day of the week (Saturday–Friday, clipped to the plan). */
  start: string;
  end: string;
  status: "past" | "current" | "upcoming";
  /** Lectures the baseline plan has this week, and how many of them fall by today. */
  planned: number;
  plannedToDate: number;
  /** Lectures ticked done this week. */
  done: number;
  /** Running totals from the start of the plan to the end of this week (or today). */
  totalPlanned: number;
  totalDone: number;
  dailyExams: number;
  weeklyExam: { score: number | null; total: number | null } | null;
};

/** The Friday that ends the week holding `day`. */
export function weekEnd(day: string): string {
  return addDays(day, (FRIDAY - weekdayOf(day) + 7) % 7);
}

export function weeklyProgress(input: {
  startDay: string;
  /** Last day with planned lectures (the baseline's learning end). */
  lastDay: string;
  today: string;
  plannedByDay: ReadonlyMap<string, number>;
  doneByDay: ReadonlyMap<string, number>;
  exams: readonly ExamResult[];
}): WeekProgress[] {
  const { startDay, lastDay, today, plannedByDay, doneByDay } = input;
  const weeks: WeekProgress[] = [];
  let totalPlanned = 0;
  let totalDone = 0;
  for (let start = startDay; start <= lastDay;) {
    const end = weekEnd(start) < lastDay ? weekEnd(start) : lastDay;
    const days: string[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
    const count = (m: ReadonlyMap<string, number>, upTo: string) =>
      days.filter((d) => d <= upTo).reduce((n, d) => n + (m.get(d) ?? 0), 0);
    const planned = count(plannedByDay, end);
    const plannedToDate = count(plannedByDay, today);
    const done = count(doneByDay, end);
    const status = end < today ? "past" : start > today ? "upcoming" : "current";
    if (status !== "upcoming") {
      totalPlanned += status === "past" ? planned : plannedToDate;
      totalDone += done;
    }
    const inWeek = input.exams.filter((e) => e.day >= start && e.day <= end);
    const weekly = inWeek.find((e) => e.kind === "WEEKLY");
    weeks.push({
      start,
      end,
      status,
      planned,
      plannedToDate,
      done,
      totalPlanned,
      totalDone,
      dailyExams: inWeek.filter((e) => e.kind === "DAILY").length,
      weeklyExam: weekly ? { score: weekly.score, total: weekly.total } : null,
    });
    start = addDays(end, 1);
  }
  return weeks;
}
