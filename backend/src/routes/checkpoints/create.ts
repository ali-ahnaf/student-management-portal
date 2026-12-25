import Joi from "joi";
import { Router } from "express";
import { createReply, type CheckpointRow } from "portal-shared";
import { requireAdmin } from "../../middleware/auth";
import { CheckpointEntity, SemesterEntity } from "../../schemas";
import { getActiveSemester } from "../../util/semester";

const createCheckpointSchema = Joi.object({
  semester_id: Joi.number().integer().min(1).optional(),
  name: Joi.string().trim().min(1).required(),
});

const router = Router();

router.post("/checkpoints", requireAdmin, async (req, res) => {
  const { db } = req.app.locals;

  const { error, value } = createCheckpointSchema.validate(req.body ?? {}, {
    abortEarly: true,
    errors: { wrap: { label: false } },
  });

  if (error) {
    return createReply(res, 400, { error: error.details[0].message });
  }

  let semesterId = value.semester_id;

  if (semesterId === undefined) {
    const activeSemester = await getActiveSemester(db);

    if (!activeSemester) {
      return createReply(res, 404, { error: "No active semester" });
    }

    semesterId = activeSemester.id;
  } else {
    const semesterExists = await db.getRepository(SemesterEntity).existsBy({
      id: semesterId,
    });

    if (!semesterExists) {
      return createReply(res, 404, { error: "Semester not found" });
    }
  }

  const checkpoints = db.getRepository(CheckpointEntity);

  const lastCheckpoint = await checkpoints.findOne({
    where: { semester_id: semesterId },
    order: { position: "DESC" },
  });

  const position = lastCheckpoint ? lastCheckpoint.position + 1 : 0;

  const result = await checkpoints.insert({
    semester_id: semesterId,
    name: value.name,
    position,
  });

  const checkpoint = await checkpoints.findOneByOrFail({
    id: result.identifiers[0].id,
  });

  const data: CheckpointRow = checkpoint;

  return createReply(res, 201, { data });
});

export default router;
