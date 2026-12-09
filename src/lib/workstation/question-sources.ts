/**
 * Lectures whose questions come from other lectures. The Bangla literature
 * question-solving sessions (সাহিত্য ১৪–১৬) have no chapter in the question
 * bank, so their exams draw from all of Bangla literature (সাহিত্য ০১–১৩).
 * A merged lecture (two videos) also draws on questions filed under its
 * parts' old titles.
 */
import { BCS_SYLLABUS, MERGED_LECTURE_OF } from "@/lib/workstation/bcs-syllabus";
import type { LectureRef } from "@/lib/workstation/exam";

const BANGLA = "Bangla Literature + Grammar";
const LITERATURE = "সাহিত্য";
const SOLVE_SESSION = "প্রশ্ন সলভ সেশন";

const keyOf = (l: LectureRef) => `${l.subject}\u0000${l.lecture}`;

function buildSources(): Map<string, readonly LectureRef[]> {
  const titles = (BCS_SYLLABUS.find((s) => s.name === BANGLA)?.topics ?? [])
    .map((t) => t.title)
    .filter((t) => t.startsWith(LITERATURE));
  const literature = titles
    .filter((t) => !t.includes(SOLVE_SESSION))
    .map((lecture) => ({ subject: BANGLA, lecture }));
  const sources = new Map<string, LectureRef[]>(
    titles
      .filter((t) => t.includes(SOLVE_SESSION))
      .map((lecture) => [keyOf({ subject: BANGLA, lecture }), literature] as const),
  );
  for (const s of BCS_SYLLABUS) {
    for (const [old, merged] of MERGED_LECTURE_OF) {
      if (!s.topics.some((t) => t.title === merged)) continue;
      const key = keyOf({ subject: s.name, lecture: merged });
      const list = sources.get(key) ?? [{ subject: s.name, lecture: merged }];
      list.push({ subject: s.name, lecture: old });
      sources.set(key, list);
    }
  }
  return sources;
}

const SOURCES = buildSources();

/** The lectures whose questions an exam on `lecture` uses (itself, unless it borrows). */
export function questionSources(lecture: LectureRef): readonly LectureRef[] {
  return SOURCES.get(keyOf(lecture)) ?? [lecture];
}

/** The lectures to draw questions from for these lectures, without repeats. */
export function expandQuestionSources(lectures: readonly LectureRef[]): LectureRef[] {
  const out = new Map<string, LectureRef>();
  for (const l of lectures) for (const s of questionSources(l)) out.set(keyOf(s), s);
  return [...out.values()];
}

/** Questions available for a lecture, given the bank's count per lecture. */
export function questionCount(lecture: LectureRef, countOf: (l: LectureRef) => number): number {
  return questionSources(lecture).reduce((n, s) => n + countOf(s), 0);
}
