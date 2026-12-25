import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeResponse } from 'portal-shared';
import AttendancePage from '../../../frontend/src/pages/AttendancePage';
import { makeActiveAttendance, makeInactiveAttendance } from '../fixtures';
import { mockedApi, renderWithRouter } from '../helpers';

vi.mock('../../../frontend/src/api');

const student: MeResponse = {
  role: 'student',
  user_id: 1,
  student_id: 1,
  student: { roll_number: '1001', name: 'Test Student 1', section: 'A1' },
};

const session = makeActiveAttendance({ section: 'B2', max_marks: 7, present_count: 3, total_students: 12 });
const successText = 'Attendance marked for roll 1001. You earned 7 marks.';

const renderPage = () => renderWithRouter(<AttendancePage />, { fakeTimers: true });
const findMarkButton = () => screen.findByRole('button', { name: 'Mark present' });
const statValue = (label: string) => screen.getByText(label).previousElementSibling?.textContent;
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('AttendancePage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockedApi.me.mockResolvedValue(student);
    mockedApi.attendanceStatus.mockResolvedValue(session);
    mockedApi.markAttendance.mockResolvedValue({ ok: true, roll_number: '1001' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('loading', () => {
    it('shows Loading... before the first response', () => {
      mockedApi.attendanceStatus.mockReturnValue(new Promise(() => {}));
      renderPage();

      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('shows the error when the first status request fails, then loads on the next poll', async () => {
      mockedApi.attendanceStatus.mockRejectedValueOnce(new Error('Server down'));
      renderPage();

      expect(await screen.findByText('Server down')).toHaveClass('error');
      expect(screen.queryByRole('button')).not.toBeInTheDocument();

      await advance(5000);

      expect(screen.getByRole('button', { name: 'Mark present' })).toBeInTheDocument();
    });

    it('shows the error when the signed-in user cannot be loaded', async () => {
      mockedApi.me.mockRejectedValue(new Error('Not signed in'));
      renderPage();

      expect(await screen.findByText('Not signed in')).toHaveClass('error');
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });

  it('shows the no-session message and no button when nothing is running', async () => {
    mockedApi.attendanceStatus.mockResolvedValue(makeInactiveAttendance());
    renderPage();

    expect(await screen.findByText('No attendance session is running right now.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the student, section, marks, counts and button for an active session', async () => {
    renderPage();

    expect(await findMarkButton()).toBeEnabled();
    expect(screen.getByText('Test Student 1')).toBeInTheDocument();
    expect(screen.getByText('Section B2 — session is active (7 marks)')).toBeInTheDocument();
    expect(statValue('Present')).toBe('3');
    expect(statValue('Absent')).toBe('9');
  });

  describe('marking', () => {
    it('marks once and shows the roll and marks', async () => {
      const { user } = renderPage();
      await user.click(await findMarkButton());

      expect(await screen.findByText(successText)).toHaveClass('success');
      expect(mockedApi.markAttendance).toHaveBeenCalledTimes(1);
    });

    it('disables the button while the request is pending', async () => {
      mockedApi.markAttendance.mockReturnValue(new Promise(() => {}));
      const { user } = renderPage();
      await user.click(await findMarkButton());

      expect(screen.getByRole('button', { name: 'Marking...' })).toBeDisabled();
    });

    it('shows only the error when marking fails', async () => {
      mockedApi.markAttendance.mockRejectedValue(new Error('Already marked'));
      const { user } = renderPage();
      await user.click(await findMarkButton());

      expect(await screen.findByText('Already marked')).toHaveClass('error');
      expect(screen.queryByText(/Attendance marked/)).not.toBeInTheDocument();
      expect(await findMarkButton()).toBeEnabled();
    });

    it('removes the error after a successful second attempt', async () => {
      mockedApi.markAttendance.mockRejectedValueOnce(new Error('Try again'));
      const { user } = renderPage();
      await user.click(await findMarkButton());
      await screen.findByText('Try again');

      await user.click(await findMarkButton());

      expect(await screen.findByText(successText)).toBeInTheDocument();
      expect(screen.queryByText('Try again')).not.toBeInTheDocument();
    });

    it('removes the success message after a failed second attempt', async () => {
      const { user } = renderPage();
      await user.click(await findMarkButton());
      await screen.findByText(successText);

      mockedApi.markAttendance.mockRejectedValueOnce(new Error('Already marked'));
      await user.click(await findMarkButton());

      expect(await screen.findByText('Already marked')).toBeInTheDocument();
      expect(screen.queryByText(successText)).not.toBeInTheDocument();
    });
  });

  describe('polling', () => {
    it('asks for the status again after 5 seconds and shows the new count', async () => {
      renderPage();
      await findMarkButton();
      mockedApi.attendanceStatus.mockResolvedValue({ ...session, present_count: 4 });

      await advance(4000);
      expect(mockedApi.attendanceStatus).toHaveBeenCalledTimes(1);
      expect(statValue('Present')).toBe('3');

      await advance(1000);
      expect(mockedApi.attendanceStatus).toHaveBeenCalledTimes(2);
      expect(statValue('Present')).toBe('4');
      expect(statValue('Absent')).toBe('8');
    });

    it('stops after unmount', async () => {
      const { unmount } = renderPage();
      await findMarkButton();
      unmount();

      await advance(5000);

      expect(mockedApi.attendanceStatus).toHaveBeenCalledTimes(1);
    });
  });
});
