
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Section } from 'portal-shared';
import { expectFailure, expectSuccess, insertStudent, useTestApp, insertRow } from '../helpers';
import { AttendanceEntity, SessionEntity, StudentEntity } from '../../../backend/src/schemas';

const t = useTestApp();

async function seed() {
  await insertStudent(t.db, '1', 'A1', 'Alice');
  await insertStudent(t.db, '2', 'B1', 'Bob');
}

async function startSession(section: Section = 'A1') {
  await insertRow(t.db, SessionEntity, { section, max_marks: 10, status: 'active' });
}

async function studentAgent(roll_number?: string) {
  const agent = request.agent(t.app);
  const response = await agent.post('/api/test/login-as-student').send(
    roll_number === undefined ? {} : { roll_number },
  );
  expect(response.status).toBe(200);
  return agent;
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString().slice(0, 19).replace('T', ' ');

const attendanceCount = () => t.db.getRepository(AttendanceEntity).count();

describe('GET /api/attendance/status (public)', () => {
  it('reports no active session without logging in', async () => {
    await seed();
    const res = await request(t.app).get('/api/attendance/status');
    expect(expectSuccess(res)).toEqual({ active: false });
  });

  it('reports the active session', async () => {
    await seed();
    await startSession();
    const data = expectSuccess(await request(t.app).get('/api/attendance/status'));
    expect(data).toMatchObject({ active: true, section: 'A1', max_marks: 10, expires_at: null, present_count: 0 });
    expect(typeof data.started_at).toBe('string');
  });

  it('counts present and absent students for the active session', async () => {
    await seed();
    await insertStudent(t.db, '3', 'A1', 'Carol');
    await startSession();
    const student = await studentAgent('1');
    await student.post('/api/attendance/mark');

    const data = expectSuccess(await request(t.app).get('/api/attendance/status'));
    expect(data).toMatchObject({ present_count: 1, total_students: 2 });
  });

  it('reports inactive again once the session is closed', async () => {
    await startSession();
    await t.db.getRepository(SessionEntity).update({ status: 'active' }, { status: 'closed' });
    expect(expectSuccess(await request(t.app).get('/api/attendance/status'))).toEqual({ active: false });
  });

  it('returns 429 after exceeding the public read rate limit', async () => {
    let last;

    for (let i = 0; i < 401; i++) {
      last = await request(t.app).get('/api/attendance/status');
    }

    expectFailure(last!, 429, 'Too many requests, please try again shortly');
  }, 15000);
});

describe('POST /api/attendance/mark', () => {
  it('rejects when no session is active', async () => {
    await seed();
    const student = await studentAgent('1');
    const res = await student.post('/api/attendance/mark');
    expectFailure(res, 409, 'No attendance session is currently active');
  });

  it('rejects once the session has expired', async () => {
    await insertRow(t.db, SessionEntity, { section: 'A1', max_marks: 10, status: 'active', expires_at: '2000-01-01 00:00:00' });
    await insertStudent(t.db, '1', 'A1', 'Alice');
    const student = await studentAgent('1');
    const res = await student.post('/api/attendance/mark');
    expectFailure(res, 409, 'No attendance session is currently active');
  });

  it('marks a matching student present', async () => {
    await seed();
    await startSession();
    const student = await studentAgent('1');
    const res = await student.post('/api/attendance/mark');
    expect(expectSuccess(res)).toEqual({ ok: true, roll_number: '1', marks: 10 });
    expect(await attendanceCount()).toBe(1);
  });

  it('gives reduced marks for late marking', async () => {
    await seed();
    await insertRow(t.db, SessionEntity, { section: 'A1', max_marks: 10, status: 'active', started_at: minutesAgo(45) });
    const student = await studentAgent('1');

    const res = await student.post('/api/attendance/mark');

    expect(expectSuccess(res).marks).toBe(8);
  });

  it('keeps the marks of the first marking on a repeat', async () => {
    await seed();
    const session_id = await insertRow(t.db, SessionEntity, { section: 'A1', max_marks: 10, status: 'active', started_at: '2026-01-01 10:00:00' });
    const student = await studentAgent('1');
    await student.post('/api/attendance/mark');
    await t.db.getRepository(AttendanceEntity).update({ session_id }, { marked_at: '2026-01-01 10:10:00' });

    const res = await student.post('/api/attendance/mark');

    expect(expectSuccess(res).marks).toBe(10);
    expect(await attendanceCount()).toBe(1);
  });

  it('ignores a roll number in the request body', async () => {
    await seed();
    await startSession();
    const student = await studentAgent('1');
    const res = await student.post('/api/attendance/mark').send({ roll_number: '2' });
    expect(expectSuccess(res).roll_number).toBe('1');
    const present = await t.db.getRepository(AttendanceEntity).find();
    const firstStudent = await t.db.getRepository(StudentEntity).findOneByOrFail({ roll_number: '1' });
    expect(present[0].student_id).toBe(firstStudent.id);
  });

  it('is idempotent for repeat submissions', async () => {
    await seed();
    await startSession();
    const student = await studentAgent('1');
    await student.post('/api/attendance/mark');
    const second = await student.post('/api/attendance/mark');
    expectSuccess(second);
    expect(await attendanceCount()).toBe(1);
  });

  it('rejects a roll number from a different section', async () => {
    await seed();
    await startSession();
    const student = await studentAgent('2');
    const res = await student.post('/api/attendance/mark');
    expectFailure(res, 409, 'You are not in the section currently running');
    expect(await attendanceCount()).toBe(0);
  });

  it('rejects anonymous, instructor, and unlinked accounts', async () => {
    await startSession();
    expectFailure(await request(t.app).post('/api/attendance/mark'), 401, 'Not authenticated');
    expectFailure(await t.admin.post('/api/attendance/mark'), 403, 'Students only');

    const unlinked = await studentAgent();
    expectFailure(await unlinked.post('/api/attendance/mark'), 403, 'Link your roll number first');
  });
});
