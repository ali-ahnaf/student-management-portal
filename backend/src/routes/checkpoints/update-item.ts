import { Router } from 'express';
import { createReply, type RubricItemRow } from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { CheckpointMarkEntity, RubricItemEntity, StudentEntity } from '../../schemas';
import { toId } from '../../util/id';
import { rubricItemSchema, rubricItemValidateOptions } from './rubric-item-schema';

const MAX_LISTED_STUDENTS = 10;

const router = Router();

router.put('/rubric-items/:id', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const { error } = rubricItemSchema.validate(req.body ?? {}, rubricItemValidateOptions);

  if (error) {
    return createReply(res, 400, { error: error.details[0].message });
  }

  const id = toId(req.params.id);
  const name = (req.body.name as string).trim();
  const max_marks = req.body.max_marks as number;

  const outcome = await db.transaction(async (manager) => {
    const items = manager.getRepository(RubricItemEntity);
    const existing = await items.findOneBy({ id });

    if (!existing) {
      return { status: 404 as const, error: 'Rubric item not found' };
    }

    if (max_marks < existing.max_marks) {
      const conflicts = await manager
        .getRepository(CheckpointMarkEntity)
        .createQueryBuilder('mark')
        .innerJoin(StudentEntity, 'student', 'student.id = mark.student_id')
        .select('student.roll_number', 'roll_number')
        .addSelect('mark.marks', 'marks')
        .where('mark.rubric_item_id = :id', { id })
        .andWhere('mark.marks > :maxMarks', { maxMarks: max_marks })
        .orderBy('student.roll_number', 'ASC')
        .getRawMany<{ roll_number: string; marks: number }>();

      if (conflicts.length > 0) {
        const shown = conflicts
          .slice(0, MAX_LISTED_STUDENTS)
          .map((row) => `${row.roll_number} (${row.marks})`);
        const extra = conflicts.length - shown.length;
        const suffix = extra > 0 ? ` and ${extra} more` : '';
        return {
          status: 409 as const,
          error: `Marks above the new maximum: ${shown.join(', ')}${suffix}`,
        };
      }
    }

    await items.update({ id }, { name, max_marks });
    const updated: RubricItemRow = await items.findOneByOrFail({ id });
    return { status: 200 as const, data: updated };
  });

  if (outcome.status !== 200) {
    return createReply(res, outcome.status, { error: outcome.error });
  }

  return createReply(res, 200, { data: outcome.data });
});

export default router;
