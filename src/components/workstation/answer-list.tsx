"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { OPTION_LETTERS, type AnswerRecord, type ArchiveKind } from "@/lib/workstation/exam";
import type { ExamQuestion } from "@/lib/workstation/exam-server";
import { cn } from "@/lib/utils";

const FILTERS: readonly { kind: ArchiveKind | "all"; label: string }[] = [
  { kind: "all", label: "All" },
  { kind: "correct", label: "Correct" },
  { kind: "wrong", label: "Wrong" },
  { kind: "blank", label: "Unanswered" },
];

/** Answered questions with the right option marked, all of them or only one kind. */
export function AnswerList({
  questions,
  records,
  filter: withFilter = true,
}: {
  questions: readonly ExamQuestion[];
  records: readonly AnswerRecord[];
  filter?: boolean;
}) {
  const [filter, setFilter] = useState<ArchiveKind | "all">("all");
  const chosen = new Map(records.map((r) => [r.id, r.chosen]));
  const all = questions.map((q, i) => {
    const mine = chosen.get(q.id) ?? null;
    const kind: ArchiveKind = mine === null ? "blank" : mine === q.answer ? "correct" : "wrong";
    return { q, i, mine, kind };
  });
  const of = (kind: ArchiveKind | "all") =>
    kind === "all" ? all : all.filter((x) => x.kind === kind);
  const shown = of(filter);

  return (
    <>
      {withFilter ? (
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2 text-sm">
          {FILTERS.map((f) => (
            <button
              key={f.kind}
              type="button"
              aria-pressed={filter === f.kind}
              onClick={() => setFilter(f.kind)}
              className={cn(
                "rounded-sm border px-2.5 py-1.5",
                filter === f.kind
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border text-fg-muted hover:text-fg",
              )}
            >
              {f.label} <span className="font-mono text-xs tabular-nums">{of(f.kind).length}</span>
            </button>
          ))}
        </div>
      ) : null}
      <ol className="flex flex-col gap-3" aria-label="Answers">
        {shown.map(({ q, i, mine, kind }) => {
          const right = kind === "correct";
          return (
            <li
              key={q.id}
              className="rounded-sm border border-border bg-surface p-4"
              data-testid="exam-review-question"
            >
              <p className="mb-3 flex items-start gap-2 text-sm font-medium">
                <span
                  className={cn(
                    "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full",
                    mine === null
                      ? "bg-surface-2 text-fg-muted"
                      : right
                        ? "bg-accent/15 text-accent"
                        : "bg-danger/15 text-danger",
                  )}
                  aria-label={mine === null ? "Unanswered" : right ? "Correct" : "Wrong"}
                >
                  {mine === null ? (
                    "–"
                  ) : right ? (
                    <Check className="size-3.5" />
                  ) : (
                    <X className="size-3.5" />
                  )}
                </span>
                <span>
                  <span className="mr-2 font-mono text-fg-muted tabular-nums">{i + 1}.</span>
                  {q.text}
                </span>
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {q.options.map((option, j) => {
                  const isAnswer = j === q.answer;
                  const isMine = j === mine;
                  return (
                    <li
                      key={j}
                      className={cn(
                        "rounded-sm border px-3 py-1.5 text-sm",
                        isAnswer
                          ? "border-accent bg-accent/10"
                          : isMine
                            ? "border-danger bg-danger/10"
                            : "border-border text-fg-muted",
                      )}
                    >
                      <span className="mr-1 font-mono">{OPTION_LETTERS[j]}.</span>
                      {option}
                      {isAnswer ? <span className="sr-only"> (correct answer)</span> : null}
                      {isMine && !isAnswer ? <span className="sr-only"> (your answer)</span> : null}
                    </li>
                  );
                })}
              </ul>
              {q.explanation || q.source ? (
                <p className="mt-3 text-xs text-fg-muted">
                  {q.source ? <span className="mr-2 font-medium">[{q.source}]</span> : null}
                  {q.explanation}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </>
  );
}
