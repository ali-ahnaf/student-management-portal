import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';

vi.mock('../../../frontend/src/api');

import ExamPage from '../../../frontend/src/pages/ExamPage';
import { fmtDateTime } from '../../../frontend/src/pages/ExamsPage';
import { makeExamPublic } from '../fixtures';
import { mockedApi, renderWithRouter } from '../helpers';

const token = 'test-token';
const roll = '1001';

function renderExam() {
  return renderWithRouter(<ExamPage />, { route: `/exam/${token}`, path: '/exam/:token' });
}

async function submitRoll(user: ReturnType<typeof renderExam>['user']) {
  await user.type(await screen.findByPlaceholderText('Roll number'), roll);
  await user.click(screen.getByRole('button', { name: 'Start' }));
}

function expectStartScreen() {
  expect(screen.getByPlaceholderText('Roll number')).toHaveValue(roll);
  expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  mockedApi.getExamPublic.mockResolvedValue(makeExamPublic());
  mockedApi.startExam.mockResolvedValue({ remaining_seconds: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ExamPage start screen', () => {
  it('ignores oversized cached text and counts a blank short answer as unanswered', async () => {
    mockedApi.getExamPublic.mockResolvedValue(makeExamPublic({
      questions: [{ type: 'short', question: 'Engine?', marks: 2 }],
    }));
    const key = `exam-answers:${token}:${roll}`;
    localStorage.setItem(key, JSON.stringify(['a'.repeat(201)]));
    const { user } = renderExam();
    await submitRoll(user);
    const field = await screen.findByLabelText('Question 1 short answer');
    expect(field).toHaveValue('');
    await user.type(field, '   ');
    expect(localStorage.getItem(key)).toBe(JSON.stringify(['   ']));
    expect(screen.getByText('Unanswered questions: 1')).toBeInTheDocument();
  });

  it('shows Loading... before the first response', () => {
    mockedApi.getExamPublic.mockReturnValue(new Promise(() => {}));
    renderExam();

    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Roll number')).not.toBeInTheDocument();
  });

  it('shows only the error message for an unknown link', async () => {
    mockedApi.getExamPublic.mockRejectedValue(new Error('Exam not found'));
    const { container } = renderExam();

    const message = await screen.findByText('Exam not found');
    expect(container.querySelector('.centered-card')?.textContent).toBe(message.textContent);
    expect(screen.queryByPlaceholderText('Roll number')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it.each([
    ['Asia/Dhaka', '3:00'],
    ['America/New_York', '4:00'],
  ])('shows the title and the opening and closing times in %s', async (timeZone, localOpening) => {
    vi.stubEnv('TZ', timeZone);
    const exam = makeExamPublic();
    mockedApi.getExamPublic.mockResolvedValue(exam);
    renderExam();

    expect(await screen.findByRole('heading', { name: exam.title })).toBeInTheDocument();
    const opens = fmtDateTime(exam.starts_at!);
    // Proves the zone switch took effect; otherwise both runs would compare the same text.
    expect(opens).toContain(localOpening);
    expect(
      screen.getByText((_, element) => element?.tagName === 'P'
        && element.textContent === `Opens ${opens}, closes ${fmtDateTime(exam.ends_at!)}.`),
    ).toBeInTheDocument();
  });

  it('shows no opening text for an exam without times', async () => {
    mockedApi.getExamPublic.mockResolvedValue(makeExamPublic({ starts_at: null, ends_at: null }));
    renderExam();

    expect(await screen.findByPlaceholderText('Roll number')).toBeInTheDocument();
    expect(screen.queryByText(/Opens/)).not.toBeInTheDocument();
  });

  it('does nothing when Start is clicked with an empty roll number', async () => {
    const { user } = renderExam();

    await user.click(await screen.findByRole('button', { name: 'Start' }));

    expect(mockedApi.startExam).not.toHaveBeenCalled();
    expect(mockedApi.getExamPublic).toHaveBeenCalledTimes(1);
    expect(screen.getByPlaceholderText('Roll number')).toBeInTheDocument();
  });

  it('starts the exam, loads it again and shows the questions that were hidden', async () => {
    mockedApi.getExamPublic.mockResolvedValueOnce(makeExamPublic({ questions: [] }));
    const { user } = renderExam();

    await submitRoll(user);

    expect(await screen.findByText('Test question?')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Roll number')).not.toBeInTheDocument();
    expect(mockedApi.startExam.mock.calls).toEqual([[token, roll]]);
    expect(mockedApi.getExamPublic.mock.calls).toEqual([[token], [token]]);

    const startOrder = mockedApi.startExam.mock.invocationCallOrder[0];
    expect(mockedApi.getExamPublic.mock.invocationCallOrder[1]).toBeGreaterThan(startOrder);
  });

  it('shows the error and stays on the start screen when startExam fails', async () => {
    mockedApi.startExam.mockRejectedValue(new Error('Exam is not open yet'));
    const { user } = renderExam();

    await submitRoll(user);

    expect(await screen.findByText('Exam is not open yet')).toBeInTheDocument();
    expectStartScreen();
    expect(mockedApi.getExamPublic).toHaveBeenCalledTimes(1);
  });

  it('shows the error and stays on the start screen when loading the exam again fails', async () => {
    mockedApi.getExamPublic
      .mockResolvedValueOnce(makeExamPublic())
      .mockRejectedValueOnce(new Error('Could not load the exam'));
    const { user } = renderExam();

    await submitRoll(user);

    expect(await screen.findByText('Could not load the exam')).toBeInTheDocument();
    expectStartScreen();
    expect(mockedApi.startExam).toHaveBeenCalledWith(token, roll);
    expect(mockedApi.getExamPublic).toHaveBeenCalledTimes(2);
  });
});
