import { describe, expect, it } from 'vitest';
import { parseBulkStudents } from '../../frontend/src/studentImport';

describe('parseBulkStudents', () => {
  it('parses valid rows with trimmed fields and upper-case sections', () => {
    const rows = parseBulkStudents('21 , a1 , jane@example.com , Jane Doe\n22,B2,,John Smith');

    expect(rows).toEqual([
      {
        line: 1,
        roll_number: '21',
        section: 'A1',
        email: 'jane@example.com',
        name: 'Jane Doe',
        valid: true,
        error: null,
      },
      {
        line: 2,
        roll_number: '22',
        section: 'B2',
        email: '',
        name: 'John Smith',
        valid: true,
        error: null,
      },
    ]);
  });

  it('keeps commas in a name as part of the name', () => {
    const rows = parseBulkStudents('23,C1,,Student, Test\n24,C2,,Doe, Jane, Jr.');

    expect(rows[0]).toMatchObject({ line: 1, roll_number: '23', section: 'C1', name: 'Student, Test', valid: true });
    expect(rows[1]).toMatchObject({ line: 2, roll_number: '24', section: 'C2', name: 'Doe, Jane, Jr.', valid: true });
  });

  it('skips blank lines while keeping the original line numbers', () => {
    const rows = parseBulkStudents('\n21,A1,,Jane Doe\n\n22,B2,,John Smith\n');

    expect(rows.map((row) => row.line)).toEqual([2, 4]);
    expect(rows.map((row) => row.name)).toEqual(['Jane Doe', 'John Smith']);
  });

  it('marks incomplete, missing and invalid fields with their line number and reason', () => {
    const rows = parseBulkStudents([
      '25,A1,,Missing Name Is Fine',
      '26',
      ',A1,,No Roll',
      '27,,,No Section',
      '28,Z9,,Bad Section',
      '29,A1,not-an-email,Bad Email',
      '30,A1,,',
    ].join('\n'));

    expect(rows[0]).toMatchObject({ line: 1, valid: true, error: null });
    expect(rows[1]).toMatchObject({ line: 2, valid: false });
    expect(rows[1].error).toContain('expected roll, section, email, name');
    expect(rows[2]).toMatchObject({ line: 3, valid: false });
    expect(rows[2].error).toContain('missing roll number');
    expect(rows[3]).toMatchObject({ line: 4, valid: false });
    expect(rows[3].error).toContain('missing section');
    expect(rows[4]).toMatchObject({ line: 5, valid: false, section: 'Z9' });
    expect(rows[4].error).toContain('unknown section Z9');
    expect(rows[5]).toMatchObject({ line: 6, valid: false });
    expect(rows[5].error).toContain('invalid email');
    expect(rows[6]).toMatchObject({ line: 7, valid: false });
    expect(rows[6].error).toContain('missing name');
  });

  it('supports CRLF line endings', () => {
    const rows = parseBulkStudents('31,A1,,Jane Doe\r\n32,B2,,John Smith');

    expect(rows).toMatchObject([
      { line: 1, name: 'Jane Doe', valid: true },
      { line: 2, name: 'John Smith', valid: true },
    ]);
  });

  it('enforces the same roll number and name length limits as the backend', () => {
    const rows = parseBulkStudents(`${'1'.repeat(31)},A1,,Jane Doe\n33,A1,,${'a'.repeat(101)}`);

    expect(rows[0]).toMatchObject({ line: 1, valid: false });
    expect(rows[0].error).toContain('roll number must be at most 30 characters');
    expect(rows[1]).toMatchObject({ line: 2, valid: false });
    expect(rows[1].error).toContain('name must be at most 100 characters');
  });
});
