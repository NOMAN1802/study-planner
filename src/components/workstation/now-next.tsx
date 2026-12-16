import { ArrowRight, CheckCircle2, Circle, PlayCircle } from "lucide-react";
import { formatDay, plural } from "@/components/workstation/format";
import { cn } from "@/lib/utils";
import { clock } from "@/lib/workstation/session-reminders";

export type NowNextSession = { title: string; startMin: number; endMin: number; lines: string[] };

export type ChainStep = { label: string; time: string; state: "done" | "now" | "todo" };

/**
 * The top of Today: the session going on and the one after it (tomorrow's
 * first once today's are over), each lecture's steps from video to daily
 * exam, today's sessions and hours, and when all the lectures end.
 */
export function NowNext({
  now,
  next,
  tomorrow,
  chains,
  load,
  lecturesEnd,
  bufferDays,
}: {
  now: NowNextSession | null;
  next: NowNextSession | null;
  /** Tomorrow's first session, shown when nothing is left today. */
  tomorrow: { day: string; session: NowNextSession } | null;
  chains: { lecture: string; steps: ChainStep[] }[];
  /** Today's study: sessions with work, and their hours ("10 h"). */
  load: { sessions: number; hours: string } | null;
  lecturesEnd: string | null;
  bufferDays: number;
}) {
  const after = next ?? tomorrow?.session ?? null;
  return (
    <section
      aria-labelledby="now-next-title"
      className="enter rounded-sm border border-border bg-surface"
      data-testid="ws-now-next"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-2 sm:px-5">
        <h2 id="now-next-title" className="font-display text-base font-medium tracking-tight">
          Now and next
        </h2>
        <p className="flex flex-wrap gap-x-4 text-xs text-fg-muted">
          {load ? (
            <span data-testid="ws-day-load">
              Today: {plural(load.sessions, "study session")} · {load.hours}
            </span>
          ) : null}
          {lecturesEnd ? (
            <span data-testid="ws-lectures-end">
              All lectures end {formatDay(lecturesEnd)} ·{" "}
              {bufferDays >= 0
                ? plural(bufferDays, "spare day")
                : `${plural(-bufferDays, "day")} behind`}
            </span>
          ) : null}
        </p>
      </header>
      <div className="grid gap-px border-t border-border bg-border sm:grid-cols-2">
        <Slot
          tag="Now"
          session={now}
          empty={after ? "Between sessions" : "Nothing left today"}
          testId="ws-now"
        />
        <Slot
          tag={next ? "Next" : tomorrow ? `Next · ${formatDay(tomorrow.day)}` : "Next"}
          session={after}
          empty="Nothing planned"
          testId="ws-next"
        />
      </div>
      {chains.length > 0 ? (
        <ul className="flex flex-col gap-2 border-t border-border px-4 py-3 sm:px-5">
          {chains.map((c) => (
            <li key={c.lecture} data-testid="ws-chain">
              <p className="truncate text-xs font-medium text-fg">{c.lecture}</p>
              <ol className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
                {c.steps.map((s, i) => (
                  <li key={s.label} className="inline-flex items-center gap-1.5">
                    {i > 0 ? <ArrowRight className="size-3 text-fg-subtle" aria-hidden /> : null}
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5",
                        s.state === "now" && "bg-mark-soft font-medium text-fg",
                        s.state === "done" && "text-fg-subtle",
                        s.state === "todo" && "text-fg-muted",
                      )}
                      aria-current={s.state === "now" ? "step" : undefined}
                    >
                      {s.state === "done" ? (
                        <CheckCircle2 className="size-3 text-accent" aria-label="done" />
                      ) : s.state === "now" ? (
                        <PlayCircle className="size-3" aria-label="now" />
                      ) : (
                        <Circle className="size-3" aria-hidden />
                      )}
                      {s.label}
                      <span className="font-mono tabular-nums">{s.time}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function Slot({
  tag,
  session,
  empty,
  testId,
}: {
  tag: string;
  session: NowNextSession | null;
  empty: string;
  testId: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-surface px-4 py-3 sm:px-5" data-testid={testId}>
      <span className="text-xs text-fg-muted">{tag}</span>
      {session ? (
        <>
          <p className="flex items-baseline justify-between gap-2 text-sm font-medium text-fg">
            <span className="truncate">{session.title}</span>
            <span className="shrink-0 font-mono text-xs font-normal text-fg-muted tabular-nums">
              {clock(session.startMin)}–{clock(session.endMin)}
            </span>
          </p>
          {session.lines.map((l) => (
            <p key={l} className="truncate text-xs text-fg-muted">
              {l}
            </p>
          ))}
        </>
      ) : (
        <p className="text-sm text-fg-muted">{empty}</p>
      )}
    </div>
  );
}
