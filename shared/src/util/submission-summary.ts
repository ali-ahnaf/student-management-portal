import type { ExamSubmissionRow } from '../types/exam';

export interface SubmissionSummary {
  count: number;
  average: number | null;
  highest: number | null;
  lowest: number | null;
}

export function submissionSummary(
  submissions: readonly Pick<ExamSubmissionRow, 'score'>[],
): SubmissionSummary {
  if (submissions.length === 0) {
    return { count: 0, average: null, highest: null, lowest: null };
  }

  const scores = submissions.map(({ score }) => score);
  const total = scores.reduce((sum, score) => sum + score, 0);

  return {
    count: scores.length,
    average: total / scores.length,
    highest: Math.max(...scores),
    lowest: Math.min(...scores),
  };
}
