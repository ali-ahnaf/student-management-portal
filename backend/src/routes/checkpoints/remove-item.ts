import { Router } from 'express';
import { createReply } from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { CheckpointMarkEntity, RubricItemEntity } from '../../schemas';
import { toId } from '../../util/id';

const router = Router();

router.delete('/rubric-items/:id', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const id = toId(req.params.id);
  const confirmed = req.query.confirm === 'true';

  const outcome = await db.transaction(async (manager) => {
    const items = manager.getRepository(RubricItemEntity);
    const existing = await items.findOneBy({ id });

    if (!existing) {
      return { status: 404 as const, error: 'Rubric item not found' };
    }

    const marks = await manager
      .getRepository(CheckpointMarkEntity)
      .countBy({ rubric_item_id: id });

    if (marks > 0 && !confirmed) {
      const label = marks === 1 ? 'mark' : 'marks';
      return {
        status: 409 as const,
        error: `This rubric item has ${marks} ${label} that would be deleted. Send confirm=true to delete anyway.`,
      };
    }

    await items.delete({ id });
    return { status: 200 as const };
  });

  if (outcome.status !== 200) {
    return createReply(res, outcome.status, { error: outcome.error });
  }

  return createReply(res, 200, {
    data: { deleted: true as const },
  });
});

export default router;
