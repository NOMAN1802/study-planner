/**
 * The plan for the 52nd BCS (Special), user's choice of 29 Dec 2026: a
 * 150-mark MCQ (Bangla, English, Bangladesh, International, Math: 30 each,
 * 90 minutes, -0.50 for a wrong answer), assumed on Friday 19 Mar 2027.
 *
 * General Science, ICT, Geography and Morality are not in this exam, and
 * Mental Ability only matters after the MCQ (the 50-mark intelligence test).
 * They are set aside, not deleted: their rows and ticks stay in the database.
 */
import { weekdayOf } from "@/lib/planner";
import type { LectureRef } from "@/lib/workstation/exam";
import { SATURDAY } from "@/lib/workstation/routine";

export const SET_ASIDE_SUBJECTS: ReadonlySet<string> = new Set([
  "General Science",
  "Computer & ICT",
  "Geography",
  "Morality, Values & Good Governance",
]);
/** Mental Ability is a separate test after the MCQ; the literature question-solving videos are extra. */
const SET_ASIDE_LECTURE = /^(মানসিক দক্ষতা|সাহিত্য ১[৪৫৬])/;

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

/** First day of the plan: everything from the beginning (user, 31 Dec 2026). */
export const PLAN_FROM = "2027-01-01";

/**
 * The order the lectures are studied in: by P2A lecture number within each
 * subject (the lectures build on each other), LECTURE_COUNTS a day. Usually
 * Saturday and Wednesday Bangla, Sunday and Thursday English grammar, Monday
 * Bangladesh, Tuesday International; Friday takes the week's second Bangladesh
 * and International (later Bangla) lectures and one of English literature.
 * Lectures of two videos fall on a Friday or a holiday: an office day has one
 * hour for a video. Math runs beside them every night, in MATH_ORDER.
 */
export const LECTURE_ORDER: readonly string[] = [
  "ব্যাকরণ ০১–০২: শব্দের শ্রেণিবিভাগ",
  "Grammar 1: Basic & Gerund Participle",
  "ব্যাকরণ ০৩: ধ্বনি ও বর্ণ",
  "Grammar 2: Identification of Phrases & Clauses",
  "০১: বাঙলার প্রাচীন ইতিহাস",
  "০১: আন্তর্জাতিক বিষয়াবলি প্রস্তুতি, বিশ্ব রাজনীতি ও অর্থনীতির মৌলিক ধারণা",
  "ব্যাকরণ ০৪: ধ্বনির পরিবর্তন",
  "Grammar 3: Determiner, Noun",
  "০২: গুরুত্বপূর্ণ স্থাপত্য, পর্যটক ও মুসলমানদের আগমন",
  "০২: বৈশ্বিক ইতিহাস-০১",
  "Lit 01: Literary Terms",
  "ব্যাকরণ ০৫: সন্ধি",
  "Grammar 4: Pronoun, Number, Gender",
  "০৩: মোগল আমল",
  "০৩: বৈশ্বিক ইতিহাস-০২",
  "ব্যাকরণ ০৬: সমার্থক শব্দ ও প্রায় সমোচ্চারিত শব্দ",
  "Grammar 5: Adjective & Adverb",
  "০৪–০৫: ইংরেজ শাসন",
  "Lit 02: Old & Middle English Period & The Renaissance Period-1",
  "০৪: বৈশ্বিক ইতিহাস-০৩ এবং জাতিসংঘ-০১",
  "Grammar 6: Preposition-1",
  "০৬: বাংলাদেশের অর্থনীতি",
  "০৫: জাতিসংঘ-০২",
  "০৭: ১৯৪৭ থেকে ভাষা আন্দোলন",
  "Grammar 7: Preposition-2",
  "ব্যাকরণ ০৭–০৮: প্রকৃতি প্রত্যয়",
  "Lit 03: The Renaissance Period-2",
  "০৮: যুক্তফ্রন্ট থেকে সত্তরের নির্বাচন",
  "Grammar 8: Tense",
  "ব্যাকরণ ০৯–১০: সমাস",
  "০৯: মুক্তিযুদ্ধ-০১",
  "০৬: এশিয়া-০১",
  "ব্যাকরণ ১১: পদ প্রকরণ",
  "Grammar 9: Voice",
  "ব্যাকরণ ১২: বাক্য প্রকরণ",
  "১০: মুক্তিযুদ্ধ-০২",
  "Lit 04: The Renaissance Period-3",
  "ব্যাকরণ ১৩: বাংলা বানানের নিয়ম",
  "Grammar 10: Conditionals",
  "১১: ইতিহাসের পাতা থেকে (১৯৭২ থেকে ২০২৪)",
  "০৭: এশিয়া-০২",
  "ব্যাকরণ ১৪: বাক্যশুদ্ধি, প্রয়োগ/অপপ্রয়োগ",
  "Grammar 11: Verb & Right Form of Verb",
  "ব্যাকরণ ১৫: কারক",
  "০৮: এশিয়া-০৩",
  "Lit 05: The Neoclassical Period (1660-1798)",
  "ব্যাকরণ ১৬: উপসর্গ ও অন্যান্য",
  "Grammar 12: Correction",
  "১২: বাংলাদেশের শিল্প ও বাণিজ্য",
  "০৯: আমেরিকা, আফ্রিকা ও ওশেনিয়া",
  "সাহিত্য ০১: বাংলা সাহিত্যের প্রাচীন যুগ",
  "Grammar 13: Conjunction & Sentence",
  "সাহিত্য ০২: বাংলা সাহিত্যের মধ্যযুগ-০১",
  "১০: পরিবেশ",
  "Lit 06: The Romantic Period",
  "সাহিত্য ০৩: বাংলা সাহিত্যের মধ্যযুগ-০২",
  "Grammar 14: Narration",
  "১৩: বাংলাদেশের কৃষিজ সম্পদ",
  "১১: আন্তরাষ্ট্রীয় ক্ষমতা সম্পর্ক ও কূটনীতি",
  "সাহিত্য ০৪: বাংলা সাহিত্যের আধুনিক যুগ-০১",
  "Grammar 15: Subject-Verb Agreement",
  "সাহিত্য ০৫: বাংলা সাহিত্যের আধুনিক যুগ-০২",
  "১৪: বাংলাদেশের জনসংখ্যা",
  "Lit 07: The Victorian Period",
  "সাহিত্য ০৬: বাংলা সাহিত্যের আধুনিক যুগ-০৩",
  "Grammar 16: Phrasal Verb",
  "১২–১৩: আন্তর্জাতিক নিরাপত্তা",
  "১৫: সংবিধান-০১",
  "14: International Organization-1",
  "সাহিত্য ০৭: বাংলা সাহিত্যের আধুনিক যুগ-০৪",
  "Grammar 17: Spelling",
  "সাহিত্য ০৮: বাংলা সাহিত্যের আধুনিক যুগ-০৫",
  "১৬: সংবিধান-০২",
  "Lit 08: Modern English Period",
  "সাহিত্য ০৯: বাংলা সাহিত্যের আধুনিক যুগ-০৬",
  "Grammar 18: Phrase & Idioms",
  "১৭: সংবিধান-০৩",
  "15: International Organization-2",
  "সাহিত্য ১০: বাংলা সাহিত্যের আধুনিক যুগ-০৭",
  "Grammar 19: One Word Substitute",
  "১৮: বাংলাদেশের সরকার ও রাজনৈতিক ব্যবস্থা",
  "16: International Organization-3",
  "Lit 09: Modern 2 + Post Modern Period",
  "সাহিত্য ১১: বাংলা সাহিত্যের আধুনিক যুগ-০৮",
  "সাহিত্য ১২: মুক্তিযুদ্ধ ও ভাষা আন্দোলন ভিত্তিক সাহিত্য",
  "সাহিত্য ১৩: পত্র-পত্রিকা, উক্তি-পঙক্তি, ছদ্মনাম/উপাধি, বাংলা সাহিত্যে প্রথম",
  "Lit 10: Post Modern Period (1939 – Present)",
];

export const MATH_ORDER: readonly string[] = [
  "গণিত ০১–০২: বাস্তব সংখ্যা ও জটিল সংখ্যা",
  "গণিত ০৩: বীজগাণিতিক রাশি",
  "গণিত ০৪: সূচক",
  "গণিত ০৫: লগারিদম",
  "গণিত ০৬: সেট ও ফাংশন",
  "গণিত ০৭: সমান্তর ধারা",
  "গণিত ০৮: গুণোত্তর ধারা",
  "গণিত ০৯: সমীকরণ",
  "গণিত ১০: অসমতা",
  "গণিত ১১–১২: বিন্যাস",
  "গণিত ১৩: সমাবেশ",
  "গণিত ১৪–১৫: সম্ভাব্যতা",
  "গণিত ১৬: উৎপাদকে বিশ্লেষণ ও দ্বিপদী বহুপদী",
  "গণিত ১৭: রেখা, কোণ ও ত্রিভুজ",
  "গণিত ১৮: পরিমিতি",
  "গণিত ১৯: চতুর্ভুজ ও বহুভুজ",
  "গণিত ২০: পরিমিতি ঘনবস্তু + বৃত্তের বাকি অংশ",
  "গণিত ২১: ত্রিকোণমিতি",
  "গণিত ২২: শতকরা",
  "গণিত ২৩: লাভ-ক্ষতি",
  "গণিত ২৪: সরল মুনাফা",
  "গণিত ২৫: লসাগু-গসাগু",
  "গণিত ২৬: অনুপাত ও সমানুপাত",
  "গণিত ২৭: ঐকিক নিয়ম",
  "গণিত ২৮: যৌগিক মুনাফা ও ভেনচিত্র",
];

/** Days whose lecture count differs from the weekday rule: every Friday. */
export const LECTURE_COUNTS: Readonly<Record<string, number>> = {
  "2027-01-08": 3,
  "2027-01-15": 2,
  "2027-01-22": 2,
  "2027-01-29": 3,
  "2027-02-05": 3,
  "2027-02-12": 3,
  "2027-02-19": 3,
  "2027-02-26": 3,
  "2027-03-05": 3,
};

/** The mock tests, by day: every Friday on the week's lectures, then the full syllabus. */
export const PLAN_MOCKS: Readonly<Record<string, { label: string }>> = {
  "2027-01-08": { label: "Mock 1, 10:00 am (150 questions, 90 min)" },
  "2027-01-15": { label: "Mock 2, 10:00 am (150 questions, 90 min)" },
  "2027-01-22": { label: "Mock 3, 10:00 am (150 questions, 90 min)" },
  "2027-01-29": { label: "Mock 4, 10:00 am (150 questions, 90 min)" },
  "2027-02-05": { label: "Mock 5, 10:00 am (150 questions, 90 min)" },
  "2027-02-12": { label: "Mock 6, 10:00 am (150 questions, 90 min)" },
  "2027-02-19": { label: "Mock 7, 10:00 am (150 questions, 90 min)" },
  "2027-02-26": { label: "Mock 8, 10:00 am (150 questions, 90 min)" },
  "2027-03-05": { label: "Mock 9, 10:00 am (150 questions, 90 min)" },
  "2027-03-12": { label: "Mock 10, full syllabus, 10:00 am (150 questions, 90 min)" },
  "2027-03-15": { label: "Mock 11, full syllabus, 7:00 pm (150 questions, 90 min)" },
  "2027-03-16": { label: "Mock 12, full syllabus, 7:00 pm (150 questions, 90 min)" },
  "2027-03-17": { label: "Mock 13, full syllabus, 7:00 pm (150 questions, 90 min)" },
};
/** From this day a mock covers the full syllabus; before it, the lectures since the last mock. */
export const FULL_SYLLABUS_MOCKS_FROM = "2027-03-08";

/** Lecture books holding the বিরচন word lists. */
const WORDS_06 = "ব্যাকরণ ০৬: সমার্থক শব্দ ও প্রায় সমোচ্চারিত শব্দ";
const WORDS_16 = "ব্যাকরণ ১৬: উপসর্গ ও অন্যান্য";

/**
 * The day's বিরচন target (with how many), and where its list starts in the
 * lecture book: the 57-day P2A list from its first target, then এক কথায়
 * প্রকাশ, then every list again.
 */
export type Drill = { target: string; book: string; page: number };
export const DRILLS: Readonly<Record<string, Drill>> = {
  "2027-01-01": { target: "প্রায় সমোচ্চারিত: অ, আ, ই (55)", book: WORDS_06, page: 4 },
  "2027-01-02": { target: "প্রায় সমোচ্চারিত: ঈ, উ, ঊ (2)", book: WORDS_06, page: 5 },
  "2027-01-03": {
    target: "প্রায় সমোচ্চারিত: ঋ, এ, ঐ, ও, ঔ, একই ধরনের সমার্থক শব্দ (79)",
    book: WORDS_06,
    page: 4,
  },
  "2027-01-04": { target: "প্রায় সমোচ্চারিত: ক, খ, গ (14)", book: WORDS_06, page: 5 },
  "2027-01-05": { target: "প্রায় সমোচ্চারিত: ঘ, চ, ছ (11)", book: WORDS_06, page: 5 },
  "2027-01-06": { target: "প্রায় সমোচ্চারিত: জ, ঝ, ট, ঠ (8)", book: WORDS_06, page: 6 },
  "2027-01-07": { target: "প্রায় সমোচ্চারিত: ড, ঢ, ত (6)", book: WORDS_06, page: 6 },
  "2027-01-08": { target: "প্রায় সমোচ্চারিত: থ, দ, ধ (13)", book: WORDS_06, page: 6 },
  "2027-01-09": { target: "প্রায় সমোচ্চারিত: ন, প, ফ (24)", book: WORDS_06, page: 6 },
  "2027-01-10": { target: "প্রায় সমোচ্চারিত: ব, ভ, ম (26)", book: WORDS_06, page: 7 },
  "2027-01-11": { target: "প্রায় সমোচ্চারিত: য, র, ল (14)", book: WORDS_06, page: 7 },
  "2027-01-12": { target: "প্রায় সমোচ্চারিত: শ, ষ, স, হ (22)", book: WORDS_06, page: 7 },
  "2027-01-13": { target: "সমার্থক: অ, আ (7)", book: WORDS_06, page: 2 },
  "2027-01-14": { target: "সমার্থক: ই, উ, এ, ও (7)", book: WORDS_06, page: 2 },
  "2027-01-15": { target: "সমার্থক: ঈ, ঊ, ঋ, ঐ, ঔ (7)", book: WORDS_06, page: 2 },
  "2027-01-16": { target: "সমার্থক: ক, খ, গ (7)", book: WORDS_06, page: 3 },
  "2027-01-17": { target: "সমার্থক: ঘ, চ, ছ (7)", book: WORDS_06, page: 3 },
  "2027-01-18": { target: "সমার্থক: জ, ঝ, ট, ঠ (6)", book: WORDS_06, page: 3 },
  "2027-01-19": { target: "সমার্থক: ড, ঢ, ত (6)", book: WORDS_06, page: 3 },
  "2027-01-20": { target: "সমার্থক: থ, দ, ধ (6)", book: WORDS_06, page: 3 },
  "2027-01-21": { target: "সমার্থক: ন, প, ফ (6)", book: WORDS_06, page: 3 },
  "2027-01-22": { target: "সমার্থক: ব, ভ, ম (6)", book: WORDS_06, page: 3 },
  "2027-01-23": { target: "সমার্থক: য, র, ল (6)", book: WORDS_06, page: 3 },
  "2027-01-24": { target: "সমার্থক: শ, ষ, স, হ (6)", book: WORDS_06, page: 4 },
  "2027-01-25": { target: "পারিভাষিক: অ, আ (41)", book: WORDS_16, page: 45 },
  "2027-01-26": { target: "পারিভাষিক: ই, উ, এ, ও (41)", book: WORDS_16, page: 45 },
  "2027-01-27": { target: "পারিভাষিক: ঈ, ঊ, ঋ, ঐ, ঔ (41)", book: WORDS_16, page: 46 },
  "2027-01-28": { target: "পারিভাষিক: ক, খ, গ, ঘ (41)", book: WORDS_16, page: 46 },
  "2027-01-29": { target: "পারিভাষিক: চ, ছ, জ, ঝ (41)", book: WORDS_16, page: 47 },
  "2027-01-30": { target: "পারিভাষিক: ট, ঠ, ড, ঢ (41)", book: WORDS_16, page: 47 },
  "2027-01-31": { target: "পারিভাষিক: ত, থ, দ, ধ (40)", book: WORDS_16, page: 48 },
  "2027-02-01": { target: "পারিভাষিক: ন, প, ফ (40)", book: WORDS_16, page: 48 },
  "2027-02-02": { target: "পারিভাষিক: ব, ভ, ম (40)", book: WORDS_16, page: 49 },
  "2027-02-03": { target: "পারিভাষিক: য, র, ল (40)", book: WORDS_16, page: 49 },
  "2027-02-04": { target: "পারিভাষিক: শ, ষ, স, হ (40)", book: WORDS_16, page: 50 },
  "2027-02-05": { target: "বিপরীত: অ, আ (111)", book: WORDS_16, page: 31 },
  "2027-02-06": { target: "বিপরীত: ই, উ, এ, ও (52)", book: WORDS_16, page: 31 },
  "2027-02-07": { target: "বিপরীত: ঈ, ঊ, ঋ, ঐ, ঔ (22)", book: WORDS_16, page: 31 },
  "2027-02-08": { target: "বিপরীত: ক, খ, গ, ঘ (72)", book: WORDS_16, page: 32 },
  "2027-02-09": { target: "বিপরীত: চ, ছ, জ, ঝ (49)", book: WORDS_16, page: 33 },
  "2027-02-10": { target: "বিপরীত: ট, ঠ, ড, ঢ (8)", book: WORDS_16, page: 33 },
  "2027-02-11": { target: "বিপরীত: ত, থ, দ, ধ (69)", book: WORDS_16, page: 33 },
  "2027-02-12": { target: "বিপরীত: ন, প, ফ (99)", book: WORDS_16, page: 34 },
  "2027-02-13": { target: "বিপরীত: ব, ভ, ম (73)", book: WORDS_16, page: 34 },
  "2027-02-14": { target: "বিপরীত: য, র, ল (27)", book: WORDS_16, page: 35 },
  "2027-02-15": { target: "বিপরীত: শ, ষ, স, হ (96)", book: WORDS_16, page: 35 },
  "2027-02-16": { target: "বাগধারা: অ, আ (75)", book: WORDS_16, page: 18 },
  "2027-02-17": { target: "বাগধারা: ই, উ, এ, ও (33)", book: WORDS_16, page: 19 },
  "2027-02-18": { target: "বাগধারা: ঈ, ঊ, ঋ, ঐ, ঔ (3)", book: WORDS_16, page: 19 },
  "2027-02-19": { target: "বাগধারা: ক, খ, গ, ঘ (109)", book: WORDS_16, page: 20 },
  "2027-02-20": { target: "বাগধারা: চ, ছ, জ, ঝ (75)", book: WORDS_16, page: 21 },
  "2027-02-21": { target: "বাগধারা: ট, ঠ, ড, ঢ (38)", book: WORDS_16, page: 22 },
  "2027-02-22": { target: "বাগধারা: ত, থ, দ, ধ (59)", book: WORDS_16, page: 22 },
  "2027-02-23": { target: "বাগধারা: ন, প, ফ (48)", book: WORDS_16, page: 23 },
  "2027-02-24": { target: "বাগধারা: ব, ভ, ম (71)", book: WORDS_16, page: 24 },
  "2027-02-25": { target: "বাগধারা: য, র, ল (30)", book: WORDS_16, page: 25 },
  "2027-02-26": { target: "বাগধারা: শ, ষ, স, হ (50)", book: WORDS_16, page: 25 },
  "2027-02-27": { target: "এক কথায় প্রকাশ: 1–61 (61)", book: WORDS_16, page: 36 },
  "2027-02-28": { target: "এক কথায় প্রকাশ: 62–122 (61)", book: WORDS_16, page: 37 },
  "2027-03-01": { target: "এক কথায় প্রকাশ: 123–183 (61)", book: WORDS_16, page: 38 },
  "2027-03-02": { target: "এক কথায় প্রকাশ: 184–244 (61)", book: WORDS_16, page: 39 },
  "2027-03-03": { target: "এক কথায় প্রকাশ: 245–304 (60)", book: WORDS_16, page: 39 },
  "2027-03-04": { target: "এক কথায় প্রকাশ: 305–364 (60)", book: WORDS_16, page: 40 },
  "2027-03-05": { target: "এক কথায় প্রকাশ: 365–424 (60)", book: WORDS_16, page: 41 },
  "2027-03-06": { target: "এক কথায় প্রকাশ: 425–484 (60)", book: WORDS_16, page: 42 },
  "2027-03-07": { target: "এক কথায় প্রকাশ: 485–544 (60)", book: WORDS_16, page: 43 },
  "2027-03-08": { target: "এক কথায় প্রকাশ: 545–604 (60)", book: WORDS_16, page: 44 },
  "2027-03-09": { target: "প্রায় সমোচ্চারিত, again", book: WORDS_06, page: 4 },
  "2027-03-10": { target: "সমার্থক, again", book: WORDS_06, page: 2 },
  "2027-03-11": { target: "পারিভাষিক, again", book: WORDS_16, page: 45 },
  "2027-03-12": { target: "বিপরীত, again", book: WORDS_16, page: 31 },
  "2027-03-13": { target: "বাগধারা, again", book: WORDS_16, page: 18 },
  "2027-03-14": { target: "এক কথায় প্রকাশ, again", book: WORDS_16, page: 36 },
};

/** P2A vocabulary, from word 1 on PLAN_FROM. */
export const P2A_WORDS = 442;
export const P2A_WORDS_PER_DAY = 7;
/** Word groups to read again, once all the words are learned. */
export const WORD_GROUPS_AGAIN: Readonly<Record<string, string>> = {
  "2027-03-06": "groups 1–3",
  "2027-03-07": "groups 4–6",
  "2027-03-08": "groups 7–10",
  "2027-03-09": "groups 11–14",
  "2027-03-10": "groups 15–18",
  "2027-03-11": "groups 19–22",
  "2027-03-12": "groups 23–26",
  "2027-03-13": "groups 27–30",
  "2027-03-14": "groups 31–34",
  "2027-03-15": "groups 35–38",
  "2027-03-16": "groups 39–40",
};

/** Question bank: at most this many of a lecture's questions; the rest come up in the mocks. */
export const BANK_PER_LECTURE = 200;
/**
 * Questions for one morning (calendar day), 5:10–8:20: fewer on a Saturday,
 * after Friday's books, on a Friday, before the mock, and in Ramadan.
 */
export function bankCap(morning: string, friday: boolean): number {
  if (friday) return 200;
  if (weekdayOf(morning) === SATURDAY) return 170;
  return morning >= "2027-02-08" && morning <= "2027-03-09" ? 220 : 240;
}
/** The first morning has no lecture behind it yet. */
export const FIRST_MORNING = "First morning: video, ব্যাকরণ ০১";
