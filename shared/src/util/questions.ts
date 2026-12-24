import type { Question } from '../types/exam';

export function normalizeQuestions(questions: readonly Question[]): Question[] {
  return questions.map((question) => question.type === 'multiple'
    ? {
        type: 'multiple',
        question: question.question,
        options: question.options,
        answers: [...question.answers].sort((a, b) => a - b),
        marks: question.marks,
      }
    : {
        type: 'single',
        question: question.question,
        options: question.options,
        answer: question.answer,
        marks: question.marks,
      });
}

export function parseQuestions(value: string): Question[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];

    return parsed.map((question) => {
      if (
        typeof question === 'object'
        && question !== null
        && 'type' in question
        && question.type === 'multiple'
        && 'answers' in question
        && Array.isArray(question.answers)
      ) {
        return question as Question;
      }

      if (typeof question === 'object' && question !== null) {
        const legacy = question as Record<string, unknown>;
        return {
          type: 'single',
          question: legacy.question,
          options: legacy.options,
          answer: legacy.answer,
          marks: legacy.marks,
        } as Question;
      }

      return null;
    }).filter((question): question is Question => question !== null);
  } catch {
    return [];
  }
}
