import { expect, test } from '@playwright/test';
import { publicPage, seedStudent } from './helpers';

const TITLE = 'E2E Exam with Markdown Story';
const ROLL = '3223';

const STORY = [
  '## Laboratory scenario',
  '',
  'A student collects **three samples** during an experiment.',
  '',
  '- Record the observations.',
  '- Compare the results.',
  '',
  '<h3 id="n69-raw-html">Raw HTML heading</h3>',
].join('\n');

// Convert a time offset into a datetime-local input value.
const localInput = (minutes: number) => {
  const date = new Date(
    Date.now() +
      minutes * 60_000 -
      new Date().getTimezoneOffset() * 60_000,
  );

  return date.toISOString().slice(0, 16);
};

test('N69: creates and takes an exam with a Markdown story without rendering raw HTML', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  // Use a dedicated fake student for this test.
  await seedStudent(
    request,
    ROLL,
    'Markdown Story Tester',
    'C1',
  );

  // Create an exam as an instructor.
  await page.goto('/exams');

  await page.getByPlaceholder('Exam title').fill(TITLE);

  await page.getByLabel('Opens at').fill(localInput(-1));
  await page.getByLabel('Closes at').fill(localInput(60));

  // Add a single-answer question.
  const question = page.getByRole('group', {
    name: 'Question 1',
    exact: true,
  });

  await question
    .getByLabel('Question 1 text')
    .fill('How many samples did the student collect?');

  await question
    .getByLabel('Question 1 option 1', { exact: true })
    .fill('Three');

  await question
    .getByLabel('Question 1 option 2', { exact: true })
    .fill('Five');

  await question
    .getByRole('radio', { name: 'Correct option 1' })
    .check();

  await question
    .getByLabel('Question 1 marks')
    .fill('2');

  // Add the Markdown story.
  await page.getByLabel('Story in markdown').fill(STORY);

  await page
    .getByRole('button', { name: 'Create Exam' })
    .click();

  // Verify that the exam was created.
  const item = page
    .getByRole('listitem')
    .filter({ hasText: TITLE });

  await expect(item).toBeVisible();
  await expect(item).toContainText('0 submissions');

  // Read the generated public exam link.
  const link = await item.locator('code').innerText();

  expect(link).toMatch(/^\/exam\/[\w-]+$/);

  // Open the exam in a separate student browser context.
  const student = await publicPage(browser, baseURL);

  try {
    await student.goto(link);

    await expect(
      student.getByRole('heading', { name: TITLE }),
    ).toBeVisible();

    await student
      .getByPlaceholder('Roll number')
      .fill(ROLL);

    await student
      .getByRole('button', { name: 'Start' })
      .click();

    // Verify that the story section is visible.
    const story = student.getByRole('complementary', {
      name: 'Story',
    });

    await expect(story).toBeVisible();

    // Verify Markdown heading rendering.
    await expect(
      story.getByRole('heading', {
        name: 'Laboratory scenario',
        level: 2,
      }),
    ).toBeVisible();

    // Verify Markdown bold formatting.
    await expect(
      story.locator('strong'),
    ).toHaveText('three samples');

    // Verify Markdown list rendering.
    await expect(
      story.getByRole('listitem'),
    ).toHaveCount(2);

    await expect(
      story.getByRole('listitem').filter({
        hasText: 'Record the observations.',
      }),
    ).toBeVisible();

    await expect(
      story.getByRole('listitem').filter({
        hasText: 'Compare the results.',
      }),
    ).toBeVisible();

    // Raw HTML must not become a real HTML element.
    await expect(
      student.locator('#n69-raw-html'),
    ).toHaveCount(0);

    await expect(
      story.getByRole('heading', {
        name: 'Raw HTML heading',
        exact: true,
      }),
    ).toHaveCount(0);

    // Verify that the exam question remains accessible.
    await expect(
      student.getByText(
        'How many samples did the student collect?',
      ),
    ).toBeVisible();

    // Answer the question correctly.
    await student
      .getByRole('radio', {
        name: 'Three',
        exact: true,
      })
      .check();

    // Submit the exam.
    await student
      .getByRole('button', { name: 'Submit Exam' })
      .click();

    await student
      .getByRole('button', { name: 'Yes, submit' })
      .click();

    // Verify successful submission and score.
    await expect(
      student.getByText('Your score: 2 / 2'),
    ).toBeVisible();
  } finally {
    await student.context().close();
  }
});