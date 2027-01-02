import React from "react";
import Markdown from "react-markdown";
import { SHORT_ANSWER_LIMIT, type Question } from "portal-shared";
import Select from "./Select";

export const emptyQuestion = (): Question => ({
  type: "single",
  question: "",
  options: ["", ""],
  answer: 0,
  marks: 1,
});

interface Props {
  questions: Question[];
  onChange: (questions: Question[]) => void;
  locked: boolean;
}

export default function ExamQuestionEditor({
  questions,
  onChange,
  locked,
}: Props) {
  const editorId = React.useId();

  const totalMarks = questions.reduce(
    (total, q) => total + (Number.isFinite(q.marks) ? q.marks : 0),
    0,
  );
  function replace(index: number, question: Question) {
    onChange(questions.map((q, i) => i === index ? question : q));
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    const newIndex = index + direction;

    if (locked || newIndex < 0 || newIndex >= questions.length) {
      return;
    }

    const updatedQuestions = [...questions];

    [updatedQuestions[index], updatedQuestions[newIndex]] = [
      updatedQuestions[newIndex],
      updatedQuestions[index],
    ];

    onChange(updatedQuestions);
  }

  function changeType(index: number, type: Question["type"]) {
    const q = questions[index];

    if (locked || q.type === type) return;

    const common = { question: q.question, marks: q.marks };

    if (type === "short") {
      replace(index, { ...common, type, accepted: [""] });

      return;
    }

    const options = q.type === "short" ? ["", ""] : q.options;

    if (type === "multiple") {
      const answers = q.type === "single" ? [q.answer] : [];
      replace(index, { ...common, type, options, answers });
    } else {
      const answer = q.type === "multiple" ? (q.answers[0] ?? 0) : 0;
      replace(index, { ...common, type, options, answer });
    }
  }

  function toggleAnswer(index: number, option: number) {
    const q = questions[index];

    if (q.type !== "multiple") return;

    const answers = q.answers.includes(option)
      ? q.answers.filter((answer) => answer !== option)
      : [...q.answers, option].sort((a, b) => a - b);

    replace(index, { ...q, answers });
  }

  function removeOption(index: number, option: number) {
    const q = questions[index];

    if (q.type === "short") return;

    const options = q.options.filter((_, i) => i !== option);

    if (q.type === "single") {
      const answer =
        q.answer === option ? 0 : q.answer > option ? q.answer - 1 : q.answer;

      replace(index, { ...q, options, answer });
    } else {
      const answers = q.answers
        .filter((answer) => answer !== option)
        .map((answer) => (answer > option ? answer - 1 : answer));

      replace(index, { ...q, options, answers });
    }
  }

  return (
    <div className="exam-question-editor">
      <h3>Questions</h3>

      <p aria-live="polite">
        Question count: {questions.length} | Total marks: {totalMarks}
      </p>

      {questions.map((q, index) => (
        <fieldset className="exam-question-fields" key={index}>
          <legend>Question {index + 1}</legend>

          <div className="exam-editor-actions exam-question-toolbar">
            <button
              type="button"
              className="btn-ghost"
              disabled={locked || index === 0}
              onClick={() => moveQuestion(index, -1)}
              aria-label={`Move question ${index + 1} up`}
            >
              ↑<span> Move Up</span>
            </button>

            <button
              type="button"
              className="btn-ghost"
              disabled={locked || index === questions.length - 1}
              onClick={() => moveQuestion(index, 1)}
              aria-label={`Move question ${index + 1} down`}
            >
              ↓<span> Move Down</span>
            </button>

            <label className="exam-question-marks">
              Marks
              <input
                aria-label={`Question ${index + 1} marks`}
                type="number"
                step="any"
                min="0"
                value={Number.isFinite(q.marks) ? q.marks : ""}
                onChange={(e) => replace(index, { ...q, marks: e.target.valueAsNumber })}
              />
            </label>
          </div>

          <div className="exam-question-header">
            <label>
              Question {index + 1} text
              <textarea
                aria-label={`Question ${index + 1} text`}
                rows={2}
                value={q.question}
                onChange={(e) => replace(index, { ...q, question: e.target.value })}
              />
            </label>
            <div className="exam-question-type">
              Question type
              <Select
                value={q.type}
                onChange={(type) => changeType(index, type)}
                options={[
                  { value: "single", label: "Single answer" },
                  { value: "multiple", label: "Select all that apply" },
                  { value: "short", label: "Short text" },
                ]}
                label={`Question ${index + 1} type`}
                disabled={locked}
              />
            </div>
          </div>

          {q.question && (
            <div className="exam-preview" aria-label={`Question ${index + 1} preview`}>
              <Markdown>{q.question}</Markdown>
            </div>
          )}

          <h4 className="exam-options-heading">
            {q.type === "short" ? "Accepted answers" : "Answer options"}
          </h4>

          {q.type === "short" ? q.accepted.map((answer, i) => (
            <div className="exam-accepted-answer" key={i}>
              <input
                type="text"
                aria-label={`Question ${index + 1} accepted answer ${i + 1}`}
                placeholder={`Accepted answer ${i + 1}`}
                required
                maxLength={SHORT_ANSWER_LIMIT}
                value={answer}
                onChange={(e) => replace(index, {
                  ...q,
                  accepted: q.accepted.map((text, n) => n === i ? e.target.value : text),
                })}
              />
              <button
                type="button"
                className="btn-ghost"
                aria-label={`Remove accepted answer ${i + 1}`}
                disabled={q.accepted.length === 1}
                onClick={() => replace(index, { ...q, accepted: q.accepted.filter((_, n) => n !== i) })}
              >
                Remove
              </button>
            </div>
          )) : q.options.map((option, i) => (
            <div className="exam-option-editor" key={i}>
              <label htmlFor={`${editorId}-${index}-${i}`}>
                Question {index + 1} option {i + 1}
              </label>
              <textarea
                id={`${editorId}-${index}-${i}`}
                rows={2}
                value={option}
                onChange={(e) =>
                  replace(index, {
                    ...q,
                    options: q.options.map((text, n) =>
                      n === i ? e.target.value : text,
                    ),
                  })
                }
              />

              <label className="exam-correct-option">
                {q.type === "single" ? (
                  <input
                    type="radio"
                    name={`answer-${index}`}
                    checked={q.answer === i}
                    onChange={() => replace(index, { ...q, answer: i })}
                  />
                ) : (
                  <input
                    type="checkbox"
                    checked={q.answers.includes(i)}
                    onChange={() => toggleAnswer(index, i)}
                  />
                )}
                <span>Correct<span className="sr-only"> option {i + 1}</span></span>
              </label>

              <button
                type="button"
                className="btn-ghost"
                disabled={locked || q.options.length <= 2}
                onClick={() => removeOption(index, i)}
              >
                Remove<span className="sr-only"> option {i + 1}</span>
              </button>

              {option && (
                <div className="exam-preview" aria-label={`Option ${i + 1} preview`}>
                  <Markdown>{option}</Markdown>
                </div>
              )}
            </div>
          ))}

          <div className="exam-editor-actions">
            <button
              type="button"
              className="btn-ghost"
              disabled={locked && q.type !== "short"}
              onClick={() => replace(index, q.type === "short"
                ? { ...q, accepted: [...q.accepted, ""] }
                : { ...q, options: [...q.options, ""] })}
            >
              {q.type === "short" ? "Add accepted answer" : "Add option"}
            </button>

            <button
              type="button"
              className="btn-ghost"
              disabled={locked}
              onClick={() => onChange(questions.filter((_, i) => i !== index))}
            >
              Remove question
            </button>
          </div>
        </fieldset>
      ))}

      <button
        type="button"
        className="btn-ghost"
        disabled={locked}
        onClick={() => onChange([...questions, emptyQuestion()])}
      >
        Add question
      </button>
    </div>
  );
}
