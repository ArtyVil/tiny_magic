import { expect, test } from '@playwright/test';
import { fightWith } from './bot';
import { allowMicrophone, drawRune, fakeMicrophone, open, say, world, type W } from './game';

// These run against the built game, in real time.
test.use({ baseURL: 'http://localhost:5198' });
test.setTimeout(420_000);

const report = (how: string, w: W) => console.log(`${how}: ${w.phase} in ${Math.round(w.time)} s, ${w.stats.casts} casts, ${w.player.hp} health left`);

test('the whole fight can be won by drawing, with voice blocked', async ({ page }) => {
  const problems = await open(page);
  await page.getByRole('button', { name: 'Skip to the fight' }).click();
  const w = await fightWith(page, n => drawRune(page, n % 3 ? 'triangle' : 'zigzag'));
  report('drawing', w);
  expect(w.phase).toBe('won');
  await expect(page.getByRole('dialog', { name: 'The golem falls' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('the whole fight can be won by voice alone', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', r => { if (!/^(blob|data):/.test(r.url())) hosts.add(new URL(r.url()).host); });
  await fakeMicrophone(page);
  const problems = await open(page, { voice: true });
  await expect(page.getByTestId('voice')).toContainText('Voice is ready', { timeout: 90_000 });
  await page.getByRole('button', { name: 'Skip to the fight' }).click();
  await allowMicrophone(page);
  const clips = ['0-fire', '1-storm', '1-fire', '0-great', '0-storm', '1-great'];
  const w = await fightWith(page, async n => {
    await say(page, clips[n % clips.length]);
    await page.waitForTimeout(700);
  });
  report('voice', w);
  expect(w.phase).toBe('won');
  expect(w.stats.qualitySum / w.stats.casts).toBeGreaterThan(0.9);
  expect([...hosts]).toEqual(['localhost:5198']);
  expect(problems).toEqual([]);
});

test('a stalled voice download is explained after 20 seconds, and drawing still works', async ({ page }) => {
  await page.route('**/voice/model-1.bin*', () => { /* never answers */ });
  await open(page, { voice: true });
  await expect(page.getByTestId('voice')).toContainText('No data arrived for 20 seconds', { timeout: 40_000 });
  await expect(page.getByTestId('voice').getByRole('button', { name: 'Try again' })).toBeVisible();
  await page.getByRole('button', { name: 'Start practice' }).click();
  await drawRune(page, 'circle');
  await expect.poll(async () => (await world(page)).ready?.kind).toBe('stone');
});
