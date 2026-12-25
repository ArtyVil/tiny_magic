import { expect, test } from '@playwright/test';
import { drawRune, open, practise, world, type W } from './game';

test('the hundredth cast of a spell makes its name enough, and the spellbook counts', async ({ page }) => {
  const problems = await open(page);
  await page.evaluate(() => { (window as W).__tiny.saved.casts = { fire: 99, frost: 58 }; });
  await practise(page);
  const lesson = page.locator('[data-testid=lesson][data-spell=fire]');
  await expect(lesson).toContainText('rise bright flame and burn');
  await drawRune(page, 'triangle', 150);
  await expect(page.getByTestId('cast')).toContainText('Rapid cast! From now on, just say “fireball”');
  await expect(lesson).toContainText('Say “fireball”');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tiny-magic')!).casts)).toEqual({ fire: 100, frost: 58 });
  expect(await page.evaluate(() => (window as W).__tiny.listener.words.includes('ball'))).toBe(true);

  await page.evaluate(() => { // stands in for a microphone that hears "fireball"
    const l = (window as W).__tiny.listener;
    Object.assign(l, { state: 'ready', microphone: true, hurry() {}, start: async () => {}, stop: async () => ({ heard: ['fire', 'ball'].map(word => ({ word, conf: 1 })), clarity: 9 }) });
  });
  await expect.poll(async () => (await world(page)).player.castPause, { timeout: 10_000 }).toBe(0);
  await page.keyboard.press('KeyE', { delay: 100 });
  await expect(page.getByTestId('cast')).toContainText('Rapid cast. Accuracy 90%');
  await expect(page.locator('[data-testid=cast] .chant')).toHaveText('fireball');
  expect(await page.evaluate(() => (window as W).__tiny.saved.casts.fire)).toBe(101);

  await page.keyboard.press('Tab');
  await expect(page.getByText('Rapid cast: just say “fireball”.')).toBeVisible();
  await expect(page.getByText('Rapid cast after 42 more casts that work.')).toBeVisible();
  expect(problems).toEqual([]);
});
