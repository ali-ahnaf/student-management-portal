import type { Question } from '../types/exam';

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

// Each entry is an option index, index list, text, or null. Missing or mismatched answers score 0.
export function gradeSubmission(
  questions: Question[],
  answers: unknown,
): { score: number; maxScore: number } {
  let score = 0;
  let maxScore = 0;

  for (let i = 0; i < questions.length; i++) {
    const question = questions[i];
    maxScore += question.marks;
    const given = Array.isArray(answers) ? answers[i] : undefined;

    if (question.type === 'short') {
      const text = typeof given === 'string' ? normalizeText(given) : '';

      if (text && question.accepted.some((key) => normalizeText(key) === text)) {
        score += question.marks;
      }

      continue;
    }

    if (question.type === 'single') {
      if (given === question.answer) {
        score += question.marks;
      }

      continue;
    }

    if (!Array.isArray(given) || !given.every((index) => typeof index === 'number' && Number.isInteger(index))) continue;

    const selected = new Set(given);
    const correct = new Set(question.answers);

    if (selected.size !== correct.size) continue;

    if ([...correct].every((index) => selected.has(index))) {
      score += question.marks;
    }
  }

  return { score, maxScore };
}

export function gradingChanged(previous: Question[], next: readonly Question[]): boolean {
  if (previous.length !== next.length) return true;

  return previous.some((old, i) => {
    const updated = next[i];

    if (old.type !== updated.type || old.marks !== updated.marks) return true;

    if (old.type === 'short' && updated.type === 'short') {
      const before = new Set(old.accepted.map(normalizeText));
      const after = new Set(updated.accepted.map(normalizeText));

      return before.size !== after.size || [...before].some((key) => !after.has(key));
    }

    if (old.type === 'single' && updated.type === 'single') {
      return old.answer !== updated.answer;
    }

    if (old.type === 'multiple' && updated.type === 'multiple') {
      const oldAnswers = [...old.answers].sort((a, b) => a - b);
      const newAnswers = [...updated.answers].sort((a, b) => a - b);

      return oldAnswers.length !== newAnswers.length
        || oldAnswers.some((answer, answerIndex) => answer !== newAnswers[answerIndex]);
    }

    return true;
  });
}

export const LATE_BUFFER_MINUTES = 30;
export const LATE_STEP_MINUTES = 10;
export const LATE_STEP_PENALTY = 0.1;

// Marks for marking attendance minutesAfterStart minutes after the session began.
// Inside the buffer: full marks. After it, every started 10 minutes of lateness costs 10% of maxMarks, down to 0.
export function attendanceMarks(maxMarks: number, minutesAfterStart: number): number {
  const lateMinutes = minutesAfterStart - LATE_BUFFER_MINUTES;

  if (lateMinutes <= 0) return maxMarks;

  const steps = Math.ceil(lateMinutes / LATE_STEP_MINUTES);

  return Math.max(0, Math.round(maxMarks * (1 - steps * LATE_STEP_PENALTY) * 100) / 100);
}
