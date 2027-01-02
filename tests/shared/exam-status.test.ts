
import { describe, expect, it } from 'vitest';
import { getExamStatus } from 'portal-shared';

describe('getExamStatus', () => {
  const now = Date.parse('2026-12-26T10:00:00.000Z');

  it('returns Upcoming when the exam has not started', () => {
    expect(
      getExamStatus(
        '2026-12-26T11:00:00.000Z',
        '2026-12-26T12:00:00.000Z',
        now,
      ),
    ).toBe('Upcoming');
  });

  it('returns Open when the current time is within the exam window', () => {
    expect(
      getExamStatus(
        '2026-12-26T09:00:00.000Z',
        '2026-12-26T11:00:00.000Z',
        now,
      ),
    ).toBe('Open');
  });

  it('returns Closed when the exam end time has passed', () => {
    expect(
      getExamStatus(
        '2026-12-26T08:00:00.000Z',
        '2026-12-26T09:00:00.000Z',
        now,
      ),
    ).toBe('Closed');
  });

  it('returns Open exactly at the start time', () => {
    expect(
      getExamStatus(
        '2026-12-26T10:00:00.000Z',
        '2026-12-26T11:00:00.000Z',
        now,
      ),
    ).toBe('Open');
  });

  it('returns Closed exactly at the end time', () => {
    expect(
      getExamStatus(
        '2026-12-26T09:00:00.000Z',
        '2026-12-26T10:00:00.000Z',
        now,
      ),
    ).toBe('Closed');
  });

  it('handles legacy exams with no start time', () => {
    expect(
      getExamStatus(null, '2026-12-26T11:00:00.000Z', now),
    ).toBe('Open');
  });

  it('handles legacy exams with no end time', () => {
    expect(
      getExamStatus('2026-12-26T09:00:00.000Z', null, now),
    ).toBe('Open');
  });

  it('keeps legacy exams with no times Open', () => {
    expect(getExamStatus(null, null, now)).toBe('Open');
  });
});
