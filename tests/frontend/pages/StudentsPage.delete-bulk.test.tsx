import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { SECTIONS } from 'portal-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudentsPage from '../../../frontend/src/pages/StudentsPage';
import * as f from '../fixtures';
import { mockedApi, renderWithRouter, stubDialog } from '../helpers';

vi.mock('../../../frontend/src/api');

const student = f.makeStudent({
  id: 7,
  roll_number: '1001',
  name: 'Test Student 1',
  email: 'student1@example.com',
  section: SECTIONS[0],
});

const otherStudent = f.makeStudent({
  id: 8,
  roll_number: '1002',
  name: 'Test Student 2',
  section: SECTIONS[0],
});

let spies: ReturnType<typeof stubDialog>;

// Each dialog is found by its h2 title so the three dialogs stay separate.
const deleteDialog = () =>
  screen.getByText('Delete student', { selector: 'h2' }).closest('dialog')!;
const bulkDialog = () =>
  screen.getByText('Bulk import', { selector: 'h2' }).closest('dialog')!;

const bulkText = () => within(bulkDialog()).getByPlaceholderText(/21,A1/);

const rowFor = (name: string) => screen.getByText(name).closest('tr')!;

// The textarea has no label and user.type treats { and [ as special keys,
// so bulk text goes in with fireEvent.change instead of typing.
async function openBulkImport(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Bulk import' }));
  expect(bulkDialog().open).toBe(true);
  return bulkText();
}

async function renderPage(students = [student, otherStudent]) {
  mockedApi.getStudents.mockResolvedValue(students);
  const view = renderWithRouter(<StudentsPage />);
  await screen.findByRole('heading', { name: `Roster (${SECTIONS[0]})` });
  await waitFor(() => expect(mockedApi.getStudents).toHaveBeenCalled());
  return view;
}

describe('StudentsPage delete and bulk import', () => {
  beforeEach(() => {
    spies = stubDialog();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('opens the delete confirmation with the roll and name of the clicked row', async () => {
    const { user } = await renderPage();
    await screen.findByText('Test Student 2');

    await user.click(within(rowFor('Test Student 2')).getByRole('button', { name: 'Delete' }));

    expect(spies.showModal).toHaveBeenCalled();
    expect(deleteDialog().open).toBe(true);
    expect(
      within(deleteDialog()).getByText(
        'Delete 1002 Test Student 2? Their attendance and exam submissions are deleted too. This cannot be undone.',
      ),
    ).toBeInTheDocument();
  });

  it('confirming delete calls deleteStudent with the id, closes the dialog and reloads the roster', async () => {
    mockedApi.deleteStudent.mockResolvedValue({ deleted: true });
    const { user } = await renderPage();
    const loadsBefore = mockedApi.getStudents.mock.calls.length;
    await screen.findByText('Test Student 1');

    await user.click(within(rowFor('Test Student 1')).getByRole('button', { name: 'Delete' }));
    await user.click(within(deleteDialog()).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(mockedApi.deleteStudent).toHaveBeenCalledWith(7));
    expect(mockedApi.deleteStudent).toHaveBeenCalledOnce();
    expect(spies.close).toHaveBeenCalledOnce();
    expect(deleteDialog().open).toBe(false);
    await waitFor(() => expect(mockedApi.getStudents).toHaveBeenCalledTimes(loadsBefore + 1));
  });

  it('closes on Cancel without calling any API method', async () => {
    const { user } = await renderPage();
    const loadsBefore = mockedApi.getStudents.mock.calls.length;
    await screen.findByText('Test Student 1');

    await user.click(within(rowFor('Test Student 1')).getByRole('button', { name: 'Delete' }));
    await user.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));

    expect(spies.close).toHaveBeenCalledOnce();
    expect(deleteDialog().open).toBe(false);
    expect(mockedApi.deleteStudent).not.toHaveBeenCalled();
    expect(mockedApi.getStudents).toHaveBeenCalledTimes(loadsBefore);
  });

  it('shows a rejected delete inside the dialog, keeps it open, and clears the error on reopen', async () => {
    mockedApi.deleteStudent.mockRejectedValue(new Error('Failed to delete student'));
    const { user } = await renderPage();
    await screen.findByText('Test Student 1');

    await user.click(within(rowFor('Test Student 1')).getByRole('button', { name: 'Delete' }));
    await user.click(within(deleteDialog()).getByRole('button', { name: 'Delete' }));

    const error = await within(deleteDialog()).findByText('Failed to delete student');
    expect(error).toBeInTheDocument();
    expect(error).toHaveClass('error');
    expect(deleteDialog().open).toBe(true);
    expect(spies.close).not.toHaveBeenCalled();

    await user.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));
    await user.click(within(rowFor('Test Student 1')).getByRole('button', { name: 'Delete' }));

    expect(screen.queryByText('Failed to delete student')).not.toBeInTheDocument();
  });

  it('shows a preview of parsed rows with line numbers and marks invalid lines', async () => {
    const { user } = await renderPage();
    const textarea = await openBulkImport(user);

    fireEvent.change(textarea, {
      target: { value: '\n21,A1,jane@example.com,Test Student 1\n22,Z9,,Bad Section' },
    });

    const preview = within(bulkDialog()).getByRole('table');
    const rows = within(preview).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByText('2')).toBeInTheDocument();
    expect(within(rows[1]).getByText('21')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Test Student 1')).toBeInTheDocument();
    expect(rows[1]).not.toHaveClass('row-invalid');
    expect(within(rows[2]).getByText('3')).toBeInTheDocument();
    expect(within(rows[2]).getByText('22')).toBeInTheDocument();
    expect(rows[2]).toHaveClass('row-invalid');
    expect(within(rows[2]).getByText(/unknown section Z9/i)).toBeInTheDocument();
  });

  it('imports two lines, upper-casing the section and keeping an empty email empty', async () => {
    mockedApi.bulkAddStudents.mockResolvedValue({ inserted: 2, skipped: 0 });
    const { user } = await renderPage();
    const textarea = await openBulkImport(user);

    fireEvent.change(textarea, {
      target: { value: '21,A1,jane@example.com,Test Student 1\n22,b2,,Test Student 2' },
    });
    await user.click(within(bulkDialog()).getByRole('button', { name: 'Import' }));

    await waitFor(() =>
      expect(mockedApi.bulkAddStudents).toHaveBeenCalledWith([
        { roll_number: '21', section: 'A1', email: 'jane@example.com', name: 'Test Student 1' },
        { roll_number: '22', section: 'B2', email: '', name: 'Test Student 2' },
      ]),
    );
    expect(mockedApi.bulkAddStudents).toHaveBeenCalledOnce();
  });

  it('ignores blank lines and extra spaces around parts', async () => {
    mockedApi.bulkAddStudents.mockResolvedValue({ inserted: 2, skipped: 0 });
    const { user } = await renderPage();
    const textarea = await openBulkImport(user);

    fireEvent.change(textarea, {
      target: {
        value: '\n 21 , a1 , jane@example.com , Test Student 1 \n\n22,B2,,Test Student 2\n',
      },
    });
    await user.click(within(bulkDialog()).getByRole('button', { name: 'Import' }));

    await waitFor(() =>
      expect(mockedApi.bulkAddStudents).toHaveBeenCalledWith([
        { roll_number: '21', section: 'A1', email: 'jane@example.com', name: 'Test Student 1' },
        { roll_number: '22', section: 'B2', email: '', name: 'Test Student 2' },
      ]),
    );
  });

  it('keeps the whole name when the name itself contains a comma', async () => {
    mockedApi.bulkAddStudents.mockResolvedValue({ inserted: 1, skipped: 0 });
    const { user } = await renderPage();
    const textarea = await openBulkImport(user);

    fireEvent.change(textarea, { target: { value: '23,C1,,Student, Test' } });
    await user.click(within(bulkDialog()).getByRole('button', { name: 'Import' }));

    await waitFor(() =>
      expect(mockedApi.bulkAddStudents).toHaveBeenCalledWith([
        { roll_number: '23', section: 'C1', email: '', name: 'Student, Test' },
      ]),
    );
  });

  it('sends an empty section for a line with a missing section, without validating it', async () => {
    mockedApi.bulkAddStudents.mockResolvedValue({ inserted: 1, skipped: 0 });
    const { user } = await renderPage();
    const textarea = await openBulkImport(user);

    fireEvent.change(textarea, {
      target: { value: '24,,student4@example.com,Test Student 4' },
    });
    await user.click(within(bulkDialog()).getByRole('button', { name: 'Import' }));

    await waitFor(() =>
      expect(mockedApi.bulkAddStudents).toHaveBeenCalledWith([
        { roll_number: '24', section: '', email: 'student4@example.com', name: 'Test Student 4' },
      ]),
    );
  });

  it('clears the textarea, closes the dialog and reloads the roster on success', async () => {
    mockedApi.bulkAddStudents.mockResolvedValue({ inserted: 1, skipped: 0 });
    const { user } = await renderPage();
    const loadsBefore = mockedApi.getStudents.mock.calls.length;
    const textarea = await openBulkImport(user);

    fireEvent.change(textarea, { target: { value: '21,A1,jane@example.com,Test Student 1' } });
    await user.click(within(bulkDialog()).getByRole('button', { name: 'Import' }));

    await waitFor(() => expect(mockedApi.bulkAddStudents).toHaveBeenCalled());
    expect(textarea).toHaveValue('');
    expect(spies.close).toHaveBeenCalledOnce();
    expect(bulkDialog().open).toBe(false);
    await waitFor(() => expect(mockedApi.getStudents).toHaveBeenCalledTimes(loadsBefore + 1));
  });

  it('shows a rejected import inside the dialog, keeps the text, and clears the error on reopen', async () => {
    mockedApi.bulkAddStudents.mockRejectedValue(new Error('Invalid section'));
    const { user } = await renderPage();
    const textarea = await openBulkImport(user);
    const text = '21,X9,jane@example.com,Test Student 1';

    fireEvent.change(textarea, { target: { value: text } });
    await user.click(within(bulkDialog()).getByRole('button', { name: 'Import' }));

    const error = await within(bulkDialog()).findByText('Invalid section');
    expect(error).toBeInTheDocument();
    expect(error).toHaveClass('error');
    expect(textarea).toHaveValue(text);
    expect(bulkDialog().open).toBe(true);
    expect(spies.close).not.toHaveBeenCalled();

    await user.click(within(bulkDialog()).getByRole('button', { name: 'Cancel' }));
    await openBulkImport(user);

    expect(screen.queryByText('Invalid section')).not.toBeInTheDocument();
  });

  it('closes the bulk dialog on Cancel without calling the API', async () => {
    const { user } = await renderPage();
    const loadsBefore = mockedApi.getStudents.mock.calls.length;
    const textarea = await openBulkImport(user);

    fireEvent.change(textarea, { target: { value: '21,A1,jane@example.com,Test Student 1' } });
    await user.click(within(bulkDialog()).getByRole('button', { name: 'Cancel' }));

    expect(spies.close).toHaveBeenCalledOnce();
    expect(bulkDialog().open).toBe(false);
    expect(mockedApi.bulkAddStudents).not.toHaveBeenCalled();
    expect(mockedApi.getStudents).toHaveBeenCalledTimes(loadsBefore);
  });
});
