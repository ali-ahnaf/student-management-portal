import { Router } from "express";
import { createReply } from "portal-shared";
import { requireAdmin } from "../../middleware/auth";
import {
  CheckpointEntity,
  CheckpointMarkEntity,
  CheckpointCommentEntity,
  RubricItemEntity,
} from "../../schemas";
import { toId } from "../../util/id";

const router = Router();

router.delete("/checkpoints/:id", requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const id = toId(req.params.id);

  const checkpoints = db.getRepository(CheckpointEntity);
  const checkpoint = await checkpoints.findOneBy({ id });

  if (!checkpoint) {
    return createReply(res, 404, { error: "Checkpoint not found" });
  }

  const marks = await db
    .getRepository(CheckpointMarkEntity)
    .createQueryBuilder("mark")
    .innerJoin(
      RubricItemEntity,
      "rubric_item",
      "rubric_item.id = mark.rubric_item_id",
    )
    .where("rubric_item.checkpoint_id = :id", { id })
    .getCount();

  const comments = await db
    .getRepository(CheckpointCommentEntity)
    .countBy({ checkpoint_id: id });

  if ((marks > 0 || comments > 0) && req.query.confirm !== "true") {
    return createReply(res, 409, {
      error: `This checkpoint has ${marks} marks and ${comments} comments that would be deleted. Send confirm=true to delete anyway.`,
    });
  }

  await checkpoints.delete({ id });

  return createReply(res, 200, {
    data: { deleted: true as const },
  });
});

export default router;
