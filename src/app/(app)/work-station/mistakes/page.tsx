import type { Metadata } from "next";
import Link from "next/link";
import { answerArchived } from "@/actions/exam";
import { AnswerList } from "@/components/workstation/answer-list";
import { PracticeRunner } from "@/components/workstation/practice-runner";
import { StationFrame, requireStation } from "@/components/workstation/station-frame";
import { cn } from "@/lib/utils";
import type { ArchiveKind } from "@/lib/workstation/exam";
import { getArchives } from "@/lib/workstation/exam-server";

export const metadata: Metadata = { title: "Exam answers · Study Station" };

/** Questions shown at once; the rest follow once these are solved. */
const PAGE_SIZE = 50;

const LISTS: readonly { kind: ArchiveKind; label: string; empty: string }[] = [
  {
    kind: "wrong",
    label: "Wrong answers",
    empty: "Nothing here. Questions you answer wrong in an exam or a mock collect here.",
  },
  {
    kind: "blank",
    label: "Not attempted",
    empty: "Nothing here. Questions you leave blank in an exam or a mock collect here.",
  },
  {
    kind: "correct",
    label: "Correct answers",
    empty: "Nothing here. Questions you answer correctly in an exam or a mock collect here.",
  },
];

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const hrefFor = (kind: ArchiveKind, subject?: string) =>
  `/work-station/mistakes?${new URLSearchParams({ list: kind, ...(subject ? { subject } : {}) }).toString()}`;

const chip = (active: boolean) =>
  cn(
    "rounded-sm border px-2.5 py-1.5",
    active ? "border-accent bg-accent/10 text-accent" : "border-border text-fg-muted hover:text-fg",
  );

/** Exam questions by their latest answer; the wrong and unanswered ones are solved again here. */
export default async function MistakesPage({ searchParams }: PageProps<"/work-station/mistakes">) {
  const params = await searchParams;
  const { user, data } = await requireStation();
  const archives = await getArchives(user, data.plan.id);
  const list = LISTS.find((l) => l.kind === first(params.list)) ?? LISTS[0];
  const all = archives[list.kind];
  const subjects = [...new Set(all.map((q) => q.subject))].sort();
  const wanted = first(params.subject);
  const subject = subjects.find((s) => s === wanted);
  const matching = subject ? all.filter((q) => q.subject === subject) : all;
  const questions = matching.slice(0, PAGE_SIZE);

  return (
    <StationFrame data={data} section="Exam answers">
      <nav aria-label="Archive" className="flex flex-wrap gap-2 text-sm">
        {LISTS.map((l) => (
          <Link
            key={l.kind}
            href={hrefFor(l.kind)}
            aria-current={l.kind === list.kind ? "page" : undefined}
            className={chip(l.kind === list.kind)}
          >
            {l.label}{" "}
            <span className="font-mono text-xs tabular-nums">{archives[l.kind].length}</span>
          </Link>
        ))}
      </nav>
      {subjects.length > 1 ? (
        <nav aria-label="Subject" className="flex flex-wrap gap-1.5 text-xs">
          <Link
            href={hrefFor(list.kind)}
            aria-current={subject ? undefined : "page"}
            className={chip(!subject)}
          >
            All subjects
          </Link>
          {subjects.map((s) => (
            <Link
              key={s}
              href={hrefFor(list.kind, s)}
              aria-current={s === subject ? "page" : undefined}
              className={chip(s === subject)}
            >
              {s}
            </Link>
          ))}
        </nav>
      ) : null}
      {questions.length === 0 ? (
        <p className="rounded-sm border border-border bg-surface p-4 text-sm text-fg-muted">
          {list.empty}
        </p>
      ) : (
        <>
          {matching.length > questions.length ? (
            <p className="text-sm text-fg-muted">
              The newest {questions.length} of {matching.length}.{" "}
              {list.kind === "correct"
                ? "Pick a subject to see fewer."
                : "Solve these, then reload for more."}
            </p>
          ) : null}
          {list.kind === "correct" ? (
            <AnswerList
              questions={questions}
              records={questions.map((q) => ({ id: q.id, chosen: q.answer }))}
              filter={false}
            />
          ) : (
            <PracticeRunner
              key={questions.map((q) => q.id).join(",")}
              questions={questions.map((q) => ({
                id: q.id,
                text: q.text,
                options: q.options,
                answer: q.answer,
                explanation: q.explanation,
                source: q.source,
                section: q.section,
              }))}
              again={hrefFor(list.kind, subject)}
              onAnswer={answerArchived}
            />
          )}
        </>
      )}
    </StationFrame>
  );
}
