import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ExamQuestionEditor from "../../frontend/src/components/ExamQuestionEditor";
import type { Question } from "portal-shared";

const questions: Question[] = [
  {
    type: "single",
    question: "Question A",
    options: ["A1", "A2"],
    answer: 1,
    marks: 2,
  },
  {
    type: "multiple",
    question: "Question B",
    options: ["B1", "B2", "B3"],
    answers: [0, 2],
    marks: 3,
  },
  {
    type: "single",
    question: "Question C",
    options: ["C1", "C2"],
    answer: 0,
    marks: 1,
  },
];

function renderEditor(initialQuestions = questions, locked = false) {
  const onChange = vi.fn();

  const result = render(
    <ExamQuestionEditor
      questions={initialQuestions}
      onChange={onChange}
      locked={locked}
    />,
  );

  return { onChange, rerender: result.rerender };
}

function StatefulEditor({
  initialQuestions = questions,
}: {
  initialQuestions?: Question[];
}) {
  const [currentQuestions, setCurrentQuestions] = useState(initialQuestions);

  return (
    <ExamQuestionEditor
      questions={currentQuestions}
      onChange={setCurrentQuestions}
      locked={false}
    />
  );
}

describe("ExamQuestionEditor question reordering", () => {
  it("moves a question up with its correct answers", async () => {
    const user = userEvent.setup();
    const { onChange } = renderEditor();

    await user.click(
      screen.getByRole("button", { name: "Move question 2 up" }),
    );

    const updated = onChange.mock.calls[0][0];

    expect(updated[0].question).toBe("Question B");
    expect(updated[0].type).toBe("multiple");
    expect(updated[0].options).toEqual(["B1", "B2", "B3"]);
    expect(updated[0].marks).toBe(3);

    if (updated[0].type === "multiple") {
      expect(updated[0].answers).toEqual([0, 2]);
    }

    expect(updated[1].question).toBe("Question A");
    expect(updated[1].options).toEqual(["A1", "A2"]);
    expect(updated[1].marks).toBe(2);

    if (updated[1].type === "single") {
      expect(updated[1].answer).toBe(1);
    }
  });

  it("moves a question down with its correct answer", async () => {
    const user = userEvent.setup();
    const { onChange } = renderEditor();

    await user.click(
      screen.getByRole("button", { name: "Move question 1 down" }),
    );

    const updated = onChange.mock.calls[0][0];

    expect(updated[0].question).toBe("Question B");
    expect(updated[1].question).toBe("Question A");
    expect(updated[1].options).toEqual(["A1", "A2"]);
    expect(updated[1].marks).toBe(2);

    if (updated[1].type === "single") {
      expect(updated[1].answer).toBe(1);
    }

    if (updated[0].type === "multiple") {
      expect(updated[0].answers).toEqual([0, 2]);
    }
  });

  it("disables Move Up for the first question", () => {
    renderEditor();

    expect(
      screen.getByRole("button", { name: "Move question 1 up" }),
    ).toBeDisabled();
  });

  it("disables Move Down for the last question", () => {
    renderEditor();

    expect(
      screen.getByRole("button", { name: "Move question 3 down" }),
    ).toBeDisabled();
  });

  it("disables all reorder buttons when exam is locked", () => {
    renderEditor(questions, true);

    expect(
      screen.getByRole("button", { name: "Move question 1 up" }),
    ).toBeDisabled();

    expect(
      screen.getByRole("button", { name: "Move question 1 down" }),
    ).toBeDisabled();

    expect(
      screen.getByRole("button", { name: "Move question 2 up" }),
    ).toBeDisabled();

    expect(
      screen.getByRole("button", { name: "Move question 2 down" }),
    ).toBeDisabled();

    expect(
      screen.getByRole("button", { name: "Move question 3 up" }),
    ).toBeDisabled();

    expect(
      screen.getByRole("button", { name: "Move question 3 down" }),
    ).toBeDisabled();
  });
});

describe("ExamQuestionEditor question types and options", () => {
  it("switches between single, multiple, and short-answer questions", async () => {
    const user = userEvent.setup();
    const initial: Question[] = [
      {
        type: "single",
        question: "Type switching",
        options: ["First", "Second"],
        answer: 1,
        marks: 2,
      },
    ];
    const { onChange } = renderEditor(initial);

    await user.click(screen.getByRole("combobox", { name: "Question 1 type" }));
    await user.click(screen.getByRole("option", { name: "Select all that apply" }));

    let updated = onChange.mock.lastCall?.[0] as Question[];
    expect(updated[0]).toMatchObject({
      type: "multiple",
      question: "Type switching",
      options: ["First", "Second"],
      answers: [1],
      marks: 2,
    });

    await user.click(screen.getByRole("combobox", { name: "Question 1 type" }));
    await user.click(screen.getByRole("option", { name: "Short text" }));

    updated = onChange.mock.lastCall?.[0] as Question[];
    expect(updated[0]).toEqual({
      type: "short",
      question: "Type switching",
      accepted: [""],
      marks: 2,
    });
  });

  it("keeps the correct answers aligned when options are removed", async () => {
    const user = userEvent.setup();
    const initial: Question[] = [
      {
        type: "multiple",
        question: "Remove options",
        options: ["A", "B", "C", "D"],
        answers: [0, 2, 3],
        marks: 1,
      },
      {
        type: "single",
        question: "Remove single option",
        options: ["A", "B", "C"],
        answer: 2,
        marks: 1,
      },
    ];
    const { onChange, rerender } = renderEditor(initial);
    const firstQuestion = () => within(screen.getByRole("group", { name: "Question 1" }));
    const secondQuestion = () => within(screen.getByRole("group", { name: "Question 2" }));

    await user.click(firstQuestion().getByRole("button", { name: /Remove\s*option 2/ }));
    let updated = onChange.mock.lastCall?.[0] as Question[];
    expect(updated[0]).toMatchObject({
      options: ["A", "C", "D"],
      answers: [0, 1, 2],
    });
    rerender(
      <ExamQuestionEditor questions={updated} onChange={onChange} locked={false} />,
    );

    await user.click(firstQuestion().getByRole("button", { name: /Remove\s*option 1/ }));
    updated = onChange.mock.lastCall?.[0] as Question[];
    expect(updated[0]).toMatchObject({
      options: ["C", "D"],
      answers: [0, 1],
    });
    rerender(
      <ExamQuestionEditor questions={updated} onChange={onChange} locked={false} />,
    );

    await user.click(secondQuestion().getByRole("button", { name: /Remove\s*option 2/ }));
    updated = onChange.mock.lastCall?.[0] as Question[];
    expect(updated[1]).toMatchObject({
      options: ["A", "C"],
      answer: 1,
    });
  });

  it("disables type and option editing when locked", () => {
    const initial: Question[] = [
      {
        type: "multiple",
        question: "Locked question",
        options: ["A", "B", "C"],
        answers: [0, 2],
        marks: 1,
      },
    ];
    renderEditor(initial, true);
    const question = within(screen.getByRole("group", { name: "Question 1" }));

    expect(screen.getByRole("combobox", { name: "Question 1 type" })).toBeDisabled();
    expect(question.getByRole("button", { name: /Remove\s*option 1/ })).toBeDisabled();
    expect(question.getByRole("button", { name: /Remove\s*option 2/ })).toBeDisabled();
    expect(question.getByRole("button", { name: /Remove\s*option 3/ })).toBeDisabled();
    expect(question.getByRole("button", { name: "Add option" })).toBeDisabled();
    expect(question.getByRole("button", { name: "Remove question" })).toBeDisabled();
  });
});

describe("ExamQuestionEditor remaining editing rules", () => {
  const single: Question = {
    type: "single",
    question: "Q",
    options: ["A", "B", "C"],
    answer: 1,
    marks: 1,
  };
  const multiple: Question = {
    type: "multiple",
    question: "Q",
    options: ["A", "B", "C"],
    answers: [1, 2],
    marks: 1,
  };

  async function chooseType(user: ReturnType<typeof userEvent.setup>, name: string) {
    await user.click(screen.getByRole("combobox", { name: "Question 1 type" }));
    await user.click(screen.getByRole("option", { name }));
  }

  it("selects the first option when the correct one is removed", async () => {
    const user = userEvent.setup();
    const { onChange } = renderEditor([single]);

    await user.click(screen.getByRole("button", { name: /Remove\s*option 2/ }));

    expect(onChange.mock.lastCall?.[0][0]).toMatchObject({
      options: ["A", "C"],
      answer: 0,
    });
  });

  it("keeps the first correct answer when switching multiple to single", async () => {
    const user = userEvent.setup();
    const { onChange } = renderEditor([multiple]);

    await chooseType(user, "Single answer");

    expect(onChange.mock.lastCall?.[0][0]).toMatchObject({
      type: "single",
      answer: 1,
    });
  });

  it("starts with two blank options when switching from short text", async () => {
    const user = userEvent.setup();
    const { onChange } = renderEditor([
      { type: "short", question: "Q", accepted: ["yes"], marks: 1 },
    ]);

    await chooseType(user, "Single answer");

    expect(onChange.mock.lastCall?.[0][0]).toEqual({
      type: "single",
      question: "Q",
      options: ["", ""],
      answer: 0,
      marks: 1,
    });
  });

  it("unticks a correct answer", async () => {
    const user = userEvent.setup();
    const { onChange } = renderEditor([multiple]);

    await user.click(screen.getByRole("checkbox", { name: /Correct\s*option 2/ }));

    expect(onChange.mock.lastCall?.[0][0]).toMatchObject({ answers: [2] });
  });

  it("does not allow fewer than two options", () => {
    renderEditor([{ ...single, options: ["A", "B"] }]);

    expect(screen.getByRole("button", { name: /Remove\s*option 1/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Remove\s*option 2/ })).toBeDisabled();
  });

  it("disables Add question when locked", () => {
    renderEditor([single], true);

    expect(screen.getByRole("button", { name: "Add question" })).toBeDisabled();
  });
});

describe("ExamQuestionEditor totals", () => {
  it("displays the question count and total marks", () => {
    renderEditor();

    expect(screen.getByText(/Question count: 3/)).toBeInTheDocument();
    expect(screen.getByText(/Total marks: 6/)).toBeInTheDocument();
  });

  it("calculates total marks with decimal values", () => {
    const decimalQuestions = [
      { ...questions[0], marks: 1.5 },
      { ...questions[1], marks: 2.25 },
    ];

    renderEditor(decimalQuestions);

    expect(screen.getByText(/Total marks: 3.75/)).toBeInTheDocument();
  });

  it("treats an empty marks field as zero", async () => {
    const user = userEvent.setup();

    render(<StatefulEditor />);

    const marksInput = screen.getByRole("spinbutton", {
      name: "Question 1 marks",
    });

    await user.clear(marksInput);

    expect(marksInput).toHaveValue(null);
    expect(screen.getByText(/Total marks: 4/)).toBeInTheDocument();
  });

  it("updates total marks when a question's marks change", async () => {
    const user = userEvent.setup();

    render(<StatefulEditor />);

    const marksInput = screen.getByRole("spinbutton", {
      name: "Question 1 marks",
    });

    await user.clear(marksInput);
    await user.type(marksInput, "4");

    expect(screen.getByText(/Total marks: 8/)).toBeInTheDocument();
  });
});
