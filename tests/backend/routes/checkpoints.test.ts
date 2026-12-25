import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import {
  CheckpointCommentEntity,
  CheckpointEntity,
  CheckpointMarkEntity,
  RubricItemEntity,
  StudentEntity,
} from "../../../backend/src/schemas";
import {
  activeSemesterId,
  expectFailure,
  expectSuccess,
  insertRow,
  useTestApp,
} from "../helpers";

const t = useTestApp();

let semesterId: number;

beforeAll(async () => {
  semesterId = await activeSemesterId(t.db);
});

async function createCheckpoint(position = 0) {
  return insertRow(t.db, CheckpointEntity, {
    semester_id: semesterId,
    name: "Checkpoint 1",
    position,
  });
}

async function createCheckpointWithMarks() {
  const checkpointId = await createCheckpoint();

  const studentId = await insertRow(t.db, StudentEntity, {
    roll_number: "0101",
    name: "Test Student",
    section: "A1",
  });

  const itemId = await insertRow(t.db, RubricItemEntity, {
    checkpoint_id: checkpointId,
    name: "Feature Completion",
    max_marks: 5,
    position: 0,
  });

  await insertRow(t.db, CheckpointMarkEntity, {
    rubric_item_id: itemId,
    student_id: studentId,
    marks: 4,
  });

  await insertRow(t.db, CheckpointCommentEntity, {
    checkpoint_id: checkpointId,
    student_id: studentId,
    comment: "Good work",
  });

  return { checkpointId, itemId };
}

describe("checkpoints auth", () => {
  it("requires authentication for all checkpoint routes", async () => {
    const getRes = await request(t.app).get("/api/checkpoints");
    const postRes = await request(t.app)
      .post("/api/checkpoints")
      .send({ name: "Checkpoint 1" });
    const putRes = await request(t.app)
      .put("/api/checkpoints/1")
      .send({ name: "Updated checkpoint" });
    const deleteRes = await request(t.app).delete("/api/checkpoints/1");

    expectFailure(getRes, 401, "Not authenticated");
    expectFailure(postRes, 401, "Not authenticated");
    expectFailure(putRes, 401, "Not authenticated");
    expectFailure(deleteRes, 401, "Not authenticated");
  });
});

describe("GET /api/checkpoints", () => {
  it("lists checkpoints with ordered items and their maximum total", async () => {
    const checkpointId = await createCheckpoint(1);

    await insertRow(t.db, RubricItemEntity, {
      checkpoint_id: checkpointId,
      name: "Second item",
      max_marks: 5,
      position: 1,
    });

    await insertRow(t.db, RubricItemEntity, {
      checkpoint_id: checkpointId,
      name: "First item",
      max_marks: 10,
      position: 0,
    });

    await createCheckpoint(0);

    const res = await t.admin.get("/api/checkpoints");
    const data = expectSuccess(res);

    expect(data).toHaveLength(2);
    expect(data[0].position).toBe(0);
    expect(data[1].position).toBe(1);
    expect(data[1].items.map((item: { name: string }) => item.name)).toEqual([
      "First item",
      "Second item",
    ]);
    expect(data[1].max_total).toBe(15);
  });

  it("rejects an invalid semester_id", async () => {
    const res = await t.admin.get("/api/checkpoints?semester_id=abc");

    expectFailure(res, 400, "Invalid semester_id");
  });
});

describe("POST /api/checkpoints", () => {
  it("creates a checkpoint in the active semester and assigns the next position", async () => {
    await createCheckpoint(4);

    const res = await t.admin
      .post("/api/checkpoints")
      .send({ name: "  New checkpoint  " });

    const data = expectSuccess(res, 201);

    expect(data.name).toBe("New checkpoint");
    expect(data.semester_id).toBe(semesterId);
    expect(data.position).toBe(5);
  });

  it("rejects a missing checkpoint name", async () => {
    const res = await t.admin.post("/api/checkpoints").send({});

    expectFailure(res, 400, /name/i);
  });

  it("rejects a blank checkpoint name", async () => {
    const res = await t.admin.post("/api/checkpoints").send({ name: "   " });

    expectFailure(res, 400, /name/i);
  });

  it("rejects an invalid semester_id", async () => {
    const res = await t.admin
      .post("/api/checkpoints")
      .send({ semester_id: 0, name: "Checkpoint" });

    expectFailure(res, 400, /semester_id/i);
  });
});

describe("PUT /api/checkpoints/:id", () => {
  it("renames a checkpoint", async () => {
    const checkpointId = await createCheckpoint();

    const res = await t.admin
      .put(`/api/checkpoints/${checkpointId}`)
      .send({ name: "  Updated checkpoint  " });

    const data = expectSuccess(res);

    expect(data.name).toBe("Updated checkpoint");
  });

  it("rejects a blank name", async () => {
    const checkpointId = await createCheckpoint();

    const res = await t.admin
      .put(`/api/checkpoints/${checkpointId}`)
      .send({ name: "   " });

    expectFailure(res, 400, /name/i);
  });

  it("returns 404 for an unknown checkpoint", async () => {
    const res = await t.admin
      .put("/api/checkpoints/9999")
      .send({ name: "Updated checkpoint" });

    expectFailure(res, 404, "Checkpoint not found");
  });
});

describe("DELETE /api/checkpoints/:id", () => {
  it("deletes a checkpoint that has no marks or comments", async () => {
    const checkpointId = await createCheckpoint();

    const res = await t.admin.delete(`/api/checkpoints/${checkpointId}`);

    const data = expectSuccess(res);
    expect(data).toEqual({ deleted: true });

    expect(
      await t.db
        .getRepository(CheckpointEntity)
        .findOneBy({ id: checkpointId }),
    ).toBeNull();
  });

  it("returns 409 with mark and comment counts without deleting the checkpoint", async () => {
    const { checkpointId, itemId } = await createCheckpointWithMarks();

    const res = await t.admin.delete(`/api/checkpoints/${checkpointId}`);

    expectFailure(res, 409, /1 marks and 1 comments.*confirm=true/i);

    expect(
      await t.db
        .getRepository(CheckpointEntity)
        .findOneBy({ id: checkpointId }),
    ).not.toBeNull();

    expect(
      await t.db.getRepository(RubricItemEntity).findOneBy({ id: itemId }),
    ).not.toBeNull();

    expect(await t.db.getRepository(CheckpointMarkEntity).count()).toBe(1);
    expect(await t.db.getRepository(CheckpointCommentEntity).count()).toBe(1);
  });

  it("deletes the checkpoint and its related records when confirm=true", async () => {
    const { checkpointId } = await createCheckpointWithMarks();

    const res = await t.admin.delete(
      `/api/checkpoints/${checkpointId}?confirm=true`,
    );

    const data = expectSuccess(res);
    expect(data).toEqual({ deleted: true });

    expect(await t.db.getRepository(CheckpointEntity).count()).toBe(0);
    expect(await t.db.getRepository(RubricItemEntity).count()).toBe(0);
    expect(await t.db.getRepository(CheckpointMarkEntity).count()).toBe(0);
    expect(await t.db.getRepository(CheckpointCommentEntity).count()).toBe(0);
  });

  it("returns 404 for an unknown checkpoint", async () => {
    const res = await t.admin.delete("/api/checkpoints/9999");

    expectFailure(res, 404, "Checkpoint not found");
  });
});
