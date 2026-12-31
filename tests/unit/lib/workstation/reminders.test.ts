import { describe, expect, it } from "vitest";
import {
  DEFAULT_EVENING_MIN,
  DEFAULT_MORNING_MIN,
  dueReminders,
  reminderMessage,
  type ReminderContext,
} from "@/lib/workstation/reminders";
import type { TodayItem } from "@/lib/workstation/today";

const settings = { morningMin: DEFAULT_MORNING_MIN, eveningMin: DEFAULT_EVENING_MIN };
const item = (kind: TodayItem["kind"], label: string, done = false): TodayItem => ({
  kind,
  label,
  cycles: kind === "daily" ? 0 : 2,
  key: `${kind}:${label}`,
  done,
  via: kind === "topic" ? "topic" : "check",
});
const ctx = (over: Partial<ReminderContext> = {}): ReminderContext => ({
  weekday: 4, // Thursday
  phase: "learning",
  items: [
    item("drill", "বিরচন: এককথায় প্রকাশ"),
    item("daily", "Words 9–12 · Vocabulary 01: Part 1"),
    item("topic", "Lit 05: The Neoclassical Period (1660-1798)"),
    item("topic", "Lit 06: The Romantic Period"),
  ],
  dailyExamCloses: true,
  bufferDays: 0,
  week: { done: 4, plannedToDate: 6, planned: 6 },
  ...over,
});

describe("dueReminders", () => {
  it("is due from its time until the window ends, once", () => {
    expect(dueReminders(5 * 60 + 19, settings, new Set())).toEqual([]);
    expect(dueReminders(5 * 60 + 20, settings, new Set())).toEqual(["morning"]);
    expect(dueReminders(7 * 60 + 19, settings, new Set())).toEqual(["morning"]);
    expect(dueReminders(7 * 60 + 20, settings, new Set())).toEqual([]);
    expect(dueReminders(5 * 60 + 25, settings, new Set(["morning"]))).toEqual([]);
    expect(dueReminders(22 * 60 + 15, settings, new Set(["morning"]))).toEqual(["evening"]);
  });
});

describe("reminderMessage — morning", () => {
  it("lists today's lectures, the daily exam and the vocabulary", () => {
    const m = reminderMessage("morning", ctx())!;
    expect(m.title).toBe("📚 Today's 2 lectures");
    expect(m.body).toContain("1. Lit 05: The Neoclassical Period (1660-1798)");
    expect(m.body).toContain("2. Lit 06: The Romantic Period");
    expect(m.body).toContain("Then the daily exam (20 questions, 15 min).");
    expect(m.body).toContain("বিরচন: এককথায় প্রকাশ\nWords 9–12");
    expect(m.url).toBe("/work-station");
  });

  it("warns when the plan is behind", () => {
    expect(reminderMessage("morning", ctx({ bufferDays: -2 }))!.body).toContain(
      "2 days behind: take an extra lecture",
    );
  });

  it("announces a subject final day", () => {
    const m = reminderMessage(
      "morning",
      ctx({
        items: [
          item("subject-revision", "English Literature + Grammar — revision"),
          item("subject-final", "English Literature + Grammar — final exam"),
        ],
      }),
    )!;
    expect(m.title).toBe("📝 Final exam today: English Literature + Grammar");
    expect(m.body).toContain("100 questions, 60 min");
  });

  it("keeps Friday's lectures in a final-day reminder", () => {
    const m = reminderMessage(
      "morning",
      ctx({
        weekday: 5,
        items: [
          item("topic", "Bangla 01"),
          item("topic", "Bangla 02"),
          item("subject-revision", "English Literature + Grammar — revision"),
          item("subject-final", "English Literature + Grammar — final exam"),
        ],
      }),
    )!;
    expect(m.title).toBe("📝 Final exam today: English Literature + Grammar");
    expect(m.body).toContain("1. Bangla 01");
    expect(m.body).toContain("Then revise English Literature + Grammar and take the subject final");
  });

  it("lists Friday's lectures, then the weekly exam", () => {
    const m = reminderMessage(
      "morning",
      ctx({
        weekday: 5,
        items: [
          item("topic", "Bangla 01"),
          item("weekly-revision", "Weekly revision"),
          item("weekly-exam", "Weekly exam"),
        ],
      }),
    )!;
    expect(m.body).toContain("1. Bangla 01");
    expect(m.body).toContain("Then the weekly revision + weekly exam");
  });

  it("announces Friday's weekly revision and weekly exam", () => {
    const m = reminderMessage(
      "morning",
      ctx({
        weekday: 5,
        items: [item("weekly-revision", "Weekly revision"), item("weekly-exam", "Weekly exam")],
      }),
    )!;
    expect(m.title).toBe("📖 Friday: weekly revision + weekly exam");
    expect(m.body).toContain("50 questions, 30 min");
    expect(m.body).toContain("This week: 4 of 6 planned lectures done");
  });

  it("sends nothing before the plan starts or after it ends", () => {
    expect(reminderMessage("morning", ctx({ phase: "before" }))).toBeNull();
    expect(reminderMessage("evening", ctx({ phase: "after" }))).toBeNull();
  });
});

describe("reminderMessage — evening", () => {
  it("lists what is still open, including the daily exam", () => {
    const c = ctx();
    c.items = c.items.map((i) => (i.label.startsWith("Lit 05") ? { ...i, done: true } : i));
    const m = reminderMessage("evening", c)!;
    expect(m.title).toBe("⏰ Still open today");
    expect(m.body).toContain("• Lecture: Lit 06: The Romantic Period");
    expect(m.body).not.toContain("Lit 05");
    expect(m.body).toContain("• Daily exam, open until 10:30 pm (20 questions, 15 min)");
    expect(m.body).toContain("• বিরচন: এককথায় প্রকাশ");
    expect(m.body).toContain("• Vocabulary: Words 9–12");
  });

  it("says done when everything is ticked and the daily exam is taken", () => {
    const c = ctx({ dailyExamCloses: false });
    c.items = c.items.map((i) => ({ ...i, done: true }));
    expect(reminderMessage("evening", c)!.title).toBe("✅ Done for today");
  });

  it("reminds about an untaken subject final", () => {
    const m = reminderMessage(
      "evening",
      ctx({ items: [item("subject-final", "Bangla Literature + Grammar — final exam")] }),
    )!;
    expect(m.body).toContain("Bangla Literature + Grammar final exam (100 questions, 60 min)");
  });

  it("on Friday reminds about the weekly exam, the week's progress and the check-in", () => {
    const m = reminderMessage(
      "evening",
      ctx({ weekday: 5, items: [item("weekly-exam", "Weekly exam")] }),
    )!;
    expect(m.title).toBe("⏰ Weekly exam not taken yet");
    expect(m.body).toContain("• Weekly exam (50 questions, 30 min)");
    expect(m.body).toContain("This week: 4 of 6 planned lectures done");
    expect(m.body).toContain('say "weekly check-in"');
    const done = reminderMessage(
      "evening",
      ctx({
        weekday: 5,
        dailyExamCloses: false,
        items: [item("weekly-exam", "Weekly exam", true)],
      }),
    )!;
    expect(done.title).toBe("✅ Week done: weekly exam taken");
    const mock = reminderMessage(
      "evening",
      ctx({ weekday: 5, dailyExamCloses: false, items: [item("mock", "Mock test 1", true)] }),
    )!;
    expect(mock.title).toBe("✅ Week done: mock test taken");
  });
});
