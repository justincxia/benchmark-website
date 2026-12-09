import { test, expect } from '@playwright/test';
import { rowOrder } from './helpers';

// Exp 2 metrics per model from seed/exp2_results.csv (attention checks and unanswered
// questions excluded), computed independently of the app: correct/answered and sum/n.
const EXP2: Array<[key: string, name: string, interp: string, nat: string]> = [
  ['elevenlabs', 'ElevenLabs eleven_v3', '62.8%', '3.62'], // 506/806, 2913/805
  ['gemini_tts', 'Gemini 3.1 Flash TTS', '56.8%', '2.99'], // 457/804, 2404/804
  ['gemini_live', 'Gemini 3.1 Flash Live', '51.9%', '3.01'], // 418/805, 2424/804
  ['openai_tts', 'OpenAI gpt-4o-mini-tts', '53.8%', '3.18'], // 416/773, 2457/773
  ['openai_sts', 'OpenAI gpt-realtime-2', '55.2%', '3.22'], // 442/801, 2580/801
  ['hume', 'Hume Octave', '62.4%', '3.10'], // 511/819, 2541/819
  ['grok_tts', 'Grok TTS', '63.8%', '3.53'], // 357/560, 1979/560
  ['grok_sts', 'Grok Voice', '47.3%', '3.66'], // 264/558, 2041/558
  ['nova_sts', 'Amazon Nova 2 Sonic', '49.4%', '3.35'], // 269/545, 1826/545
  ['human', 'Human', '69.9%', '3.59'], // 564/807, 2900/807
];

// Exp 1 metrics per model from seed/exp1_results.csv (the in-person sessions, built by
// scripts/build-exp1-results.ts), matching TTS Focus Task/analyze_in_person.py.
const EXP1: Array<[key: string, focus: string, nat: string, human: string]> = [
  // In-person sessions plus the online SONA survey (seed/exp1_results.csv).
  ['elevenlabs', '18.3%', '2.71', '29.3%'], // n=191
  ['elevenlabs_v4', '35.3%', '2.60', '22.3%'], // n=184
  ['gemini_tts', '36.8%', '2.78', '42.2%'], // n=185
  ['gemini_live', '21.2%', '2.89', '46.2%'], // n=184
  ['openai_tts', '25.8%', '2.62', '20.0%'], // n=190
  ['openai_sts', '20.0%', '2.96', '40.5%'], // n=185
  ['hume', '24.3%', '3.24', '71.9%'], // n=185
  ['grok_tts', '18.0%', '2.26', '10.5%'], // n=133
  ['grok_sts', '17.2%', '2.35', '15.6%'], // n=186
  ['nova_sts', '39.0%', '2.71', '29.4%'], // n=187
  ['human', '63.3%', '3.94', '94.9%'], // n=79
];

test('page title and header are Prosody Bench, with no other branding', async ({ page }) => {
  await page.goto('/leaderboard');
  await expect(page).toHaveTitle('Prosody Bench');
  await expect(page.getByTestId('site-name')).toHaveText('Prosody Bench');
  await expect(page.locator('body')).not.toContainText('Artificial Analysis');
});

test('with no ?exp, the leaderboard opens on the first experiment that has results (Exp 1)', async ({ page }) => {
  await page.goto('/leaderboard');
  await expect(page.getByTestId('exp-switch-1')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('exp-switch-2')).not.toHaveAttribute('aria-current', 'page');
  await expect(page.locator('h2').first()).toHaveText('Experiment 1: Focus');
});

test('Experiment 2 shows the numbers computed from the seeded survey data', async ({ page }) => {
  await page.goto('/leaderboard?exp=2');
  const rows = await rowOrder(page, 'lb');
  expect(rows).toHaveLength(10);
  expect(rows).not.toContain('elevenlabs_v4');
  for (const [key, name, interp, nat] of EXP2) {
    await expect(page.getByTestId(`lb-row-${key}`)).toContainText(name);
    await expect(page.getByTestId(`lb-${key}-exp2Interp`)).toHaveText(interp);
    await expect(page.getByTestId(`lb-${key}-exp2Nat`)).toHaveText(nat);
  }
  await expect(page.locator('[data-testid$="-exp1Focus"]')).toHaveCount(0);
  await expect(page.getByTestId('no-data')).toHaveCount(0);
});

test('Experiment 1 shows the numbers from the in-person and SONA sessions', async ({ page }) => {
  await page.goto('/leaderboard?exp=1');
  const rows = await rowOrder(page, 'lb');
  expect(rows).toHaveLength(11);
  for (const [key, focus, nat, human] of EXP1) {
    await expect(page.getByTestId(`lb-${key}-exp1Focus`)).toHaveText(focus);
    await expect(page.getByTestId(`lb-${key}-exp1Nat`)).toHaveText(nat);
    await expect(page.getByTestId(`lb-${key}-exp1Human`)).toHaveText(human);
  }
  await expect(page.locator('[data-testid$="-exp2Interp"]')).toHaveCount(0);
  await expect(page.getByTestId('no-data')).toHaveCount(0);
});

test('the column headers are Model plus the picked experiment\'s metrics', async ({ page }) => {
  await page.goto('/leaderboard?exp=1');
  const header = page.getByTestId('lb').locator('> div').first();
  await expect(header.locator('> *')).toHaveText(['Model', /Focus accuracy/, /Naturalness/, /Judged human/]);
  await page.goto('/leaderboard?exp=2');
  await expect(header.locator('> *')).toHaveText(['Model', /Interpretation accuracy/, /Naturalness/]);
});

test('models as speakers holds the two experiments; models as listeners has no experiment switch', async ({ page }) => {
  await page.goto('/leaderboard?exp=1');
  await expect(page.getByTestId('view-switch-speakers')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('exp-switch-1')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('exp-switch-listeners').click();
  await expect(page).toHaveURL(/\/leaderboard\?exp=listeners$/);
  await expect(page.getByTestId('exp-switch-listeners')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('exp-switch-1')).toHaveCount(0);
  await page.getByTestId('view-switch-speakers').click();
  await expect(page).toHaveURL(/\/leaderboard\?exp=1$/);
  await expect(page.locator('h2').first()).toHaveText('Experiment 1: Focus');
});

test('the switch changes experiment without leaving the leaderboard', async ({ page }) => {
  await page.goto('/leaderboard?exp=2');
  await page.getByTestId('exp-switch-1').click();
  await expect(page).toHaveURL(/\/leaderboard\?exp=1$/);
  await expect(page.locator('h2').first()).toHaveText('Experiment 1: Focus');
  // The table shows its top three until it is expanded.
  await expect(page.locator('[data-testid^="lb-"][data-testid$="-exp1Focus"]')).toHaveCount(3);
  await page.getByTestId('exp-switch-2').click();
  await expect(page).toHaveURL(/\/leaderboard\?exp=2$/);
  await expect(page.getByTestId('lb-human-exp2Interp')).toHaveText('69.9%');
});

test('descriptions are hidden until their (i) is clicked, and hide again on a second click, a click elsewhere or Escape', async ({ page }) => {
  await page.goto('/leaderboard?exp=2');
  await expect(page.locator('body')).not.toContainText('A human perception survey on syntactic ambiguity');
  await expect(page.locator('body')).not.toContainText('Click a column header to sort');
  await expect(page.getByTestId('exp2-sentences')).toHaveCount(0);

  const info = page.getByTestId('info-experiment');
  await expect(info).toHaveAttribute('aria-expanded', 'false');
  await info.click();
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('info-panel-experiment')).toContainText('A human perception survey on syntactic ambiguity');
  await expect(page.getByTestId('exp2-sentences')).toContainText('The servant of the actress who was crying left.');
  await info.click();
  await expect(page.getByTestId('info-panel-experiment')).toHaveCount(0);
  await info.click();
  await expect(page.getByTestId('info-panel-experiment')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('info-panel-experiment')).toHaveCount(0);
  await info.click();
  await page.locator('h1').click();
  await expect(page.getByTestId('info-panel-experiment')).toHaveCount(0);

  for (const id of ['leaderboard', 'charts', 'plots', 'examples']) {
    await expect(page.getByTestId(`info-panel-${id}`)).toHaveCount(0);
    await page.getByTestId(`info-${id}`).click();
    await expect(page.getByTestId(`info-panel-${id}`)).toBeVisible();
  }

  await page.goto('/leaderboard?exp=1');
  await page.getByTestId('info-experiment').click();
  await expect(page.getByTestId('info-panel-experiment')).toContainText('A human perception survey on prosodic focus');
});

test('charts: one per column with data, bars ordered highest first; none without data', async ({ page }) => {
  await page.goto('/leaderboard?exp=2');
  const bars = (metric: string) =>
    page.locator(`[data-testid^="chart-${metric}-"]`).evaluateAll((els, m) =>
      els.map((e) => (e.getAttribute('data-testid') ?? '').slice(`chart-${m}-`.length)), metric);
  expect(await bars('exp2Interp')).toEqual([
    'human', 'grok_tts', 'elevenlabs', 'hume', 'gemini_tts', 'openai_sts', 'openai_tts', 'gemini_live', 'nova_sts', 'grok_sts',
  ]);
  expect((await bars('exp2Nat'))[0]).toBe('grok_sts');
  await expect(page.getByTestId('chart-exp2Interp-human')).toContainText('69.9%');

  // Experiment 2 also plots naturalness against accuracy, a point per model.
  await expect(page.locator('[data-testid^="scatter-point-"]')).toHaveCount(10);
  await expect(page.getByTestId('scatter')).toContainText('Naturalness against interpretation accuracy');
  await expect(page.getByTestId('scatter-point-human')).toContainText('naturalness 3.59, interpretation accuracy 69.9%');
  const boxes = await page.locator('[data-testid^="scatter-point-"] text').evaluateAll((els) =>
    els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], `labels ${i} and ${j} overlap`).toBe(false);
    }

  // Experiment 1 has a chart per column too, and its own scatter (no cheat-sheet key).
  await page.goto('/leaderboard?exp=1');
  expect(await bars('exp1Focus')).toEqual([
    'human', 'nova_sts', 'gemini_tts', 'elevenlabs_v4', 'openai_tts', 'hume', 'gemini_live', 'openai_sts', 'elevenlabs', 'grok_tts', 'grok_sts',
  ]);
  expect((await bars('exp1Human')).slice(0, 2)).toEqual(['human', 'hume']);
  await expect(page.locator('[data-testid^="scatter-point-"]')).toHaveCount(11);
  await expect(page.getByTestId('scatter')).toContainText('Naturalness against focus accuracy');
  await expect(page.getByTestId('scatter-key')).not.toContainText('Cheat sheet');
  await page.getByTestId('scatter-type-STS').uncheck();
  await expect(page.locator('[data-testid^="scatter-point-"]')).toHaveCount(7);
});

test('acoustic plots: the picked model and sentence choose the image, and every image loads', async ({ page }) => {
  await page.goto('/leaderboard?exp=1');
  const img = page.getByTestId('plot-image');
  await expect(img).toHaveAttribute('src', '/plots/focus_elevenlabs.png');
  await page.getByTestId('plot-pick-hume').click();
  await expect(img).toHaveAttribute('src', '/plots/focus_hume.png');
  await expect(page.getByTestId('plot-pick-hume')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(2550);

  await page.goto('/leaderboard?exp=2');
  await expect(img).toHaveAttribute('src', '/plots/ambiguity_gemini_tts_servant.png');
  await page.getByTestId('plot-pick-human').click();
  await page.getByTestId('plot-pick-old_men').click();
  await expect(img).toHaveAttribute('src', '/plots/ambiguity_human_old_men.png');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(2640);
});

test('an (i) description is a popup over the page: it moves nothing and sits on top of the table', async ({ page }) => {
  await page.goto('/leaderboard?exp=2');
  const top = () => page.getByTestId('lb').evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  await page.getByTestId('info-experiment').click();
  const panel = page.getByTestId('info-panel-experiment');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS('position', 'absolute');
  await expect(panel).toHaveCSS('opacity', '1'); // the entry animation has finished
  expect(await top()).toBe(before);
  // The popup covers part of the table, and is the element on top there.
  const onTop = await panel.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && el.contains(hit);
  });
  expect(onTop).toBe(true);
  const box = await panel.boundingBox();
  expect(box!.y + box!.height).toBeGreaterThan(before);
});

test('at phone width an (i) popup stays inside the screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/leaderboard?exp=2');
  for (const id of ['leaderboard', 'experiment', 'charts', 'plots', 'examples']) {
    await page.getByTestId(`info-${id}`).click();
    const box = await page.getByTestId(`info-panel-${id}`).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(`info-panel-${id}`)).toHaveCount(0);
  }
});
