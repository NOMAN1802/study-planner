import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ExamStart } from "@/components/workstation/exam-start";

const startExam = vi.fn<(prev: unknown, form: FormData) => Promise<object>>(async () => ({}));
vi.mock("@/actions/exam", () => ({
  startExam: (prev: unknown, form: FormData) => startExam(prev, form),
}));

describe("ExamStart", () => {
  it("starts a full mock, or a half one, with the size picked", async () => {
    render(
      <ExamStart
        choices={{ topics: [], finals: [], bankSize: 10, inProgress: null, dailyClosesOn: null }}
      />,
    );
    const mock = within(screen.getByTestId("exam-start-mock"));
    expect(mock.getByText(/^150 questions · 90 min · 30 each/)).toBeInTheDocument();
    fireEvent.change(mock.getByLabelText("Paper"), { target: { value: "HALF" } });
    expect(mock.getByText(/^75 questions · 45 min · 15 each/)).toBeInTheDocument();
    fireEvent.click(mock.getByRole("button", { name: "Start half mock" }));
    await vi.waitFor(() => expect(startExam).toHaveBeenCalledOnce());
    const form = startExam.mock.calls[0][1];
    expect([form.get("kind"), form.get("size")]).toEqual(["MOCK", "HALF"]);
  });
});
