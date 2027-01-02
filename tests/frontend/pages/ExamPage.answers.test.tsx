import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import type { SubmitExamResult } from 'portal-shared';

vi.mock('../../../frontend/src/api');

import ExamPage from '../../../frontend/src/pages/ExamPage';
import { makeExamPublic } from '../fixtures';
import { mockedApi, renderWithRouter, stubDialog } from '../helpers';

const token = 'test-token';
const roll = '1001';

const exam = makeExamPublic({
  questions: [
    { type: 'single', question: 'Which command records a snapshot?', options: ['git add', 'git commit', 'git push'], marks: 2 },
    { type: 'single', question: 'Which one can act as a reverse proxy?', options: ['Nginx', 'SQLite'], marks: 2 },
    { type: 'single', question: 'Which one manages Node processes?', options: ['PM2', 'Vite'], marks: 1 },
  ],
});

async function renderExam() {
  const view = renderWithRouter(<ExamPage />, { route: `/exam/${token}`, path: '/exam/:token' });

  await view.user.type(await screen.findByPlaceholderText('Roll number'), roll);
  await view.user.click(screen.getByRole('button', { name: 'Start' }));
  await screen.findByRole('button', { name: 'Submit Exam' });

  return view;
}

type User = Awaited<ReturnType<typeof renderExam>>['user'];

async function choose(user: User, option: string) {
  await user.click(screen.getByRole('radio', { name: option }));
}

async function submit(user: User) {
  await user.click(screen.getByRole('button', { name: 'Submit Exam' }));
  await user.click(screen.getByRole('button', { name: 'Yes, submit' }));
}

function checkedOptions() {
  return screen.getAllByRole<HTMLInputElement>('radio')
    .filter((radio) => radio.checked)
    .map((radio) => radio.closest('label')!.textContent);
}

function pendingSubmit() {
  let resolve!: (result: SubmitExamResult) => void;
  const promise = new Promise<SubmitExamResult>((done) => {
    resolve = done;
  });

  return { promise, resolve };
}

beforeEach(() => {
  vi.resetAllMocks();
  stubDialog();
  // The page restores saved answers, so one test's choices would otherwise show up in the next.
  localStorage.clear();

  mockedApi.getExamPublic.mockResolvedValue(exam);
  mockedApi.startExam.mockResolvedValue({ remaining_seconds: null });
  mockedApi.submitExam.mockResolvedValue({ score: 4, max_score: 5 });
});

describe('ExamPage answering and submitting', () => {
  it('shows every question with its number, text, marks and unchecked radio options', async () => {
    const { container } = await renderExam();
    const questions = Array.from(container.querySelectorAll<HTMLElement>('.question'));

    expect(questions.map((question) => question.querySelector('.question-title')!.textContent)).toEqual([
      '1. Which command records a snapshot? (2 marks)',
      '2. Which one can act as a reverse proxy? (2 marks)',
      '3. Which one manages Node processes? (1 marks)',
    ]);
    expect(questions.map((question) => within(question).getAllByRole('radio').map((radio) => radio.closest('label')!.textContent))).toEqual([
      ['git add', 'git commit', 'git push'],
      ['Nginx', 'SQLite'],
      ['PM2', 'Vite'],
    ]);
    expect(checkedOptions()).toEqual([]);
  });

  it('checks only the chosen option and keeps each question independent', async () => {
    const { user } = await renderExam();

    await choose(user, 'git commit');
    expect(checkedOptions()).toEqual(['git commit']);

    await choose(user, 'Nginx');
    expect(checkedOptions()).toEqual(['git commit', 'Nginx']);

    await choose(user, 'Vite');
    expect(checkedOptions()).toEqual(['git commit', 'Nginx', 'Vite']);
  });

  it('replaces the old answer when a different option is chosen', async () => {
    const { user } = await renderExam();

    await choose(user, 'git add');
    await choose(user, 'git push');
    expect(checkedOptions()).toEqual(['git push']);

    await submit(user);

    expect(mockedApi.submitExam.mock.calls).toEqual([[token, roll, [2, null, null]]]);
  });

  it('submits option indexes once, with null for a skipped question', async () => {
    const { user } = await renderExam();

    await choose(user, 'git commit');
    await choose(user, 'PM2');
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }));
    expect(mockedApi.submitExam).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Yes, submit' }));

    expect(mockedApi.submitExam.mock.calls).toEqual([[token, roll, [1, null, 0]]]);
  });

  it('replaces the questions with the title and score after a successful submit', async () => {
    const { user } = await renderExam();

    await submit(user);

    expect(await screen.findByText('Your score: 4 / 5')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: exam.title })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText('Which command records a snapshot?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit Exam' })).not.toBeInTheDocument();
  });

  it('keeps the answers after a failed submit and succeeds on retry', async () => {
    const retry = pendingSubmit();
    mockedApi.submitExam
      .mockRejectedValueOnce(new Error('Submit failed'))
      .mockReturnValueOnce(retry.promise);
    const { user } = await renderExam();

    await choose(user, 'git commit');
    await choose(user, 'PM2');
    await submit(user);

    expect(await screen.findByText('Submit failed')).toBeInTheDocument();
    expect(checkedOptions()).toEqual(['git commit', 'PM2']);

    await submit(user);

    // The retry is still pending here, so the old error was cleared before any response.
    expect(screen.queryByText('Submit failed')).not.toBeInTheDocument();
    expect(mockedApi.submitExam).toHaveBeenCalledTimes(2);
    expect(mockedApi.submitExam).toHaveBeenLastCalledWith(token, roll, [1, null, 0]);

    retry.resolve({ score: 4, max_score: 5 });

    expect(await screen.findByText('Your score: 4 / 5')).toBeInTheDocument();
  });

  it('sends only one request for two quick submits', async () => {
    const first = pendingSubmit();
    mockedApi.submitExam.mockReturnValue(first.promise);
    const { user } = await renderExam();

    await submit(user);
    await submit(user);

    expect(mockedApi.submitExam).toHaveBeenCalledTimes(1);

    first.resolve({ score: 4, max_score: 5 });

    expect(await screen.findByText('Your score: 4 / 5')).toBeInTheDocument();
    expect(mockedApi.submitExam).toHaveBeenCalledTimes(1);
  });
});
