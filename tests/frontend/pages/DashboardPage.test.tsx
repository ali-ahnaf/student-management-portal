import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from '../../../frontend/src/pages/DashboardPage';
import { mockedApi, renderWithRouter } from '../helpers';
import { makeDashboardRow } from '../fixtures';

vi.mock('../../../frontend/src/api');

describe('DashboardPage', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  const renderPage = () => renderWithRouter(<DashboardPage />);

  it('loads the dashboard and displays the table headers', async () => {
    mockedApi.getDashboard.mockResolvedValueOnce({
      rows: [],
      low_attendance: [],
    });

    renderPage();

    await waitFor(() => {
      expect(mockedApi.getDashboard).toHaveBeenCalledOnce();
      expect(mockedApi.getDashboard).toHaveBeenCalledWith(undefined);
    });

    const table = screen.getByRole('table', { name: 'Student overview' });

    expect(within(table).getAllByRole('columnheader')).toHaveLength(5);
    expect(within(table).getByText('Roll')).toBeInTheDocument();
    expect(within(table).getByText('Name')).toBeInTheDocument();
    expect(within(table).getByText('Section')).toBeInTheDocument();
    expect(within(table).getByText('Attendance')).toBeInTheDocument();
    expect(within(table).getByText('Exam Score')).toBeInTheDocument();
  });

  it('displays attendance and exam scores correctly', async () => {
    mockedApi.getDashboard.mockResolvedValueOnce({
      rows: [
        makeDashboardRow({
          roll_number: '1001',
          sessions_present: 3,
          sessions_total: 4,
          attendance_pct: 75,
          total_score: 8,
          total_possible: 10,
        }),
        makeDashboardRow({
          roll_number: '1002',
          sessions_present: 0,
          sessions_total: 0,
          attendance_pct: 0,
          total_score: 5,
          total_possible: 10,
        }),
      ],
      low_attendance: [],
    });

    renderPage();

    expect(await screen.findByText('75% (3/4)')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('8 / 10')).toBeInTheDocument();
  });

  it('shows all sections and filters the dashboard correctly', async () => {
    mockedApi.getDashboard
      .mockResolvedValueOnce({
        rows: [],
        low_attendance: [],
      })
      .mockResolvedValueOnce({
        rows: [makeDashboardRow({ roll_number: '2001', section: 'A2' })],
        low_attendance: [],
      })
      .mockResolvedValueOnce({
        rows: [makeDashboardRow({ roll_number: '1001', section: 'A1' })],
        low_attendance: [],
      });

    const { user } = renderPage();

    await waitFor(() => {
      expect(mockedApi.getDashboard).toHaveBeenCalledWith(undefined);
    });

    const filter = screen.getByRole('combobox', { name: 'Section filter' });

    await user.click(filter);

    const listbox = screen.getByRole('listbox');

    const sections = ['All sections', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

    for (const section of sections) {
      expect(within(listbox).getByRole('option', { name: section })).toBeInTheDocument();
    }

    await user.click(within(listbox).getByRole('option', { name: 'A2' }));

    await waitFor(() => {
      expect(mockedApi.getDashboard).toHaveBeenCalledWith('A2');
    });

    expect(await screen.findByText('2001')).toBeInTheDocument();

    await user.click(filter);
    await user.click(screen.getByRole('option', { name: 'All sections' }));

    await waitFor(() => {
      expect(mockedApi.getDashboard).toHaveBeenLastCalledWith(undefined);
    });

    expect(await screen.findByText('1001')).toBeInTheDocument();
  });

  it('displays an error and clears it after a successful request', async () => {
    mockedApi.getDashboard
      .mockRejectedValueOnce(new Error('Dashboard failed'))
      .mockResolvedValueOnce({
        rows: [],
        low_attendance: [],
      });

    const { user } = renderPage();

    expect(await screen.findByText('Dashboard failed')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Section filter' }));
    await user.click(screen.getByRole('option', { name: 'A2' }));

    await waitFor(() => {
      expect(mockedApi.getDashboard).toHaveBeenCalledWith('A2');
      expect(screen.queryByText('Dashboard failed')).not.toBeInTheDocument();
    });
  });

  it('displays no student rows when the result is empty', async () => {
    mockedApi.getDashboard.mockResolvedValueOnce({
      rows: [],
      low_attendance: [],
    });

    renderPage();

    const table = screen.getByRole('table', { name: 'Student overview' });

    await waitFor(() => {
      expect(mockedApi.getDashboard).toHaveBeenCalledWith(undefined);
    });

    expect(within(table).queryAllByRole('row')).toHaveLength(1);
  });
});