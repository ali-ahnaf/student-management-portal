import { In, type DataSource } from 'typeorm';
import { SECTIONS, type Question, type Section } from 'portal-shared';
import { AssignmentEntity, AttendanceEntity, ExamEntity, SessionEntity, StudentEntity } from '../schemas';
import { getActiveSemester } from './semester';

const DEMO_STUDENTS: { roll_number: string; name: string; section: Section }[] = [
  { roll_number: '1', name: 'Alice Rahman', section: 'A1' },
  { roll_number: '2', name: 'Fatima Akter', section: 'A1' },
  { roll_number: '3', name: 'Chandni Akter', section: 'A1' },
  { roll_number: '4', name: 'Misty Ismail', section: 'A2' },
  { roll_number: '5', name: 'Ahmudul Hasan', section: 'A2' },
  { roll_number: '6', name: 'Fahima Khatun', section: 'B1' },
  { roll_number: '7', name: 'Fahim Hossain', section: 'B1' },
  { roll_number: '8', name: 'Sanjida Islam', section: 'B2' },
  { roll_number: '9', name: 'Shahidul Islam', section: 'B2' },
  { roll_number: '10', name: 'Rohan Rahim', section: 'C1' },
  { roll_number: '11', name: 'Afia Nur Faiza', section: 'C1' },
  { roll_number: '12', name: 'Sumaiya Akter', section: 'C2' },
  { roll_number: '13', name: 'Drubo Alam', section: 'C2' },
  
];

const DEMO_SESSION = {
  name: 'Demo Lab 1',
  max_marks: 10,
  status: 'closed' as const,
  started_at: '2026-01-05 09:00:00',
  closed_at: '2026-01-05 09:15:00',
};

async function seedSessions(db: DataSource): Promise<void> {
  const sessions = db.getRepository(SessionEntity);
  const students = db.getRepository(StudentEntity);
  const attendance = db.getRepository(AttendanceEntity);

  for (const section of SECTIONS) {
    let session = await sessions.findOneBy({ section, name: DEMO_SESSION.name });

    if (!session) {
      session = await sessions.save({ ...DEMO_SESSION, section });
    }

    const rolls = DEMO_STUDENTS.filter((s) => s.section === section).map((s) => s.roll_number);
    const present = await students.findBy({ section, roll_number: In(rolls) });
    const rows = present.map((student) => ({
      session_id: session.id,
      student_id: student.id,
      marked_at: '2026-01-05 09:05:00',
    }));

        await attendance.createQueryBuilder().insert().values(rows).orIgnore().updateEntity(false).execute();
  }
}

const DEMO_QUESTIONS: Question[] = [
  {
    type: 'single',
    question: 'Which command saves staged changes to the local repository?',
    options: ['git add', 'git commit', 'git push'],
    answer: 1,
    marks: 1,
  },
  { type: 'short', question: 'What does PR stand for?', accepted: ['pull request'], marks: 1 },
];

const DEMO_EXAM = {
  title: 'Demo Quiz 1',
  questions: JSON.stringify(DEMO_QUESTIONS),
  starts_at: '2026-01-06T09:00:00.000Z',
  ends_at: '2026-01-06T10:00:00.000Z',
  story: null,
  share_token: 'demo-quiz-1',
};

const DEMO_ASSIGNMENT = {
  title: 'Demo Assignment 1',
  description: 'Submit a link to your GitHub repository.',
  due_at: '2026-01-20T17:59:00.000Z',
  max_marks: 10,
};

async function seedCoursework(db: DataSource): Promise<void> {
  const semester = await getActiveSemester(db);

  if (!semester) {
    throw new Error('No active semester found. Set an active semester before seeding demo data.');
  }

  await db
    .getRepository(ExamEntity)
    .createQueryBuilder()
    .insert()
    .values({ ...DEMO_EXAM, semester_id: semester.id })
    .orIgnore()
    .updateEntity(false)
    .execute();

  const assignments = db.getRepository(AssignmentEntity);
  const exists = await assignments.existsBy({ semester_id: semester.id, title: DEMO_ASSIGNMENT.title });

  if (!exists) {
    await assignments.insert({ ...DEMO_ASSIGNMENT, semester_id: semester.id });
  }
}

export async function seedDemo(db: DataSource): Promise<void> {
  await db
    .getRepository(StudentEntity)
    .createQueryBuilder()
    .insert()
    .values(DEMO_STUDENTS)
    .orIgnore()
    .updateEntity(false)
    .execute();

  await seedSessions(db);
  await seedCoursework(db);
}
 