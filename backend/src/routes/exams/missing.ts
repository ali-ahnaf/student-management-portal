import Joi from 'joi';
import { Router } from 'express';
import { createReply, SECTIONS, type ExamMissingRow } from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { ExamEntity, ExamSubmissionEntity, StudentEntity } from '../../schemas';
import { toId } from '../../util/id';

const querySchema = Joi.object({
  section: Joi.string().valid(...SECTIONS).required(),
}).unknown(true);

const router = Router();

// Students of one section who have no submission for this exam.
router.get('/exams/:id/missing', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const { error } = querySchema.validate(req.query);

  if (error) return createReply(res, 400, { error: 'Invalid section' });

  const { section } = req.query;

  const exam = await db.getRepository(ExamEntity).findOneBy({ id: toId(req.params.id) });

  if (!exam) return createReply(res, 404, { error: 'Exam not found' });

  const data: ExamMissingRow[] = await db.getRepository(StudentEntity)
    .createQueryBuilder('s')
    .leftJoin(ExamSubmissionEntity, 'es', 'es.student_id = s.id AND es.exam_id = :examId', { examId: exam.id })
    .where('s.section = :section', { section })
    .andWhere('es.id IS NULL')
    .select('s.roll_number', 'roll_number')
    .addSelect('s.name', 'name')
    .getRawMany();

  // Roll numbers are text, so sort them as numbers here ('2' before '10').
  data.sort((a, b) => a.roll_number.localeCompare(b.roll_number, undefined, { numeric: true }));

  return createReply(res, 200, { data });
});

export default router;