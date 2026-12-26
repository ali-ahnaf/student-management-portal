import { Router } from 'express';
import { createReply, type RubricItemRow } from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { CheckpointEntity, RubricItemEntity } from '../../schemas';
import { toId } from '../../util/id';
import { rubricItemSchema, rubricItemValidateOptions } from './rubric-item-schema';

const router = Router();

router.post('/checkpoints/:id/items', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const { error } = rubricItemSchema.validate(req.body ?? {}, rubricItemValidateOptions);

  if (error) {
    return createReply(res, 400, { error: error.details[0].message });
  }

  const checkpointId = toId(req.params.id);
  const checkpointExists = await db.getRepository(CheckpointEntity).existsBy({ id: checkpointId });

  if (!checkpointExists) {
    return createReply(res, 404, { error: 'Checkpoint not found' });
  }

  const name = (req.body.name as string).trim();
  const max_marks = req.body.max_marks as number;

  const data = await db.transaction(async (manager) => {
    const items = manager.getRepository(RubricItemEntity);
    const lastItem = await items.findOne({
      where: { checkpoint_id: checkpointId },
      order: { position: 'DESC' },
    });
    const position = lastItem ? lastItem.position + 1 : 0;

    const result = await items.insert({
      checkpoint_id: checkpointId,
      name,
      max_marks,
      position,
    });

    const created: RubricItemRow = await items.findOneByOrFail({
      id: result.identifiers[0].id,
    });
    return created;
  });

  return createReply(res, 201, { data });
});

export default router;
