import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RoutineTab } from "@/components/workstation/routine-tab";
import { SetupForm } from "@/components/workstation/setup-form";
import { defaultRoutine } from "@/lib/workstation/routine";
import type { WsSlot } from "@/lib/workstation/server";

vi.mock("@/actions/workstation", () => ({
  setupPlan: vi.fn(async () => ({})),
  saveSlot: vi.fn(async () => ({})),
  deleteSlot: vi.fn(async () => ({})),
  resetRoutine: vi.fn(async () => ({})),
}));

const slots: WsSlot[] = defaultRoutine().map((s, i) => ({ ...s, id: `slot-${i}` }));

describe("RoutineTab", () => {
  it("shows 57 cycles a week with 7 on office days and 15 on Friday", () => {
    render(<RoutineTab slots={slots} />);
    expect(screen.getByTestId("ws-routine-total")).toHaveTextContent("57");
    expect(screen.getByText("(target 57)")).toBeInTheDocument();
    const days = screen.getAllByTestId("ws-routine-day");
    expect(days.map((d) => within(d).getByRole("heading").textContent)).toEqual([
      "Saturday",
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
    ]);
    expect(within(days[0]).getByText("7 cycles")).toBeInTheDocument();
    expect(within(days[6]).getByText("15 cycles")).toBeInTheDocument();
    // The office slots: the lecture video and the book PDF, on the website.
    expect(
      within(days[0]).getByText("Lecture video on the website (at the office, 1.25×)"),
    ).toBeInTheDocument();
    expect(within(days[0]).getAllByText("Office").length).toBeGreaterThanOrEqual(1);
  });

  it("shows the printed timetable for office days, Thursday, off days and Friday", () => {
    render(<RoutineTab slots={slots} />);
    const timetable = screen.getByTestId("ws-timetable");
    expect(within(timetable).getByText(/push 5 minutes before each session/)).toBeInTheDocument();
    expect(
      within(timetable)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual([
      // The usual timetable, then the Ramadan one.
      ...["Saturday to Wednesday", "Thursday", "Off day", "Friday"],
      ...["Saturday to Wednesday", "Thursday", "Off day", "Friday"],
    ]);
    expect(within(timetable).getByText("9:15–10:45 pm")).toBeInTheDocument();
    expect(
      within(timetable).getAllByText("Lecture video on the website, at the office, 1.25× speed"),
    ).toHaveLength(2);
    expect(within(timetable).getAllByText("Daily exam, 20 questions")).toHaveLength(4);
    expect(within(timetable).getAllByText("Sat 5:20–8:20 am")).toHaveLength(2);
  });

  it("warns when the week no longer adds up to 57", () => {
    render(
      <RoutineTab
        slots={slots.filter((s) => !(s.weekday === 5 && s.label === "Weekly revision"))}
      />,
    );
    expect(screen.getByTestId("ws-routine-total")).toHaveTextContent("53");
    expect(screen.getByText("· target is 57")).toBeInTheDocument();
  });

  it("opens an add-slot form for a day", () => {
    render(<RoutineTab slots={slots} />);
    fireEvent.click(screen.getByRole("button", { name: "Add slot on Friday" }));
    const form = screen.getByRole("form", { name: "New slot on Friday" });
    expect(within(form).getByLabelText("Start")).toHaveValue("19:00");
    expect(within(form).getByLabelText("Type")).toHaveValue("STUDY");
  });
});

describe("SetupForm", () => {
  it("defaults to a 95 + 13 day plan from the given start", () => {
    render(<SetupForm defaultStart="2026-11-17" />);
    expect(screen.getByLabelText("First study day")).toHaveValue("2026-11-17");
    expect(screen.getByLabelText("Learning days")).toHaveValue(95);
    expect(screen.getByLabelText("Revision days")).toHaveValue(13);
    expect(screen.getByRole("button", { name: "Create study plan" })).toBeEnabled();
  });
});
