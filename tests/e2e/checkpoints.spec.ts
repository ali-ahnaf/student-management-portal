import { mkdir } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { expect, test } from '@playwright/test';
import { DB_FILE } from './env';
import { seedStudent } from './helpers';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function insertMark(rollNumber: string, checkpointName: string, itemName: string, marks: number) {
  const db = new Database(DB_FILE);
  try {
    const student = db
      .prepare('SELECT id FROM students WHERE roll_number = ?')
      .get(rollNumber) as { id: number } | undefined;
    if (!student) throw new Error(`Student not found: ${rollNumber}`);

    const item = db
      .prepare(
        `SELECT ri.id
         FROM rubric_items ri
         JOIN checkpoints c ON c.id = ri.checkpoint_id
         WHERE c.name = ? AND ri.name = ?`,
      )
      .get(checkpointName, itemName) as { id: number } | undefined;
    if (!item) throw new Error(`Rubric item not found: ${checkpointName} / ${itemName}`);

    db.prepare(
      'INSERT INTO checkpoint_marks (rubric_item_id, student_id, marks) VALUES (?, ?, ?)',
    ).run(item.id, student.id, marks);
  } finally {
    db.close();
  }
}

test('CP-03: rubric editor manages items, updates totals live, and guards existing marks', async ({ page, request }) => {
  const screenshotDir = path.join(__dirname, 'screenshots');
  await mkdir(screenshotDir, { recursive: true });

  const checkpointName = 'E2E Rubric Checkpoint';
  await seedStudent(request, '9999-0-00-001', 'Fake Student One', 'A1');
  await seedStudent(request, '9999-0-00-002', 'Fake Student Two', 'A1');

  await page.goto('/checkpoints');
  await page.getByRole('button', { name: 'Add checkpoint' }).click();
  const createDialog = page.getByRole('dialog', { name: 'Add checkpoint' });
  await createDialog.getByPlaceholder('Checkpoint name').fill(checkpointName);
  await createDialog.getByRole('button', { name: 'Create' }).click();

  const row = page.locator('tbody tr').filter({ hasText: checkpointName }).first();
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Edit rubric' }).click();

  const editor = page.getByRole('region', { name: `Rubric for ${checkpointName}` });
  await expect(editor.getByText('Total: 0 marks')).toBeVisible();

  await editor.getByLabel('New item name').fill('Integration');
  await editor.getByLabel('New item max marks').fill('3');
  await editor.getByRole('button', { name: 'Add item' }).click();
  await expect(editor.getByText('Integration')).toBeVisible();
  await expect(editor.getByText('Total: 3 marks')).toBeVisible();

  await editor.getByLabel('New item name').fill('Documentation');
  await editor.getByLabel('New item max marks').fill('1.5');
  await editor.getByRole('button', { name: 'Add item' }).click();
  await expect(editor.getByText('Documentation')).toBeVisible();
  await expect(editor.getByText('Total: 4.5 marks')).toBeVisible();

  // Persist across reload
  await page.reload();
  await page.locator('tbody tr').filter({ hasText: checkpointName }).first().getByRole('button', { name: 'Edit rubric' }).click();
  await expect(editor.getByText('Total: 4.5 marks')).toBeVisible();

  // Seed marks directly since marks entry UI belongs to CP-05
  insertMark('9999-0-00-001', checkpointName, 'Integration', 3);
  insertMark('9999-0-00-002', checkpointName, 'Integration', 2.5);

  // Lowering max below existing marks is rejected inline with the affected student list
  const integrationItem = editor.locator('li').filter({ hasText: 'Integration' });
  await integrationItem.getByRole('button', { name: 'Edit' }).click();
  await editor.getByLabel('Max marks', { exact: true }).fill('2');
  await editor.getByRole('button', { name: 'Save' }).click();

  const alert = editor.getByRole('alert');
  await expect(alert).toContainText('Marks above the new maximum: 9999-0-00-001 (3), 9999-0-00-002 (2.5)');
  await page.screenshot({
    path: path.join(screenshotDir, 'cp-03-lower-max-warning.png'),
    fullPage: true,
  });

  // Renaming and raising max succeeds without warning
  await editor.getByLabel('Item name', { exact: true }).fill('System Integration');
  await editor.getByLabel('Max marks', { exact: true }).fill('4');
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(editor.getByText('System Integration')).toBeVisible();
  await expect(editor.getByText('Total: 5.5 marks')).toBeVisible();

  // Deleting an item with marks requires confirmation
  const renamedItem = editor.locator('li').filter({ hasText: 'System Integration' });
  await renamedItem.getByRole('button', { name: 'Delete' }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete rubric item' });
  await deleteDialog.getByRole('button', { name: 'Delete' }).click();
  await expect(deleteDialog.getByRole('alert')).toContainText('2 marks');
  await expect(deleteDialog.getByRole('button', { name: 'Delete anyway' })).toBeVisible();
  await page.screenshot({
    path: path.join(screenshotDir, 'cp-03-delete-item-warning.png'),
    fullPage: true,
  });

  await deleteDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(editor.getByText('System Integration')).toBeVisible();

  await renamedItem.getByRole('button', { name: 'Delete' }).click();
  await deleteDialog.getByRole('button', { name: 'Delete' }).click();
  await deleteDialog.getByRole('button', { name: 'Delete anyway' }).click();
  await expect(editor.getByText('System Integration')).not.toBeVisible();
  await expect(editor.getByText('Total: 1.5 marks')).toBeVisible();
});
