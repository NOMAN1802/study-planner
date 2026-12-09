import { describe, expect, it } from "vitest";
import { BCS_SYLLABUS } from "@/lib/workstation/bcs-syllabus";
import { lectureParts } from "@/lib/workstation/lecture-parts";

describe("lectureParts", () => {
  it("reads stored parts", () => {
    const parts = [
      { title: "Grammar 1.1", url: "https://youtu.be/a" },
      { title: "Grammar 1.2", url: "https://youtu.be/b" },
    ];
    expect(lectureParts(parts, "https://youtu.be/a")).toEqual(parts);
  });

  it("falls back to the single url of older rows", () => {
    expect(lectureParts([], "https://youtu.be/x")).toEqual([
      { title: "Lecture", url: "https://youtu.be/x" },
    ]);
    expect(lectureParts(null, null)).toEqual([]);
  });

  it("drops malformed or non-https parts", () => {
    expect(
      lectureParts(
        [
          { title: "ok", url: "https://youtu.be/ok" },
          { title: "bad", url: "javascript:alert(1)" },
          5,
        ],
        null,
      ),
    ).toEqual([{ title: "ok", url: "https://youtu.be/ok" }]);
  });
});

describe("merged syllabus", () => {
  it("has every video exactly once; split topics are one lecture of two parts", () => {
    const lectures = BCS_SYLLABUS.filter((s) => !s.isDaily).flatMap((s) => s.topics);
    expect(lectures).toHaveLength(154);
    const twoPart = lectures.filter((t) => t.parts.length === 2).map((t) => t.title);
    expect(twoPart).toEqual([
      "Grammar 1: Basic & Gerund Participle",
      "ব্যাকরণ ০১–০২: শব্দের শ্রেণিবিভাগ",
      "ব্যাকরণ ০৭–০৮: প্রকৃতি প্রত্যয়",
      "ব্যাকরণ ০৯–১০: সমাস",
      "গণিত ০১–০২: বাস্তব সংখ্যা ও জটিল সংখ্যা",
      "গণিত ১১–১২: বিন্যাস",
      "গণিত ১৪–১৫: সম্ভাব্যতা",
      "মানসিক দক্ষতা ০৩–০৪: অবস্থান নির্ণয় ও যান্ত্রিক দক্ষতা",
      "১২–১৩: আন্তর্জাতিক নিরাপত্তা",
      "০৪–০৫: ইংরেজ শাসন",
    ]);
    const samas = lectures.find((t) => t.title === "ব্যাকরণ ০৯–১০: সমাস")!;
    expect(samas.parts.map((p) => p.title)).toEqual([
      "Part 1 · ব্যাকরণ ০৯: সমাস-১",
      "Part 2 · ব্যাকরণ ১০: সমাস-২",
    ]);
    expect(lectures.every((t) => t.parts.length <= 2)).toBe(true);
    const urls = BCS_SYLLABUS.flatMap((s) => s.topics.flatMap((t) => t.parts.map((p) => p.url)));
    // 164 lecture videos + 9 vocabulary lectures on 8 videos (Parts 9–10 is one video).
    expect(urls).toHaveLength(173);
    expect(new Set(urls).size).toBe(172);
  });

  it("orders videos by the routine's classes and keeps vocabulary merged", () => {
    const english = BCS_SYLLABUS.find((s) => s.name === "English Literature + Grammar")!;
    const titles = english.topics.map((t) => t.title);
    // Grammar 1.1 and 1.2 are one lecture, right after the literature lectures.
    expect(titles.indexOf("Grammar 1: Basic & Gerund Participle")).toBe(
      titles.indexOf("Lit 10: Post Modern Period (1939 – Present)") + 1,
    );
    // The routine teaches Tense (video 8) before Preposition-1 (video 6).
    expect(titles.indexOf("Grammar 8: Tense")).toBeLessThan(
      titles.indexOf("Grammar 6: Preposition-1"),
    );
    const vocab = BCS_SYLLABUS.find((s) => s.isDaily)!;
    // 9 reference lectures, one per part (the Parts 9–10 video serves two).
    expect(vocab.topics.map((t) => t.title)).toEqual([
      "Vocabulary 01: Part 1",
      "Vocabulary 02: Part 2",
      "Vocabulary 03: Part 4",
      "Vocabulary 04: Part 5",
      "Vocabulary 05: Part 6",
      "Vocabulary 06: Part 7",
      "Vocabulary 07: Part 8",
      "Vocabulary 08: Part 9",
      "Vocabulary 09: Part 10",
    ]);
  });
});
