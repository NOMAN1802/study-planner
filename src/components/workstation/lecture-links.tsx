import { BookOpen, ExternalLink, ListChecks } from "lucide-react";
import Link from "next/link";
import type { LecturePart } from "@/lib/workstation/bcs-syllabus";

/**
 * "Lecture ↗" for a one-video lecture, "Part 1 ↗ Part 2 ↗ …" for a merged one,
 * "Book" when the lecture book has pages for it, and "Question Bank" (practice
 * on this lecture's questions) when the bank has some.
 */
export function LectureLinks({
  parts,
  topicId,
  book,
  questions = 0,
  from,
}: {
  parts: LecturePart[];
  topicId?: string;
  /** Chapters the book pages cover; no link when null. */
  book?: string | null;
  /** Questions in the bank for this lecture; no link when 0. */
  questions?: number;
  /** Page the practice's back link returns to. */
  from?: "today" | "subjects";
}) {
  return (
    <>
      {parts.map((part, i) => (
        <a
          key={part.url}
          href={part.url}
          target="_blank"
          rel="noreferrer"
          title={part.title}
          className="inline-flex items-center gap-1 text-accent hover:underline"
        >
          {parts.length === 1 ? "Lecture" : `Part ${i + 1}`}
          <span className="sr-only">: {part.title}</span>
          <ExternalLink className="size-3" aria-hidden />
        </a>
      ))}
      {topicId && book ? (
        <a
          href={`/work-station/book/${topicId}`}
          target="_blank"
          rel="noreferrer"
          title={`Lecture book: ${book}`}
          className="inline-flex items-center gap-1 text-accent hover:underline"
          data-testid="ws-book"
        >
          <BookOpen className="size-3" aria-hidden />
          Book (PDF)
          <span className="sr-only">: {book}</span>
        </a>
      ) : null}
      {topicId && questions > 0 ? (
        <Link
          href={`/work-station/practice?${new URLSearchParams({
            topic: topicId,
            n: "all",
            ...(from ? { from } : {}),
          }).toString()}`}
          title={`Practice all ${questions} questions of this lecture`}
          className="inline-flex items-center gap-1 text-accent hover:underline"
          data-testid="ws-question-bank"
        >
          <ListChecks className="size-3" aria-hidden />
          Question Bank
          <span className="font-mono text-fg-subtle tabular-nums">{questions}</span>
        </Link>
      ) : null}
    </>
  );
}
