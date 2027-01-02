import { Router } from 'express';
import { createReply, SECTIONS, type Section, type Student } from 'portal-shared';
import { requireAdmin } from '../../middleware/auth';
import { StudentEntity } from '../../schemas';

const router = Router();

router.get('/students', requireAdmin, async (req, res) => {
  const { db } = req.app.locals;
  const { section } = req.query;

  if (section !== undefined && !SECTIONS.includes(section as Section)) {
    return createReply(res, 400, { error: 'Invalid section' });
  }

  const students = db.getRepository(StudentEntity);
  const rows: Student[] = typeof section === 'string' && section
    ? await students.find({ where: { section: section as Section }, order: { roll_number: 'ASC' } })
    : await students.find({ order: { section: 'ASC', roll_number: 'ASC' } });

  rows.sort((a, b) =>
    a.section.localeCompare(b.section) ||
    a.roll_number.localeCompare(b.roll_number, undefined, { numeric: true })
  );

  return createReply(res, 200, { data: rows });
});

export default router;
