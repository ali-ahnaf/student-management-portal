import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Assignment } from 'portal-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AssignmentsPage from '../../../frontend/src/pages/AssignmentsPage';
import { mockedApi, renderWithRouter, stubDialog } from '../helpers';

vi.mock('../../../frontend/src/api');

const assignment: Assignment = {
  id: 7,
  semester_id: 1,
  title: 'Lab report',
  description: 'Write a report.',
  due_at: '2026-11-12T10:00:00.000Z',
  max_marks: 20,
  is_team: true,
  submission_type: 'file',
  late_penalty_percent_per_day: 5,
  hard_cutoff_at: '2026-11-15T10:00:00.000Z',
  created_at: '2026-11-01 09:00:00',
};

const formDialog = () => screen.getByRole('dialog', { name: /assignment$/i });
const deleteDialog = () => screen.getByRole('dialog', { name: 'Delete assignment' });

describe('AssignmentsPage', () => {
  beforeEach(() => {
    stubDialog();
    mockedApi.getAssignments.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('shows loading while assignments are being fetched', async () => {
    let resolveAssignments!: (assignments: Assignment[]) => void;
    mockedApi.getAssignments.mockReturnValue(
      new Promise((resolve) => {
        resolveAssignments = resolve;
      }),
    );

    renderWithRouter(<AssignmentsPage />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    resolveAssignments([]);
    expect(await screen.findByText('No assignments yet.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the empty state when there are no assignments', async () => {
    renderWithRouter(<AssignmentsPage />);

    expect(await screen.findByText('No assignments yet.')).toBeInTheDocument();
  });

  it('shows an error when assignments fail to load', async () => {
    mockedApi.getAssignments.mockRejectedValueOnce(new Error('Unable to load assignments'));

    renderWithRouter(<AssignmentsPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load assignments');
    expect(screen.queryByText('No assignments yet.')).not.toBeInTheDocument();
  });

  it('creates an assignment, closes the form and reloads the list', async () => {
    mockedApi.createAssignment.mockResolvedValue(assignment);
    const { user } = renderWithRouter(<AssignmentsPage />);
    await screen.findByText('No assignments yet.');
    const loadsBefore = mockedApi.getAssignments.mock.calls.length;

    await user.click(screen.getByRole('button', { name: 'Add assignment' }));
    const dialog = formDialog();
    await user.type(within(dialog).getByPlaceholderText('Title'), 'New assignment');
    fireEvent.change(within(dialog).getByLabelText('Due date'), {
      target: { value: '2026-12-10T12:30' },
    });
    await user.clear(within(dialog).getByLabelText('Max marks'));
    await user.type(within(dialog).getByLabelText('Max marks'), '15');
    await user.type(within(dialog).getByPlaceholderText('Description in markdown'), 'Complete the task.');
    await user.click(within(dialog).getByLabelText('Team assignment'));
    await user.click(within(dialog).getByRole('combobox', { name: 'Submission type' }));
    await user.click(screen.getByRole('option', { name: 'File' }));

    await user.click(within(dialog).getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(mockedApi.createAssignment).toHaveBeenCalledWith({
        title: 'New assignment',
        description: 'Complete the task.',
        due_at: new Date('2026-12-10T12:30').toISOString(),
        max_marks: 15,
        is_team: true,
        submission_type: 'file',
        late_penalty_percent_per_day: 0,
        hard_cutoff_at: null,
      }),
    );
    expect(dialog.open).toBe(false);
    await waitFor(() =>
      expect(mockedApi.getAssignments).toHaveBeenCalledTimes(loadsBefore + 1),
    );
  });

  it('shows a create error in the form and keeps it open', async () => {
    mockedApi.createAssignment.mockRejectedValueOnce(new Error('Assignment could not be created'));
    const { user } = renderWithRouter(<AssignmentsPage />);
    await screen.findByText('No assignments yet.');

    await user.click(screen.getByRole('button', { name: 'Add assignment' }));
    const dialog = formDialog();
    await user.type(within(dialog).getByPlaceholderText('Title'), 'New assignment');
    fireEvent.change(within(dialog).getByLabelText('Due date'), {
      target: { value: '2026-12-10T12:30' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Assignment could not be created',
    );
    expect(dialog.open).toBe(true);
  });

  it('opens an assignment with its values and saves edits using its id', async () => {
    mockedApi.getAssignments.mockResolvedValue([assignment]);
    mockedApi.updateAssignment.mockResolvedValue({ ...assignment, title: 'Updated report' });
    const { user } = renderWithRouter(<AssignmentsPage />);
    const item = await screen.findByRole('listitem');

    expect(within(item).getByText('Team')).toBeInTheDocument();
    expect(within(item).getByText('File')).toBeInTheDocument();
    expect(within(item).getByText('20 marks')).toBeInTheDocument();
    expect(within(item).getByText(/Late: 5% per day/)).toBeInTheDocument();

    await user.click(within(item).getByRole('button', { name: 'Edit' }));
    const dialog = formDialog();
    expect(within(dialog).getByRole('heading', { name: 'Edit assignment' })).toBeInTheDocument();
    expect(within(dialog).getByPlaceholderText('Title')).toHaveValue('Lab report');
    expect(within(dialog).getByLabelText('Max marks')).toHaveValue(20);
    expect(within(dialog).getByLabelText('Team assignment')).toBeChecked();
    expect(within(dialog).getByRole('combobox', { name: 'Submission type' })).toHaveTextContent('File');
    expect(within(dialog).getByLabelText('Late Penalty (% per day)')).toHaveValue(5);

    await user.clear(within(dialog).getByPlaceholderText('Title'));
    await user.type(within(dialog).getByPlaceholderText('Title'), 'Updated report');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedApi.updateAssignment).toHaveBeenCalledWith(7, {
        title: 'Updated report',
        description: 'Write a report.',
        due_at: assignment.due_at,
        max_marks: 20,
        is_team: true,
        submission_type: 'file',
        late_penalty_percent_per_day: 5,
        hard_cutoff_at: new Date('2026-11-15T10:00:00.000Z').toISOString(),
      }),
    );
    expect(dialog.open).toBe(false);
  });

  it('confirms deletion, deletes by id, closes the dialog and reloads assignments', async () => {
    mockedApi.getAssignments.mockResolvedValue([assignment]);
    mockedApi.deleteAssignment.mockResolvedValue({ deleted: true });
    const { user } = renderWithRouter(<AssignmentsPage />);
    const item = await screen.findByRole('listitem');
    const loadsBefore = mockedApi.getAssignments.mock.calls.length;

    await user.click(within(item).getByRole('button', { name: 'Delete' }));
    const dialog = deleteDialog();
    expect(dialog).toHaveTextContent('Delete “Lab report”? This cannot be undone.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(mockedApi.deleteAssignment).toHaveBeenCalledWith(7));
    expect(dialog.open).toBe(false);
    await waitFor(() =>
      expect(mockedApi.getAssignments).toHaveBeenCalledTimes(loadsBefore + 1),
    );
  });

  it('shows a delete error in the confirmation dialog and keeps it open', async () => {
    mockedApi.getAssignments.mockResolvedValue([assignment]);
    mockedApi.deleteAssignment.mockRejectedValueOnce(new Error('Assignment could not be deleted'));
    const { user } = renderWithRouter(<AssignmentsPage />);
    const item = await screen.findByRole('listitem');

    await user.click(within(item).getByRole('button', { name: 'Delete' }));
    const dialog = deleteDialog();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Assignment could not be deleted',
    );
    expect(dialog.open).toBe(true);
  });
});
