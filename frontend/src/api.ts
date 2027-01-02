
import type {
  ApiResponse,
  Assignment,
  AssignmentInput,
  AssignmentUpdateInput,
  AttendanceStatus,
  BulkCreateStudentsResult,
  CreateExamResult,
  CreateSessionResult,
  DashboardData,
  DashboardRow,
  DeleteAssignmentResult,
  DeleteMaterialResult,
  DeleteStudentResult,
  Exam,
  ExamAnalysis,
  ExamUpdateInput,
  UpdateExamResult,
  ExamListItem,
  ExamMissingRow,
  ExamPublic,
  ExamSubmissionRow,
  Lab,
  LabUpdateInput,
  LabWithMaterials,
  MarkAttendanceResult,
  Material,
  MaterialCreateInput,
  MaterialReorderInput,
  MaterialUpdateInput,
  MeResponse,
  MyAttendanceResponse,
  OkResult,
  Question,
  Section,
  Semester,
  SessionDetail,
  SessionListItem,
  Student,
  StudentInput,
  StudentUpdateInput,
  SubmittedAnswer,
  StartExamResult,
  SubmitExamResult,
  Term,
  AssignmentSubmission,
  StudentAssignment,
  CheckpointListItem,
  CheckpointRow,
  DeleteCheckpointResult,
  DeleteRubricItemResult,
  RubricItemInput,
  RubricItemRow,
} from 'portal-shared';

const BASE = '/api';

interface RequestOptions {
  method?: string;
  body?: unknown;
  redirectOnUnauthorized?: boolean;
}

interface RequestError extends Error {
  status: number;
}

// Every response is wrapped in { success, data, error }. Return data, throw error.
async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let res: Response;

  try {
    res = await fetch(BASE + path, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      method: options.method || 'GET',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error(
      'Unable to connect to the server. Please check your internet connection and try again.',
    );
  }

  if (res.status === 401 && options.redirectOnUnauthorized) {
    window.location.href = '/login';
    throw new Error('Your session has expired. Please log in again.');
  }

  const body: ApiResponse<T> | null = await res.json().catch(() => null);

  if (!body || !body.success) {
    const error = new Error(body?.error || `Request failed (${res.status})`) as RequestError;
    error.status = res.status;
    throw error;
  }

  return body.data;
}

const sectionQuery = (section?: Section) =>
  section ? `?section=${encodeURIComponent(section)}` : '';

export const api = {
  // Authentication
  login: (username: string, password: string) =>
    request<OkResult>('/login', { method: 'POST', body: { username, password } }),

  logout: () =>
    request<OkResult>('/logout', {
      method: 'POST',
      redirectOnUnauthorized: true,
    }),

  me: () => request<MeResponse>('/me'),

  // Semester management
  getSemesters: () => request<Semester[]>('/semesters'),

  createSemester: (term: Term, year: number) =>
    request<Semester>('/semesters', {
      method: 'POST',
      body: { term, year },
      redirectOnUnauthorized: true,
    }),

  activateSemester: (id: number) =>
    request<OkResult>(`/semesters/${id}/activate`, {
      method: 'PATCH',
      redirectOnUnauthorized: true,
    }),

  archiveSemester: (id: number) =>
    request<OkResult>(`/semesters/${id}/archive`, {
      method: 'PATCH',
      redirectOnUnauthorized: true,
    }),

  // Attendance
  attendanceStatus: () => request<AttendanceStatus>('/attendance/status'),

  markAttendance: () =>
    request<MarkAttendanceResult>('/attendance/mark', { method: 'POST' }),

  myAttendance: () => request<MyAttendanceResponse>('/me/attendance'),

  // Exams
  getExamPublic: (token: string) => request<ExamPublic>(`/exams/${token}`),

  startExam: (token: string, roll_number: string) =>
    request<StartExamResult>(`/exams/${token}/start`, {
      method: 'POST',
      body: { roll_number },
    }),

  // answers has null for unanswered questions; the backend validates them.
  submitExam: (token: string, roll_number: string, answers: SubmittedAnswer[]) =>
    request<SubmitExamResult>(`/exams/${token}/submit`, {
      method: 'POST',
      body: { roll_number, answers },
    }),

  // Student management
  getStudents: (section?: Section) =>
    request<Student[]>(`/students${sectionQuery(section)}`, {
      redirectOnUnauthorized: true,
    }),

  addStudent: (student: StudentInput) =>
    request<Student>('/students', {
      method: 'POST',
      body: student,
      redirectOnUnauthorized: true,
    }),

  updateStudent: (id: number, student: StudentUpdateInput) =>
    request<Student>(`/students/${id}`, {
      method: 'PUT',
      body: student,
      redirectOnUnauthorized: true,
    }),

  deleteStudent: (id: number) =>
    request<DeleteStudentResult>(`/students/${id}`, {
      method: 'DELETE',
      redirectOnUnauthorized: true,
    }),

  bulkAddStudents: (students: StudentInput[]) =>
    request<BulkCreateStudentsResult>('/students/bulk', {
      method: 'POST',
      body: { students },
      redirectOnUnauthorized: true,
    }),

  // Assignment management
  getAssignments: (semester_id?: number) =>
    request<Assignment[]>(
      `/assignments${semester_id === undefined ? '' : `?semester_id=${semester_id}`}`,
      { redirectOnUnauthorized: true },
    ),

  createAssignment: (assignment: AssignmentInput) =>
    request<Assignment>('/assignments', {
      method: 'POST',
      body: assignment,
      redirectOnUnauthorized: true,
    }),

  updateAssignment: (id: number, assignment: AssignmentUpdateInput) =>
    request<Assignment>(`/assignments/${id}`, {
      method: 'PUT',
      body: assignment,
      redirectOnUnauthorized: true,
    }),

  deleteAssignment: (id: number) =>
    request<DeleteAssignmentResult>(`/assignments/${id}`, {
      method: 'DELETE',
      redirectOnUnauthorized: true,
    }),

  // Session management
  startSession: (section: Section, max_marks: number, expires_at?: string, name?: string) =>
    request<CreateSessionResult>('/sessions', {
      method: 'POST',
      body: { section, name, max_marks, expires_at },
      redirectOnUnauthorized: true,
    }),

  closeSession: (id: number) =>
    request<OkResult>(`/sessions/${id}/close`, {
      method: 'PATCH',
      redirectOnUnauthorized: true,
    }),

  getSessions: () =>
    request<SessionListItem[]>('/sessions', {
      redirectOnUnauthorized: true,
    }),

  getSession: (id: number) =>
    request<SessionDetail>(`/sessions/${id}`, {
      redirectOnUnauthorized: true,
    }),

  // Exam management
  createExam: (
    title: string,
    questions: Question[],
    starts_at: string,
    ends_at: string,
    story: string | null,
  ) =>
    request<CreateExamResult>('/exams', {
      method: 'POST',
      body: { title, questions, starts_at, ends_at, story },
      redirectOnUnauthorized: true,
    }),

  getExam: (id: number) =>
    request<Exam>(`/exams/${id}/detail`, {
      redirectOnUnauthorized: true,
    }),

  updateExam: (id: number, body: ExamUpdateInput) =>
    request<UpdateExamResult>(`/exams/${id}`, {
      method: 'PUT',
      body,
      redirectOnUnauthorized: true,
    }),

  getExams: () =>
    request<ExamListItem[]>('/exams', {
      redirectOnUnauthorized: true,
    }),

  getExamSubmissions: (id: number) =>
    request<ExamSubmissionRow[]>(`/exams/${id}/submissions`, {
      redirectOnUnauthorized: true,
    }),

  getExamMissing: (id: number, section: Section) =>
    request<ExamMissingRow[]>(`/exams/${id}/missing?section=${section}`, {
      redirectOnUnauthorized: true,
    }),

  getExamAnalysis: (id: number) =>
    request<ExamAnalysis>(`/exams/${id}/analysis`, {
      redirectOnUnauthorized: true,
    }),

  // Dashboard
  getDashboard: (section?: Section) =>
    request<DashboardData>(`/dashboard${sectionQuery(section)}`, {
      redirectOnUnauthorized: true,
    }),

  // Lab management
  getLabs: (semester_id?: number) =>
    request<LabWithMaterials[]>(
      `/labs${semester_id === undefined ? '' : `?semester_id=${semester_id}`}`,
      { redirectOnUnauthorized: true },
    ),

  updateLab: (id: number, body: LabUpdateInput) =>
    request<Lab>(`/labs/${id}`, {
      method: 'PUT',
      body,
      redirectOnUnauthorized: true,
    }),

  // Material management
  getMaterials: () =>
    request<Material[]>('/materials', {
      redirectOnUnauthorized: true,
    }),

  createMaterial: (body: MaterialCreateInput) =>
    request<Material>('/materials', {
      method: 'POST',
      body,
      redirectOnUnauthorized: true,
    }),

  updateMaterial: (id: number, body: MaterialUpdateInput) =>
    request<Material>(`/materials/${id}`, {
      method: 'PUT',
      body,
      redirectOnUnauthorized: true,
    }),

  deleteMaterial: (id: number) =>
    request<DeleteMaterialResult>(`/materials/${id}`, {
      method: 'DELETE',
      redirectOnUnauthorized: true,
    }),

  reorderMaterials: (body: MaterialReorderInput) =>
    request<Material[]>('/materials/order', {
      method: 'PUT',
      body,
      redirectOnUnauthorized: true,
    }),

  // Student assignments
  getStudentAssignments: () => request<StudentAssignment[]>('/me/assignments'),

  getStudentAssignment: (id: number) =>
    request<StudentAssignment>(`/me/assignments/${id}`),

  submitAssignmentLink: (id: number, url: string) =>
    request<AssignmentSubmission>(`/assignments/${id}/submission`, {
      method: 'POST',
      body: { url },
    }),

  // Checkpoint management
  getCheckpoints: (semester_id?: number) =>
    request<CheckpointListItem[]>(
      `/checkpoints${semester_id === undefined ? '' : `?semester_id=${semester_id}`}`,
      { redirectOnUnauthorized: true },
    ),

  createCheckpoint: (name: string, semester_id?: number) =>
    request<CheckpointRow>('/checkpoints', {
      method: 'POST',
      body: { name, ...(semester_id === undefined ? {} : { semester_id }) },
      redirectOnUnauthorized: true,
    }),

  updateCheckpoint: (id: number, name: string) =>
    request<CheckpointRow>(`/checkpoints/${id}`, {
      method: 'PUT',
      body: { name },
      redirectOnUnauthorized: true,
    }),

  deleteCheckpoint: (id: number, confirm = false) =>
    request<DeleteCheckpointResult>(
      `/checkpoints/${id}${confirm ? '?confirm=true' : ''}`,
      {
        method: 'DELETE',
        redirectOnUnauthorized: true,
      },
    ),

  // Rubric item management
  createRubricItem: (checkpointId: number, item: RubricItemInput) =>
    request<RubricItemRow>(`/checkpoints/${checkpointId}/items`, {
      method: 'POST',
      body: item,
      redirectOnUnauthorized: true,
    }),

  updateRubricItem: (id: number, item: RubricItemInput) =>
    request<RubricItemRow>(`/rubric-items/${id}`, {
      method: 'PUT',
      body: item,
      redirectOnUnauthorized: true,
    }),

  deleteRubricItem: (id: number, confirm = false) =>
    request<DeleteRubricItemResult>(
      `/rubric-items/${id}${confirm ? '?confirm=true' : ''}`,
      {
        method: 'DELETE',
        redirectOnUnauthorized: true,
      },
    ),
};
