import { formatDay } from "@/components/workstation/format";
import { cn } from "@/lib/utils";
import { formatScore } from "@/lib/workstation/exam";
import type { DayMetrics, WeekProgress } from "@/lib/workstation/progress";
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

const hours = (minutes: number) => {
  const h = minutes / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
};

/** The columns compared, each "done / planned". */
const COLUMNS: {
  key: string;
  label: string;
  value: (m: DayMetrics) => number;
  show: (n: number) => string;
}[] = [
  { key: "lectures", label: "Lectures", value: (m) => m.lectures, show: String },
  { key: "math", label: "Math h", value: (m) => m.mathHours, show: String },
  { key: "words", label: "Words", value: (m) => m.words, show: String },
  { key: "daily", label: "Daily exams", value: (m) => m.dailyExams, show: String },
  { key: "exams", label: "Mocks/finals", value: (m) => m.exams, show: String },
  { key: "hours", label: "Study h", value: (m) => m.minutes, show: hours },
];

/**
 * Week by week (Saturday–Friday): what was done against the plan, for
 * lectures, Math hours, words, exams and study hours, with the mock
 * test's score. The plan is the one made on the day it was last laid out.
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
          Week by week: planned vs done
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
        <table className="w-full min-w-[46rem] text-sm">
          <caption className="sr-only">
            Each week (Saturday to Friday): what was done against the plan, for lectures, Math
            hours, vocabulary words, exams and study hours; the current week against the plan up to
            today.
          </caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-fg-muted">
              <th scope="col" className="py-2 pr-3 font-medium">
                Week
              </th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col" className="py-2 pr-3 text-right font-medium">
                  {c.label}
                </th>
              ))}
              <th scope="col" className="py-2 font-medium">
                Mock score
              </th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => {
              const upcoming = w.status === "upcoming";
              const target = w.status === "current" ? w.compare.plannedToDate : w.compare.planned;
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
                      <span className="block text-xs font-medium text-mark">
                        This week, to date
                      </span>
                    ) : null}
                  </th>
                  {COLUMNS.map((c) => {
                    const done = c.value(w.compare.done);
                    const planned = c.value(target);
                    const short = !upcoming && done < planned;
                    return (
                      <td
                        key={c.key}
                        className={cn(
                          "py-2 pr-3 text-right font-mono whitespace-nowrap tabular-nums",
                          short && "text-warning",
                        )}
                        data-testid={`ws-week-${c.key}`}
                      >
                        {upcoming
                          ? c.show(c.value(w.compare.planned))
                          : `${c.show(done)} / ${c.show(planned)}`}
                        {w.status === "current" &&
                        c.value(w.compare.plannedToDate) !== c.value(w.compare.planned) ? (
                          <span className="block text-[11px] text-fg-muted">
                            of {c.show(c.value(w.compare.planned))}
                          </span>
                        ) : null}
                      </td>
                    );
                  })}
                  <td className="py-2 text-xs whitespace-nowrap">
                    {w.mocks.length > 0 ? (
                      w.mocks
                        .map((m) =>
                          m.score !== null && m.total !== null
                            ? `${formatScore(m.score)}/${m.total}`
                            : "Taken",
                        )
                        .join(" · ")
                    ) : !upcoming && target.exams > 0 ? (
                      <span className="text-fg-muted">Not taken</span>
                    ) : null}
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
