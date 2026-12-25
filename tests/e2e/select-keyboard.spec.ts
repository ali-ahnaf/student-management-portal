import { expect, test } from '@playwright/test';

test('keyboard works in a Select, and Escape closes the list before the dialog', async ({ page }) => {
  await page.goto('/students');
  await page.getByRole('button', { name: 'Add student' }).first().click();
  const dialog = page.getByRole('dialog');
  const select = dialog.getByRole('combobox', { name: 'Student section' });
  const active = dialog.locator('li.active');

  await select.focus();
  await page.keyboard.press('End');
  await expect(active).toHaveText('C2');
  await page.keyboard.press('Home');
  await expect(active).toHaveText('A1');
  await page.keyboard.type('b');
  await expect(active).toHaveText('B1');
  await expect(select).toHaveAttribute('aria-activedescendant', (await active.getAttribute('id'))!);
  await page.screenshot({ path: 'tests/e2e/screenshots/select-keyboard.png' });

  await page.keyboard.press('Enter');
  await expect(select).toHaveText('B1');
  await expect(dialog.getByRole('listbox')).toBeHidden();

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('listbox')).toBeHidden();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
