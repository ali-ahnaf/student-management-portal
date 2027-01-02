import { expect, test } from '@playwright/test';
import { closeActiveSessions, seedStudent, selectOption, startSession, studentPage } from './helpers';

// Section B1 with rolls 2001/2002 is only used here; 2003 is in B2 (wrong section).
test.beforeEach(async ({ request }) => {
  await closeActiveSessions(request);
  await seedStudent(request, '2001', 'Present Pat', 'B1');
  await seedStudent(request, '2002', 'Absent Abe', 'B1');
  await seedStudent(request, '2003', 'Wrong Wes', 'B2');
});

test.afterEach(async ({ request }) => {
  await closeActiveSessions(request);
});

test('with no session a signed-in student sees that nothing is running', async ({ browser, baseURL }) => {
  const student = await studentPage(browser, baseURL, '2001');

  try {
    await student.goto('/attendance');
    await expect(student.getByText('No attendance session is running right now.')).toBeVisible();
  } finally {
    await student.context().close();
  }
});

test('start a session, students mark attendance, then close it', async ({ page, browser, baseURL }) => {
  await page.goto('/sessions');
  await selectOption(page, 'Section', 'B1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText(/Active session: B1 \(10 marks\)/)).toBeVisible();
  // The active-session panel shows counts in SessionStats, not a roll-number list.
  const statValue = (label: string) => page.locator('.stat').filter({
    has: page.locator('.stat-label', { hasText: new RegExp(`^${label}$`) }),
  }).locator('.stat-value');
  await expect(statValue('Present')).toHaveText('0');
  await expect(statValue('Absent')).toHaveText('2');

  const student = await studentPage(browser, baseURL, '2001');

  try {
    await student.goto('/attendance');
    await expect(student.getByText('Section B1 — session is active')).toBeVisible();
    await expect(student.getByText('Present Pat')).toBeVisible();
    await student.getByRole('button', { name: 'Mark present' }).click();
    await expect(student.getByText('Attendance marked for roll 2001')).toBeVisible();
  } finally {
    await student.context().close();
  }

  const wrongSectionStudent = await studentPage(browser, baseURL, '2003');

  try {
    await wrongSectionStudent.goto('/attendance');
    await wrongSectionStudent.getByRole('button', { name: 'Mark present' }).click();
    await expect(wrongSectionStudent.getByText('You are not in the section currently running')).toBeVisible();
  } finally {
    await wrongSectionStudent.context().close();
  }

  // The admin page counts who is present and absent (reload instead of waiting for the 5s poll).
  await page.reload();
  await expect(statValue('Present')).toHaveText('1');
  await expect(statValue('Absent')).toHaveText('1');
  await expect(page.getByText('1/2 present').first()).toBeVisible();

  await page.getByRole('button', { name: 'Close Session' }).click();
  const closeDialog = page.getByRole('dialog', { name: 'Close session' });
  await expect(closeDialog).toBeVisible();
  await closeDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(closeDialog).toBeHidden();
  await expect(page.getByText(/Active session: B1 \(10 marks\)/)).toBeVisible();

  await page.getByRole('button', { name: 'Close Session' }).click();
  await expect(closeDialog).toBeVisible();
  await closeDialog.getByRole('button', { name: 'Close session' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await expect(page.getByText('Active session')).toHaveCount(0);
  await expect(page.locator('.chip', { hasText: 'closed' }).first()).toBeVisible();
});

test('closing a session shows an error when the request fails', async ({ page, request }) => {
  await startSession(request, 'B1');
  await page.route('**/api/sessions/*/close', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Could not close session' }),
    }));

  await page.goto('/sessions');
  await page.getByRole('button', { name: 'Close Session' }).click();

  const closeDialog = page.getByRole('dialog', { name: 'Close session' });
  await expect(closeDialog).toBeVisible();
  await closeDialog.getByRole('button', { name: 'Close session' }).click();

  await expect(closeDialog.getByRole('alert')).toHaveText('Could not close session');
  await expect(closeDialog).toBeVisible();
  await closeDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText(/Active session: B1/)).toBeVisible();
});

test('starting a second session while one is active is rejected', async ({ page, request }) => {
  await startSession(request, 'B1');
  const res = await request.post('/api/sessions', { data: { section: 'B1', max_marks: 5 } });
  expect(res.status()).toBe(409);
  expect((await res.json()).error).toMatch(/already active/);

  await page.goto('/sessions');
  // The start form is hidden while a session is active.
  await expect(page.getByRole('button', { name: 'Close Session' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
});

test('the last roll number is remembered on the device', async ({ request, browser, baseURL }) => {
  await startSession(request, 'B1');
  const student = await studentPage(browser, baseURL, '2001');

  try {
    await student.goto('/attendance');
    await student.getByRole('button', { name: 'Mark present' }).click();
    await expect(student.getByText('Attendance marked for roll 2001')).toBeVisible();
    await student.reload();
    await expect(student.getByText('Last roll number used on this device: 2001')).toBeVisible();
  } finally {
    await student.context().close();
  }
});

test('a failed load shows an error and Retry loads the page', async ({ request, browser, baseURL }) => {
  await startSession(request, 'B1');
  const student = await studentPage(browser, baseURL, '2001');

  try {
    await student.route('**/api/attendance/status', (route) => route.abort());
    await student.goto('/attendance');
    await expect(student.getByRole('alert')).toContainText('Unable to connect to the server');

    await student.unroute('**/api/attendance/status');
    await student.getByRole('button', { name: 'Retry' }).click();
    await expect(student.getByRole('button', { name: 'Mark present' })).toBeVisible();
    await expect(student.getByRole('alert')).toHaveCount(0);
  } finally {
    await student.context().close();
  }
});

test('marking attendance twice is harmless', async ({ request, browser, baseURL }) => {
  await startSession(request, 'B1');
  const student = await studentPage(browser, baseURL, '2001');

  try {
    await student.goto('/attendance');
    await student.getByRole('button', { name: 'Mark present' }).click();
    await expect(student.getByText('Attendance marked for roll 2001')).toBeVisible();
    await student.reload();
    await student.getByRole('button', { name: 'Mark present' }).click();
    await expect(student.getByText('Attendance marked for roll 2001')).toBeVisible();
  } finally {
    await student.context().close();
  }
});
