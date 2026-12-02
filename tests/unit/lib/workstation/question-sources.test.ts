import { describe, expect, it } from "vitest";
import { BCS_SYLLABUS } from "@/lib/workstation/bcs-syllabus";
import {
  expandQuestionSources,
  questionCount,
  questionSources,
} from "@/lib/workstation/question-sources";

const BANGLA = "Bangla Literature + Grammar";
const titles = BCS_SYLLABUS.find((s) => s.name === BANGLA)!.topics.map((t) => t.title);
const literature = titles.filter((t) => t.startsWith("সাহিত্য"));
const solve = literature.filter((t) => t.includes("প্রশ্ন সলভ সেশন"));
const chapters = literature.filter((t) => !solve.includes(t));

describe("questionSources", () => {
  it("draws the 3 question-solving sessions from Bangla literature 01–13", () => {
    expect(solve).toHaveLength(3);
    expect(chapters).toHaveLength(13);
    for (const lecture of solve) {
      expect(questionSources({ subject: BANGLA, lecture }).map((l) => l.lecture)).toEqual(chapters);
    }
  });

  it("leaves every other lecture on its own questions", () => {
    const own = { subject: BANGLA, lecture: chapters[0] };
    expect(questionSources(own)).toEqual([own]);
    const grammar = { subject: BANGLA, lecture: titles.find((t) => t.startsWith("ব্যাকরণ"))! };
    expect(questionSources(grammar)).toEqual([grammar]);
  });

  it("expands picked lectures without repeats", () => {
    const picked = [
      { subject: BANGLA, lecture: solve[1] },
      { subject: BANGLA, lecture: solve[2] },
      { subject: BANGLA, lecture: chapters[0] },
    ];
    expect(expandQuestionSources(picked)).toHaveLength(13);
  });

  it("counts a borrowing lecture's questions from its sources", () => {
    const countOf = () => 10;
    expect(questionCount({ subject: BANGLA, lecture: solve[0] }, countOf)).toBe(130);
    expect(questionCount({ subject: BANGLA, lecture: chapters[0] }, countOf)).toBe(10);
  });
});
