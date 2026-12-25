import { Router } from "express";
import {
  createReply,
  checkpointMaxTotal,
  type CheckpointRow,
  type RubricItemRow,
} from "portal-shared";
import { requireAdmin } from "../../middleware/auth";
import { CheckpointEntity, RubricItemEntity } from "../../schemas";
import { getActiveSemester } from "../../util/semester";
import { toId } from "../../util/id";

const router = Router();

router.get("/checkpoints", requireAdmin, async (req, res) => {
  const { db } = req.app.locals;

  let semesterId: number;

  if (req.query.semester_id !== undefined) {
    if (typeof req.query.semester_id !== "string") {
      return createReply(res, 400, { error: "Invalid semester_id" });
    }

    semesterId = toId(req.query.semester_id);

    if (!Number.isSafeInteger(semesterId) || semesterId < 1) {
      return createReply(res, 400, { error: "Invalid semester_id" });
    }
  } else {
    const activeSemester = await getActiveSemester(db);

    if (!activeSemester) {
      return createReply(res, 404, { error: "No active semester" });
    }

    semesterId = activeSemester.id;
  }

  const checkpoints = await db.getRepository(CheckpointEntity).find({
    where: { semester_id: semesterId },
    order: { position: "ASC" },
  });

  const data = await Promise.all(
    checkpoints.map(async (checkpoint) => {
      const items: RubricItemRow[] = await db
        .getRepository(RubricItemEntity)
        .find({
          where: { checkpoint_id: checkpoint.id },
          order: { position: "ASC" },
        });

      const row: CheckpointRow = checkpoint;

      return {
        ...row,
        items,
        max_total: checkpointMaxTotal(items),
      };
    }),
  );

  return createReply(res, 200, { data });
});

export default router;
