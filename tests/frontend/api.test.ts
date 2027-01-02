
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../frontend/src/api';

const { mockFetch, redirectMock } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  redirectMock: vi.fn(),
}));

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
  mockFetch.mockReset();
  redirectMock.mockReset();

  vi.stubGlobal('window', {
    location: {
      set href(value: string) {
        redirectMock(value);
      },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function mockSuccess(data: unknown) {
  mockFetch.mockResolvedValue({
    status: 200,
    json: async () => ({
      success: true,
      data,
      error: null,
    }),
  });
}

function mockFailure(status: number, error: string) {
  mockFetch.mockResolvedValue({
    status,
    json: async () => ({
      success: false,
      data: null,
      error,
    }),
  });
}

describe('API request helper', () => {
  it('returns data from a successful response', async () => {
    const data = { id: 1, name: 'Test' };
    mockSuccess(data);

    await expect(api.me()).resolves.toEqual(data);
  });

  it('uses credentials include and JSON headers', async () => {
    mockSuccess({});

    await api.me();

    expect(mockFetch).toHaveBeenCalledWith('/api/me', {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      method: 'GET',
      body: undefined,
    });
  });

  it('throws an error when the API returns an unsuccessful response', async () => {
    mockFailure(401, 'Unauthorized');

    await expect(api.me()).rejects.toThrow('Unauthorized');
  });

  it('includes the HTTP status in the thrown error', async () => {
    mockFailure(500, 'Server error');

    try {
      await api.me();
      throw new Error('Expected API call to fail');
    } catch (error) {
      expect(error).toMatchObject({
        message: 'Server error',
        status: 500,
      });
    }
  });

  it('handles invalid JSON responses', async () => {
    mockFetch.mockResolvedValue({
      status: 500,
      json: async () => {
        throw new Error('Invalid JSON');
      },
    });

    await expect(api.me()).rejects.toThrow('Request failed (500)');
  });

  it('handles a non-JSON response with status 502', async () => {
    mockFetch.mockResolvedValue({
      status: 502,
      json: async () => {
        throw new Error('Invalid JSON');
      },
    });

    await expect(api.me()).rejects.toThrow('Request failed (502)');
  });

  it('uses the HTTP status when the server provides no error message', async () => {
    mockFetch.mockResolvedValue({
      status: 404,
      json: async () => ({
        success: false,
        data: null,
      }),
    });

    await expect(api.me()).rejects.toThrow('Request failed (404)');
  });
});

const apiCases = [
  { name: 'login', call: () => api.login('student', 'password'), url: '/api/login', method: 'POST', body: { username: 'student', password: 'password' } },
  { name: 'logout', call: () => api.logout(), url: '/api/logout', method: 'POST' },
  { name: 'me', call: () => api.me(), url: '/api/me', method: 'GET' },
  { name: 'getSemesters', call: () => api.getSemesters(), url: '/api/semesters', method: 'GET' },
  { name: 'createSemester', call: () => api.createSemester('Fall' as never, 2026), url: '/api/semesters', method: 'POST', body: { term: 'Fall', year: 2026 } },
  { name: 'activateSemester', call: () => api.activateSemester(1), url: '/api/semesters/1/activate', method: 'PATCH' },
  { name: 'archiveSemester', call: () => api.archiveSemester(1), url: '/api/semesters/1/archive', method: 'PATCH' },
  { name: 'attendanceStatus', call: () => api.attendanceStatus(), url: '/api/attendance/status', method: 'GET' },
  { name: 'markAttendance', call: () => api.markAttendance(), url: '/api/attendance/mark', method: 'POST' },
  { name: 'myAttendance', call: () => api.myAttendance(), url: '/api/me/attendance', method: 'GET' },
  { name: 'getExamPublic', call: () => api.getExamPublic('token123'), url: '/api/exams/token123', method: 'GET' },
  { name: 'startExam', call: () => api.startExam('token123', '12345'), url: '/api/exams/token123/start', method: 'POST', body: { roll_number: '12345' } },
  { name: 'submitExam', call: () => api.submitExam('token123', '12345', []), url: '/api/exams/token123/submit', method: 'POST', body: { roll_number: '12345', answers: [] } },
  { name: 'getStudents', call: () => api.getStudents(), url: '/api/students', method: 'GET' },
  { name: 'addStudent', call: () => api.addStudent({} as never), url: '/api/students', method: 'POST', body: {} },
  { name: 'updateStudent', call: () => api.updateStudent(1, {} as never), url: '/api/students/1', method: 'PUT', body: {} },
  { name: 'deleteStudent', call: () => api.deleteStudent(1), url: '/api/students/1', method: 'DELETE' },
  { name: 'bulkAddStudents', call: () => api.bulkAddStudents([]), url: '/api/students/bulk', method: 'POST', body: { students: [] } },
  { name: 'getAssignments', call: () => api.getAssignments(), url: '/api/assignments', method: 'GET' },
  { name: 'createAssignment', call: () => api.createAssignment({} as never), url: '/api/assignments', method: 'POST', body: {} },
  { name: 'updateAssignment', call: () => api.updateAssignment(1, {} as never), url: '/api/assignments/1', method: 'PUT', body: {} },
  { name: 'deleteAssignment', call: () => api.deleteAssignment(1), url: '/api/assignments/1', method: 'DELETE' },
  { name: 'startSession', call: () => api.startSession('A1' as never, 10), url: '/api/sessions', method: 'POST', body: { section: 'A1', max_marks: 10 } },
  { name: 'closeSession', call: () => api.closeSession(1), url: '/api/sessions/1/close', method: 'PATCH' },
  { name: 'getSessions', call: () => api.getSessions(), url: '/api/sessions', method: 'GET' },
  { name: 'getSession', call: () => api.getSession(1), url: '/api/sessions/1', method: 'GET' },
  { name: 'createExam', call: () => api.createExam('Test', [], '2026-12-26', '2026-12-27', null), url: '/api/exams', method: 'POST', body: { title: 'Test', questions: [], starts_at: '2026-12-26', ends_at: '2026-12-27', story: null } },
  { name: 'getExam', call: () => api.getExam(1), url: '/api/exams/1/detail', method: 'GET' },
  { name: 'updateExam', call: () => api.updateExam(1, {} as never), url: '/api/exams/1', method: 'PUT', body: {} },
  { name: 'getExams', call: () => api.getExams(), url: '/api/exams', method: 'GET' },
  { name: 'getExamSubmissions', call: () => api.getExamSubmissions(1), url: '/api/exams/1/submissions', method: 'GET' },
  { name: 'getExamMissing', call: () => api.getExamMissing(1, 'A1'), url: '/api/exams/1/missing?section=A1', method: 'GET' },
  { name: 'getExamAnalysis', call: () => api.getExamAnalysis(1), url: '/api/exams/1/analysis', method: 'GET' },
  { name: 'getDashboard', call: () => api.getDashboard(), url: '/api/dashboard', method: 'GET' },
  { name: 'getLabs', call: () => api.getLabs(), url: '/api/labs', method: 'GET' },
  { name: 'updateLab', call: () => api.updateLab(1, {} as never), url: '/api/labs/1', method: 'PUT', body: {} },
  { name: 'getMaterials', call: () => api.getMaterials(), url: '/api/materials', method: 'GET' },
  { name: 'createMaterial', call: () => api.createMaterial({} as never), url: '/api/materials', method: 'POST', body: {} },
  { name: 'updateMaterial', call: () => api.updateMaterial(1, {} as never), url: '/api/materials/1', method: 'PUT', body: {} },
  { name: 'deleteMaterial', call: () => api.deleteMaterial(1), url: '/api/materials/1', method: 'DELETE' },
  { name: 'reorderMaterials', call: () => api.reorderMaterials({} as never), url: '/api/materials/order', method: 'PUT', body: {} },
  { name: 'getStudentAssignments', call: () => api.getStudentAssignments(), url: '/api/me/assignments', method: 'GET' },
  { name: 'getStudentAssignment', call: () => api.getStudentAssignment(1), url: '/api/me/assignments/1', method: 'GET' },
  { name: 'submitAssignmentLink', call: () => api.submitAssignmentLink(1, 'https://example.com'), url: '/api/assignments/1/submission', method: 'POST', body: { url: 'https://example.com' } },
  { name: 'getCheckpoints', call: () => api.getCheckpoints(), url: '/api/checkpoints', method: 'GET' },
  { name: 'createCheckpoint', call: () => api.createCheckpoint('Checkpoint 1'), url: '/api/checkpoints', method: 'POST', body: { name: 'Checkpoint 1' } },
  { name: 'updateCheckpoint', call: () => api.updateCheckpoint(1, 'Checkpoint 1'), url: '/api/checkpoints/1', method: 'PUT', body: { name: 'Checkpoint 1' } },
  { name: 'deleteCheckpoint', call: () => api.deleteCheckpoint(1), url: '/api/checkpoints/1', method: 'DELETE' },
  { name: 'createRubricItem', call: () => api.createRubricItem(1, {} as never), url: '/api/checkpoints/1/items', method: 'POST', body: {} },
  { name: 'updateRubricItem', call: () => api.updateRubricItem(1, {} as never), url: '/api/rubric-items/1', method: 'PUT', body: {} },
  { name: 'deleteRubricItem', call: () => api.deleteRubricItem(1), url: '/api/rubric-items/1', method: 'DELETE' },
] as const;

describe('API methods', () => {
  it.each(apiCases)(
    '$name sends the correct request',
    async ({ call, url, method, body }) => {
      mockSuccess({});

      await call();

      const [, options] = mockFetch.mock.calls[0];

      expect(mockFetch.mock.calls[0][0]).toBe(url);
      expect(options.method).toBe(method);

      if (body !== undefined) {
        expect(JSON.parse(options.body)).toEqual(body);
      } else {
        expect(options.body).toBeUndefined();
      }
    },
  );

  it('has a test case for every API method', () => {
    expect(apiCases.map(({ name }) => name).sort()).toEqual(
      Object.keys(api).sort(),
    );
  });
});

describe('API optional parameters', () => {
  it('adds section to the students URL', async () => {
    mockSuccess({});
    await api.getStudents('A1' as never);
    expect(mockFetch.mock.calls[0][0]).toBe('/api/students?section=A1');
  });

  it('adds section to the dashboard URL', async () => {
    mockSuccess({});
    await api.getDashboard('A1' as never);
    expect(mockFetch.mock.calls[0][0]).toBe('/api/dashboard?section=A1');
  });

  it('adds semester_id to the assignments URL', async () => {
    mockSuccess({});
    await api.getAssignments(2026);
    expect(mockFetch.mock.calls[0][0]).toBe('/api/assignments?semester_id=2026');
  });

  it('adds semester_id to the labs URL', async () => {
    mockSuccess({});
    await api.getLabs(2026);
    expect(mockFetch.mock.calls[0][0]).toBe('/api/labs?semester_id=2026');
  });

  it('adds semester_id to the checkpoints URL', async () => {
    mockSuccess({});
    await api.getCheckpoints(2026);
    expect(mockFetch.mock.calls[0][0]).toBe('/api/checkpoints?semester_id=2026');
  });

  it('includes semester_id when creating a checkpoint', async () => {
    mockSuccess({});
    await api.createCheckpoint('Checkpoint 1', 2026);

    expect(mockFetch.mock.calls[0][0]).toBe('/api/checkpoints');
    expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({
      name: 'Checkpoint 1',
      semester_id: 2026,
    });
  });

  it('adds confirm=true when deleting a checkpoint with confirmation', async () => {
    mockSuccess({});
    await api.deleteCheckpoint(1, true);
    expect(mockFetch.mock.calls[0][0]).toBe('/api/checkpoints/1?confirm=true');
  });
});

describe('Frontend API error handling', () => {
  it('redirects instructor requests to login when the session expires', async () => {
    mockFailure(401, 'Not authenticated');

    await expect(api.getStudents()).rejects.toThrow(
      'Your session has expired',
    );

    expect(redirectMock).toHaveBeenCalledWith('/login');
  });

  it('does not redirect when login fails', async () => {
    mockFailure(401, 'Invalid credentials');

    await expect(
      api.login('wrong-user', 'wrong-password'),
    ).rejects.toThrow('Invalid credentials');

    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('does not redirect when the authentication check returns 401', async () => {
    mockFailure(401, 'Not authenticated');

    await expect(api.me()).rejects.toThrow('Not authenticated');

    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('does not redirect when a public exam request returns 401', async () => {
    mockFailure(401, 'Exam unavailable');

    await expect(
      api.getExamPublic('test-token'),
    ).rejects.toThrow('Exam unavailable');

    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('shows a readable message when the network request fails', async () => {
    mockFetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(api.getStudents()).rejects.toThrow(
      'Unable to connect to the server. Please check your internet connection and try again.',
    );

    expect(redirectMock).not.toHaveBeenCalled();
  });
});
