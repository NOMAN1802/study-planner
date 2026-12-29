import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import {
  KIND_TEXT,
  daysBetween,
  formatDay,
  isExam,
  plural,
  secondaryLink,
} from "@/components/workstation/format";
import { LectureLinks } from "@/components/workstation/lecture-links";
import { NowNext, type ChainStep, type NowNextSession } from "@/components/workstation/now-next";
import { TodayExam } from "@/components/workstation/today-exam";
import { ItemDone } from "@/components/workstation/item-done";
import { TopicDone } from "@/components/workstation/topic-done";
import type { ExamChoices } from "@/lib/workstation/exam-server";
import { Bar, Stat, StatStrip } from "@/components/workstation/ws-header";
import { cn } from "@/lib/utils";
import {
  DAY_START_MIN,
  FRIDAY,
  THURSDAY,
  formatMinute,
  studyCyclesByWeekday,
  weekCycles,
} from "@/lib/workstation/routine";
import { DRILLS } from "@/lib/workstation/bcs-52-plan";
import type { PlanItem } from "@/lib/workstation/schedule";
import { weekdayOf } from "@/lib/planner";
import {
  clock,
  dayType,
  daySessions,
  hoursLabel,
  itemTimes,
  nowAndNext,
  studyLoad,
  type PlannedSession,
} from "@/lib/workstation/session-reminders";
import { aheadSteps, todayProgress, type AheadStep, type TodayItem } from "@/lib/workstation/today";
import type { WorkstationData } from "@/lib/workstation/server";

export function TodayTab({ data, exam }: { data: WorkstationData; exam: ExamChoices | null }) {
  const { schedule, now, plan, subjects, slots } = data;
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const topicById = new Map(subjects.flatMap((s) => s.topics.map((t) => [t.id, t] as const)));

  const started = now.dayKey >= plan.startDay;
  // Before the plan starts: a preview of the first day, nothing to tick yet.
  const items: (PlanItem & Partial<TodayItem>)[] = started
    ? data.today
    : (schedule.days[0]?.items ?? []);
  const progress = todayProgress(data.today);
  // Extra time: once today's lectures, their question bank and daily exam are
  // done (or the whole day, on a day without lectures), the next lecture in the
  // plan unlocks, to study ahead.
  const dueIds = new Set((exam?.topics ?? []).filter((t) => t.dailyDue).map((t) => t.id));
  const waiting = started ? aheadSteps(data.today, data.extraToday, (id) => dueIds.has(id)) : [];
  const offerExtra = started && waiting.length === 0;

  const capacity = studyCyclesByWeekday(slots, data.isHoliday);
  const rest = started && data.isRestDay;
  const todayTarget = rest ? 0 : capacity[now.weekday];
  const weekDone = data.week.reduce((n, d) => n + (data.cyclesByDay[d] ?? 0), 0);
  const weekTarget = weekCycles(slots);
  const dayNumber = daysBetween(plan.startDay, now.dayKey) + 1;
  const totalDays = plan.learningDays + plan.revisionDays;

  // The day's timetable (the printed routine for an office day, an off day, a
  // Friday, a revision day): when each item is studied.
  // The day's বিরচন list opens in the lecture book, on its page.
  const drill = DRILLS[now.dayKey];
  const drillTopic = drill
    ? subjects.flatMap((s) => s.topics).find((t) => t.title === drill.book && t.book)
    : undefined;
  const type = dayType({
    day: now.dayKey,
    phase:
      schedule.days.find((d) => d.day === now.dayKey)?.phase === "revision"
        ? "revision"
        : "learning",
    holiday: data.isHoliday,
    friday: now.weekday === FRIDAY,
    thursday: now.weekday === THURSDAY,
  });
  const times = itemTimes(type, items);
  const dailyExamsDue = (exam?.topics ?? []).filter((t) => t.dailyDue).map((t) => t.lecture);
  const sessions = rest
    ? []
    : daySessions(type, items).filter(
        (x) => x.items.length > 0 || (x.kind === "exams" && dailyExamsDue.length > 0),
      );
  const inDay = (min: number) => (min < DAY_START_MIN ? min + 24 * 60 : min);
  const lengthOf = (x: { startMin: number; endMin: number }) => hoursLabel(x.endMin - x.startMin);
  const linesOf = (x: PlannedSession, its: readonly PlanItem[]) =>
    x.kind === "exams" ? dailyExamsDue : x.items.map((n) => its[n].label);
  const asSlot = (x: PlannedSession, its: readonly PlanItem[]): NowNextSession => ({
    title: x.title,
    startMin: x.startMin,
    endMin: x.endMin,
    lines: linesOf(x, its),
  });

  // Now and next: by the clock, in today's timetable; once today's sessions are
  // over, the first session of the next study day.
  const load = rest
    ? null
    : (() => {
        const l = studyLoad(type, items, { dailyExam: dailyExamsDue.length > 0 });
        return { sessions: l.sessions, hours: hoursLabel(l.minutes) };
      })();
  const position = nowAndNext(sessions, now.minute);
  const nextDay = schedule.days.find((d) => d.day > now.dayKey && d.items.length > 0);
  const tomorrow =
    !position.next && nextDay
      ? (() => {
          const t = dayType({
            day: nextDay.day,
            phase: nextDay.phase === "revision" ? "revision" : "learning",
            holiday: plan.holidays.includes(nextDay.day),
            friday: weekdayOf(nextDay.day) === FRIDAY,
            thursday: weekdayOf(nextDay.day) === THURSDAY,
          });
          const first = daySessions(t, nextDay.items).find(
            (x) => x.kind !== "exams" && x.items.length > 0,
          );
          return first
            ? {
                day: nextDay.day,
                session: {
                  title: first.title,
                  startMin: first.startMin,
                  endMin: first.endMin,
                  lines: first.items.map((n) => nextDay.items[n].label),
                },
              }
            : null;
        })()
      : null;
  // Each of today's lectures, step by step: video, book, question bank, daily exam.
  const allSessions = rest ? [] : daySessions(type, items);
  const isNow = (x: PlannedSession) =>
    inDay(x.startMin) <= inDay(now.minute) && inDay(now.minute) < inDay(x.endMin);
  const span = (x: PlannedSession) => `${clock(x.startMin)}–${clock(x.endMin)}`;
  const chains = started
    ? items.flatMap((item, n) => {
        if (item.kind !== "topic" || !item.topicId) return [];
        const topicDone = item.done === true;
        const qbank = items.filter((i) => i.kind === "revision");
        const step = (label: string, x: PlannedSession | undefined, done: boolean): ChainStep[] =>
          x ? [{ label, time: span(x), state: done ? "done" : isNow(x) ? "now" : "todo" }] : [];
        const at = (kind: string) =>
          allSessions.find((x) => x.kind === kind && x.items.includes(n)) ??
          (kind === "qbank" ? allSessions.find((x) => x.kind === "qbank") : undefined);
        const steps: ChainStep[] = [
          ...step("Video", at("video"), topicDone),
          ...step("Book", at("book"), topicDone),
          ...step(
            "Question bank",
            at("qbank"),
            qbank.length > 0 && qbank.every((i) => i.done === true),
          ),
          {
            label: "Daily exam",
            time: "any time after it, until you sleep the day after",
            state: topicDone && !dueIds.has(item.topicId) ? "done" : "todo",
          },
        ];
        return [{ lecture: item.label, steps }];
      })
    : [];

  return (
    <div className="flex flex-col gap-4">
      <StatStrip>
        <Stat
          label="Today"
          value={`${data.doneToday}/${todayTarget}`}
          detail="study hours ticked done"
          testId="ws-today-cycles"
        />
        <Stat
          label="This week"
          value={`${weekDone}/${weekTarget}`}
          detail={`${formatDay(data.week[0])} – ${formatDay(data.week[6])}`}
          testId="ws-week-cycles"
        />
        <Stat
          label={started ? "Plan day" : "Plan starts"}
          value={
            started ? `${Math.min(dayNumber, totalDays)}/${totalDays}` : formatDay(plan.startDay)
          }
          detail={
            started
              ? dayNumber <= plan.learningDays
                ? "Learning phase"
                : "Revision phase"
              : `in ${plural(daysBetween(now.dayKey, plan.startDay), "day")}`
          }
        />
        <Stat
          label="Buffer"
          value={`${schedule.bufferDays >= 0 ? "+" : ""}${schedule.bufferDays}`}
          detail={`${schedule.bufferDays >= 0 ? "spare days" : "days behind"} · lectures end ${
            schedule.projectedLearningEnd ? formatDay(schedule.projectedLearningEnd) : "–"
          }`}
          tone={schedule.bufferDays < 0 ? "warning" : "accent"}
          testId="ws-buffer"
        />
      </StatStrip>

      {started ? (
        <NowNext
          now={position.now ? asSlot(position.now, items) : null}
          next={position.next ? asSlot(position.next, items) : null}
          tomorrow={tomorrow}
          chains={chains}
          load={load}
          lecturesEnd={schedule.projectedLearningEnd}
          bufferDays={schedule.bufferDays}
        />
      ) : null}

      {exam && exam.bankSize > 0 ? <TodayExam choices={exam} /> : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <section
          aria-labelledby="up-next-title"
          className="enter min-w-0 rounded-sm border border-border bg-surface"
        >
          <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-2 sm:px-5">
            <h2 id="up-next-title" className="font-display text-base font-medium tracking-tight">
              {!started
                ? `First day · ${formatDay(plan.startDay)}`
                : rest
                  ? "Rest day"
                  : progress.complete
                    ? "Study session complete"
                    : "Today's study"}
            </h2>
          </header>
          {started && progress.complete && !rest ? (
            <div
              className="flex items-start gap-3 border-t border-border px-4 py-4 sm:px-5"
              role="status"
              data-testid="ws-session-complete"
            >
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
              <div>
                <p className="text-sm font-medium text-fg">
                  All {plural(items.length, "item")} done · {plural(progress.done, "hour")} of study
                </p>
                <p className="mt-0.5 text-xs text-fg-muted">
                  {formatDay(now.dayKey, { weekday: "long" })}. Untick an item below if it
                  isn&apos;t finished yet.
                </p>
              </div>
            </div>
          ) : null}
          {items.length === 0 ? (
            <p className="p-4 text-sm text-fg-muted">
              {rest
                ? "No study today: a rest day. The plan carries on tomorrow."
                : todayTarget === 0
                  ? "No study slots in today's routine"
                  : "Nothing planned for today. Rest well."}
            </p>
          ) : (
            <ul className="divide-y divide-border" aria-label="Today's study items">
              {items.map((item, i) => {
                const topic = item.topicId ? topicById.get(item.topicId) : undefined;
                const subject = item.subjectId ? subjectById.get(item.subjectId) : undefined;
                const done = started && item.done === true;
                return (
                  <li
                    key={item.key ?? `${item.kind}-${item.topicId ?? item.subjectId ?? ""}-${i}`}
                    className="flex items-start gap-3 px-4 py-3"
                    data-testid="ws-item"
                    data-done={done ? "true" : undefined}
                  >
                    {!started ? (
                      <span
                        className="mt-2 size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: subject?.color ?? "var(--fg-subtle)" }}
                        aria-hidden
                      />
                    ) : item.via === "topic" && topic ? (
                      <TopicDone id={topic.id} title={topic.title} done={topic.done} />
                    ) : item.via === "check" && item.key ? (
                      <ItemDone
                        itemKey={item.key}
                        cycles={item.cycles}
                        label={item.label}
                        done={done}
                      />
                    ) : (
                      <input
                        type="checkbox"
                        checked={done}
                        disabled
                        aria-label={
                          done ? `${item.label}: result recorded` : `${item.label}: not taken yet`
                        }
                        title="Ticked once the result is recorded"
                        className="mt-0.5 size-4 shrink-0 rounded-sm accent-(--accent)"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-sm font-medium",
                          done ? "text-fg-subtle line-through" : "text-fg",
                        )}
                      >
                        {item.label}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-fg-muted">
                        <span>{KIND_TEXT[item.kind]}</span>
                        <span className="font-mono tabular-nums">
                          {times[i] || (item.cycles === 0 ? "" : plural(item.cycles, "hour"))}
                        </span>
                        {item.kind === "drill" && drill && drillTopic ? (
                          <a
                            href={`/work-station/book/${drillTopic.id}#page=${drill.page}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-accent hover:underline"
                          >
                            Open the list (page {drill.page})
                          </a>
                        ) : null}
                        {item.kind === "revision" && topic ? (
                          <Link
                            href={`/work-station/practice?${new URLSearchParams({
                              topic: topic.id,
                              n: "all",
                              from: "today",
                              ...(item.range ? { r: `${item.range.from}-${item.range.to}` } : {}),
                            }).toString()}`}
                            className="text-accent hover:underline"
                          >
                            Solve
                          </Link>
                        ) : null}
                        {item.kind === "weekly-revision" || /archive/i.test(item.label) ? (
                          <Link
                            href="/work-station/mistakes"
                            className="text-accent hover:underline"
                          >
                            Mistakes
                          </Link>
                        ) : null}
                        {topic &&
                        (item.kind === "topic" || item.kind === "daily" || item.kind === "side") ? (
                          <LectureLinks
                            parts={topic.parts}
                            topicId={topic.id}
                            book={topic.book}
                            questions={topic.questions}
                            from="today"
                          />
                        ) : null}
                      </p>
                    </div>
                    {started && isExam(item.kind) && !done ? (
                      <Link href="/work-station/exams" className={secondaryLink}>
                        Record score
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {started && !offerExtra && data.nextLectureId ? (
            <p
              className="border-t border-border px-4 py-3 text-xs text-fg-muted sm:px-5"
              data-testid="ws-ahead-locked"
            >
              Study ahead: the next lecture unlocks once today&apos;s {listSteps(waiting)}{" "}
              {waiting.length > 1 ? "are" : "is"} done.
            </p>
          ) : null}
          {started && (offerExtra || data.extraToday.length > 0) ? (
            <ExtraLectures
              ids={[
                ...data.extraToday,
                ...(offerExtra && data.nextLectureId ? [data.nextLectureId] : []),
              ]}
              topicById={topicById}
              subjectById={subjectById}
              behind={schedule.bufferDays < 0 ? -schedule.bufferDays : 0}
            />
          ) : null}
        </section>

        <section
          aria-labelledby="timeline-title"
          className="enter min-w-0 rounded-sm border border-border bg-surface"
          style={{ "--enter-index": 1 } as CSSProperties}
        >
          <header className="flex min-h-11 items-center justify-between px-4 pt-3 pb-2 sm:px-5">
            <h2 id="timeline-title" className="font-display text-base font-medium tracking-tight">
              Routine ·{" "}
              {formatDay(now.dayKey, { weekday: "long", day: undefined, month: undefined })}
              {rest ? " · Rest day" : data.isHoliday ? " · Holiday" : ""}
            </h2>
            <span className="sr-only">
              Study days run from {formatMinute(DAY_START_MIN)} to {formatMinute(DAY_START_MIN)} the
              next morning.
            </span>
            <span className="font-mono text-xs text-fg-muted tabular-nums">
              {formatMinute(now.minute)}
            </span>
          </header>
          {sessions.length === 0 ? (
            <p className="p-4 text-sm text-fg-muted">Nothing planned in today&apos;s routine.</p>
          ) : (
            <ol className="flex flex-col gap-1 p-3" aria-label="Today's routine">
              {sessions.map((x) => {
                const isNow =
                  x.kind !== "exams" &&
                  inDay(x.startMin) <= inDay(now.minute) &&
                  inDay(now.minute) < inDay(x.endMin);
                const done = started && x.items.length > 0 && x.items.every((n) => items[n].done);
                const lines = linesOf(x, items);
                return (
                  <li
                    key={`${x.startMin}-${x.kind}`}
                    className={cn(
                      "rounded-sm border px-3 py-2",
                      isNow ? "border-mark bg-mark-soft" : "border-transparent",
                    )}
                    aria-current={isNow ? "time" : undefined}
                    data-testid="ws-session"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span
                        className={cn(
                          "inline-flex items-center gap-2 font-medium",
                          done && "text-fg-subtle line-through",
                        )}
                      >
                        {x.title}
                        {x.nextMorning ? (
                          <span className="rounded-sm bg-surface-2 px-1.5 py-px text-[11px] font-normal text-fg-muted">
                            next morning
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-fg-muted tabular-nums">
                        {x.kind === "exams" ? (
                          "any time"
                        ) : (
                          <>
                            {clock(x.startMin)}–{clock(x.endMin)}
                            <span className="ml-1.5 text-fg-subtle">· {lengthOf(x)}</span>
                          </>
                        )}
                      </span>
                    </div>
                    <ul className="mt-1 flex flex-col gap-0.5">
                      {lines.map((l) => (
                        <li
                          key={l}
                          className={cn("truncate text-xs text-fg-muted", done && "line-through")}
                        >
                          {l}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ol>
          )}
          <div className="border-t border-border px-4 py-3">
            <div className="mb-1 flex justify-between text-xs text-fg-muted">
              <span>Today</span>
              <span className="font-mono tabular-nums">
                {data.doneToday}/{todayTarget}
              </span>
            </div>
            <Bar value={data.doneToday} max={todayTarget} />
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * Once today's lectures are done: lectures studied on top of them (ticked, can be
 * unticked) and the next lecture in the plan, to study with extra time. Ticking
 * it marks it done today, so the plan moves forward and the one after appears.
 * When the plan is behind, the same list is how to catch up.
 */
function ExtraLectures({
  ids,
  topicById,
  subjectById,
  behind,
}: {
  ids: readonly string[];
  /** Days the lectures run past the learning phase (0 when on time). */
  behind: number;
  topicById: ReadonlyMap<string, WorkstationData["subjects"][number]["topics"][number]>;
  subjectById: ReadonlyMap<string, WorkstationData["subjects"][number]>;
}) {
  const subjectOf = new Map(
    [...subjectById.values()].flatMap((s) => s.topics.map((t) => [t.id, s] as const)),
  );
  const topics = ids.flatMap((id) => topicById.get(id) ?? []);
  if (topics.length === 0) return null;
  return (
    <section
      aria-labelledby="extra-title"
      className="border-t border-border"
      data-testid="ws-extra"
    >
      <header className="px-4 pt-3 pb-1 sm:px-5">
        <h3 id="extra-title" className="text-sm font-medium text-fg">
          {behind > 0
            ? `${plural(behind, "day")} behind: catch up with the next lecture`
            : "Extra time? Study the next lecture"}
        </h3>
        <p className="mt-0.5 text-xs text-fg-muted">
          Tick it once it&apos;s done: it counts for today and the plan moves forward.
        </p>
      </header>
      <ul className="divide-y divide-border" aria-label="Extra lectures">
        {topics.map((topic) => {
          const subject = subjectOf.get(topic.id);
          return (
            <li
              key={topic.id}
              className="flex items-start gap-3 px-4 py-3"
              data-testid="ws-extra-item"
              data-done={topic.done ? "true" : undefined}
            >
              <TopicDone id={topic.id} title={topic.title} done={topic.done} />
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "text-sm font-medium",
                    topic.done ? "text-fg-subtle line-through" : "text-fg",
                  )}
                >
                  {topic.title}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-fg-muted">
                  <span>{topic.done ? "Extra lecture" : (subject?.name ?? "Lecture")}</span>
                  <span className="font-mono tabular-nums">{plural(topic.estCycles, "hour")}</span>
                  <LectureLinks
                    parts={topic.parts}
                    topicId={topic.id}
                    book={topic.book}
                    questions={topic.questions}
                    from="today"
                  />
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** "lecture, question bank and daily exam" */
function listSteps(steps: readonly AheadStep[]) {
  return steps.length > 1 ? `${steps.slice(0, -1).join(", ")} and ${steps.at(-1)}` : steps[0];
}
