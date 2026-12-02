import { formatDay } from "@/components/workstation/format";
import { cn } from "@/lib/utils";
import type { WeekProgress } from "@/lib/workstation/progress";
import { DAILY_LECTURES } from "@/lib/workstation/schedule";

const range = (w: WeekProgress) =>
  w.start === w.end
    ? formatDay(w.start)
    : `${formatDay(w.start, { weekday: undefined })} – ${formatDay(w.end, { weekday: undefined })}`;

/** Lectures ahead of (+) or behind (−) the plan, as text. */
function gap(n: number): string {
  if (n === 0) return "On plan";
  const days = Math.abs(n) / DAILY_LECTURES;
  const dayText = Number.isInteger(days)
    ? `${days} day${days === 1 ? "" : "s"}`
    : `~${Math.ceil(days)} days`;
  return `${Math.abs(n)} ${n > 0 ? "ahead" : "behind"} (${dayText})`;
}

/**
 * Lectures done against the plan as made on the start day, week by week
 * (Saturday–Friday), with each week's daily and weekly exams.
 */
export function WeeklyProgress({ weeks }: { weeks: readonly WeekProgress[] }) {
  if (weeks.length === 0) return null;
  const current =
    weeks.find((w) => w.status === "current") ?? weeks.findLast((w) => w.status === "past");
  const overall = current ? current.totalDone - current.totalPlanned : 0;
  return (
    <section
      aria-labelledby="weekly-progress-title"
      className="enter rounded-sm border border-border bg-surface"
      data-testid="ws-weekly-progress"
    >
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-2 sm:px-5">
        <h2
          id="weekly-progress-title"
          className="font-display text-base font-medium tracking-tight"
        >
          Weekly progress vs plan
        </h2>
        {current ? (
          <span
            className={cn("text-xs font-medium", overall < 0 ? "text-warning" : "text-fg-muted")}
            data-testid="ws-progress-overall"
          >
            Overall: {current.totalDone}/{current.totalPlanned} lectures · {gap(overall)}
          </span>
        ) : (
          <span className="text-xs text-fg-muted">Starts {formatDay(weeks[0].start)}</span>
        )}
      </header>
      <div className="overflow-x-auto px-4 pb-4 sm:px-5">
        <table className="w-full min-w-[34rem] text-sm">
          <caption className="sr-only">
            Lectures done each week (Saturday to Friday) against the plan as made on the start day,
            with the running total and that week&apos;s exams.
          </caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-fg-muted">
              <th scope="col" className="py-2 pr-3 font-medium">
                Week
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Done / planned
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Running total
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Daily exams
              </th>
              <th scope="col" className="py-2 font-medium">
                Weekly exam
              </th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => {
              const upcoming = w.status === "upcoming";
              const target = w.status === "current" ? w.plannedToDate : w.planned;
              const diff = w.totalDone - w.totalPlanned;
              return (
                <tr
                  key={w.start}
                  className={cn(
                    "border-b border-border last:border-0",
                    upcoming && "text-fg-subtle",
                    w.status === "current" && "bg-mark-soft/50",
                  )}
                  data-testid="ws-progress-week"
                  data-status={w.status}
                >
                  <th scope="row" className="py-2 pr-3 text-left font-normal whitespace-nowrap">
                    {range(w)}
                    {w.status === "current" ? (
                      <span className="ml-2 text-xs font-medium text-mark">This week</span>
                    ) : null}
                  </th>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {upcoming ? `– / ${w.planned}` : `${w.done} / ${target}`}
                    {w.status === "current" && w.plannedToDate !== w.planned ? (
                      <span className="block text-[11px] text-fg-muted">
                        of {w.planned} this week
                      </span>
                    ) : null}
                  </td>
                  <td
                    className={cn(
                      "py-2 pr-3 text-xs whitespace-nowrap",
                      !upcoming && diff < 0 ? "text-warning" : "text-fg-muted",
                    )}
                  >
                    {upcoming ? "" : `${w.totalDone}/${w.totalPlanned} · ${gap(diff)}`}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {upcoming ? "" : w.dailyExams}
                  </td>
                  <td className="py-2 text-xs whitespace-nowrap">
                    {w.weeklyExam ? (
                      w.weeklyExam.score !== null && w.weeklyExam.total !== null ? (
                        `${w.weeklyExam.score}/${w.weeklyExam.total}`
                      ) : (
                        "Taken"
                      )
                    ) : upcoming ? (
                      ""
                    ) : (
                      <span className="text-fg-muted">Not taken</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
