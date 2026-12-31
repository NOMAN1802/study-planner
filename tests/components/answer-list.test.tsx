import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnswerList } from "@/components/workstation/answer-list";

const question = (id: string) => ({
  id,
  text: `Question ${id}`,
  options: ["a", "b", "c", "d"],
  section: "",
  lecture: "",
  answer: 1,
  explanation: null,
  source: null,
});
const questions = ["1", "2", "3"].map(question);
const records = [
  { id: "1", chosen: 1 },
  { id: "2", chosen: 0 },
  { id: "3", chosen: null },
];
const shown = () => screen.queryAllByTestId("exam-review-question").map((x) => x.textContent);

describe("AnswerList", () => {
  it("shows correct, wrong and unanswered questions apart, with their counts", () => {
    render(<AnswerList questions={questions} records={records} />);
    expect(shown()).toHaveLength(3);
    for (const [label, text] of [
      ["Correct 1", "Question 1"],
      ["Wrong 1", "Question 2"],
      ["Unanswered 1", "Question 3"],
    ]) {
      fireEvent.click(screen.getByRole("button", { name: label }));
      expect(shown()).toHaveLength(1);
      expect(shown()[0]).toContain(text);
    }
    fireEvent.click(screen.getByRole("button", { name: "All 3" }));
    expect(shown()).toHaveLength(3);
  });
});
