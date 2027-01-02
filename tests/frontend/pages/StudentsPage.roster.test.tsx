import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudentsPage from '../../../frontend/src/pages/StudentsPage';
import { makeStudent } from '../fixtures';
import { mockedApi, renderWithRouter } from '../helpers';

vi.mock('../../../frontend/src/api');

const students = [
  makeStudent({ id: 1, roll_number: '1001', name: 'Test Student 1', email: 'student1@example.com' }),
  makeStudent({ id: 2, roll_number: '2010', name: 'Test Student 2', email: 'student2@example.com' }),
  makeStudent({ id: 3, roll_number: '3333', name: 'Test Student 3', email: null }),
];

// only look inside the roster table, not in the dialogs
const roster = () => within(screen.getByRole('table'));
const searchBox = () => screen.getByPlaceholderText('Search by roll number, name or email');

describe('StudentsPage roster', () => {
  beforeEach(() => {
    mockedApi.getStudents.mockResolvedValue(students);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('loads section A1 first and shows a row for each student', async () => {
    renderWithRouter(<StudentsPage />);

    expect(await roster().findByText('1001')).toBeInTheDocument();
    expect(mockedApi.getStudents).toHaveBeenCalledTimes(1);
    expect(mockedApi.getStudents).toHaveBeenCalledWith('A1');
    expect(screen.getByRole('heading', { name: 'Roster (A1)' })).toBeInTheDocument();

    // 1 header row + 3 students
    expect(roster().getAllByRole('row')).toHaveLength(4);
    expect(roster().getByText('2010')).toBeInTheDocument();
    expect(roster().getByText('3333')).toBeInTheDocument();

    const row = within(roster().getByText('1001').closest('tr')!);
    expect(row.getByText('student1@example.com')).toBeInTheDocument();
    expect(row.getByText('Test Student 1')).toBeInTheDocument();
    expect(row.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(row.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('shows a dash when a student has no email', async () => {
    renderWithRouter(<StudentsPage />);

    const roll = await roster().findByText('3333');
    expect(within(roll.closest('tr')!).getByText('—')).toBeInTheDocument();
  });

  it('loads the new students when the section is changed', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('1001');

    mockedApi.getStudents.mockResolvedValue([makeStudent({ id: 4, roll_number: '4004', section: 'B2' })]);
    await user.click(screen.getByRole('combobox', { name: 'Section' }));
    await user.click(screen.getByRole('option', { name: 'B2' }));

    expect(await roster().findByText('4004')).toBeInTheDocument();
    expect(mockedApi.getStudents).toHaveBeenLastCalledWith('B2');
    expect(screen.getByRole('heading', { name: 'Roster (B2)' })).toBeInTheDocument();
    expect(roster().queryByText('1001')).not.toBeInTheDocument();
    expect(roster().getAllByRole('row')).toHaveLength(2);
  });

  it('filters by part of the roll number and shows everyone when cleared', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('1001');

    await user.type(searchBox(), '10');
    expect(roster().getByText('1001')).toBeInTheDocument();
    expect(roster().getByText('2010')).toBeInTheDocument();
    expect(roster().queryByText('3333')).not.toBeInTheDocument();

    await user.clear(searchBox());
    expect(roster().getAllByRole('row')).toHaveLength(4);
  });

  it('ignores spaces around the search text', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('1001');

    await user.type(searchBox(), '  2010  ');

    expect(roster().getByText('2010')).toBeInTheDocument();
    expect(roster().queryByText('1001')).not.toBeInTheDocument();
  });

  it('searches by name, ignoring case', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('Test Student 1');

    await user.type(searchBox(), 'TEST student 1');

    expect(roster().getByText('1001')).toBeInTheDocument();
    expect(roster().queryByText('2010')).not.toBeInTheDocument();
  });

  it('searches by email, ignoring case, when some students have no email', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('1001');

    await user.type(searchBox(), 'STUDENT2@Example.com');

    expect(roster().getByText('2010')).toBeInTheDocument();
    expect(roster().queryByText('3333')).not.toBeInTheDocument();
  });

  it('finds a student with no email by name', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('3333');

    await user.type(searchBox(), 'student 3');

    expect(roster().getByText('3333')).toBeInTheDocument();
    expect(roster().getAllByRole('row')).toHaveLength(2);
  });

  it('shows how many students match', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('1001');
    expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument();

    await user.type(searchBox(), '@example.com');
    expect(screen.getByText('Showing 2 of 3')).toBeInTheDocument();
  });

  it('shows a message when no roll number matches', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('1001');
    expect(screen.queryByText('No students found.')).not.toBeInTheDocument();

    await user.type(searchBox(), '9999');

    expect(screen.getByText('No students found.')).toBeInTheDocument();
  });

  it('shows the same message when a section is empty', async () => {
    const { user } = renderWithRouter(<StudentsPage />);
    await roster().findByText('1001');

    mockedApi.getStudents.mockResolvedValue([]);
    await user.click(screen.getByRole('combobox', { name: 'Section' }));
    await user.click(screen.getByRole('option', { name: 'B2' }));

    expect(await screen.findByText('No students found.')).toBeInTheDocument();
    expect(roster().queryByText('1001')).not.toBeInTheDocument();
  });

  it('shows the error when the students cannot be loaded', async () => {
    mockedApi.getStudents.mockRejectedValue(new Error('Could not load students'));
    renderWithRouter(<StudentsPage />);

    // the dialogs show the same error, so pick the one on the page
    const errors = await screen.findAllByText('Could not load students');
    const pageError = errors.find((e) => !e.closest('dialog'));
    expect(pageError).toBeInTheDocument();
    expect(pageError).toHaveClass('error');
  });

    describe('student table sorting', () => {
      beforeEach(() => {
        mockedApi.getStudents.mockResolvedValue([
          makeStudent({
            id: 1,
            roll_number: '10',
            name: 'Zara',
            email: 'abc@example.com',
          }),
          makeStudent({
            id: 2,
            roll_number: '2',
            name: 'Mina',
            email: null,
          }),
          makeStudent({
            id: 3,
            roll_number: '5',
            name: 'Ariana',
            email: 'xyz@example.com',
          }),
        ]);
      });
  
      function getRollNumbers() {
        return roster()
          .getAllByRole('row')
          .slice(1)
          .map((row) => within(row).getAllByRole('cell')[0].textContent);
      }
  
      it('sorts roll numbers in ascending and descending order', async () => {
        const { user } = renderWithRouter(<StudentsPage />);
        await roster().findByText('Zara');
  
        const button = roster().getByRole('button', { name: 'Roll' });
  
        await user.click(button);
        expect(getRollNumbers()).toEqual(['2', '5', '10']);
  
        await user.click(button);
        expect(getRollNumbers()).toEqual(['10', '5', '2']);
      });
  
      it('sorts student names in both directions', async () => {
        const { user } = renderWithRouter(<StudentsPage />);
        await roster().findByText('Zara');
  
        const button = roster().getByRole('button', { name: 'Name' });
  
        await user.click(button);
        expect(getRollNumbers()).toEqual(['5', '2', '10']);
  
        await user.click(button);
        expect(getRollNumbers()).toEqual(['10', '2', '5']);
      });
  
      it('sorts emails in both directions including missing emails', async () => {
        const { user } = renderWithRouter(<StudentsPage />);
        await roster().findByText('Zara');
  
        const button = roster().getByRole('button', { name: 'Email' });
  
        await user.click(button);
        expect(getRollNumbers()).toEqual(['2', '10', '5']);
  
        await user.click(button);
        expect(getRollNumbers()).toEqual(['5', '10', '2']);
      });
  
      it('updates aria-sort when switching columns', async () => {
        const { user } = renderWithRouter(<StudentsPage />);
        await roster().findByText('Zara');
  
        const rollHeader = roster().getByRole('columnheader', {
          name: 'Roll',
        });
  
        const nameHeader = roster().getByRole('columnheader', {
          name: 'Name',
        });
  
        await user.click(within(rollHeader).getByRole('button'));
        expect(rollHeader).toHaveAttribute('aria-sort', 'ascending');
  
        await user.click(within(rollHeader).getByRole('button'));
        expect(rollHeader).toHaveAttribute('aria-sort', 'descending');
  
        await user.click(within(nameHeader).getByRole('button'));
        expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
        expect(rollHeader).not.toHaveAttribute('aria-sort');
      });
  
      it('preserves sorting when searching students', async () => {
        const { user } = renderWithRouter(<StudentsPage />);
        await roster().findByText('Zara');
  
        await user.click(roster().getByRole('button', { name: 'Roll' }));
        await user.type(searchBox(), '@example.com');
  
        expect(getRollNumbers()).toEqual(['5', '10']);
  
        await user.clear(searchBox());
  
        expect(getRollNumbers()).toEqual(['2', '5', '10']);
      });
    });
  });
