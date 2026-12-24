import { describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  activeSemesterId,
  expectFailure,
  expectSuccess,
  insertRow,
  insertStudent,
  useTestApp,
} from '../helpers';
import { LabEntity, MaterialEntity, SemesterEntity } from '../../../backend/src/schemas';

const t = useTestApp();

async function studentAgent(roll = '6001') {
  await insertStudent(t.db, roll, 'A1', 'Content Student');
  const agent = request.agent(t.app);
  const res = await agent.post('/api/test/login-as-student').send({ roll_number: roll });
  expect(res.status).toBe(200);
  return agent;
}

async function unlinkedStudentAgent() {
  const agent = request.agent(t.app);
  const res = await agent.post('/api/test/login-as-student').send({});
  expect(res.status).toBe(200);
  return agent;
}

async function seedLab(semesterId?: number, number = 1, title = `Lab ${number}`) {
  const semId = semesterId ?? await activeSemesterId(t.db);
  return insertRow(t.db, LabEntity, {
    semester_id: semId,
    phase: 'Phase 1: Development Foundations',
    number,
    title,
    topics: '- Git basics',
    week: null,
  });
}

async function seedMaterial(labId: number | null, position = 0, overrides: Partial<{ category: string; title: string; url: string }> = {}) {
  return insertRow(t.db, MaterialEntity, {
    lab_id: labId,
    category: overrides.category ?? 'Slides',
    title: overrides.title ?? `Material ${position}`,
    url: overrides.url ?? `https://example.com/${position}`,
    position,
  });
}

describe('GET /api/labs', () => {
  it('rejects anonymous requests with 401', async () => {
    expectFailure(await request(t.app).get('/api/labs'), 401, 'Not authenticated');
  });

  it('returns active semester labs ordered by number with materials ordered by position for admin and student', async () => {
    const semId = await activeSemesterId(t.db);
    const otherSemId = await insertRow(t.db, SemesterEntity, { term: 'Fall', year: 2099, is_active: false });
    const lab2 = await seedLab(semId, 2, 'Second Lab');
    const lab1 = await seedLab(semId, 1, 'First Lab');
    await seedLab(otherSemId, 1, 'Other Semester Lab');

    await seedMaterial(lab1, 1, { title: 'Second Mat' });
    await seedMaterial(lab1, 0, { title: 'First Mat' });
    await seedMaterial(null, 0, { title: 'Library Mat' });

    const student = await studentAgent();
    const unlinked = await unlinkedStudentAgent();

    for (const caller of [t.admin, student, unlinked]) {
      const data = expectSuccess(await caller.get('/api/labs'));
      expect(data).toHaveLength(2);
      expect(data.map((l: { id: number; number: number }) => l.number)).toEqual([1, 2]);
      expect(data[0].id).toBe(lab1);
      expect(data[0].materials.map((m: { title: string }) => m.title)).toEqual(['First Mat', 'Second Mat']);
      expect(data[1].id).toBe(lab2);
      expect(data[1].materials).toEqual([]);
    }
  });

  it('filters by ?semester_id= and rejects invalid semester_id', async () => {
    const otherSemId = await insertRow(t.db, SemesterEntity, { term: 'Fall', year: 2098, is_active: false });
    await seedLab(undefined, 1, 'Active Lab');
    const otherLab = await seedLab(otherSemId, 1, 'Past Lab');

    const data = expectSuccess(await t.admin.get(`/api/labs?semester_id=${otherSemId}`));
    expect(data).toHaveLength(1);
    expect(data[0].id).toBe(otherLab);

    expectFailure(await t.admin.get('/api/labs?semester_id=abc'), 400);
    expectFailure(await t.admin.get('/api/labs?semester_id=0'), 400);
  });
});

describe('GET /api/materials', () => {
  it('rejects anonymous requests with 401', async () => {
    expectFailure(await request(t.app).get('/api/materials'), 401, 'Not authenticated');
  });

  it('returns only general library materials (lab_id null) ordered by position for admin and student', async () => {
    const labId = await seedLab();
    await seedMaterial(labId, 0, { title: 'Lab Only' });
    await seedMaterial(null, 2, { title: 'Guide C' });
    await seedMaterial(null, 0, { title: 'Guide A' });
    await seedMaterial(null, 1, { title: 'Guide B' });

    const student = await studentAgent();
    for (const caller of [t.admin, student]) {
      const data = expectSuccess(await caller.get('/api/materials'));
      expect(data.map((m: { title: string }) => m.title)).toEqual(['Guide A', 'Guide B', 'Guide C']);
      expect(data.every((m: { lab_id: number | null }) => m.lab_id === null)).toBe(true);
    }
  });
});

describe('PUT /api/labs/:id', () => {
  it('rejects anonymous and student callers with 401', async () => {
    const labId = await seedLab();
    const body = { title: 'Updated', week: 3, topics: '- A' };
    expectFailure(await request(t.app).put(`/api/labs/${labId}`).send(body), 401, 'Not authenticated');

    const student = await studentAgent();
    expectFailure(await student.put(`/api/labs/${labId}`).send(body), 401, 'Not authenticated');
  });

  it('updates title, week (1-52 or null), and topics (empty allowed) for admin', async () => {
    const labId = await seedLab();

    const updated = expectSuccess(await t.admin.put(`/api/labs/${labId}`).send({
      title: 'Modern Git Workflow',
      week: 4,
      topics: '- Branches\n- PRs',
    }));
    expect(updated).toMatchObject({
      id: labId,
      title: 'Modern Git Workflow',
      week: 4,
      topics: '- Branches\n- PRs',
    });

    const cleared = expectSuccess(await t.admin.put(`/api/labs/${labId}`).send({
      title: 'Lab 1 Reset',
      week: null,
      topics: '',
    }));
    expect(cleared).toMatchObject({ id: labId, title: 'Lab 1 Reset', week: null, topics: '' });
  });

  it('validates body and returns 404 for unknown lab id', async () => {
    const labId = await seedLab();

    expectFailure(await t.admin.put(`/api/labs/${labId}`).send({ title: '   ', week: 1, topics: '' }), 400);
    expectFailure(await t.admin.put(`/api/labs/${labId}`).send({ title: 'X', week: 0, topics: '' }), 400);
    expectFailure(await t.admin.put(`/api/labs/${labId}`).send({ title: 'X', week: 53, topics: '' }), 400);
    expectFailure(await t.admin.put(`/api/labs/${labId}`).send({ title: 'X', week: 1.5, topics: '' }), 400);
    expectFailure(await t.admin.put(`/api/labs/${labId}`).send({ title: 'X', week: 1 }), 400);

    expectFailure(await t.admin.put('/api/labs/99999').send({ title: 'X', week: 1, topics: '' }), 404, 'Lab not found');
    expectFailure(await t.admin.put('/api/labs/not-an-id').send({ title: 'X', week: 1, topics: '' }), 404, 'Lab not found');
  });
});

describe('POST /api/materials', () => {
  it('rejects anonymous and student callers with 401', async () => {
    const body = { lab_id: null, category: 'Docs', title: 'Setup', url: 'https://example.com' };
    expectFailure(await request(t.app).post('/api/materials').send(body), 401, 'Not authenticated');

    const student = await studentAgent();
    expectFailure(await student.post('/api/materials').send(body), 401, 'Not authenticated');
  });

  it('creates materials for a lab or general library and increments position per group', async () => {
    const lab1 = await seedLab(undefined, 1);
    const lab2 = await seedLab(undefined, 2);

    const m1 = expectSuccess(await t.admin.post('/api/materials').send({
      lab_id: lab1,
      category: 'Slides',
      title: 'Deck 1',
      url: 'https://example.com/deck1',
    }), 201);
    expect(m1).toMatchObject({ lab_id: lab1, position: 0, title: 'Deck 1' });

    const m2 = expectSuccess(await t.admin.post('/api/materials').send({
      lab_id: lab1,
      category: 'Video',
      title: 'Recording',
      url: 'https://example.com/rec',
    }), 201);
    expect(m2).toMatchObject({ lab_id: lab1, position: 1 });

    // Separate lab starts at 0
    const m3 = expectSuccess(await t.admin.post('/api/materials').send({
      lab_id: lab2,
      category: 'Slides',
      title: 'Deck 2',
      url: 'https://example.com/deck2',
    }), 201);
    expect(m3).toMatchObject({ lab_id: lab2, position: 0 });

    // General library starts at 0 and increments independently
    const g1 = expectSuccess(await t.admin.post('/api/materials').send({
      lab_id: null,
      category: 'Docker',
      title: 'Docker Install',
      url: 'https://docs.docker.com/get-docker/',
    }), 201);
    const g2 = expectSuccess(await t.admin.post('/api/materials').send({
      lab_id: null,
      category: 'Git',
      title: 'Pro Git',
      url: 'https://git-scm.com/book',
    }), 201);
    expect(g1.position).toBe(0);
    expect(g2.position).toBe(1);
  });

  it('rejects http://, javascript:, non-URL values, and missing lab_id with 400', async () => {
    const labId = await seedLab();

    for (const badUrl of ['http://example.com', 'javascript:alert(1)', 'not a url', 'ftp://example.com/file', '']) {
      expectFailure(await t.admin.post('/api/materials').send({
        lab_id: labId,
        category: 'Docs',
        title: 'Bad',
        url: badUrl,
      }), 400);
    }

    expectFailure(await t.admin.post('/api/materials').send({
      lab_id: 99999,
      category: 'Docs',
      title: 'Missing Lab',
      url: 'https://example.com/ok',
    }), 400);
  });
});

describe('PUT /api/materials/:id', () => {
  it('rejects anonymous and student callers with 401', async () => {
    const matId = await seedMaterial(null, 0);
    const body = { category: 'Docs', title: 'Updated', url: 'https://example.com/new' };
    expectFailure(await request(t.app).put(`/api/materials/${matId}`).send(body), 401, 'Not authenticated');

    const student = await studentAgent();
    expectFailure(await student.put(`/api/materials/${matId}`).send(body), 401, 'Not authenticated');
  });

  it('updates material fields and validates https URL and 404', async () => {
    const matId = await seedMaterial(null, 0);

    const updated = expectSuccess(await t.admin.put(`/api/materials/${matId}`).send({
      category: 'Guide',
      title: 'Updated Guide',
      url: 'https://example.com/updated',
    }));
    expect(updated).toMatchObject({
      id: matId,
      category: 'Guide',
      title: 'Updated Guide',
      url: 'https://example.com/updated',
    });

    expectFailure(await t.admin.put(`/api/materials/${matId}`).send({
      category: 'Guide',
      title: 'Bad',
      url: 'http://example.com',
    }), 400);
    expectFailure(await t.admin.put(`/api/materials/${matId}`).send({
      category: 'Guide',
      title: 'Bad',
      url: 'javascript:alert(1)',
    }), 400);
    expectFailure(await t.admin.put('/api/materials/99999').send({
      category: 'Guide',
      title: 'Missing',
      url: 'https://example.com/missing',
    }), 404, 'Material not found');
  });
});

describe('DELETE /api/materials/:id', () => {
  it('rejects anonymous and student callers with 401', async () => {
    const matId = await seedMaterial(null, 0);
    expectFailure(await request(t.app).delete(`/api/materials/${matId}`), 401, 'Not authenticated');

    const student = await studentAgent();
    expectFailure(await student.delete(`/api/materials/${matId}`), 401, 'Not authenticated');
  });

  it('deletes a material and returns { deleted: true }, or 404 if missing', async () => {
    const matId = await seedMaterial(null, 0);
    expect(expectSuccess(await t.admin.delete(`/api/materials/${matId}`))).toEqual({ deleted: true });
    expectFailure(await t.admin.delete(`/api/materials/${matId}`), 404, 'Material not found');
    expect(expectSuccess(await t.admin.get('/api/materials'))).toEqual([]);
  });
});

describe('PUT /api/materials/order', () => {
  it('rejects anonymous and student callers with 401', async () => {
    const matId = await seedMaterial(null, 0);
    const body = { lab_id: null, material_ids: [matId] };
    expectFailure(await request(t.app).put('/api/materials/order').send(body), 401, 'Not authenticated');

    const student = await studentAgent();
    expectFailure(await student.put('/api/materials/order').send(body), 401, 'Not authenticated');
  });

  it('reorders materials in a lab or general library and persists 0..n-1 positions', async () => {
    const labId = await seedLab();
    const l1 = await seedMaterial(labId, 0, { title: 'L1' });
    const l2 = await seedMaterial(labId, 1, { title: 'L2' });
    const l3 = await seedMaterial(labId, 2, { title: 'L3' });

    const g1 = await seedMaterial(null, 0, { title: 'G1' });
    const g2 = await seedMaterial(null, 1, { title: 'G2' });

    expectSuccess(await t.admin.put('/api/materials/order').send({
      lab_id: labId,
      material_ids: [l3, l1, l2],
    }));

    const labs = expectSuccess(await t.admin.get('/api/labs'));
    expect(labs[0].materials.map((m: { id: number; position: number }) => [m.id, m.position])).toEqual([
      [l3, 0],
      [l1, 1],
      [l2, 2],
    ]);

    expectSuccess(await t.admin.put('/api/materials/order').send({
      lab_id: null,
      material_ids: [g2, g1],
    }));
    const general = expectSuccess(await t.admin.get('/api/materials'));
    expect(general.map((m: { id: number; position: number }) => [m.id, m.position])).toEqual([
      [g2, 0],
      [g1, 1],
    ]);
  });

  it('rejects stale, missing, duplicate, extra, or cross-group material_ids with 400', async () => {
    const labId = await seedLab();
    const l1 = await seedMaterial(labId, 0);
    const l2 = await seedMaterial(labId, 1);
    const g1 = await seedMaterial(null, 0);

    // Missing one item (stale list)
    expectFailure(await t.admin.put('/api/materials/order').send({ lab_id: labId, material_ids: [l1] }), 400);
    // Duplicate id with same length
    expectFailure(await t.admin.put('/api/materials/order').send({ lab_id: labId, material_ids: [l1, l1] }), 400);
    // Extra unknown id
    expectFailure(await t.admin.put('/api/materials/order').send({ lab_id: labId, material_ids: [l1, l2, 99999] }), 400);
    // ID from general library in lab group
    expectFailure(await t.admin.put('/api/materials/order').send({ lab_id: labId, material_ids: [l1, g1] }), 400);
    // Lab ID in general library group
    expectFailure(await t.admin.put('/api/materials/order').send({ lab_id: null, material_ids: [l1] }), 400);
  });
});
