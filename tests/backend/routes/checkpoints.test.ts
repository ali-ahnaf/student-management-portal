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

async function createRubricItem(
  checkpointId: number,
  overrides: Partial<{ name: string; max_marks: number; position: number }> = {},
) {
  return insertRow(t.db, RubricItemEntity, {
    checkpoint_id: checkpointId,
    name: overrides.name ?? "Feature Completion",
    max_marks: overrides.max_marks ?? 5,
    position: overrides.position ?? 0,
  });
}

async function createStudentWithMark(
  rubricItemId: number,
  rollNumber: string,
  marks: number,
) {
  const studentId = await insertRow(t.db, StudentEntity, {
    roll_number: rollNumber,
    name: `Test Student ${rollNumber}`,
    section: "A1",
  });

  await insertRow(t.db, CheckpointMarkEntity, {
    rubric_item_id: rubricItemId,
    student_id: studentId,
    marks,
  });

  return studentId;
}

describe("rubric items auth", () => {
  it("requires authentication for all rubric item routes", async () => {
    const postRes = await request(t.app)
      .post("/api/checkpoints/1/items")
      .send({ name: "Integration", max_marks: 2 });
    const putRes = await request(t.app)
      .put("/api/rubric-items/1")
      .send({ name: "Integration", max_marks: 2 });
    const deleteRes = await request(t.app).delete("/api/rubric-items/1");

    expectFailure(postRes, 401, "Not authenticated");
    expectFailure(putRes, 401, "Not authenticated");
    expectFailure(deleteRes, 401, "Not authenticated");
  });
});

describe("POST /api/checkpoints/:id/items", () => {
  it("adds a rubric item with trimmed name and next position", async () => {
    const checkpointId = await createCheckpoint();
    await createRubricItem(checkpointId, { name: "Existing", position: 3 });

    const res = await t.admin
      .post(`/api/checkpoints/${checkpointId}/items`)
      .send({ name: "  Integration  ", max_marks: 2.5 });

    const data = expectSuccess(res, 201);

    expect(data).toMatchObject({
      checkpoint_id: checkpointId,
      name: "Integration",
      max_marks: 2.5,
      position: 4,
    });
  });

  it("assigns position 0 to the first item in a checkpoint", async () => {
    const checkpointId = await createCheckpoint();

    const res = await t.admin
      .post(`/api/checkpoints/${checkpointId}/items`)
      .send({ name: "Design", max_marks: 5 });

    const data = expectSuccess(res, 201);
    expect(data.position).toBe(0);
  });

  it("returns 404 for an unknown checkpoint", async () => {
    const res = await t.admin
      .post("/api/checkpoints/9999/items")
      .send({ name: "Design", max_marks: 5 });

    expectFailure(res, 404, "Checkpoint not found");
  });

  it.each([
    ["missing name", { max_marks: 2 }, /name/i],
    ["empty name", { name: "", max_marks: 2 }, /name/i],
    ["whitespace name", { name: "   ", max_marks: 2 }, /name/i],
    ["non-string name", { name: 123, max_marks: 2 }, /name/i],
    ["missing max_marks", { name: "Design" }, /max_marks/i],
    ["string max_marks", { name: "Design", max_marks: "5" }, /max_marks.*number/i],
    ["zero max_marks", { name: "Design", max_marks: 0 }, /max_marks/i],
    ["negative max_marks", { name: "Design", max_marks: -1 }, /max_marks/i],
    ["max_marks above 100", { name: "Design", max_marks: 100.5 }, /100/],
    ["non-half-step max_marks", { name: "Design", max_marks: 2.3 }, /0\.5/],
  ])("rejects %s with 400", async (_label, body, expectedError) => {
    const checkpointId = await createCheckpoint();

    const res = await t.admin
      .post(`/api/checkpoints/${checkpointId}/items`)
      .send(body);

    expectFailure(res, 400, expectedError);
  });
});

describe("PUT /api/rubric-items/:id", () => {
  it("renames an item without affecting existing marks", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId, {
      name: "Old Name",
      max_marks: 5,
    });
    await createStudentWithMark(itemId, "9999-0-00-001", 4);

    const res = await t.admin
      .put(`/api/rubric-items/${itemId}`)
      .send({ name: "  New Name  ", max_marks: 5 });

    const data = expectSuccess(res);
    expect(data).toMatchObject({
      id: itemId,
      checkpoint_id: checkpointId,
      name: "New Name",
      max_marks: 5,
    });

    const mark = await t.db
      .getRepository(CheckpointMarkEntity)
      .findOneByOrFail({ rubric_item_id: itemId });
    expect(mark.marks).toBe(4);
  });

  it("raises max_marks without warning even when marks exist", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId, { max_marks: 2 });
    await createStudentWithMark(itemId, "9999-0-00-001", 2);

    const res = await t.admin
      .put(`/api/rubric-items/${itemId}`)
      .send({ name: "Feature Completion", max_marks: 4.5 });

    const data = expectSuccess(res);
    expect(data.max_marks).toBe(4.5);
  });

  it("allows lowering max_marks when no marks exceed the new maximum", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId, { max_marks: 5 });
    await createStudentWithMark(itemId, "9999-0-00-001", 2);

    const res = await t.admin
      .put(`/api/rubric-items/${itemId}`)
      .send({ name: "Feature Completion", max_marks: 2 });

    const data = expectSuccess(res);
    expect(data.max_marks).toBe(2);
  });

  it("rejects lowering max_marks below existing marks with 409 and lists students, even with confirm=true", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId, { max_marks: 5 });
    await createStudentWithMark(itemId, "9999-0-00-002", 2.5);
    await createStudentWithMark(itemId, "9999-0-00-001", 3);
    await createStudentWithMark(itemId, "9999-0-00-003", 1.5);

    const res = await t.admin
      .put(`/api/rubric-items/${itemId}?confirm=true`)
      .send({ name: "Feature Completion", max_marks: 2 });

    expectFailure(
      res,
      409,
      "Marks above the new maximum: 9999-0-00-001 (3), 9999-0-00-002 (2.5)",
    );

    const stored = await t.db
      .getRepository(RubricItemEntity)
      .findOneByOrFail({ id: itemId });
    expect(stored.max_marks).toBe(5);
  });

  it("lists at most 10 conflicting students and appends the remaining count", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId, { max_marks: 5 });

    for (let i = 1; i <= 12; i++) {
      const roll = `9999-0-00-${String(i).padStart(3, "0")}`;
      await createStudentWithMark(itemId, roll, 3);
    }

    const res = await t.admin
      .put(`/api/rubric-items/${itemId}`)
      .send({ name: "Feature Completion", max_marks: 2 });

    expectFailure(res, 409, /and 2 more$/);
    expect(res.body.error).toContain("9999-0-00-010 (3)");
    expect(res.body.error).not.toContain("9999-0-00-011");
  });

  it("does not allow moving an item to another checkpoint", async () => {
    const checkpointA = await createCheckpoint(0);
    const checkpointB = await createCheckpoint(1);
    const itemId = await createRubricItem(checkpointA, { max_marks: 5 });

    const res = await t.admin
      .put(`/api/rubric-items/${itemId}`)
      .send({ name: "Moved", max_marks: 5, checkpoint_id: checkpointB });

    expectFailure(res, 400, /checkpoint_id/i);

    const stored = await t.db
      .getRepository(RubricItemEntity)
      .findOneByOrFail({ id: itemId });
    expect(stored.checkpoint_id).toBe(checkpointA);
  });

  it("returns 404 for an unknown rubric item", async () => {
    const res = await t.admin
      .put("/api/rubric-items/9999")
      .send({ name: "Missing", max_marks: 2 });

    expectFailure(res, 404, "Rubric item not found");
  });

  it("rejects invalid payloads with 400", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId, { max_marks: 5 });

    const blankRes = await t.admin
      .put(`/api/rubric-items/${itemId}`)
      .send({ name: "   ", max_marks: 5 });
    const stringMaxRes = await t.admin
      .put(`/api/rubric-items/${itemId}`)
      .send({ name: "Valid", max_marks: "5" });
    const stepRes = await t.admin
      .put(`/api/rubric-items/${itemId}`)
      .send({ name: "Valid", max_marks: 1.25 });

    expectFailure(blankRes, 400, /name/i);
    expectFailure(stringMaxRes, 400, /max_marks.*number/i);
    expectFailure(stepRes, 400, /0\.5/);
  });
});

describe("DELETE /api/rubric-items/:id", () => {
  it("deletes a rubric item that has no marks", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId);

    const res = await t.admin.delete(`/api/rubric-items/${itemId}`);

    const data = expectSuccess(res);
    expect(data).toEqual({ deleted: true });
    expect(
      await t.db.getRepository(RubricItemEntity).findOneBy({ id: itemId }),
    ).toBeNull();
  });

  it("returns 409 with mark count when marks exist without confirm=true", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId);
    await createStudentWithMark(itemId, "9999-0-00-001", 3);

    const res = await t.admin.delete(`/api/rubric-items/${itemId}`);

    expectFailure(res, 409, /1 mark\b.*confirm=true/i);
    expect(
      await t.db.getRepository(RubricItemEntity).findOneBy({ id: itemId }),
    ).not.toBeNull();
    expect(await t.db.getRepository(CheckpointMarkEntity).count()).toBe(1);
  });

  it("uses plural wording when multiple marks exist", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId);
    await createStudentWithMark(itemId, "9999-0-00-001", 3);
    await createStudentWithMark(itemId, "9999-0-00-002", 4);

    const res = await t.admin.delete(`/api/rubric-items/${itemId}`);

    expectFailure(res, 409, /2 marks\b.*confirm=true/i);
  });

  it("deletes the rubric item and cascades its marks when confirm=true", async () => {
    const checkpointId = await createCheckpoint();
    const itemId = await createRubricItem(checkpointId);
    await createStudentWithMark(itemId, "9999-0-00-001", 3);

    const res = await t.admin.delete(`/api/rubric-items/${itemId}?confirm=true`);

    const data = expectSuccess(res);
    expect(data).toEqual({ deleted: true });
    expect(
      await t.db.getRepository(RubricItemEntity).findOneBy({ id: itemId }),
    ).toBeNull();
    expect(await t.db.getRepository(CheckpointMarkEntity).count()).toBe(0);
  });

  it("returns 404 for an unknown rubric item", async () => {
    const res = await t.admin.delete("/api/rubric-items/9999");

    expectFailure(res, 404, "Rubric item not found");
  });
});
