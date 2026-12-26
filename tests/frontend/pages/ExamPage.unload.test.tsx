import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';

vi.mock('../../../frontend/src/api');

import ExamPage from '../../../frontend/src/pages/ExamPage';
import { makeExamPublic } from '../fixtures';
import { mockedApi, renderWithRouter, stubDialog } from '../helpers';

const token = 'test-token';

// preventDefault() on this event is what makes the browser show its warning.
function leaveIsBlocked() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

async function startExam() {
  const view = renderWithRouter(<ExamPage />, { route: `/exam/${token}`, path: '/exam/:token' });
  await view.user.type(await screen.findByPlaceholderText('Roll number'), '1001');
  await view.user.click(screen.getByRole('button', { name: 'Start' }));
  return view;
}

async function submitExam(user: Awaited<ReturnType<typeof startExam>>['user']) {
  await user.click(await screen.findByRole('button', { name: 'Submit Exam' }));
  await user.click(screen.getByRole('button', { name: 'Yes, submit' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  stubDialog();
  localStorage.clear();
  mockedApi.getExamPublic.mockResolvedValue(makeExamPublic());
  mockedApi.startExam.mockResolvedValue({ remaining_seconds: null });
  mockedApi.submitExam.mockResolvedValue({ score: 1, max_score: 1 });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ExamPage leave warning', () => {
  it('does not warn before the exam starts', async () => {
    renderWithRouter(<ExamPage />, { route: `/exam/${token}`, path: '/exam/:token' });
    await screen.findByRole('button', { name: 'Start' });

    expect(leaveIsBlocked()).toBe(false);
  });

  it('does not warn when starting fails', async () => {
    mockedApi.startExam.mockRejectedValue(new Error('Exam is not open yet'));
    await startExam();
    await screen.findByText('Exam is not open yet');

    expect(leaveIsBlocked()).toBe(false);
  });

  it('adds the warning after start and removes it after a successful submit', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { user } = await startExam();
    await screen.findByRole('timer');

    expect(add).toHaveBeenCalledWith('beforeunload', expect.any(Function));
    expect(leaveIsBlocked()).toBe(true);

    await submitExam(user);
    await screen.findByText('Your score: 1 / 1');

    const listener = add.mock.calls.find(([type]) => type === 'beforeunload')![1];
    expect(remove).toHaveBeenCalledWith('beforeunload', listener);
    expect(leaveIsBlocked()).toBe(false);
  });

  it('keeps warning when the submit fails', async () => {
    mockedApi.submitExam.mockRejectedValue(new Error('Submit failed'));
    const { user } = await startExam();

    await submitExam(user);
    await screen.findByText('Submit failed');

    expect(leaveIsBlocked()).toBe(true);
  });

  it('removes the warning when the page unmounts', async () => {
    const view = await startExam();
    await screen.findByRole('timer');

    view.unmount();

    expect(leaveIsBlocked()).toBe(false);
  });
});
