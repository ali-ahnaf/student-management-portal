export type Term = 'Fall' | 'Spring';

export interface Semester {
  id: number;
  term: Term;
  year: number;
  is_active: boolean;
  is_archived: boolean;
  created_at: string;
}
