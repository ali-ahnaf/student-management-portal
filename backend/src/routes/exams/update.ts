import { isDeepStrictEqual } from 'node:util';
import { Router } from 'express';
import {
  createReply,
  gradeSubmission,
  gradingChanged,
  normalizeQuestions,
  parseQuestions,
  type UpdateExamResult,
  type ExamRow,
  type ExamUpdateInput,
} from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { ExamEntity, ExamSubmissionEntity } from '../../schemas';
import { notOpenYet } from '../../util/exam-timer';
import { toId } from '../../util/id';
import { updateBodySchema } from './schema';

// After start, wording, answers and marks may change (submissions are regraded).
// Question count, option count, times and extra fields stay locked.
export function lockedEditError(exam: Pick<ExamRow, 'questions' | 'starts_at' | 'ends_at'>, next: ExamUpdateInput): string | null {
  if (exam.starts_at !== next.starts_at || exam.ends_at !== next.ends_at) return 'Cannot change exam times after the exam has started';

  const previous = parseQuestions(exam.questions);
  const updatedQuestions = normalizeQuestions(next.questions);
  if (previous.length !== next.questions.length) return 'Cannot change the number of questions after the exam has started';

  for (const [i, old] of previous.entries()) {
    const updated = updatedQuestions[i];
    const rawUpdated = (next.questions[i] as unknown as Record<string, unknown>);
    if (Object.keys(rawUpdated).some((key) => !['type', 'question', 'options', 'answer', 'answers', 'marks'].includes(key))) {
      return 'Cannot change answers, marks or other question fields after the exam has started';
    }
    if (old.options.length !== updated.options.length) return 'Cannot change the number of options after the exam has started';

    const oldLocked = { ...old, question: '', options: [] };
    const newLocked = { ...updated, question: '', options: [] };
    if (!isDeepStrictEqual(oldLocked, newLocked)) {
      return 'Cannot change answers, marks or other question fields after the exam has started';
    }
  }

  return null;
}


const router = Router();

router.put('/exams/:id', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const exams = db.getRepository(ExamEntity);
  const exam = await exams.findOneBy({ id: toId(req.params.id) });

  if (!exam) return createReply(res, 404, { error: 'Exam not found' });

  const { error } = updateBodySchema.validate(req.body ?? {}, { abortEarly: true, convert: false });
  if (error) return createReply(res, 400, { error: error.details[0].message });

  const rawBody: ExamUpdateInput = req.body;
  const body: ExamUpdateInput = { ...rawBody, questions: normalizeQuestions(rawBody.questions) };
  const starts_at = body.starts_at === null ? null : new Date(body.starts_at).toISOString();
  const ends_at = body.ends_at === null ? null : new Date(body.ends_at).toISOString();
  const story = body.story?.trim() ? body.story : null;
  const next = {
    ...body,
    questions: rawBody.questions,
    starts_at,
    ends_at,
    story,
  };

  const lockedError = lockedEditError(exam, next);
  if (!notOpenYet(exam.starts_at)) {
    if (lockedError) return createReply(res, 409, { error: lockedError });
  } else if (starts_at === null || ends_at === null) {
    return createReply(res, 400, { error: 'starts_at and ends_at must be ISO 8601 date-times' });
  }

  if (starts_at !== null && ends_at !== null && ends_at <= starts_at) {
    return createReply(res, 400, { error: 'ends_at must be after starts_at' });
  }

  const previousQuestions = parseQuestions(exam.questions);
  const needsRegrade = gradingChanged(previousQuestions, body.questions);

  const regraded = await db.transaction(async (manager) => {
    const txExams = manager.getRepository(ExamEntity);
    const query = txExams.createQueryBuilder().update().set({
      title: body.title, questions: JSON.stringify(body.questions), starts_at, ends_at, story,
    }).where('id = :id', { id: exam.id })
      .andWhere('starts_at IS :oldStart AND ends_at IS :oldEnd', { oldStart: exam.starts_at, oldEnd: exam.ends_at })
      .andWhere('questions = :oldQuestions AND title = :oldTitle AND story IS :oldStory', { oldQuestions: exam.questions, oldTitle: exam.title, oldStory: exam.story });

    if (lockedError) query.andWhere("starts_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");

    const result = await query.execute();
    if (!result.affected) return null;
    if (!needsRegrade) return 0;

    const txSubmissions = manager.getRepository(ExamSubmissionEntity);
    const submissions = await txSubmissions.findBy({ exam_id: exam.id });
    for (const submission of submissions) {
      const answers = JSON.parse(submission.answers) as unknown;
      const { score } = gradeSubmission(body.questions, answers);
      await txSubmissions.update({ id: submission.id }, { score });
    }
    return submissions.length;
  });

  if (regraded === null) return createReply(res, 409, { error: 'Exam changed while editing; reload and try again' });

  const data: UpdateExamResult = regraded > 0
    ? { id: exam.id, title: body.title, share_token: exam.share_token, regraded }
    : { id: exam.id, title: body.title, share_token: exam.share_token };
  return createReply(res, 200, { data });
});

export default router;
