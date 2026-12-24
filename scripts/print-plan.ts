import "dotenv/config";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseLocalDateTime } from "@/lib/dates";
import { addDays, weekdayOf } from "@/lib/planner";
import { prisma } from "@/lib/prisma";
import {
  REVISION_ONLY_LECTURES,
  REVISION_PLAN,
  SIDE_TRACK_SUBJECTS,
  VOCAB_TOTAL_WORDS,
} from "@/lib/workstation/bcs-syllabus";
import { EXAM_SPEC } from "@/lib/workstation/exam";
import { FRIDAY, THURSDAY } from "@/lib/workstation/routine";
import {
  SIDE_LECTURE_HOURS,
  THREE_LECTURE_DAYS,
  TWO_LECTURE_DAYS,
  topicFinishDays,
  wordsFor,
} from "@/lib/workstation/schedule";
import { getWorkstationData } from "@/lib/workstation/server";
import {
  TIMETABLE,
  dayType,
  hoursLabel,
  printedTimetable,
  studyLoad,
} from "@/lib/workstation/session-reminders";
import type { PlanItem } from "@/lib/workstation/schedule";
import type { DayMetrics } from "@/lib/workstation/progress";

/**
 * Prints a study plan as a PDF: the summary, the routines, subjects and
 * finals, the revision days and the day-by-day table, from the plan in the
 * database (the same schedule the app shows). Days before today show what was
 * done.
 *
 *   pnpm plan:pdf <planId> <out.pdf> [--today YYYY-MM-DD] [--changes "text"]
 *
 * Needs Google Chrome (headless) for the PDF.
 */
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
/** Vocabulary started over on this day (word 1); 4 words a day before WORD_RULE_FROM (as in server.ts). */
const WORDS_FROM = "2026-12-05";
const WORD_RULE_FROM = "2026-12-07";

const SHORT: Record<string, string> = {
  "English Literature + Grammar": "English",
  "Bangla Literature + Grammar": "Bangla",
  "International Affairs": "Intl Affairs",
  "Bangladesh Affairs": "BD Affairs",
  "General Science": "Gen Science",
  "Computer & ICT": "ICT",
  Geography: "Geography",
  "Morality, Values & Good Governance": "Morality",
  "Math + Mental Ability": "Math",
};

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTH = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const ymd = (k: string) => k.split("-").map(Number);
/** "Sat 12 Dec" */
const fmt = (k: string) => `${DAY[weekdayOf(k)]} ${ymd(k)[2]} ${MONTH[ymd(k)[1] - 1]}`;
/** "Sat 12 Dec 2026" */
const fmtYear = (k: string) => `${fmt(k)} ${ymd(k)[0]}`;
/** "12 Dec" */
const dm = (k: string) => `${ymd(k)[2]} ${MONTH[ymd(k)[1] - 1]}`;
/** "12 December 2026" */
const longDate = (k: string) => `${ymd(k)[2]} ${LONG_MONTH[ymd(k)[1] - 1]} ${ymd(k)[0]}`;
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** "Lit 08: Modern English Period" → "Lit 08" */
const shortTitle = (t: string) => t.split(":")[0].trim();
/** A Math lecture title or item label → e.g. "০১–০২: বাস্তব সংখ্যা", "MA ০৩–০৪: …". */
const mathName = (label: string) =>
  label
    .split(" · hour")[0]
    .replace(/^গণিত /, "")
    .replace(/^মানসিক দক্ষতা /, "MA ");
const hours = (min: number) => `${Math.round((min / 60) * 100) / 100}`;

function option(name: string) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

type Row = {
  day: string;
  /** Study sessions and hours: planned, or (before today) ticked done. */
  study: string;
  words: string;
  math: string[];
  lectures: string[];
  notes: string[];
  exams: string[];
  /** Days before today: whether anything was done. */
  done: boolean | null;
};

async function main() {
  const args = process.argv.slice(2);
  const positional = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
  const [planId, outArg] = positional;
  if (!planId || !outArg)
    throw new Error(
      'Usage: pnpm plan:pdf <planId> <out.pdf> [--today YYYY-MM-DD] [--changes "text"]',
    );
  const out = resolve(outArg);

  const plan = await prisma.studyPlan.findUniqueOrThrow({
    where: { id: planId },
    select: { userId: true, startDay: true, holidays: true, restDays: true, rebasedOn: true },
  });
  const profile = await prisma.profile.findUniqueOrThrow({ where: { id: plan.userId } });
  const today =
    option("--today") ??
    new Intl.DateTimeFormat("en-CA", { timeZone: profile.timezone }).format(new Date());
  const data = await getWorkstationData(
    {
      id: profile.id,
      email: "",
      timezone: profile.timezone,
      weekStartsOn: profile.weekStartsOn as never,
    },
    parseLocalDateTime(`${today}T12:00`, profile.timezone)!,
  );
  if (!data) throw new Error("No study plan");
  const checks = await prisma.studyCheck.findMany({
    where: { planId },
    select: { day: true, key: true },
  });

  const s = data.schedule;
  const subjectName = new Map(data.subjects.map((x) => [x.id, x.name]));
  const isMath = (id?: string) => SIDE_TRACK_SUBJECTS.has(subjectName.get(id ?? "") ?? "");
  const short = (id?: string) => {
    const n = subjectName.get(id ?? "") ?? "";
    return SHORT[n] ?? n;
  };
  /** A lecture's short name for the daily exam: "Lit 08", or "Geography ০১" when the title is only a number. */
  const examTitle = (title: string, subjectId?: string) => {
    const t = shortTitle(title);
    return /^[\d০-৯–-]+$/.test(t) ? `${short(subjectId)} ${t}` : t;
  };
  const topicById = new Map(data.subjects.flatMap((x) => x.topics.map((t) => [t.id, t] as const)));
  const holidays = new Set(plan.holidays);
  const restDays = new Set(plan.restDays);
  const changes = option("--changes");
  const lectureSubjects = data.subjects.filter(
    (x) => !x.isDaily && !SIDE_TRACK_SUBJECTS.has(x.name),
  );
  const mathSubject = data.subjects.find((x) => SIDE_TRACK_SUBJECTS.has(x.name));
  // The day's timetable, and its sessions and hours (see studyLoad).
  const typeOf = (day: string) =>
    dayType({
      phase:
        Math.round((Date.parse(day) - Date.parse(plan.startDay)) / 86_400_000) <
        data.plan.learningDays
          ? "learning"
          : "revision",
      holiday: holidays.has(day),
      friday: weekdayOf(day) === FRIDAY,
      thursday: weekdayOf(day) === THURSDAY,
    });
  const studyText = (
    day: string,
    items: readonly Pick<PlanItem, "kind" | "atOffice">[],
    dailyExam: boolean,
  ) => {
    const l = studyLoad(typeOf(day), items, { dailyExam });
    return l.sessions === 0 ? "–" : `${l.sessions} · ${hoursLabel(l.minutes)}`;
  };
  const finish = topicFinishDays(s.days);
  const finishOf = (t: { id: string; done: boolean; doneDay: string | null }) =>
    t.done ? t.doneDay : finish.get(t.id);

  // ---------- Key dates ----------
  const lastLecture = lectureSubjects
    .flatMap((x) => x.topics.filter((t) => !REVISION_ONLY_LECTURES.has(t.title)).map(finishOf))
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1);
  const mathEnd = mathSubject?.topics
    .map(finishOf)
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1);
  const revisionStart = addDays(s.learningEnd, 1);
  const revisionDays = daysFrom(revisionStart, s.planEnd) + 1;
  const spare = s.bufferDays;

  // ---------- Day by day: what was done before today ----------
  const rows: Row[] = [];
  const dailyDone = new Set(checks.filter((c) => c.key.startsWith("daily:")).map((c) => c.day));
  let word = 0;
  let pendingDaily: string[] = [];
  for (let day = plan.startDay; day < today; day = addDays(day, 1)) {
    const lectures = lectureSubjects.flatMap((x) => x.topics.filter((t) => t.doneDay === day));
    let words = "–";
    if (day >= WORDS_FROM && dailyDone.has(day)) {
      const n = day < WORD_RULE_FROM ? 4 : wordsFor(weekdayOf(day), day);
      words = n > 0 ? `${word + 1}–${word + n}` : "revise";
      word += n;
    }
    const side = new Map<string, number[]>();
    for (const c of checks.filter((x) => x.day === day && x.key.startsWith("side:"))) {
      const [, topicId, hour] = c.key.split(":");
      const t = topicById.get(topicId);
      if (t) side.set(mathName(t.title), [...(side.get(mathName(t.title)) ?? []), Number(hour)]);
    }
    const exams = data.exams.filter((e) => e.day === day && !e.inProgress);
    const doneItems: Pick<PlanItem, "kind">[] = [
      ...lectures.map(() => ({ kind: "topic" as const })),
      ...(dailyDone.has(day) ? [{ kind: "daily" as const }] : []),
      ...checks
        .filter((c) => c.day === day)
        .map((c) => c.key.split(":")[0])
        .filter((k): k is "side" | "revision" | "weekly-revision" | "subject-revision" =>
          ["side", "revision", "weekly-revision", "subject-revision"].includes(k),
        )
        .map((kind) => ({ kind })),
      ...exams.flatMap((e): Pick<PlanItem, "kind">[] =>
        e.kind === "WEEKLY"
          ? [{ kind: "weekly-exam" }]
          : e.kind === "SUBJECT_FINAL"
            ? [{ kind: "subject-final" }]
            : e.kind === "MOCK"
              ? [{ kind: "mock" }]
              : [],
      ),
    ];
    rows.push({
      day,
      study: restDays.has(day)
        ? "Rest"
        : studyText(
            day,
            doneItems,
            exams.some((e) => e.kind === "DAILY"),
          ),
      words,
      math: [...side].map(([n, h]) => `${n} ${Math.min(...h)}–${Math.max(...h)}/6`),
      lectures: lectures.map((t) => t.title),
      notes: restDays.has(day)
        ? ["Rest day: no study"]
        : lectures.length === 0 && day >= WORDS_FROM
          ? ["No lecture"]
          : [],
      exams: exams.map((e) =>
        e.kind === "DAILY"
          ? "Daily exam"
          : e.kind === "WEEKLY"
            ? "Weekly exam"
            : e.kind === "SUBJECT_FINAL"
              ? `${short(e.subjectId ?? undefined)} final`
              : "Mock test",
      ),
      done: lectures.length > 0 || words !== "–" || side.size > 0 || exams.length > 0,
    });
    // The daily exam is on the previous study day's lectures, and counts for
    // their day: none is due when that day has one recorded, or had no lecture.
    pendingDaily = exams.some((e) => e.kind === "DAILY")
      ? []
      : lectures.map((t) =>
          examTitle(t.title, lectureSubjects.find((x) => x.topics.includes(t))?.id),
        );
  }
  if (data.exams.some((e) => e.kind === "DAILY" && e.day === today)) pendingDaily = [];

  // ---------- Day by day: the plan from today ----------
  for (const d of s.days) {
    if (restDays.has(d.day)) {
      // The daily exam due today waits for the next study day.
      rows.push({
        day: d.day,
        words: "–",
        math: [],
        lectures: [],
        notes: ["Rest day: no study"],
        exams: [],
        study: "Rest",
        done: null,
      });
      continue;
    }
    const daily = d.items.find((i) => i.kind === "daily");
    const words = daily ? (daily.label.match(/^Words (\S+)/)?.[1] ?? "revise") : "–";
    const side = new Map<string, number[]>();
    for (const i of d.items.filter((x) => x.kind === "side")) {
      const n = mathName(i.label);
      side.set(n, [...(side.get(n) ?? []), i.hour ?? 0]);
    }
    const topics = d.items.filter((i) => i.kind === "topic");
    const notes: string[] = [];
    const exams: string[] = pendingDaily.length > 0 ? [`Daily · ${pendingDaily.join(", ")}`] : [];
    for (const i of d.items) {
      if (i.kind === "weekly-revision") notes.push("Weekly revision, 4 h");
      if (i.kind === "weekly-exam") exams.push("**Weekly exam");
      if (i.kind === "subject-revision") notes.push(`Revise ${short(i.subjectId)} for the final`);
      if (i.kind === "subject-final") exams.push(`**${short(i.subjectId)} final`);
      if (i.kind === "mock") exams.push("**Mock test");
      if (i.kind === "revision" && d.phase !== "learning") {
        const label = i.subjectId ? `Revise ${short(i.subjectId)}` : i.label;
        if (!notes.includes(label)) notes.push(label);
      }
    }
    rows.push({
      day: d.day,
      study: studyText(d.day, d.items, pendingDaily.length > 0),
      words,
      math: [...side].map(([n, h]) => `${n} ${Math.min(...h)}–${Math.max(...h)}/6`),
      lectures: topics.map((i) => {
        const t = i.topicId ? topicById.get(i.topicId) : undefined;
        return `${i.label}${t && t.parts.length > 1 ? " (part 1 + part 2)" : ""}`;
      }),
      notes,
      exams,
      done: null,
    });
    pendingDaily = topics.map((i) => examTitle(i.label, i.subjectId));
  }

  const dayRow = (r: Row) => {
    const rest = restDays.has(r.day);
    const off = holidays.has(r.day) && !rest;
    const lectureCell =
      r.lectures.length > 1
        ? r.lectures.map((l, i) => `<b>${"AB"[i] ?? ""}</b> ${esc(l)}`).join("<br>")
        : r.lectures.map(esc).join("<br>");
    const noteCell = r.notes.map((n) => `<i class="muted">${esc(n)}</i>`).join("<br>");
    const lecture = [lectureCell, noteCell].filter(Boolean).join("<br>") || "–";
    const exams =
      r.exams
        .map((e) => (e.startsWith("**") ? `<b>${esc(e.slice(2))}</b>` : esc(e)))
        .join("<br>") || "–";
    const math =
      r.math
        .map((m) => esc(m).replace(/ (\S+\/6)$/, ' <span class="muted">$1</span>'))
        .join("<br>") || "–";
    const box =
      r.done === true ? '<span class="tick">✓</span>' : rest ? "" : '<span class="box"></span>';
    const cls = [off && "off", rest && "rest", r.done !== null && "past"].filter(Boolean).join(" ");
    return `<tr class="${cls}">
      <td class="date">${fmt(r.day)}${off ? '<br><span class="tag">off day</span>' : ""}${rest ? '<br><span class="tag rest">rest day</span>' : ""}</td>
      <td class="study">${esc(r.study)}</td>
      <td class="words${r.words === "revise" ? " muted" : ""}">${esc(r.words)}</td>
      <td>${math}</td><td>${lecture}</td><td>${exams}</td><td class="check">${box}</td></tr>`;
  };
  let table = "";
  rows.forEach((r, i) => {
    if (i === 0 || weekdayOf(r.day) === 6)
      table += `<tr class="week"><td colspan="7">Week of ${fmt(r.day)}</td></tr>`;
    table += dayRow(r);
  });

  // ---------- Week by week: planned vs done ----------
  const hoursNum = (min: number) => {
    const h = min / 60;
    return Number.isInteger(h) ? String(h) : h.toFixed(1);
  };
  const weekCols: [string, (m: DayMetrics) => number, (n: number) => string][] = [
    ["Lectures", (m) => m.lectures, String],
    ["Math h", (m) => m.mathHours, String],
    ["Words", (m) => m.words, String],
    ["Daily exams", (m) => m.dailyExams, String],
    ["Weekly / final", (m) => m.exams, String],
    ["Study h", (m) => m.minutes, hoursNum],
  ];
  const weekRows = data.progress
    .map((w) => {
      const upcoming = w.status === "upcoming";
      const target = w.status === "current" ? w.compare.plannedToDate : w.compare.planned;
      const cells = weekCols
        .map(([, value, show]) => {
          if (upcoming) return `<td class="num muted">${show(value(w.compare.planned))}</td>`;
          const done = value(w.compare.done);
          const planned = value(target);
          const whole = value(w.compare.planned);
          const of =
            w.status === "current" && whole !== planned
              ? `<br><span class="muted small">of ${show(whole)}</span>`
              : "";
          return `<td class="num${done < planned ? " short" : ""}">${show(done)} / ${show(planned)}${of}</td>`;
        })
        .join("");
      const label =
        w.status === "current"
          ? `${dm(w.start)} – ${dm(w.end)}<br><span class="muted small">this week, to ${dm(today)}</span>`
          : `${dm(w.start)} – ${dm(w.end)}`;
      return `<tr${upcoming ? ' class="muted"' : ""}><td>${label}</td>${cells}</tr>`;
    })
    .join("");

  // ---------- Subjects and finals ----------
  const finals = new Map<string, { day: string; phase: string }>();
  for (const d of s.days)
    for (const i of d.items)
      if (i.kind === "subject-final" && i.subjectId)
        finals.set(i.subjectId, { day: d.day, phase: d.phase });
  const subjectRows = data.subjects
    .filter((x) => !x.isDaily)
    .map((x) => {
      const f = finals.get(x.id);
      const last = x.topics
        .filter((t) => !REVISION_ONLY_LECTURES.has(t.title))
        .map(finishOf)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1);
      const final = f
        ? `<b>${fmt(f.day)}</b>${f.phase === "revision" ? ' <span class="muted">in its revision slot</span>' : ""}`
        : "done";
      return `<tr><td>${esc(x.name)}</td><td class="num">${x.topics.length}</td><td>${last ? fmt(last) : "–"}</td><td>${final}</td></tr>`;
    })
    .join("");

  // ---------- Revision blocks ----------
  let offset = 0;
  const revisionRows = REVISION_PLAN.map((b) => {
    const from = addDays(revisionStart, offset);
    offset += b.days;
    const to = addDays(revisionStart, offset - 1);
    const extra = b.subjects.flatMap((name) => {
      const x = data.subjects.find((y) => y.name === name);
      return (x?.topics ?? [])
        .filter((t) => REVISION_ONLY_LECTURES.has(t.title) && !t.done)
        .map((t) => shortTitle(t.title));
    });
    const label =
      b.subjects.length === 0
        ? "Whole syllabus, mock test"
        : b.subjects.map((x) => SHORT[x] ?? x).join(" and ") +
          (extra.length ? `, plus ${extra.join(", ")}` : "");
    return `<tr><td>${esc(label)}</td><td class="num">${b.days}</td><td>${b.days === 1 ? fmt(from) : `${fmt(from)} – ${fmt(to)}`}</td></tr>`;
  }).join("");

  // ---------- Routines and hours ----------
  const routine = (type: "office" | "off" | "friday", title: string, note = "") =>
    `<div class="routine"><h3>${title}</h3>${note ? `<p class="muted small">${note}</p>` : ""}<table class="rt">${printedTimetable(
      type,
    )
      .map(
        (r) =>
          `<tr><td class="time">${esc(r.time)}</td><td>${r.main ? `<b>${esc(r.label)}</b>` : esc(r.label)}</td><td class="num">${esc(r.length)}</td></tr>`,
      )
      .join(
        "",
      )}</table>${type === "off" ? '<p class="muted small">No weekly exam on an off day.</p>' : ""}</div>`;
  const dayMinutes = (type: "office" | "off" | "friday") =>
    TIMETABLE[type]
      .filter((x) => x.kind !== "exams")
      .reduce((m, x) => m + x.endMin - x.startMin, 0) + EXAM_SPEC.DAILY.minutes;

  // ---------- Summary ----------
  const left = lectureSubjects
    .map(
      (x) =>
        [
          x,
          x.topics.filter((t) => !t.done && !REVISION_ONLY_LECTURES.has(t.title)).length,
        ] as const,
    )
    .filter(([, k]) => k > 0);
  const leftTotal = left.reduce((m, [, k]) => m + k, 0);
  const done = lectureSubjects.flatMap((x) => x.topics.filter((t) => t.done));
  let words = word;
  let vocabEnd: string | undefined;
  for (const d of s.days) {
    const m = d.items.find((i) => i.kind === "daily")?.label.match(/^Words \d+–(\d+)/);
    if (m) words = Number(m[1]);
    if (words >= VOCAB_TOTAL_WORDS) {
      vocabEnd = d.day;
      break;
    }
  }
  const spareText =
    spare > 0
      ? `leaving ${plural(spare, "spare day")} before revision`
      : spare === 0
        ? "the last day before revision: no spare day is left"
        : `${plural(-spare, "day")} after the planned end`;
  const firstFriday = s.days.find(
    (d) => weekdayOf(d.day) === FRIDAY && !restDays.has(d.day) && !holidays.has(d.day),
  )?.day;

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font: 9.5pt/1.45 "Helvetica Neue", Helvetica, Arial, sans-serif; color: #1a1a1a; margin: 0; }
  h1, h2, h3, .serif { font-family: Charter, Georgia, serif; }
  h1 { font-size: 20pt; margin: 0; } h2 { font-size: 13pt; margin: 0 0 8px; } h3 { font-size: 11pt; margin: 12px 0 6px; }
  section { border-top: 1px solid #1a1a1a; padding-top: 10px; margin-top: 16px; }
  .head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #1a1a1a; padding-bottom: 6px; margin-top: 6px; }
  .muted { color: #6b6b6b; } .small { font-size: 8.5pt; } .num { text-align: right; white-space: nowrap; }
  table { border-collapse: collapse; width: 100%; }
  .keys { width: auto; margin-top: 10px; } .keys td { padding: 2px 18px 2px 0; } .keys td:first-child { color: #6b6b6b; }
  .how td { padding: 3px 12px 3px 0; vertical-align: top; } .how td:first-child { color: #6b6b6b; width: 135px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; }
  .rt td { border-bottom: 1px solid #ccc; padding: 4px 6px 4px 0; vertical-align: top; } .rt .time { width: 40%; white-space: nowrap; }
  .plain th { text-align: left; border-bottom: 1px solid #1a1a1a; padding: 4px 6px 4px 0; }
  .plain td { border-bottom: 1px solid #ddd; padding: 4px 6px 4px 0; vertical-align: top; }
  .days th { text-align: left; border-bottom: 1px solid #1a1a1a; padding: 4px 6px 4px 2px; white-space: nowrap; }
  .days .words, .days .study { white-space: nowrap; }
  .weeks td, .weeks th { white-space: nowrap; } .weeks .short { color: #a61b1b; }
  .days td { border-bottom: 1px solid #ddd; padding: 4px 6px 4px 2px; vertical-align: top; }
  .days tr { break-inside: avoid; }
  .days .week td { font: 700 10.5pt Charter, Georgia, serif; padding-top: 12px; border-bottom: 1px solid #1a1a1a; }
  .days .date { white-space: nowrap; width: 70px; }
  .days .off .date { border-left: 3px solid #a61b1b; padding-left: 6px; }
  .days .rest td { background: #efefef; } .days .rest .date { border-left: 3px solid #555; padding-left: 6px; }
  .tag { color: #a61b1b; font-weight: 600; } .tag.rest { color: #333; }
  .past td { color: #555; }
  .check { width: 16px; text-align: center; } .tick { color: #1d6b3a; font-weight: 700; }
  .box { display: inline-block; width: 9px; height: 9px; border: 1px solid #333; }
  .flow { font-family: Charter, Georgia, serif; font-size: 11pt; }
</style></head><body>
<h1>BCS Preliminary: daily study plan</h1>
<div class="head"><span class="muted">${longDate(plan.startDay)} to ${longDate(s.planEnd)}. Lectures end ${dm(s.learningEnd)}, then ${revisionDays} days of revision.</span><span class="serif">Revised ${longDate(today)}</span></div>
<table class="keys">
<tr><td>Last lecture</td><td><b>${lastLecture ? fmtYear(lastLecture) : "–"}</b></td></tr>
<tr><td>Math finished</td><td><b>${mathEnd ? fmtYear(mathEnd) : "–"}</b></td></tr>
<tr><td>Revision</td><td><b>${fmt(revisionStart)} – ${fmt(s.planEnd)} (${revisionDays} days)</b></td></tr>
<tr><td>Exam-ready</td><td><b>${fmtYear(s.planEnd)}</b></td></tr>
<tr><td>Spare days</td><td><b>${spare}</b></td></tr></table>

<section><h2>How the numbers work</h2><table class="how">
<tr><td>Lectures</td><td>Done: ${done.length} (${esc(done.map((t) => shortTitle(t.title)).join(", "))}), ticked in the day-by-day table. ${leftTotal} left from ${dm(today)}: ${left
    .map(([x, k]) => `${SHORT[x.name] ?? x.name} ${k}`)
    .join(
      ", ",
    )}.<br>One a day from Saturday to Wednesday, two on Thursdays, one on a Friday, two on each off day and on ${[...TWO_LECTURE_DAYS].map(fmt).join(", ")}, three on ${[...THREE_LECTURE_DAYS].map(fmt).join(", ")}, none on a rest day. The last lecture falls on <b>${lastLecture ? fmt(lastLecture) : "–"}</b>, ${spareText}.</td></tr>
<tr><td>Math + Mental Ability</td><td>${mathSubject?.topics.length ?? 0} lectures of ${SIDE_LECTURE_HOURS} hours, ${mathSubject?.topics.filter((t) => t.done).length ?? 0} done. Two hours a day, none on Thursdays, three on Fridays, four on off days, none on the three-lecture days. Finished <b>${mathEnd ? fmt(mathEnd) : "–"}</b>.</td></tr>
${changes ? `<tr><td>Changes, ${dm(today)}</td><td>${esc(changes)}</td></tr>` : ""}
<tr><td>Vocabulary</td><td>${VOCAB_TOTAL_WORDS} words. Four new words every day from 24 Dec (before it, five on Saturdays and none on Fridays).${vocabEnd ? ` All words learned by <b>${fmt(vocabEnd)}</b>.` : ""}</td></tr>
<tr><td>Off days</td><td>${plan.holidays.map(dm).join(", ") || "–"}</td></tr>
<tr><td>Rest days</td><td>${plan.restDays.length > 0 ? `${plan.restDays.map(fmt).join(", ")}. No study at all: the plan moves on a day.` : "None. A rest day has no study at all and moves the plan on a day."}</td></tr>
</table></section>

<section><h2>Order of work for each lecture</h2>
<p class="flow"><b>Video</b> at the office, 4:30–5:45 pm &nbsp;→&nbsp; <b>lecture book</b> the same evening, 6:50–9:50 pm &nbsp;→&nbsp; <b>question bank</b> next morning, 5:20–8:20 am &nbsp;→&nbsp; <b>daily exam</b> that day, any time 8:30 am–11 pm.</p>
<p>A study day runs from 8:30 am to 8:30 am. Weekly exams, subject finals and the mock test can also be taken any time between 8:30 am and 11 pm. Your phone gets a push 5 minutes before each session.</p></section>

<section><h2>Routines</h2><div class="grid"><div>${routine("office", "Saturday to Thursday")}${routine("off", "Off day")}</div><div>${routine(
    "friday",
    "Friday: one lecture",
    `Every Friday${firstFriday ? ` from ${dm(firstFriday)}` : ""}. Off-day Fridays follow the off-day routine; rest days have no study.`,
  )}</div></div></section>

<section><h2>Hours of study by type of day</h2>
<p class="muted small">Study time only, with the next morning's question bank and the daily exam; travel, meals, prayer and office work are left out.</p>
<table class="plain"><tr><th>Type of day</th><th class="num">Hours</th></tr>
<tr><td>Office day, Saturday to Thursday</td><td class="num">${hours(dayMinutes("office"))}</td></tr>
<tr><td>Off day</td><td class="num">${hours(dayMinutes("off"))}</td></tr>
<tr><td>Friday (1 lecture, weekly revision and exam)</td><td class="num">${hours(dayMinutes("friday"))}</td></tr>
<tr><td>Rest day</td><td class="num">0</td></tr></table></section>

<section><h2>Subjects and finals</h2>
<p>Each final is taken on the first Friday after the subject's last lecture, in place of that week's exam, and the Friday's revision goes to that subject. Subjects that end too late sit their final at the end of their revision slot.</p>
<table class="plain"><tr><th>Subject</th><th class="num">Lectures</th><th>Last lecture</th><th>Final</th></tr>${subjectRows}</table></section>

<section><h2>Revision, ${dm(revisionStart)} – ${dm(s.planEnd)}</h2>
<p>Every study block goes to the subject being revised: notes and the lecture book in the evening, the question bank in the morning.</p>
<table class="plain"><tr><th>Subject</th><th class="num">Days</th><th>Dates</th></tr>${revisionRows}</table></section>

<section><h2>If a day is missed</h2>
<p>${
    spare > 0
      ? `Lectures end ${lastLecture ? fmt(lastLecture) : "–"}, so ${plural(spare, "day")} before revision ${spare === 1 ? "is" : "are"} spare. A missed lecture uses one; after that, make it up on the next Friday, out of its six hours of weekly revision.`
      : "No spare day is left before revision. Make up a missed lecture on the next Friday, out of its six hours of weekly revision, or on the next off day."
  }</p></section>

<section style="break-before: page"><h2>Week by week: planned vs done</h2>
<p class="muted">Each week runs Saturday to Friday. Past weeks show done / planned; this week shows what is done against the plan up to today; later weeks show the plan. The plan is the one made on ${dm(plan.rebasedOn ?? plan.startDay)}; weeks before it plan what was done. Study hours are the timetable lengths of the sessions planned or ticked done (the app does not time your study). Shortfalls are in red.</p>
<table class="plain weeks"><tr><th>Week</th>${weekCols.map(([l]) => `<th class="num">${l}</th>`).join("")}</tr>${weekRows}</table></section>

<section style="break-before: page"><h2>Day by day</h2>
<p class="muted">Study gives the day's study sessions and hours (from the timetable; before ${dm(today)}, the sessions ticked done). Words gives the vocabulary word numbers. Math gives the lecture and its hours (MA = mental ability). Each lecture's question bank is the next morning, 5:20–8:20; the daily exam listed on a day is on the previous study day's lectures. Days before ${dm(today)} show what was done.</p>
<table class="days"><tr><th>Date</th><th>Study</th><th>Words</th><th>Math</th><th>Lecture or revision</th><th>Exams, 8:30 am–11 pm</th><th></th></tr>${table}</table></section>
</body></html>`;

  const dir = mkdtempSync(join(tmpdir(), "plan-"));
  const htmlPath = join(dir, "plan.html");
  writeFileSync(htmlPath, html);
  execFileSync(
    CHROME,
    [
      "--headless",
      "--disable-gpu",
      "--no-pdf-header-footer",
      `--print-to-pdf=${out}`,
      `file://${htmlPath}`,
    ],
    { stdio: "ignore" },
  );
  console.log(
    `${out}\nlast lecture ${lastLecture}, Math ${mathEnd}, ${plural(spare, "spare day")}, exam-ready ${s.planEnd}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
