
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { SECTIONS } from 'portal-shared';
import SessionsPage from '../../../frontend/src/pages/SessionsPage';
import { api } from '../../../frontend/src/api';
import { makeSession } from '../fixtures';
import { renderWithRouter } from '../helpers';

vi.mock('../../../frontend/src/api');

const mockedApi = vi.mocked(api);

describe('SessionsPage start and close', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.getSessions.mockResolvedValue([]);
    mockedApi.startSession.mockResolvedValue({} as never);
    mockedApi.closeSession.mockResolvedValue({} as never);
  });

  it('shows the start form when there is no active session', async () => {
    renderWithRouter(<SessionsPage />);

    expect(await screen.findByRole('heading', { name: 'Sessions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Section' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close Session' })).not.toBeInTheDocument();
  });

  it('starts a session with the default values', async () => {
    const { user } = renderWithRouter(<SessionsPage />);

    await screen.findByRole('button', { name: 'Start' });
    await user.click(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() => {
      expect(mockedApi.startSession).toHaveBeenCalledWith(
        SECTIONS[0],
        10,
        undefined,
        '',
      );
    });
  });

  it('uses the selected section, name, and max marks', async () => {
    const { user } = renderWithRouter(<SessionsPage />);

    await screen.findByRole('button', { name: 'Start' });

    await user.click(screen.getByRole('combobox', { name: 'Section' }));
    await user.click(screen.getByRole('option', { name: SECTIONS[1] }));

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Morning Test');

    const marksInput = screen.getByRole('spinbutton', { name: 'Max marks' });
    await user.clear(marksInput);
    await user.type(marksInput, '20');

    await user.click(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() => {
      expect(mockedApi.startSession).toHaveBeenCalledWith(
        SECTIONS[1],
        20,
        undefined,
        'Morning Test',
      );
    });
  });

  it('converts the selected expiry time into an ISO timestamp', async () => {
    const { user } = renderWithRouter(<SessionsPage />);

    await screen.findByRole('button', { name: 'Start' });

    await user.click(screen.getByRole('button', { name: 'Expires at' }));
    await user.click(screen.getAllByRole('button', { name: '10', exact: true })[0]);
    await user.click(screen.getByRole('button', { name: '30', exact: true }));
    await user.click(screen.getByRole('button', { name: 'PM', exact: true }));
    await user.click(screen.getByRole('button', { name: 'Done' }));

    const expectedDate = new Date();
    expectedDate.setHours(22, 30, 0, 0);

    await user.click(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() => {
      expect(mockedApi.startSession).toHaveBeenCalledWith(
        SECTIONS[0],
        10,
        expectedDate.toISOString(),
        '',
      );
    });
  });

  it('reloads the session list after starting successfully', async () => {
    const session = makeSession({ status: 'active' });

    mockedApi.getSessions
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([session]);

    const { user } = renderWithRouter(<SessionsPage />);

    await screen.findByRole('button', { name: 'Start' });
    await user.click(screen.getByRole('button', { name: 'Start' }));

    expect(await screen.findByText(/Active session:/)).toBeInTheDocument();

    expect(mockedApi.getSessions).toHaveBeenCalledTimes(2);
  });

  it('displays an error when starting a session fails', async () => {
    mockedApi.startSession.mockRejectedValueOnce(
      new Error('Unable to start session'),
    );

    const { user } = renderWithRouter(<SessionsPage />);

    await screen.findByRole('button', { name: 'Start' });
    await user.click(screen.getByRole('button', { name: 'Start' }));

    expect(await screen.findByText('Unable to start session')).toBeInTheDocument();
  });

  it('shows the active session details and attendance statistics', async () => {
    const session = makeSession({
      id: 42,
      name: 'Morning Test',
      section: SECTIONS[0],
      max_marks: 20,
      status: 'active',
      present_count: 5,
      total_students: 10,
    });

    mockedApi.getSessions.mockResolvedValue([session]);

    renderWithRouter(<SessionsPage />);

    expect(await screen.findByText(/Active session:/)).toBeInTheDocument();
    expect(screen.getByText(/Active session:/)).toHaveTextContent('Morning Test');
    expect(screen.getAllByText('5')).toHaveLength(2);
    expect(screen.getByText('Present')).toBeInTheDocument();
    expect(screen.getByText('Absent')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close Session' })).toBeInTheDocument();
  });

  it('closes the active session using its ID', async () => {
    const session = makeSession({
      id: 42,
      status: 'active',
    });

    mockedApi.getSessions.mockResolvedValue([session]);

    const { user } = renderWithRouter(<SessionsPage />);

    await screen.findByRole('button', { name: 'Close Session' });
    await user.click(screen.getByRole('button', { name: 'Close Session' }));

    await waitFor(() => {
      expect(mockedApi.closeSession).toHaveBeenCalledWith(42);
    });

    expect(mockedApi.getSessions).toHaveBeenCalled();
  });
});
