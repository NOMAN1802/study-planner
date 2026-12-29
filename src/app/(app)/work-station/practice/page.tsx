import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { PracticeRunner } from "@/components/workstation/practice-runner";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPracticeQuestions, lecturesOf } from "@/lib/workstation/exam-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Practice" };

const SIZES = [10, 20, 50];

/** Where the back link goes: Exams by default, or the page the practice was opened from. */
const BACK = {
  exams: { href: "/work-station/exams", label: "Exams" },
  today: { href: "/work-station", label: "Today" },
  subjects: { href: "/work-station/subjects", label: "Subjects" },
} as const;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function PracticePage({ searchParams }: PageProps<"/work-station/practice">) {
  const params = await searchParams;
  const raw = params.topic;
  const topicIds = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter(
    (v) => z.uuid().safeParse(v).success,
  );
  const rawN = first(params.n);
  const n = Number(rawN);
  const count: number | "all" = rawN === "all" ? "all" : SIZES.includes(n) ? n : 20;
  const fromKey = first(params.from);
  const from = fromKey === "today" || fromKey === "subjects" ? fromKey : undefined;
  const back = BACK[from ?? "exams"];

  const user = await requireUser();
  const plan = await prisma.studyPlan.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  const lectures = plan ? await lecturesOf(user, plan.id, topicIds) : [];
  // "78-200": that part of a lecture's bank, in book order (a morning's share).
  const rawRange = first(params.r);
  const range = count === "all" ? /^(\d{1,4})-(\d{1,4})$/.exec(rawRange ?? "") : null;
  const all = await getPracticeQuestions(user, lectures, count);
  const questions = range ? all.slice(Math.max(0, Number(range[1]) - 1), Number(range[2])) : all;
  const hrefFor = (c: number | "all") =>
    `/work-station/practice?${new URLSearchParams([
      ...topicIds.map((t) => ["topic", t]),
      ["n", String(c)],
      ...(from ? [["from", from]] : []),
    ]).toString()}`;
  const title = lectures.length === 1 ? lectures[0].lecture : null;

  return (
    <div className="enter mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={back.href}
            className="mb-1 inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            {back.label}
          </Link>
          {title ? (
            <h1 className="font-display text-lg font-medium tracking-tight">{title}</h1>
          ) : null}
          <p className="text-sm text-fg-muted">
            {title
              ? "Question bank"
              : `${lectures.length} ${lectures.length === 1 ? "topic" : "topics"}`}{" "}
            · {range ? `questions ${range[1]}–${range[2]}` : `${questions.length} questions`}
          </p>
        </div>
        {lectures.length > 0 ? (
          <nav aria-label="How many questions" className="flex items-center gap-1 text-xs">
            {[...SIZES, "all" as const].map((c) => (
              <Link
                key={c}
                href={hrefFor(c)}
                aria-current={c === count && !range ? "page" : undefined}
                className={cn(
                  "rounded-sm border px-2 py-1",
                  c === count && !range
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-border text-fg-muted hover:text-fg",
                )}
              >
                {c === "all" ? "All" : `${c} random`}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
      {questions.length === 0 ? (
        <p className="rounded-sm border border-border bg-surface p-4 text-sm text-fg-muted">
          No questions for the topics picked. Go back and pick topics that have questions.
        </p>
      ) : (
        <PracticeRunner
          key={questions.map((q) => q.id).join(",")}
          questions={questions.map((q) => ({
            id: q.id,
            text: q.text,
            options: q.options,
            answer: q.answer ?? 0,
            explanation: q.explanation,
            source: q.source,
            section: q.section,
          }))}
          again={hrefFor(count)}
        />
      )}
    </div>
  );
}
