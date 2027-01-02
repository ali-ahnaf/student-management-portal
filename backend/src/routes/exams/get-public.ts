
import { Router } from 'express';
import { createReply, parseQuestions, type ExamPublic, type PublicQuestion } from 'portal-shared';
import { ExamEntity } from '../../schemas';
import { notOpenYet } from '../../util/exam-timer';
import { createPublicReadLimiter } from '../../util/public-read-limiter';

const router = Router();

router.get('/exams/:token', createPublicReadLimiter(), async (req, res) => {
  const { db } = req.app.locals;

  const token = Array.isArray(req.params.token)
    ? req.params.token[0]
    : req.params.token;

  const exam = await db.getRepository(ExamEntity).findOneBy({ share_token: token });

  if (!exam) return createReply(res, 404, { error: 'Exam not found' });

  // Questions and story stay hidden until the exam opens, so the link can be shared early.
  if (notOpenYet(exam.starts_at)) {
    const data: ExamPublic = { title: exam.title, questions: [], starts_at: exam.starts_at, ends_at: exam.ends_at, story: null };
    return createReply(res, 200, { data });
  }

  // Answer keys never leave the server.
  const questions: PublicQuestion[] = parseQuestions(exam.questions).map((q) => {
    const { type, question, marks } = q;

    if (type === 'short') return { type, question, marks };

    return { type, question, marks, options: q.options };
  });

  const data: ExamPublic = { title: exam.title, questions, starts_at: exam.starts_at, ends_at: exam.ends_at, story: exam.story };

  return createReply(res, 200, { data });
});

export default router;
