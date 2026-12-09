import { test, expect } from '@playwright/test';

test('/ is the intro page, not a redirect', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('intro')).toBeVisible();
});

test('sub-nav tabs are Leaderboard, Arena, Record, in that order', async ({ page }) => {
  await page.goto('/leaderboard');
  await expect(page.locator('nav a')).toHaveText(['Leaderboard', 'Arena', 'Record']);
});

test('the leaderboard and arena render', async ({ page }) => {
  for (const [path, heading] of [
    ['/leaderboard', 'Leaderboard'],
    ['/leaderboard?exp=1', 'Leaderboard'],
    ['/leaderboard?exp=2', 'Leaderboard'],
    ['/arena', 'Arena'],
  ]) {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText(heading);
    await expect(page).toHaveTitle('Prosody Bench');
  }
});

test('the old experiment addresses lead to the matching leaderboard view', async ({ page }) => {
  await page.goto('/experiment-1');
  await expect(page).toHaveURL(/\/leaderboard\?exp=1$/);
  await expect(page.locator('h2').first()).toHaveText('Experiment 1: Focus');
  await page.goto('/experiment-2');
  await expect(page).toHaveURL(/\/leaderboard\?exp=2$/);
  await expect(page.locator('h2').first()).toHaveText('Experiment 2: Ambiguity');
});

test('Experiment 1: example clips as a model × intended focus matrix', async ({ page }) => {
  await page.goto('/leaderboard?exp=1');
  const rows = page.locator('[data-testid="examples-matrix"] [data-testid^="example-"][data-testid$="-broad"]');
  await expect(rows).toHaveCount(11);
  await expect(page.getByTestId('examples-matrix')).toContainText('Intended focus');
  await expect(page.getByTestId('example-human-broad').locator('audio')).toHaveAttribute('src', '/stimuli/human_focus_broad_1.wav');
  await expect(page.getByTestId('example-hume-melon').locator('audio')).toHaveAttribute('src', '/stimuli/hume_focus_melon_1.wav');
  await expect(page.getByTestId('example-hume-a').locator('audio')).toHaveAttribute('src', '/stimuli/hume_focus_a_1.wav');
  // The human speaker has no "a" recording.
  await expect(page.getByTestId('example-human-a').locator('audio')).toHaveCount(0);
});

test('Experiment 2: example clips as a model × intended interpretation matrix, one sentence at a time', async ({ page }) => {
  await page.goto('/leaderboard?exp=2');
  // A row per model, two cells (A and B) for the picked sentence. (The test fixtures have no
  // ElevenLabs Exp 2 audio, so count cells rather than playable clips.)
  await expect(page.locator('[data-testid="examples-matrix"] [data-testid$="-servant_actress-a"]')).toHaveCount(10);
  await expect(page.locator('[data-testid="examples-matrix"] [data-testid$="-servant_actress-b"]')).toHaveCount(10);
  await expect(page.getByTestId('example-human-servant_actress-a').locator('audio')).toHaveAttribute('src', '/stimuli/servant_a_1.wav');
  await expect(page.getByTestId('example-hume-servant_actress-b').locator('audio')).toHaveAttribute(
    'src',
    '/stimuli/hume_servant_actress_b_1.wav'
  );
  await page.getByTestId('example-pick-lisa_telescope').click();
  await expect(page.getByTestId('example-hume-lisa_telescope-a').locator('audio')).toHaveAttribute(
    'src',
    '/stimuli/hume_lisa_telescope_a_1.wav'
  );
  await expect(page.getByTestId('example-hume-servant_actress-a')).toHaveCount(0);
});
