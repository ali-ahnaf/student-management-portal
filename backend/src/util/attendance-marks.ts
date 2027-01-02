import { attendanceMarks } from 'portal-shared';

// DB timestamps are UTC 'YYYY-MM-DD HH:MM:SS'.
export const parseUtc = (utc: string) => new Date(utc.replace(' ', 'T') + 'Z');

export function marksForAttendance(session: { max_marks: number; started_at: string }, markedAt: string): number {
  const minutesAfterStart = (parseUtc(markedAt).getTime() - parseUtc(session.started_at).getTime()) / 60000;

  return attendanceMarks(session.max_marks, minutesAfterStart);
}
