import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Semester } from 'portal-shared';
import SemestersPage from '../../../frontend/src/pages/SemestersPage';
import { mockedApi, renderWithRouter, stubDialog } from '../helpers';

vi.mock('../../../frontend/src/api', () => ({
  api: {
    getSemesters: vi.fn(),
    createSemester: vi.fn(async () => undefined),
    activateSemester: vi.fn(async () => undefined),
    archiveSemester: vi.fn(async () => undefined),
  },
}));

describe('SemestersPage', () => {
  const fall: Semester = {
    id: 1,
    term: 'Fall',
    year: 2025,
    is_active: true,
    is_archived: false,
    created_at: '2025-08-01 09:00:00',
  };

  const spring: Semester = {
    id: 2,
    term: 'Spring',
    year: 2026,
    is_active: false,
    is_archived: false,
    created_at: '2026-01-01 09:00:00',
  };

  const archived: Semester = {
    ...spring,
    is_archived: true,
  };

  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderPage = () =>
    renderWithRouter(<SemestersPage />, {
      route: '/semesters',
      path: '/semesters',
    });

  // Test 1: Loading state
  it('shows a loading state while semesters are being fetched', async () => {
    let resolveSemesters!: (semesters: Semester[]) => void;

    mockedApi.getSemesters.mockReturnValueOnce(
      new Promise<Semester[]>((resolve) => {
        resolveSemesters = resolve;
      }),
    );

    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading semesters...',
    );

    expect(
      screen.getByRole('button', { name: 'Create semester' }),
    ).toBeDisabled();

    await act(async () => {
      resolveSemesters([]);
    });

    expect(
      await screen.findByText('No semesters yet'),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: 'Create semester' }),
    ).toBeEnabled();
  });

  // Test 2: Failed loading and retry
  it('shows an error and retries loading semesters successfully', async () => {
    mockedApi.getSemesters
      .mockRejectedValueOnce(new Error('Failed to load semesters'))
      .mockResolvedValueOnce([fall]);

    const { user } = renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to load semesters',
    );

    expect(
      screen.getByRole('button', { name: 'Create semester' }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole('button', {
        name: 'Retry loading semesters',
      }),
    );

    expect(await screen.findByText('2025')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();

    expect(mockedApi.getSemesters).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  // Test 3: Creating a semester
  it('creates a semester and refreshes the semester list', async () => {
    mockedApi.getSemesters
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([spring]);

    const { user } = renderPage();

    await screen.findByText('No semesters yet');

    await user.click(
      screen.getByRole('combobox', { name: 'Term' }),
    );

    await user.click(
      screen.getByRole('option', { name: 'Spring' }),
    );

    const yearInput = screen.getByRole('spinbutton', {
      name: 'Year',
    });

    await user.clear(yearInput);
    await user.type(yearInput, '2026');

    await user.click(
      screen.getByRole('button', { name: 'Create semester' }),
    );

    expect(
      await screen.findByRole('row', { name: /Spring 2026/ }),
    ).toBeInTheDocument();

    expect(mockedApi.createSemester).toHaveBeenCalledWith(
      'Spring',
      2026,
    );

    expect(mockedApi.createSemester).toHaveBeenCalledTimes(1);
    expect(mockedApi.getSemesters).toHaveBeenCalledTimes(2);
  });

  // Test 4: Activating a semester
  it('activates a semester and refreshes the active status of both rows', async () => {
    mockedApi.getSemesters
      .mockResolvedValueOnce([fall, spring])
      .mockResolvedValueOnce([
        { ...fall, is_active: false },
        { ...spring, is_active: true },
      ]);

    const { user } = renderPage();

    const fallRow = await screen.findByRole('row', {
      name: /Fall 2025/,
    });

    const springRow = screen.getByRole('row', {
      name: /Spring 2026/,
    });

    expect(within(fallRow).getByText('Active')).toBeInTheDocument();

    expect(
      within(fallRow).getByRole('button', { name: 'Activate' }),
    ).toBeDisabled();

    await user.click(
      within(springRow).getByRole('button', {
        name: 'Activate',
      }),
    );

    await waitFor(() => {
      expect(
        within(
          screen.getByRole('row', { name: /Spring 2026/ }),
        ).getByText('Active'),
      ).toBeInTheDocument();
    });

    expect(
      within(
        screen.getByRole('row', { name: /Fall 2025/ }),
      ).queryByText('Active'),
    ).not.toBeInTheDocument();

    expect(mockedApi.activateSemester).toHaveBeenCalledWith(2);
    expect(mockedApi.activateSemester).toHaveBeenCalledTimes(1);
    expect(mockedApi.getSemesters).toHaveBeenCalledTimes(2);
  });

  // Test 5: Cancelling the archive confirmation
  it('does not archive a semester when the confirmation is cancelled', async () => {
    const dialog = stubDialog();

    mockedApi.getSemesters.mockResolvedValue([spring]);

    const { user } = renderPage();

    const row = await screen.findByRole('row', {
      name: /Spring 2026/,
    });

    await user.click(
      within(row).getByRole('button', { name: 'Archive' }),
    );

    const archiveDialog = screen.getByRole('dialog', {
      name: 'Archive semester',
    });

    expect(dialog.showModal).toHaveBeenCalledTimes(1);

    expect(archiveDialog).toHaveTextContent(
      'Archive Spring 2026?',
    );

    await user.click(
      within(archiveDialog).getByRole('button', {
        name: 'Cancel',
      }),
    );

    expect(dialog.close).toHaveBeenCalledTimes(1);
    expect(mockedApi.archiveSemester).not.toHaveBeenCalled();
    expect(mockedApi.getSemesters).toHaveBeenCalledTimes(1);

    expect(
      screen.queryByRole('dialog', {
        name: 'Archive semester',
      }),
    ).not.toBeInTheDocument();
  });

  // Test 6: Confirming archive
  it('archives a semester after confirmation and disables its actions', async () => {
    const dialog = stubDialog();

    mockedApi.getSemesters
      .mockResolvedValueOnce([spring])
      .mockResolvedValueOnce([archived]);

    const { user } = renderPage();

    const row = await screen.findByRole('row', {
      name: /Spring 2026/,
    });

    await user.click(
      within(row).getByRole('button', { name: 'Archive' }),
    );

    const archiveDialog = screen.getByRole('dialog', {
      name: 'Archive semester',
    });

    expect(mockedApi.archiveSemester).not.toHaveBeenCalled();

    await user.click(
      within(archiveDialog).getByRole('button', {
        name: 'Archive',
      }),
    );

    expect(await screen.findByText('Archived')).toBeInTheDocument();

    expect(mockedApi.archiveSemester).toHaveBeenCalledWith(2);
    expect(mockedApi.archiveSemester).toHaveBeenCalledTimes(1);
    expect(mockedApi.getSemesters).toHaveBeenCalledTimes(2);
    expect(dialog.close).toHaveBeenCalledTimes(1);

    const archivedRow = screen.getByRole('row', {
      name: /Spring 2026/,
    });

    expect(
      within(archivedRow).getByRole('button', {
        name: 'Activate',
      }),
    ).toBeDisabled();

    expect(
      within(archivedRow).getByRole('button', {
        name: 'Archive',
      }),
    ).toBeDisabled();
  });

  // Test 7: Failed refresh after a successful save
  it('removes stale rows and allows retry when refreshing after a save fails', async () => {
    mockedApi.getSemesters
      .mockResolvedValueOnce([fall, spring])
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce([
        { ...fall, is_active: false },
        { ...spring, is_active: true },
      ]);

    const { user } = renderPage();

    const springRow = await screen.findByRole('row', {
      name: /Spring 2026/,
    });

    await user.click(
      within(springRow).getByRole('button', {
        name: 'Activate',
      }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Change saved, but the list could not be refreshed. Network error',
    );

    expect(
      screen.queryByRole('row', { name: /Fall 2025/ }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole('row', { name: /Spring 2026/ }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: 'Create semester' }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole('button', {
        name: 'Retry loading semesters',
      }),
    );

    const refreshedRow = await screen.findByRole('row', {
      name: /Spring 2026/,
    });

    expect(
      within(refreshedRow).getByText('Active'),
    ).toBeInTheDocument();

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: 'Create semester' }),
    ).toBeEnabled();

    expect(mockedApi.activateSemester).toHaveBeenCalledTimes(1);
    expect(mockedApi.getSemesters).toHaveBeenCalledTimes(3);
  });
});