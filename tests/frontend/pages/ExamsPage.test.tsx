import { describe, it, expect, vi, beforeEach,afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { ExamListItem } from "portal-shared";

afterEach(() => {
  vi.restoreAllMocks();
});

vi.mock("../../../frontend/src/api");

import { api } from "../../../frontend/src/api";
import { fmtDateTime } from "../../../frontend/src/dateTime";
import ExamsPage from "../../../frontend/src/pages/ExamsPage";

const mockedApi = vi.mocked(api);

function makeExamListItem(overrides: Partial<ExamListItem> = {}): ExamListItem {
  return {
    id: 1,
    title: "Sample Exam",
    starts_at: "2026-12-05T10:00:00.000Z",
    ends_at: "2026-12-05T11:00:00.000Z",
    share_token: "tok-abc123",
    created_at: "2026-12-01 09:00:00",
    submission_count: 3,
    ...overrides,
  };
}

function renderExamsPage() {
  const user = userEvent.setup();
  const view = render(
    <MemoryRouter initialEntries={["/exams"]}>
      <ExamsPage />
    </MemoryRouter>,
  );
  return { user, ...view };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  mockedApi.getExams.mockResolvedValue([]);
  mockedApi.createExam.mockResolvedValue({
    id: 99,
    title: "Quiz 1",
    share_token: "tok-new",
  });
});

describe("ExamsPage", () => {
  it("requires a nonblank accepted answer and drops choice fields for short questions", async () => {
    const { user } = renderExamsPage();
    await user.type(screen.getByLabelText("Question 1 text"), "Engine?");
    await user.click(screen.getByLabelText("Question 1 type"));
    await user.click(screen.getByRole("option", { name: "Short text" }));
    const first = screen.getByLabelText("Question 1 accepted answer 1");
    expect(first).toHaveAttribute("maxlength", "200");
    expect(screen.getByLabelText("Remove accepted answer 1")).toBeDisabled();
    await user.type(first, "docker");
    await user.click(screen.getByRole("button", { name: "Add accepted answer" }));
    await user.type(screen.getByLabelText("Question 1 accepted answer 2"), "   ");
    const save = screen.getByRole("button", { name: "Create Exam" });
    await user.click(save);
    expect(mockedApi.createExam).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Question 1 needs at least one accepted answer");
    await user.click(screen.getByLabelText("Remove accepted answer 2"));
    await user.click(save);
    expect(mockedApi.createExam.mock.calls[0][1]).toEqual([
      { type: "short", question: "Engine?", marks: 1, accepted: ["docker"] },
    ]);
  });

  it("renders each exam with title, submission count, share link, View submissions link, and Export download link", async () => {
    mockedApi.getExams.mockResolvedValueOnce([
      makeExamListItem({
        id: 10,
        title: "Midterm Exam",
        submission_count: 12,
        share_token: "mid-123",
      }),
      makeExamListItem({
        id: 11,
        title: "Final Exam",
        submission_count: 0,
        share_token: "fin-456",
      }),
    ]);

    renderExamsPage();

    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(2);

    const first = within(items[0]);
    expect(first.getByText("Midterm Exam")).toBeInTheDocument();
    expect(first.getByText("12 submissions")).toBeInTheDocument();
    expect(first.getByText("/exam/mid-123")).toBeInTheDocument();
    expect(
      first.getByRole("button", { name: "Copy exam link" }),
    ).toBeInTheDocument();
    expect(
      first.getByRole("link", { name: "View submissions" }),
    ).toHaveAttribute("href", "/exams/10/submissions");
    const firstExport = first.getByRole("link", { name: "Export" });
    expect(firstExport).toHaveAttribute("href", "/api/exams/10/export");
    expect(firstExport).toHaveAttribute("download");

    const second = within(items[1]);
    expect(second.getByText("Final Exam")).toBeInTheDocument();
    expect(second.getByText("0 submissions")).toBeInTheDocument();
    expect(second.getByText("/exam/fin-456")).toBeInTheDocument();
    expect(
      second.getByRole("link", { name: "View submissions" }),
    ).toHaveAttribute("href", "/exams/11/submissions");
    const secondExport = second.getByRole("link", { name: "Export" });
    expect(secondExport).toHaveAttribute("href", "/api/exams/11/export");
    expect(secondExport).toHaveAttribute("download");
  });

  it("shows the formatted date range only when both starts_at and ends_at are set", async () => {
    const startIso = "2026-12-05T10:00:00.000Z";
    const endIso = "2026-12-05T11:30:00.000Z";

    mockedApi.getExams.mockResolvedValueOnce([
      makeExamListItem({
        id: 1,
        title: "With Window",
        starts_at: startIso,
        ends_at: endIso,
      }),
      makeExamListItem({
        id: 2,
        title: "Missing Start",
        starts_at: null,
        ends_at: endIso,
      }),
      makeExamListItem({
        id: 3,
        title: "Missing End",
        starts_at: startIso,
        ends_at: null,
      }),
      makeExamListItem({
        id: 4,
        title: "No Window",
        starts_at: null,
        ends_at: null,
      }),
    ]);

    renderExamsPage();

    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(4);

    const expectedRange = `${fmtDateTime(startIso)} to ${fmtDateTime(endIso)}`;
    expect(within(items[0]).getByText(expectedRange)).toBeInTheDocument();
    expect(within(items[1]).queryByText(/ to /)).not.toBeInTheDocument();
    expect(within(items[2]).queryByText(/ to /)).not.toBeInTheDocument();
    expect(within(items[3]).queryByText(/ to /)).not.toBeInTheDocument();
  });

  it("submits a new exam with ISO dates and null story, then clears fields and reloads exams", async () => {
    mockedApi.getExams
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        makeExamListItem({ id: 99, title: "Quiz 1", share_token: "tok-new" }),
      ]);

    const { user } = renderExamsPage();
    await waitFor(() => expect(mockedApi.getExams).toHaveBeenCalledTimes(1));

    const titleInput = screen.getByLabelText("Exam title");
    const opensAtInput = screen.getByLabelText("Opens at");
    const closesAtInput = screen.getByLabelText("Closes at");
    const questionInput = screen.getByLabelText("Question 1 text");
    const option1Input = screen.getByLabelText("Question 1 option 1");
    const option2Input = screen.getByLabelText("Question 1 option 2");
    const storyInput = screen.getByLabelText("Story in markdown");

    await user.type(titleInput, "Quiz 1");
    await user.type(opensAtInput, "2026-12-05T10:00");
    await user.type(closesAtInput, "2026-12-05T11:00");
    await user.type(questionInput, "What is 1 + 1?");
    await user.type(option1Input, "1");
    await user.type(option2Input, "2");

    await user.click(screen.getByRole("button", { name: "Create Exam" }));

    await waitFor(() => {
      expect(mockedApi.createExam).toHaveBeenCalledWith(
        "Quiz 1",
        [
          {
            type: "single",
            question: "What is 1 + 1?",
            options: ["1", "2"],
            answer: 0,
            marks: 1,
          },
        ],
        new Date("2026-12-05T10:00").toISOString(),
        new Date("2026-12-05T11:00").toISOString(),
        null,
      );
    });

    await waitFor(() => expect(mockedApi.getExams).toHaveBeenCalledTimes(2));
    expect(titleInput).toHaveValue("");
    expect(opensAtInput).toHaveValue("");
    expect(closesAtInput).toHaveValue("");
    expect(questionInput).toHaveValue("");
    expect(option1Input).toHaveValue("");
    expect(option2Input).toHaveValue("");
    expect(storyInput).toHaveValue("");
    expect(await screen.findByText("Quiz 1")).toBeInTheDocument();
    expect(window.localStorage.getItem("exam-creation-draft")).toBeNull();
  });

  it("restores an autosaved new exam after remounting", async () => {
    const { user, unmount } = renderExamsPage();
    await user.type(screen.getByLabelText("Exam title"), "Draft exam");
    await user.type(screen.getByLabelText("Question 1 text"), "Question in progress");
    await user.type(screen.getByLabelText("Story in markdown"), "Draft story");

    await waitFor(() => {
      expect(window.localStorage.getItem("exam-creation-draft")).not.toBeNull();
    });
    unmount();

    renderExamsPage();
    expect(await screen.findByLabelText("Exam title")).toHaveValue("Draft exam");
    expect(screen.getByLabelText("Question 1 text")).toHaveValue("Question in progress");
    expect(screen.getByLabelText("Story in markdown")).toHaveValue("Draft story");
    expect(screen.getByRole("button", { name: "Discard draft" })).toBeInTheDocument();
  });

  it("discards the saved draft and resets the form", async () => {
    window.localStorage.setItem("exam-creation-draft", JSON.stringify({
      title: "Draft exam",
      questions: [{ type: "single", question: "Draft question", options: ["A", "B"], answer: 0, marks: 1 }],
      startsAt: "",
      endsAt: "",
      story: "Draft story",
    }));

    const { user } = renderExamsPage();
    await user.click(await screen.findByRole("button", { name: "Discard draft" }));

    expect(window.localStorage.getItem("exam-creation-draft")).toBeNull();
    expect(screen.getByLabelText("Exam title")).toHaveValue("");
    expect(screen.getByLabelText("Question 1 text")).toHaveValue("");
    expect(screen.getByLabelText("Story in markdown")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Discard draft" })).not.toBeInTheDocument();
  });

  it.each([
    "{not valid json",
    JSON.stringify({ title: "Draft without valid questions" }),
  ])("ignores and removes invalid stored draft data: %s", async (storedDraft) => {
    window.localStorage.setItem("exam-creation-draft", storedDraft);

    renderExamsPage();

    expect(await screen.findByLabelText("Exam title")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Discard draft" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem("exam-creation-draft")).toBeNull();
  });

  it("sends a non-empty story as text", async () => {
    const { user } = renderExamsPage();
    await waitFor(() => expect(mockedApi.getExams).toHaveBeenCalledTimes(1));

    await user.type(screen.getByLabelText("Exam title"), "Story Exam");
    await user.type(screen.getByLabelText("Question 1 text"), "What is 1 + 1?");
    await user.type(screen.getByLabelText("Question 1 option 1"), "1");
    await user.type(screen.getByLabelText("Question 1 option 2"), "2");
    await user.type(
      screen.getByLabelText("Story in markdown"),
      "Read the passage first.",
    );

    await user.click(screen.getByRole("button", { name: "Create Exam" }));

    await waitFor(() => {
      expect(mockedApi.createExam).toHaveBeenCalledWith(
        "Story Exam",
        [
          {
            type: "single",
            question: "What is 1 + 1?",
            options: ["1", "2"],
            answer: 0,
            marks: 1,
          },
        ],
        "",
        "",
        "Read the passage first.",
      );
    });
  });

  it("sends empty strings when Opens at and Closes at are left blank", async () => {
    const { user } = renderExamsPage();
    await waitFor(() => expect(mockedApi.getExams).toHaveBeenCalledTimes(1));

    await user.type(screen.getByLabelText("Exam title"), "Untimed Exam");
    await user.type(screen.getByLabelText("Question 1 text"), "What is 1 + 1?");
    await user.type(screen.getByLabelText("Question 1 option 1"), "1");
    await user.type(screen.getByLabelText("Question 1 option 2"), "2");

    await user.click(screen.getByRole("button", { name: "Create Exam" }));

    await waitFor(() => {
      expect(mockedApi.createExam).toHaveBeenCalledWith(
        "Untimed Exam",
        [
          {
            type: "single",
            question: "What is 1 + 1?",
            options: ["1", "2"],
            answer: 0,
            marks: 1,
          },
        ],
        "",
        "",
        null,
      );
    });
  });

  it("shows the error message and keeps field values when createExam rejects", async () => {
    mockedApi.createExam.mockRejectedValueOnce(
      new Error("Closes at must be after opens at"),
    );

    const { user } = renderExamsPage();
    await waitFor(() => expect(mockedApi.getExams).toHaveBeenCalledTimes(1));

    const titleInput = screen.getByLabelText("Exam title");
    const opensAtInput = screen.getByLabelText("Opens at");
    const closesAtInput = screen.getByLabelText("Closes at");
    const questionInput = screen.getByLabelText("Question 1 text");
    const option1Input = screen.getByLabelText("Question 1 option 1");
    const option2Input = screen.getByLabelText("Question 1 option 2");
    const storyInput = screen.getByLabelText("Story in markdown");

    await user.type(titleInput, "Broken Exam");
    await user.type(opensAtInput, "2026-12-05T12:00");
    await user.type(closesAtInput, "2026-12-05T10:00");
    await user.type(questionInput, "What is 1 + 1?");
    await user.type(option1Input, "1");
    await user.type(option2Input, "2");
    await user.type(storyInput, "Keep this story");

    await user.click(screen.getByRole("button", { name: "Create Exam" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveClass("error");
    expect(alert).toHaveTextContent("Closes at must be after opens at");

    expect(titleInput).toHaveValue("Broken Exam");
    expect(opensAtInput).toHaveValue("2026-12-05T12:00");
    expect(closesAtInput).toHaveValue("2026-12-05T10:00");
    expect(questionInput).toHaveValue("What is 1 + 1?");
    expect(option1Input).toHaveValue("1");
    expect(option2Input).toHaveValue("2");
    expect(storyInput).toHaveValue("Keep this story");
    expect(mockedApi.getExams).toHaveBeenCalledTimes(1);
  });

  it("shows the error message when getExams rejects", async () => {
    mockedApi.getExams.mockRejectedValueOnce(new Error("Failed to load exams"));

    renderExamsPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveClass("error");
    expect(alert).toHaveTextContent("Failed to load exams");
  });

  it("handles invalid question marks in ExamQuestionEditor and shows the server validation error", async () => {
    mockedApi.createExam.mockRejectedValueOnce(
      new Error("Each question must have positive marks"),
    );

    const { user } = renderExamsPage();
    await waitFor(() => expect(mockedApi.getExams).toHaveBeenCalledTimes(1));

    const titleInput = screen.getByLabelText("Exam title");
    const questionInput = screen.getByLabelText("Question 1 text");
    const option1Input = screen.getByLabelText("Question 1 option 1");
    const option2Input = screen.getByLabelText("Question 1 option 2");
    const marksInput = screen.getByLabelText("Question 1 marks");

    await user.type(titleInput, "Invalid Marks Exam");
    await user.type(questionInput, "What is 1 + 1?");
    await user.type(option1Input, "1");
    await user.type(option2Input, "2");
    await user.clear(marksInput);

    await user.click(screen.getByRole("button", { name: "Create Exam" }));

    await waitFor(() => {
      expect(mockedApi.createExam).toHaveBeenCalledWith(
        "Invalid Marks Exam",
        [
          {
            type: "single",
            question: "What is 1 + 1?",
            options: ["1", "2"],
            answer: 0,
            marks: Number.NaN,
          },
        ],
        "",
        "",
        null,
      );
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveClass("error");
    expect(alert).toHaveTextContent("Each question must have positive marks");
    expect(titleInput).toHaveValue("Invalid Marks Exam");
    expect(questionInput).toHaveValue("What is 1 + 1?");
  });


  it("shows the correct status for exams", async () => {
    const now = Date.parse("2026-12-26T10:00:00.000Z");
    vi.spyOn(Date, "now").mockReturnValue(now);

    mockedApi.getExams.mockResolvedValueOnce([
      makeExamListItem({
        id: 1,
        title: "Upcoming Exam",
        starts_at: "2026-12-26T11:00:00.000Z",
        ends_at: "2026-12-26T12:00:00.000Z",
      }),
      makeExamListItem({
        id: 2,
        title: "Open Exam",
        starts_at: "2026-12-26T09:00:00.000Z",
        ends_at: "2026-12-26T11:00:00.000Z",
      }),
      makeExamListItem({
        id: 3,
        title: "Closed Exam",
        starts_at: "2026-12-26T08:00:00.000Z",
        ends_at: "2026-12-26T09:00:00.000Z",
      }),
      makeExamListItem({
        id: 4,
        title: "Legacy Exam",
        starts_at: null,
        ends_at: null,
      }),
    ]);

    renderExamsPage();

    const items = await screen.findAllByRole("listitem");

    expect(within(items[0]).getByText("Upcoming")).toBeInTheDocument();
    expect(within(items[1]).getByText("Open")).toBeInTheDocument();
    expect(within(items[2]).getByText("Closed")).toBeInTheDocument();
    expect(within(items[3]).getByText("Open")).toBeInTheDocument();
  });
});


describe("ExamsPage use as copy", () => {
  it("copies questions and story with empty title and times, then creates a new exam", async () => {
    const questions = [
      { type: "single" as const, question: "What is 2 + 2?", options: ["4", "5"], answer: 0, marks: 1 },
    ];
    mockedApi.getExams.mockResolvedValue([makeExamListItem({ id: 10 })]);
    mockedApi.getExam.mockResolvedValue({
      id: 10, title: "Original", questions, story: "Read this.",
      starts_at: "2026-12-05T10:00:00.000Z", ends_at: "2026-12-05T11:00:00.000Z",
    } as Awaited<ReturnType<typeof api.getExam>>);

    const { user } = renderExamsPage();
    await user.click(await screen.findByRole("button", { name: "Use as copy" }));

    await waitFor(() =>
      expect(screen.getByLabelText("Question 1 text")).toHaveValue("What is 2 + 2?"),
    );
    expect(screen.getByLabelText("Story in markdown")).toHaveValue("Read this.");
    expect(screen.getByLabelText("Exam title")).toHaveValue("");
    expect(screen.getByLabelText("Opens at")).toHaveValue("");
    expect(screen.getByLabelText("Closes at")).toHaveValue("");

    await user.type(screen.getByLabelText("Exam title"), "Copy");
    await user.click(screen.getByRole("button", { name: "Create Exam" }));

    await waitFor(() =>
      expect(mockedApi.createExam).toHaveBeenCalledWith("Copy", questions, "", "", "Read this."),
    );
    expect(mockedApi.updateExam).not.toHaveBeenCalled();
  });
});
