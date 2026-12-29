/**
 * The plan for the 52nd BCS (Special), user's choice of 29 Dec 2026: a
 * 150-mark MCQ (Bangla, English, Bangladesh, International, Math: 30 each,
 * 90 minutes, -0.50 for a wrong answer), assumed on Friday 19 Mar 2027.
 *
 * General Science, ICT, Geography and Morality are not in this exam, and
 * Mental Ability only matters after the MCQ (the 50-mark intelligence test).
 * They are set aside, not deleted: their rows and ticks stay in the database.
 */
import type { LectureRef } from "@/lib/workstation/exam";

export const SET_ASIDE_SUBJECTS: ReadonlySet<string> = new Set([
  "General Science",
  "Computer & ICT",
  "Geography",
  "Morality, Values & Good Governance",
]);
const SET_ASIDE_LECTURE = /^মানসিক দক্ষতা/;

/** Whether a lecture is part of the current exam (see SET_ASIDE_SUBJECTS). */
export function inExam({ subject, lecture }: LectureRef): boolean {
  return !SET_ASIDE_SUBJECTS.has(subject) && !SET_ASIDE_LECTURE.test(lecture);
}

/** The subjects of the MCQ, in the order of a mock's paper: MOCK_SPEC questions are shared equally. */
export const MOCK_SUBJECTS: readonly string[] = [
  "Bangla Literature + Grammar",
  "English Literature + Grammar",
  "Bangladesh Affairs",
  "International Affairs",
  "Math + Mental Ability",
];

/**
 * The order the main lectures are studied in: the four subjects move forward
 * together, so none is left to the end. Math runs beside them (side track).
 * A lecture that is not listed comes before the listed ones.
 */
export const LECTURE_ORDER: readonly string[] = [
  "সাহিত্য ০১: বাংলা সাহিত্যের প্রাচীন যুগ",
  "Grammar 1: Basic & Gerund Participle",
  "০১: বাঙলার প্রাচীন ইতিহাস",
  "০১: আন্তর্জাতিক বিষয়াবলি প্রস্তুতি, বিশ্ব রাজনীতি ও অর্থনীতির মৌলিক ধারণা",
  "সাহিত্য ০২: বাংলা সাহিত্যের মধ্যযুগ-০১",
  "Grammar 2: Identification of Phrases & Clauses",
  "০২: গুরুত্বপূর্ণ স্থাপত্য, পর্যটক ও মুসলমানদের আগমন",
  "সাহিত্য ০৩: বাংলা সাহিত্যের মধ্যযুগ-০২",
  "০২: বৈশ্বিক ইতিহাস-০১",
  "সাহিত্য ০৪: বাংলা সাহিত্যের আধুনিক যুগ-০১",
  "Grammar 3: Determiner, Noun",
  "০৩: মোগল আমল",
  "০৩: বৈশ্বিক ইতিহাস-০২",
  "সাহিত্য ০৫: বাংলা সাহিত্যের আধুনিক যুগ-০২",
  "Grammar 4: Pronoun, Number, Gender",
  "০৪–০৫: ইংরেজ শাসন",
  "সাহিত্য ০৬: বাংলা সাহিত্যের আধুনিক যুগ-০৩",
  "০৪: বৈশ্বিক ইতিহাস-০৩ এবং জাতিসংঘ-০১",
  "Grammar 5: Adjective & Adverb",
  "সাহিত্য ০৭: বাংলা সাহিত্যের আধুনিক যুগ-০৪",
  "০৭: ১৯৪৭ থেকে ভাষা আন্দোলন",
  "সাহিত্য ০৮: বাংলা সাহিত্যের আধুনিক যুগ-০৫",
  "০৫: জাতিসংঘ-০২",
  "Grammar 8: Tense",
  "০৮: যুক্তফ্রন্ট থেকে সত্তরের নির্বাচন",
  "সাহিত্য ০৯: বাংলা সাহিত্যের আধুনিক যুগ-০৬",
  "Grammar 9: Voice",
  "সাহিত্য ১০: বাংলা সাহিত্যের আধুনিক যুগ-০৭",
  "০৬: এশিয়া-০১",
  "০৯: মুক্তিযুদ্ধ-০১",
  "সাহিত্য ১১: বাংলা সাহিত্যের আধুনিক যুগ-০৮",
  "Grammar 6: Preposition-1",
  "০৭: এশিয়া-০২",
  "সাহিত্য ১২: মুক্তিযুদ্ধ ও ভাষা আন্দোলন ভিত্তিক সাহিত্য",
  "১০: মুক্তিযুদ্ধ-০২",
  "Grammar 7: Preposition-2",
  "সাহিত্য ১৩: পত্র-পত্রিকা, উক্তি-পঙক্তি, ছদ্মনাম/উপাধি, বাংলা সাহিত্যে প্রথম",
  "১১: ইতিহাসের পাতা থেকে (১৯৭২ থেকে ২০২৪)",
  "০৮: এশিয়া-০৩",
  "ব্যাকরণ ০১–০২: শব্দের শ্রেণিবিভাগ",
  "Grammar 11: Verb & Right Form of Verb",
  "১৫: সংবিধান-০১",
  "ব্যাকরণ ০৩: ধ্বনি ও বর্ণ",
  "০৯: আমেরিকা, আফ্রিকা ও ওশেনিয়া",
  "Grammar 10: Conditionals",
  "ব্যাকরণ ০৪: ধ্বনির পরিবর্তন",
  "১৬: সংবিধান-০২",
  "১০: পরিবেশ",
  "ব্যাকরণ ০৫: সন্ধি",
  "Grammar 12: Correction",
  "ব্যাকরণ ০৬: সমার্থক শব্দ ও প্রায় সমোচ্চারিত শব্দ",
  "১৭: সংবিধান-০৩",
  "Grammar 13: Conjunction & Sentence",
  "১২–১৩: আন্তর্জাতিক নিরাপত্তা",
  "ব্যাকরণ ১৬: উপসর্গ ও অন্যান্য",
  "১৮: বাংলাদেশের সরকার ও রাজনৈতিক ব্যবস্থা",
  "Grammar 14: Narration",
  "ব্যাকরণ ০৭–০৮: প্রকৃতি প্রত্যয়",
  "১১: আন্তরাষ্ট্রীয় ক্ষমতা সম্পর্ক ও কূটনীতি",
  "ব্যাকরণ ০৯–১০: সমাস",
  "০৬: বাংলাদেশের অর্থনীতি",
  "Grammar 15: Subject-Verb Agreement",
  "ব্যাকরণ ১১: পদ প্রকরণ",
  "14: International Organization-1",
  "১২: বাংলাদেশের শিল্প ও বাণিজ্য",
  "Grammar 16: Phrasal Verb",
  "ব্যাকরণ ১২: বাক্য প্রকরণ",
  "15: International Organization-2",
  "ব্যাকরণ ১৩: বাংলা বানানের নিয়ম",
  "১৪: বাংলাদেশের জনসংখ্যা",
  "Grammar 18: Phrase & Idioms",
  "ব্যাকরণ ১৪: বাক্যশুদ্ধি, প্রয়োগ/অপপ্রয়োগ",
  "16: International Organization-3",
  "১৩: বাংলাদেশের কৃষিজ সম্পদ",
  "Grammar 19: One Word Substitute",
  "ব্যাকরণ ১৫: কারক",
];

/** Studied in December: one English literature lecture is revised every Friday with the week's lectures. */
export const FRIDAY_REVIEW: Readonly<Record<string, string>> = {
  "2027-01-01": "Lit 01: Literary Terms",
  "2027-01-08": "Lit 02: Old & Middle English Period & The Renaissance Period-1",
  "2027-01-15": "Lit 03: The Renaissance Period-2",
  "2027-01-22": "Lit 04: The Renaissance Period-3",
  "2027-01-29": "Lit 05: The Neoclassical Period (1660-1798)",
  "2027-02-05": "Lit 06: The Romantic Period",
  "2027-02-12": "Lit 07: The Victorian Period",
  "2027-02-19": "Lit 08: Modern English Period",
  "2027-02-26": "Lit 09: Modern 2 + Post Modern Period",
  "2027-03-05": "Lit 10: Post Modern Period (1939 – Present)",
};

/** Fridays of the learning phase with a mock test in place of the weekly exam. */
export const FRIDAY_MOCKS: Readonly<Record<string, { size: "HALF" | "FULL"; label: string }>> = {
  "2027-02-05": { size: "HALF", label: "Half mock at 5:45 pm (75 questions, 45 min)" },
  "2027-02-26": { size: "FULL", label: "Full mock at 5:00 pm (150 questions, 90 min)" },
};
