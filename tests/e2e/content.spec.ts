import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import Database from 'better-sqlite3';
import { expect, test } from '@playwright/test';
import { DB_FILE } from './env';
import { publicPage, studentPage } from './helpers';

function seedE2eLab(number: number, title: string): void {
  const db = new Database(DB_FILE);
  try {
    const semester = db.prepare('SELECT id FROM semesters WHERE is_active = 1 LIMIT 1').get() as { id: number } | undefined;
    if (!semester) throw new Error('No active semester in e2e database');

    db.prepare(`
      INSERT OR IGNORE INTO labs (semester_id, phase, number, title, topics, week)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      semester.id,
      'Phase 1: Development Foundations',
      number,
      title,
      '- Git workflow\n- Pull requests',
      null,
    );
  } finally {
    db.close();
  }
}

test.describe.serial('course content management', () => {
  test('redirects non-admin visitors away from /content', async ({ browser, baseURL }) => {
    const anon = await publicPage(browser, baseURL);
    await anon.goto('/content');
    await expect(anon).toHaveURL(/\/login$/);
    await anon.context().close();

    const student = await studentPage(browser, baseURL);
    await student.goto('/content');
    await expect(student).toHaveURL(/\/login$/);
    await student.context().close();
  });

  test('shows empty labs state and manages general library materials', async ({ page }) => {
    await page.goto('/content');
    await expect(page.getByRole('heading', { name: 'Course content' })).toBeVisible();
    await expect(page.getByText('No labs yet. Run the seed script from CONT-02')).toBeVisible();

    const library = page.getByRole('region', { name: 'General resource library' });
    await library.getByLabel('Category').fill('Docker');
    await library.getByLabel('Material title').fill('Docker Compose Guide');
    await library.getByLabel('HTTPS URL').fill('http://insecure.example.com');
    await library.getByRole('button', { name: 'Add material' }).click();
    await expect(library.getByRole('alert')).toContainText('https://');

    await library.getByLabel('HTTPS URL').fill('https://docs.docker.com/compose/');
    await library.getByRole('button', { name: 'Add material' }).click();
    await expect(library.getByRole('link', { name: 'Docker Compose Guide' })).toBeVisible();
  });

  test('edits a lab, adds and reorders lab materials, persists across reload, and deletes via dialog', async ({ page }) => {
    seedE2eLab(1, 'Modern Developer Workflow');

    await page.goto('/content');
    const lab1 = page.getByRole('region', { name: 'Lab 1' });
    await expect(lab1).toBeVisible();

    await lab1.getByLabel('Title', { exact: true }).fill('Modern Developer Workflow (Updated)');
    await lab1.getByLabel('Week').fill('2');
    await lab1.getByLabel('Topics (markdown)').fill('- Git branching\n- Code reviews');
    await lab1.getByRole('button', { name: 'Save lab' }).click();
    await expect(lab1.getByRole('status')).toHaveText('Saved.');

    await lab1.getByLabel('Category').fill('Slides');
    await lab1.getByLabel('Material title').fill('Lab 1 Deck');
    await lab1.getByLabel('HTTPS URL').fill('https://example.com/lab1-deck');
    await lab1.getByRole('button', { name: 'Add material' }).click();
    await expect(lab1.getByRole('link', { name: 'Lab 1 Deck' })).toBeVisible();

    await lab1.getByLabel('Category').fill('Video');
    await lab1.getByLabel('Material title').fill('Lab 1 Recording');
    await lab1.getByLabel('HTTPS URL').fill('https://example.com/lab1-video');
    await lab1.getByRole('button', { name: 'Add material' }).click();
    await expect(lab1.getByRole('link', { name: 'Lab 1 Recording' })).toBeVisible();

    // Move second material up
    const secondItem = lab1.getByRole('listitem').nth(1);
    await secondItem.getByRole('button', { name: 'Move up' }).click();
    await expect(lab1.getByRole('listitem').nth(0)).toContainText('Lab 1 Recording');

    // Reload and confirm changes persisted
    await page.reload();
    const reloadedLab1 = page.getByRole('region', { name: 'Lab 1' });
    await expect(reloadedLab1.getByLabel('Title', { exact: true })).toHaveValue('Modern Developer Workflow (Updated)');
    await expect(reloadedLab1.getByLabel('Week')).toHaveValue('2');
    await expect(reloadedLab1.getByRole('listitem').nth(0)).toContainText('Lab 1 Recording');

    // Capture screenshot for PR evidence
    const screenshotDir = path.join(__dirname, 'screenshots');
    await mkdir(screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(screenshotDir, 'course-content.png'), fullPage: true });

    // Remove via confirmation dialog
    await reloadedLab1.getByRole('listitem').nth(1).getByRole('button', { name: 'Remove' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Remove Lab 1 Deck?');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await expect(reloadedLab1.getByRole('link', { name: 'Lab 1 Deck' })).toHaveCount(0);
  });
});
