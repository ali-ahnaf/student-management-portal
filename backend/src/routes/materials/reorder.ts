import Joi from 'joi';
import { Router } from 'express';
import { IsNull } from 'typeorm';
import { createReply, type Material } from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { MaterialEntity } from '../../schemas';

const reorderSchema = Joi.object({
  lab_id: Joi.number().integer().min(1).allow(null).required().messages({
    'any.required': 'lab_id is required',
    'number.base': 'lab_id must be a positive integer or null',
    'number.integer': 'lab_id must be a positive integer or null',
    'number.min': 'lab_id must be a positive integer or null',
  }),
  material_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .required()
    .messages({
      'any.required': 'material_ids is required',
      'array.base': 'material_ids must be an array of ids',
    }),
}).unknown(true);

const router = Router();

router.put('/materials/order', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const { error, value } = reorderSchema.validate(req.body ?? {}, {
    abortEarly: true,
    errors: { wrap: { label: false } },
  });

  if (error) return createReply(res, 400, { error: error.details[0].message });

  const labId: number | null = value.lab_id;
  const materialIds: number[] = value.material_ids;

  const result = await db.transaction(async (manager): Promise<Material[] | null> => {
    const repo = manager.getRepository(MaterialEntity);
    const where = labId === null ? { lab_id: IsNull() } : { lab_id: labId };
    const existing = await repo.find({ where, select: { id: true } });
    const existingIds = new Set(existing.map((m) => m.id));
    const requestedIds = new Set(materialIds);

    if (
      requestedIds.size !== materialIds.length
      || requestedIds.size !== existingIds.size
      || materialIds.some((id) => !existingIds.has(id))
    ) {
      return null;
    }

    for (const [position, id] of materialIds.entries()) {
      await repo.update({ id }, { position });
    }

    return repo.find({ where, order: { position: 'ASC', id: 'ASC' } });
  });

  if (result === null) {
    return createReply(res, 400, { error: 'material_ids must match the materials in this group' });
  }

  return createReply(res, 200, { data: result });
});

export default router;
