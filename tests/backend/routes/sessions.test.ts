import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { binary, expectFailure, expectSuccess, insertStudent, readXlsx, useTestApp, insertRow } from '../helpers';
import { AttendanceEntity, SessionEntity, StudentEntity } from '../../../backend/src/schemas';

const t = useTestApp();

async function seedStudents() {
  await insertStudent(t.db, '1', 'A1', 'Alice');
  await insertStudent(t.db, '2', 'A1', 'Bob');
}

describe('sessions auth', () => {
  it('every sessions endpoint requires admin', async () => {
    const calls = [
      request(t.app).post('/api/sessions').send({ section: 'A1', max_marks: 10 }),
      request(t.app).patch('/api/sessions/1/close'),
      request(t.app).get('/api/sessions'),
      request(t.app).get('/api/sessions/1'),
      request(t.app).get('/api/sessions/1/export'),
    ];
    for (const res of await Promise.all(calls)) expectFailure(res, 401, 'Not authenticated');
  });
});

describe('POST /api/sessions', () => {
  it('starts an active session', async () => {
    await seedStudents();
    const data = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 }), 201);
    expect(data).toMatchObject({ section: 'A1', max_marks: 10, status: 'active' });
    expect(typeof data.id).toBe('number');
  });

  it('stores an optional trimmed name, null when blank', async () => {
    const named = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', name: '  Lab 3  ', max_marks: 10 }), 201);
    expect(named.name).toBe('Lab 3');
    await t.admin.patch(`/api/sessions/${named.id}/close`);
    const blank = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', name: ' ', max_marks: 10 }), 201);
    expect(blank.name).toBeNull();
  });

  it('rejects a second active session with 409', async () => {
    await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 });
    const second = await t.admin.post('/api/sessions').send({ section: 'A2', max_marks: 10 });
    expectFailure(second, 409, 'A session is already active. Close it before starting a new one.');
  });

  it('stores expires_at as a UTC timestamp', async () => {
    const at = new Date(Date.now() + 60 * 60 * 1000);
    const data = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10, expires_at: at.toISOString() }), 201);
    expect(data.expires_at).toBe(at.toISOString().slice(0, 19).replace('T', ' '));
  });

  it('rejects an expires_at in the past with 400', async () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    expectFailure(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10, expires_at: past }), 400);
    expectFailure(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10, expires_at: 'noon' }), 400);
    expect(await t.db.getRepository(SessionEntity).count()).toBe(0);
  });

  it('closes an expired session so a new one can start', async () => {
    await insertRow(t.db, SessionEntity, { section: 'A1', max_marks: 10, status: 'active', expires_at: '2000-01-01 00:00:00' });
    expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A2', max_marks: 10 }), 201);
    const old = await t.db.getRepository(SessionEntity).findOneByOrFail({ section: 'A1' });
    expect(old).toMatchObject({ status: 'closed', closed_at: '2000-01-01 00:00:00' });
  });

  it('rejects invalid bodies with 400', async () => {
    expectFailure(await t.admin.post('/api/sessions').send({ section: 'Z9', max_marks: 10 }), 400);
    expectFailure(await t.admin.post('/api/sessions').send({ max_marks: 10 }), 400);
    expectFailure(await t.admin.post('/api/sessions').send({ section: 'A1' }), 400);
    expectFailure(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 0 }), 400);
    expectFailure(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: -5 }), 400);
    expectFailure(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 'ten' }), 400);
    expectFailure(await t.admin.post('/api/sessions'), 400);
    expect(await t.db.getRepository(SessionEntity).count()).toBe(0);
  });
});

describe('PATCH /api/sessions/:id/close', () => {
  it('closes the active session, allowing a new one', async () => {
    const start = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 }), 201);
    expect(expectSuccess(await t.admin.patch(`/api/sessions/${start.id}/close`))).toEqual({ ok: true });

    const closed = await t.db.getRepository(SessionEntity).findOneByOrFail({ id: start.id });
    expect(closed.status).toBe('closed');
    expect(closed.closed_at).not.toBeNull();

    expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A2', max_marks: 10 }), 201);
  });

  it('returns 404 for an unknown or already closed session', async () => {
    expectFailure(await t.admin.patch('/api/sessions/999/close'), 404, 'No active session with that id');
    const start = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 }), 201);
    await t.admin.patch(`/api/sessions/${start.id}/close`);
    expectFailure(await t.admin.patch(`/api/sessions/${start.id}/close`), 404, 'No active session with that id');
  });
});

describe('non-numeric session ids', () => {
  it('answer 404 for GET and close', async () => {
    expectFailure(await t.admin.get('/api/sessions/abc'), 404, 'Session not found');
    expectFailure(await t.admin.patch('/api/sessions/abc/close'), 404, 'No active session with that id');
  });
});

describe('GET /api/sessions/:id', () => {
  it('reports present and absent roll numbers', async () => {
    await seedStudents();
    await insertStudent(t.db, '3', 'B1', 'Other section');
    const start = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 }), 201);
    const student = await t.db.getRepository(StudentEntity).findOneByOrFail({ roll_number: '1' });
    await insertRow(t.db, AttendanceEntity, { session_id: start.id, student_id: student.id });

    const data = expectSuccess(await t.admin.get(`/api/sessions/${start.id}`));
    expect(data).toMatchObject({ id: start.id, section: 'A1', status: 'active' });
    expect(data.present).toEqual(['1']);
    expect(data.absent).toEqual(['2']);
  });

  it('returns 404 for an unknown session', async () => {
    expectFailure(await t.admin.get('/api/sessions/999'), 404, 'Session not found');
  });
});

describe('GET /api/sessions/:id roll order', () => {
  it('sorts roll numbers as numbers', async () => {
    await seedStudents();
    await insertStudent(t.db, '10', 'A1');
    const start = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 }), 201);

    const data = expectSuccess(await t.admin.get(`/api/sessions/${start.id}`));
    expect(data.absent).toEqual(['1', '2', '10']);
  });
});

describe('GET /api/sessions', () => {
  it('lists history with present/total counts', async () => {
    await seedStudents();
    const start = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 }), 201);
    const res = expectSuccess(await t.admin.get('/api/sessions'));
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ id: start.id, total_students: 2, present_count: 0 });

    const alice = await t.db.getRepository(StudentEntity).findOneByOrFail({ roll_number: '1' });
    await insertRow(t.db, AttendanceEntity, { session_id: start.id, student_id: alice.id });
    const after = expectSuccess(await t.admin.get('/api/sessions'));
    expect(after[0].present_count).toBe(1);
  });

  it('lists the newest session first', async () => {
    const a = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 }), 201);
    await t.admin.patch(`/api/sessions/${a.id}/close`);
    const b = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A2', max_marks: 5 }), 201);
    const list = expectSuccess(await t.admin.get('/api/sessions'));
    expect(list.map((s: { id: number }) => s.id)).toEqual([b.id, a.id]);
  });

  it('returns an empty list when there are no sessions', async () => {
    expect(expectSuccess(await t.admin.get('/api/sessions'))).toEqual([]);
  });
});

describe('GET /api/sessions/:id/export', () => {
  it('downloads an xlsx file', async () => {
    await seedStudents();
    const start = expectSuccess(await t.admin.post('/api/sessions').send({ section: 'A1', max_marks: 10 }), 201);
    const res = await t.admin.get(`/api/sessions/${start.id}/export`).buffer(true).parse(binary);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="attendance-A1-\d{4}-\d{2}-\d{2}\.xlsx"/);
    expect(res.body.subarray(0, 2).toString()).toBe('PK');
  });

  it('lists roll, marks, submittedAt by roll number, cutting marks for late students', async () => {
    const s12313 = await insertStudent(t.db, '12313', 'A1', 'S12313');
    const s2 = await insertStudent(t.db, '2', 'A1', 'S2');
    const s10 = await insertStudent(t.db, '10', 'A1', 'S10');
    await insertStudent(t.db, '3', 'A1', 'S3');

    const session = await insertRow(t.db, SessionEntity, { section: 'A1', max_marks: 10, status: 'closed', started_at: '2026-01-01 10:00:00' });
    await insertRow(t.db, AttendanceEntity, { session_id: session, student_id: s2, marked_at: '2026-01-01 10:30:00' });
    await insertRow(t.db, AttendanceEntity, { session_id: session, student_id: s10, marked_at: '2026-01-01 10:41:00' });
    await insertRow(t.db, AttendanceEntity, { session_id: session, student_id: s12313, marked_at: '2026-01-01 14:00:00' });

    const res = await t.admin.get(`/api/sessions/${session}/export`).buffer(true).parse(binary);

    expect(readXlsx(res.body)).toEqual([
      ['roll', 'marks', 'submittedAt'],
      ['2', 10, '2026-01-01T10:30:00.000Z'],
      ['3', 0], // absent: no submittedAt cell
      ['10', 8, '2026-01-01T10:41:00.000Z'],
      ['12313', 0, '2026-01-01T14:00:00.000Z'],
    ]);
  });

  it('returns 404 for an unknown session', async () => {
    expectFailure(await t.admin.get('/api/sessions/999/export'), 404, 'Session not found');
  });
});


describe('POST /api/sessions error messages', () => {
  const sectionMessage = 'Section must be one of: ';
  const marksMessage = 'Max marks must be a positive number';
  const expiryMessage = 'Expiry time must be a valid date and time';

  it.each([
    ['missing section', { max_marks: 10 }, 'Please select a section'],
    ['non-text name', { section: 'A1', name: 5, max_marks: 10 }, 'Session name must be text'],
    ['long name', { section: 'A1', name: 'a'.repeat(101), max_marks: 10 }, 'Session name cannot be longer than 100 characters'],
    ['missing max marks', { section: 'A1' }, 'Please enter max marks'],
    ['text max marks', { section: 'A1', max_marks: 'ten' }, marksMessage],
    ['zero max marks', { section: 'A1', max_marks: 0 }, marksMessage],
    ['negative max marks', { section: 'A1', max_marks: -5 }, marksMessage],
    ['invalid expiry', { section: 'A1', max_marks: 10, expires_at: 'noon' }, expiryMessage],
    ['past expiry', { section: 'A1', max_marks: 10, expires_at: '2000-01-01T00:00:00Z' }, 'Expiry time must be in the future'],
  ])('explains %s', async (_case, body, message) => {
    expectFailure(await t.admin.post('/api/sessions').send(body), 400, message);
  });

  it('lists the allowed sections for an unknown section', async () => {
    const res = await t.admin.post('/api/sessions').send({ section: 'Z9', max_marks: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain(sectionMessage);
  });
});