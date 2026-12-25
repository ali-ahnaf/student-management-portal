import Joi from 'joi';
import { Router } from 'express';
import { createReply, type CheckpointRow } from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { CheckpointEntity } from '../../schemas';
import { toId } from '../../util/id';

const updateCheckpointSchema = Joi.object({
  name: Joi.string().trim().required(),
}).unknown(true);

const router = Router();

router.put('/checkpoints/:id', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const { error, value } = updateCheckpointSchema.validate(req.body ?? {}, {
    abortEarly: true,
    errors: { wrap: { label: false } },
  });

  if (error) return createReply(res, 400, { error: error.details[0].message });

  const id = toId(req.params.id);
  const checkpoints = db.getRepository(CheckpointEntity);
  const { affected } = await checkpoints.update({ id }, { name: value.name });

  if (affected === 0) return createReply(res, 404, { error: 'Checkpoint not found' });

  const data: CheckpointRow = await checkpoints.findOneByOrFail({ id });

  return createReply(res, 200, { data });
});

export default router;