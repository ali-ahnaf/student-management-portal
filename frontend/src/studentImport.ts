import { SECTIONS, type Section } from 'portal-shared';

export interface ParsedStudentRow {
  line: number;
  roll_number: string;
  section: string;
  email: string;
  name: string;
  valid: boolean;
  error: string | null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;

export function parseBulkStudents(text: string): ParsedStudentRow[] {
  const rows: ParsedStudentRow[] = [];

  text.split(/\r?\n/).forEach((raw, index) => {
    if (!raw.trim()) return;

    const line = index + 1;
    const parts = raw.split(',').map((part) => part.trim());
    const [roll_number = '', sectionValue = '', email = '', ...nameParts] = parts;
    const section = sectionValue.toUpperCase();
    const name = nameParts.join(', ');
    const errors: string[] = [];

    if (parts.length < 4) {
      errors.push('expected roll, section, email, name');
    } else {
      if (!roll_number) errors.push('missing roll number');
      if (!name) errors.push('missing name');
    }

    if (!SECTIONS.includes(section as Section)) {
      errors.push(section ? `unknown section ${section}` : 'missing section');
    }

    if (email && !EMAIL_PATTERN.test(email)) errors.push('invalid email');
    if (roll_number.length > 30) errors.push('roll number must be at most 30 characters');
    if (name.length > 100) errors.push('name must be at most 100 characters');

    rows.push({
      line,
      roll_number,
      section,
      email,
      name,
      valid: errors.length === 0,
      error: errors.length > 0 ? errors.join('; ') : null,
    });
  });

  return rows;
}
