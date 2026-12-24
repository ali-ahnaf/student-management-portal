import Joi from 'joi';
import { Router } from 'express';
import { createReply, type Lab } from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { LabEntity } from '../../schemas';
import { toId } from '../../util/id';

const updateLabSchema = Joi.object({
  title: Joi.string().trim().min(1).required().messages({
    'any.required': 'title is required',
    'string.empty': 'title is required',
    'string.min': 'title is required',
  }),
  week: Joi.number().integer().min(1).max(52).allow(null).required().messages({
    'any.required': 'week is required',
    'number.base': 'week must be an integer between 1 and 52 or null',
    'number.integer': 'week must be an integer between 1 and 52 or null',
    'number.min': 'week must be an integer between 1 and 52 or null',
    'number.max': 'week must be an integer between 1 and 52 or null',
  }),
  topics: Joi.string().allow('').required().messages({
    'any.required': 'topics is required',
    'string.base': 'topics must be a string',
  }),
}).unknown(true);

const router = Router();

router.put('/labs/:id', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const { error, value } = updateLabSchema.validate(req.body ?? {}, {
    abortEarly: true,
    errors: { wrap: { label: false } },
  });

  if (error) return createReply(res, 400, { error: error.details[0].message });

  const id = toId(req.params.id);
  const labs = db.getRepository(LabEntity);
  const { affected } = await labs.update({ id }, {
    title: value.title,
    week: value.week,
    topics: value.topics,
  });

  if (affected === 0) return createReply(res, 404, { error: 'Lab not found' });

  const lab: Lab = await labs.findOneByOrFail({ id });

  return createReply(res, 200, { data: lab });
});

export default router;
