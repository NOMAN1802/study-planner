import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { serverActionDone, signUp, taskRow } from "./helpers";
import { seedQuestions } from "./seed";

/**
 * Today's study day in the browser (the account's timezone comes from the browser at
 * signup). Study days start at 08:30, so the early morning belongs to the day before.
 */
async function browserToday(page: Page): Promise<string> {
  return page.evaluate(() => {
    const d = new Date();
    if (d.getHours() * 60 + d.getMinutes() < 8 * 60 + 30) d.setDate(d.getDate() - 1);
    return d.toLocaleDateString("en-CA");
  });
}

async function setUpPlan(page: Page) {
  await page.goto("/work-station");
  await expect(page.getByRole("heading", { name: "Set up your BCS study plan" })).toBeVisible();
  await expect(page.getByText("115 lectures")).toBeVisible();
  await page.getByLabel("First study day").fill(await browserToday(page));
  await page.getByRole("button", { name: "Create study plan" }).click();
  await expect(page.getByRole("heading", { name: "BCS Preliminary" })).toBeVisible({
    timeout: 30_000,
  });
}

function subjectCard(page: Page, name: string) {
  return page.getByTestId("ws-subject").filter({ hasText: name });
}

test.describe("work-station", () => {
  test("sets up the BCS plan, tracks lectures, office tasks, routine and exams", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await signUp(page);
    await setUpPlan(page);

    // Today: vocabulary first, then the first English lectures.
    await expect(page.getByRole("heading", { name: "Today's study" })).toBeVisible();
    const items = page.getByTestId("ws-item");
    // Vocabulary: 4 new words a day (5 on Saturday, revision on Friday).
    await expect(items.first()).toContainText(
      /(Words 1–[45]|Vocabulary revision) · Vocabulary 01: Part 1/,
    );
    // Office days 4:10 pm, Thursday 10:20 am, Friday 9:10 am.
    await expect(items.first()).toContainText(/4:10–4:30 pm|10:20–10:30 am|9:10–9:30 am/);
    // The word day links to the vocabulary lecture behind it.
    await expect(items.first().getByRole("link", { name: /^Lecture/ })).toHaveAttribute(
      "href",
      "https://youtu.be/7EP3Cj57e40",
    );
    await expect(items.first().getByTestId("ws-book")).toBeVisible();
    // The Math track: 2 hours in the evening.
    const math = items.filter({ hasText: "গণিত ০১" });
    await expect(math).toHaveCount(2);
    await expect(math.first()).toContainText("hour 1 of 6");
    await expect(math.last()).toContainText("hour 2 of 6");
    const lecture = items.filter({ hasText: /^Lit 01: Literary Terms/ });
    await expect(lecture).toHaveCount(1);
    // Its lecture book pages open through the app (a signed link to private storage).
    await expect(lecture.getByTestId("ws-book")).toHaveAttribute(
      "href",
      /^\/work-station\/book\/[0-9a-f-]+$/,
    );
    await expect(page.getByTestId("ws-today-cycles")).toHaveText(/^0\/(7|13)$/);
    await expect(page.getByTestId("ws-week-cycles")).toHaveText("0/55");
    await expect(page.getByTestId("ws-buffer")).toHaveText(/^[+-]\d+$/);

    // Sections are pages in a sidebar dropdown under Study Station.
    const station = page.getByRole("button", { name: "Study Station" });
    await expect(station).toHaveAttribute("aria-expanded", "true");
    await station.click();
    await expect(page.getByRole("link", { name: "Routine", exact: true })).toBeHidden();
    await station.click();

    // Routine: 55 cycles a week.
    await page.getByRole("link", { name: "Routine", exact: true }).click();
    await expect(page).toHaveURL(/\/work-station\/routine$/);
    await expect(page.getByTestId("ws-routine-total")).toHaveText("55");
    await expect(page.getByTestId("ws-routine-day")).toHaveCount(7);

    // Subjects: 9 in order + daily vocabulary; mark a lecture done.
    await page.getByRole("link", { name: "Subjects", exact: true }).click();
    await expect(page.getByTestId("ws-subject")).toHaveCount(10);
    const english = subjectCard(page, "English Literature + Grammar");
    await expect(english.getByTestId("ws-subject-progress")).toHaveText("0/29");
    // A merged lecture links each of its videos as a part.
    const grammar1 = english
      .getByTestId("ws-topic")
      .filter({ hasText: "Grammar 1: Basic & Gerund Participle" });
    for (const [part, url] of [
      ["Part 1", "https://youtu.be/VPCPjHUP3FY"],
      ["Part 2", "https://youtu.be/3v6N-2270EU"],
    ]) {
      await expect(grammar1.getByRole("link", { name: new RegExp(`^${part}`) })).toHaveAttribute(
        "href",
        url,
      );
    }
    // Each subject has a day-by-day routine: English starts on day 1 with its first lecture.
    const routine = english.getByTestId("ws-subject-routine");
    await routine.getByText("Day-by-day routine").click();
    const firstDay = routine.getByTestId("ws-subject-routine-day").first();
    await expect(firstDay).toContainText("Day 1");
    await expect(firstDay).toContainText("Lit 01: Literary Terms");
    await expect(routine.getByText("Subject final")).toBeVisible();
    const done = serverActionDone(page);
    await english.getByRole("checkbox", { name: "Mark Lit 01: Literary Terms as done" }).check();
    await done;
    await page.reload();
    await expect(
      subjectCard(page, "English Literature + Grammar").getByTestId("ws-subject-progress"),
    ).toHaveText("1/29");

    // Archived: the finished lecture, still ticked on Subjects too.
    await page.getByRole("link", { name: "Archived", exact: true }).click();
    await expect(page).toHaveURL(/\/work-station\/archived$/);
    await expect(page.getByTestId("ws-archived-lectures")).toHaveText("1/115");
    await expect(page.getByTestId("ws-archived-topic")).toHaveCount(1);
    await expect(page.getByTestId("ws-archived-topic")).toContainText("Lit 01: Literary Terms");

    // Plan: lecture count and subject order.
    await page.getByRole("link", { name: "Plan", exact: true }).click();
    await expect(page.getByTestId("ws-lectures-done")).toHaveText("1/115");
    await expect(page.getByTestId("ws-plan-subject").first()).toContainText(
      "English Literature + Grammar",
    );
    await expect(page.getByTestId("ws-plan-subject").nth(2)).toContainText("Math + Mental Ability");
    await expect(page.getByText("95 learning + 13 revision days")).toBeVisible();
    // Start day and plan length can change without losing progress.
    const plan = page.getByRole("form", { name: "Plan settings" });
    const startDay = await plan.getByLabel("First study day").inputValue();
    const nextDay = new Date(Date.parse(`${startDay}T00:00:00Z`) + 86_400_000)
      .toISOString()
      .slice(0, 10);
    await plan.getByLabel("First study day").fill(nextDay);
    await plan.getByLabel("Learning days").fill("85");
    await plan.getByLabel("Revision days").fill("15");
    const saved = serverActionDone(page);
    await plan.getByRole("button", { name: "Save plan" }).click();
    await saved;
    await expect(page.getByText("85 learning + 15 revision days")).toBeVisible();
    await expect(plan.getByLabel("First study day")).toHaveValue(nextDay);
    // Holidays: studied like a Friday.
    await plan.getByLabel("Holidays").fill("2026-12-16");
    await plan.getByRole("button", { name: "Add holiday" }).click();
    const savedHoliday = serverActionDone(page);
    await plan.getByRole("button", { name: "Save plan" }).click();
    await savedHoliday;
    await page.reload();
    await expect(
      page.getByRole("form", { name: "Plan settings" }).getByRole("list", { name: "Holiday list" }),
    ).toContainText("Wed 16 Dec");
    await expect(page.getByTestId("ws-lectures-done")).toHaveText("1/115");

    // Office: the old Study Station tab now leads to Office tasks; a task added there shows in Tasks.
    await page.goto("/work-station/office");
    await expect(page).toHaveURL(/\/office\/tasks$/, { timeout: 30_000 });
    const add = page.getByRole("form", { name: "Add office task" });
    await add.getByLabel("Task").fill("Prepare budget sheet");
    await add.getByRole("button", { name: "Add task" }).click();
    await expect(
      page.getByTestId("office-task").filter({ hasText: "Prepare budget sheet" }),
    ).toBeVisible({ timeout: 30_000 });
    await page.goto("/tasks");
    await expect(taskRow(page, "Prepare budget sheet")).toContainText("Office");
    // Subject timers are not listed as tasks.
    await expect(page.getByTestId("task-row")).toHaveCount(1);

    // Exams: record a weekly exam.
    await page.goto("/work-station/exams");
    const form = page.getByRole("form", { name: "Record exam" });
    await form.getByLabel("Exam").selectOption("WEEKLY");
    await form.getByLabel("Score").fill("40");
    await form.getByLabel("Out of").fill("50");
    await form.getByRole("button", { name: "Save result" }).click();
    await expect(page.getByTestId("ws-exam-score").first()).toHaveText("40/5080%");
  });

  test("a daily exam from the question bank: timed, marked, recorded", async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signUp(page);
    await setUpPlan(page);
    await seedQuestions(email);

    // Nothing ticked done yet: no topics to take a real exam on.
    await page.goto("/work-station/exams");
    const real = page.getByTestId("exam-start-topics");
    await expect(real.getByRole("button", { name: "Start daily exam" })).toBeDisabled();
    // The Today tab's shortcut is locked too.
    await page.goto("/work-station");
    const todayExam = page.getByTestId("today-exam");
    await expect(todayExam.getByRole("button", { name: "Take today's exam" })).toBeDisabled();

    // Tick a lecture done: it becomes a topic, picked by default for today's exam.
    await page.goto("/work-station/subjects");
    const done = serverActionDone(page);
    await subjectCard(page, "English Literature + Grammar")
      .getByRole("checkbox", { name: "Mark Lit 01: Literary Terms as done" })
      .check();
    await done;
    await page.goto("/work-station");
    await expect(todayExam.getByTestId("today-exam-summary")).toHaveText(
      /\d+ questions · 15 min · from 1 lecture just finished · any time 08:30–23:00/,
    );
    await expect(todayExam.getByRole("button", { name: "Take today's exam" })).toBeEnabled();
    await page.goto("/work-station/exams");
    const topic = real.getByRole("checkbox", { name: /Lit 01: Literary Terms/ });
    await expect(topic).toBeChecked();
    await expect(real.getByTestId("exam-start-summary")).toHaveText(
      /\d+ questions · 15 min · real exam/,
    );
    // Untick it: nothing to ask. Tick it again and start.
    await topic.uncheck();
    await expect(real.getByRole("button", { name: "Start daily exam" })).toBeDisabled();
    await topic.check();
    await real.getByRole("button", { name: "Start daily exam" }).click();

    await expect(page).toHaveURL(/\/work-station\/exam\/[0-9a-f-]+$/, { timeout: 30_000 });
    await expect(page.getByTestId("exam-timer")).toHaveText(/1[45]:\d\d/);
    const questions = page.getByTestId("exam-question");
    const count = await questions.count();
    expect(count).toBeGreaterThanOrEqual(3);
    expect(count).toBeLessThanOrEqual(20);

    // Answer the first question, reload: the choice is kept.
    await questions.first().getByRole("radio").first().check();
    await expect(page.getByTestId("exam-progress")).toContainText(`1/${count} answered`);
    await page.reload();
    await expect(questions.first().getByRole("radio").first()).toBeChecked();

    await page.getByRole("button", { name: "Submit answers" }).first().click();
    await expect(page.getByText(`${count - 1} left blank. Submit?`)).toBeVisible();
    await page.getByRole("button", { name: "Submit", exact: true }).click();

    // Marked straight away, with the right answers shown.
    await expect(page.getByTestId("exam-result-score")).toContainText(`/${count}`, {
      timeout: 30_000,
    });
    await expect(page.getByTestId("exam-review-question")).toHaveCount(count);
    await expect(page.getByLabel("Unanswered")).toHaveCount(count - 1);

    // Recorded under Exams, linking back to the review.
    await page.goto("/work-station/exams");
    const result = page.getByTestId("ws-exam").first();
    await expect(result).toContainText("Daily exam");
    await expect(result.getByTestId("ws-exam-score")).toContainText(`/${count}`);
    await result.getByTestId("ws-exam-open").click();
    await expect(page.getByTestId("exam-result-score")).toBeVisible();

    // The real exam reaches the dashboard.
    await page.goto("/dashboard");
    const panel = page.getByTestId("panel-exams");
    await expect(panel.getByTestId("exam-count")).toHaveText("1 real exam");
    await expect(panel.getByTestId("exam-recent")).toHaveCount(1);
    await expect(panel.getByTestId("exam-recent").first()).toContainText(`/${count}`);

    // Practice: same topic, checked as you go, not saved.
    await page.goto("/work-station/exams");
    const practice = page.getByTestId("practice-start");
    // Its daily exam is taken, so it is no longer picked by default: pick it.
    await practice.getByRole("checkbox", { name: /Lit 01: Literary Terms/ }).check();
    await practice.getByLabel("Questions").selectOption("10");
    await practice.getByRole("button", { name: "Start practice" }).click();
    await expect(page).toHaveURL(/\/work-station\/practice\?topic=[0-9a-f-]+&n=10$/);
    const first = page.getByTestId("practice-question").first();
    await first.getByRole("button").first().click();
    await expect(first.getByTestId("practice-feedback")).toHaveText(/^(Correct\.|Wrong — )/);
    await expect(page.getByTestId("practice-tally")).toContainText(/1 (correct|wrong)/);

    // Question Bank: lectures with questions link to practice on all their questions, from
    // Today and Subjects.
    await page.goto("/work-station");
    await expect(
      page
        .getByTestId("ws-item")
        .filter({ hasText: /^Lit 01: Literary Terms/ })
        .getByTestId("ws-question-bank"),
    ).toHaveAttribute("href", /^\/work-station\/practice\?topic=[0-9a-f-]+&n=all&from=today$/);
    await page.goto("/work-station/subjects");
    await subjectCard(page, "English Literature + Grammar")
      .getByTestId("ws-topic")
      .filter({ hasText: "Lit 01: Literary Terms" })
      .getByTestId("ws-question-bank")
      .click();
    await expect(page).toHaveURL(/\/work-station\/practice\?topic=[0-9a-f-]+&n=all&from=subjects$/);
    await expect(page.getByRole("heading", { name: "Lit 01: Literary Terms" })).toBeVisible();
    await expect(page.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("practice-question").nth(2)).toBeVisible();
    await page.getByRole("link", { name: "Subjects", exact: true }).first().click();
    await expect(page).toHaveURL(/\/work-station\/subjects$/);

    await page.goto("/dashboard");
    await expect(page.getByTestId("panel-exams").getByTestId("exam-count")).toHaveText(
      "1 real exam",
    );
  });

  test("ticking today's items counts them and completes the session", async ({ page }) => {
    test.setTimeout(120_000);
    await signUp(page);
    await setUpPlan(page);

    // No study timer: no Start buttons on Today or Subjects.
    await expect(page.getByRole("link", { name: /^Start / })).toHaveCount(0);

    const items = page.getByTestId("ws-item");
    const lecture = items.filter({ hasText: /^Lit 01: Literary Terms/ });
    const saved = serverActionDone(page);
    await lecture.getByRole("checkbox", { name: "Mark Lit 01: Literary Terms as done" }).check();
    await saved;
    // A lecture counts its planned 2 hours.
    await expect(page.getByTestId("ws-today-cycles")).toHaveText(/^2\/(7|13)$/);
    await expect(lecture).toHaveAttribute("data-done", "true");
    // Ticked items stay on the list.
    await page.reload();
    await expect(items.filter({ hasText: /^Lit 01: Literary Terms/ })).toHaveAttribute(
      "data-done",
      "true",
    );

    // Tick everything that can be ticked by hand (exams tick once a result is recorded).
    const open = page
      .getByTestId("ws-item")
      .locator("input[type=checkbox]:not(:checked):not([disabled])");
    while ((await open.count()) > 0) {
      const saved = serverActionDone(page);
      await open.first().check();
      await saved;
    }
    const exams = await page
      .getByTestId("ws-item")
      .locator("input[type=checkbox][disabled]")
      .count();
    if (exams === 0) {
      await expect(page.getByRole("heading", { name: "Study session complete" })).toBeVisible();
      await expect(page.getByTestId("ws-session-complete")).toContainText("All ");

      // Extra time: with the lecture, its question bank (and daily exam, when the
      // bank has its questions) done, the next lecture in the plan is offered; ticking it counts for
      // today, keeps it listed as an extra lecture and offers the one after it.
      // The shared question bank may hold Lit 01's questions: then record its daily exam first.
      const examFirst = page.getByText(
        "Study ahead: the next lecture unlocks once today's daily exam is done.",
      );
      if (await examFirst.isVisible()) {
        await page.goto("/work-station/exams");
        const form = page.getByRole("form", { name: "Record exam" });
        await form.getByLabel("Exam").selectOption("DAILY");
        await form.getByLabel("Score").fill("15");
        await form.getByLabel("Out of").fill("20");
        await form.getByRole("button", { name: "Save result" }).click();
        await expect(page.getByTestId("ws-exam-score").first()).toHaveText("15/2075%");
        await page.goto("/work-station");
        await expect(examFirst).toBeHidden();
      }
      const extra = page.getByTestId("ws-extra-item");
      await expect(extra).toHaveCount(1);
      await expect(extra.first()).not.toHaveAttribute("data-done", "true");
      const next = (await extra.first().locator("p").first().textContent())!.trim();
      const before = (await page.getByTestId("ws-today-cycles").textContent())!;
      const saved = serverActionDone(page);
      await extra
        .first()
        .getByRole("checkbox", { name: `Mark ${next} as done` })
        .check();
      await saved;
      await page.reload();
      await expect(extra).toHaveCount(2);
      await expect(extra.filter({ hasText: next })).toHaveAttribute("data-done", "true");
      await expect(extra.nth(1)).not.toHaveAttribute("data-done", "true");
      await expect(page.getByTestId("ws-today-cycles")).not.toHaveText(before);
      await expect(page.getByRole("heading", { name: "Study session complete" })).toBeVisible();
    }

    await page.goto("/work-station/subjects");
    await expect(page.getByRole("link", { name: /^Start / })).toHaveCount(0);
    await page.goto("/dashboard");
    await expect(page.getByTestId("study-today")).not.toHaveText(/^0\//);
  });
});

test.describe("work-station accessibility", () => {
  test.use({ reducedMotion: "reduce" });

  test("every tab has no accessibility violations in light and dark", async ({ page }) => {
    test.setTimeout(150_000);
    await signUp(page);
    await page.goto("/work-station");
    await expect(page.getByRole("heading", { name: "Set up your BCS study plan" })).toBeVisible();
    await page.waitForTimeout(300);
    await scan(page, "work-station setup");
    await setUpPlan(page);
    for (const tab of ["today", "plan", "subjects", "exams", "office", "routine"]) {
      await page.goto(tab === "today" ? "/work-station" : `/work-station/${tab}`);
      if (tab === "office") await expect(page).toHaveURL(/\/office\/tasks$/, { timeout: 30_000 });
      await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
      for (const theme of ["light", "dark"] as const) {
        await page.evaluate((t) => {
          document.documentElement.classList.toggle("dark", t === "dark");
          document.documentElement.style.colorScheme = t;
        }, theme);
        await page.waitForTimeout(300);
        await scan(page, `work-station ${tab} (${theme})`);
      }
    }
  });
});

async function scan(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const found = results.violations.map((v) => ({
    rule: v.id,
    nodes: v.nodes
      .slice(0, 4)
      .map(
        (n) =>
          `${n.target.join(" ")} — ${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 220)}`,
      ),
  }));
  expect.soft(found, `axe violations on ${label}`).toEqual([]);
}
