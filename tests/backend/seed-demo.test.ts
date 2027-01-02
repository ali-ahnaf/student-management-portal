import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DataSource } from 'typeorm';
import { SECTIONS } from 'portal-shared';
import { createDb } from '../../backend/src/db';
import {
  AssignmentEntity,
  AttendanceEntity,
  ExamEntity,
  SessionEntity,
  StudentEntity,
} from '../../backend/src/schemas';
import { seedDemo } from '../../backend/src/util/seed-demo';

let db: DataSource;

beforeEach(async () => {
  db = await createDb(':memory:');
});

afterEach(async () => {
  await db.destroy();
});

async function countRows() {
  return {
    students: await db.getRepository(StudentEntity).count(),
    sessions: await db.getRepository(SessionEntity).count(),
    attendance: await db.getRepository(AttendanceEntity).count(),
    exams: await db.getRepository(ExamEntity).count(),
    assignments: await db.getRepository(AssignmentEntity).count(),
  };
}

describe('seedDemo', () => {
  it('adds students and a closed session with attendance to every section', async () => {
    await seedDemo(db);

    for (const section of SECTIONS) {
      const students = await db.getRepository(StudentEntity).countBy({ section });
      const session = await db.getRepository(SessionEntity).findOneByOrFail({ section });
      const attendance = await db.getRepository(AttendanceEntity).countBy({ session_id: session.id });

      expect(students).toBeGreaterThan(0);
      expect(session.status).toBe('closed');
      expect(session.closed_at).not.toBeNull();
      expect(attendance).toBe(students);
    }
  });

  it('creates no duplicates when run twice', async () => {
    const expected = { students: 13, sessions: 6, attendance: 13, exams: 1, assignments: 1 };

    await seedDemo(db);
    expect(await countRows()).toEqual(expected);

    await seedDemo(db);
    expect(await countRows()).toEqual(expected);
  });
});
