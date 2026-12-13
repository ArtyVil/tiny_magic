import { expect, test } from '@playwright/test';
import { fightWith } from './bot';
import { allowMicrophone, drawRune, fakeMicrophone, open, practise, say, world, type W } from './game';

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
  await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe('stone');
});

test('voice through the whole game: quick repeats and unplugging', async ({ page }) => {
  await fakeMicrophone(page);
  await open(page, { voice: true });
  await practise(page);
  await expect(page.getByTestId('voice')).toContainText('Voice is ready', { timeout: 90_000 });
  await allowMicrophone(page);
  const casts = async () => { const { casts, qualitySum } = (await world(page)).stats; return [casts, qualitySum]; };
  await say(page, '0-fire');
  await expect.poll(casts).toEqual([1, 1]);

  // Pressing E again straight away keeps the first word.
  await page.evaluate(() => (window as W).recording('1-fire')); // so that it plays at once
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyE');
  await page.keyboard.down('KeyE');
  await page.evaluate(() => (window as W).speak('1-fire', true));
  await page.keyboard.up('KeyE');
  await expect.poll(casts, { timeout: 10_000 }).toEqual([2, 2]);

  // Unplugging in the middle of a chant drops it, and the next chant is heard from its start.
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(150);
  await page.evaluate(() => { void (window as W).speak('0-storm'); });
  await page.waitForTimeout(1300);
  await page.evaluate(() => (window as W).unplug());
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyE');
  await expect(page.getByText('The microphone was disconnected.', { exact: true })).toBeVisible();
  await page.waitForTimeout(3500);
  expect((await world(page)).stats.casts).toBe(2);
  await allowMicrophone(page);
  await say(page, '0-frost');
  await expect.poll(casts, { timeout: 10_000 }).toEqual([3, 3]);
  expect((await world(page)).staff.at(-1).kind).toBe('frost');
});
