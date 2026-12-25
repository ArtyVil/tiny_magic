import { expect, test } from '@playwright/test';
import { BOSS_LIST } from '../../src/game/elements';
import { PLACE_TEXT } from '../../src/ui/place-text';
import { open, practise, world, type W } from './game';
import { walkTo } from './team';

test('practice: plates change the target, a pool fills you up, and damage and distance are shown', async ({ page }) => {
  const problems = await open(page, { characters: true });
  await page.evaluate(() => { (window as W).__tiny.saved.build = { character: 'arlo', elements: ['fire', 'wind', 'storm'] }; });
  await practise(page);
  await expect(page.getByTestId('distance')).toHaveText('8 steps away');
  await expect(page.getByTestId('drill')).toHaveText('Target stands still');
  await walkTo(page, -10.4, -3.2, 0.7);
  await expect(page.getByTestId('drill')).toHaveText('Target throws rocks', { timeout: 3000 });
  await walkTo(page, -11, 0, 0.7);
  await expect(page.getByTestId('drill')).toHaveText('Target moves', { timeout: 3000 });
  const { x } = (await world(page)).golem;
  await expect.poll(async () => Math.abs((await world(page)).golem.x - x), { timeout: 8000 }).toBeGreaterThan(1);

  await page.evaluate(() => { const { world: w } = (window as W).__tiny; w.player.mana = 5; w.player.staff = [{ kind: 'storm', power: 1, size: 1, great: false, readyIn: 0, left: 9 }]; w.player.x = 0; w.player.z = 3; });
  await page.evaluate(() => { const { world: w, controls } = (window as W).__tiny; controls.aim = Math.atan2(w.golem.x - w.player.x, w.player.z - w.golem.z); });
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await expect.poll(async () => Number(await page.getByTestId('meter').textContent())).toBeGreaterThan(5);
  await walkTo(page, 9, 3.6, 0.9);
  await expect.poll(async () => { const { player } = await world(page); return player.mana; }).toBeGreaterThan(95);
  expect(problems).toEqual([]);
});

test('the lantern run: six lamps against the clock, and the best time is remembered', async ({ page }) => {
  const problems = await open(page);
  await practise(page);
  const lamps = Array.from({ length: 6 }, (_, i) => { const a = 0.55 + (i / 6) * Math.PI * 2; return [Math.sin(a) * 12.9, Math.cos(a) * 12.9]; });
  await walkTo(page, lamps[0][0], lamps[0][1], 0.9);
  await expect(page.getByTestId('lantern-run')).toContainText('1 of 6');
  for (const [x, z] of lamps.slice(1)) await walkTo(page, x, z, 0.9);
  await expect(page.getByTestId('cast')).toContainText('All six in');
  await expect(page.getByTestId('lantern-run')).toBeHidden();
  const run = await page.evaluate(() => JSON.parse(localStorage.getItem('tiny-magic')!).run);
  expect(run).toBeGreaterThan(5);
  expect(run).toBeLessThan(40);
  expect(problems).toEqual([]);
});

test('every boss is fought in a place of its own, which is announced, stays quick to draw and lets go of the last one', async ({ page }) => {
  const problems = await open(page);
  await practise(page);
  for (const boss of BOSS_LIST) {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Choose a boss' }).click();
    await page.getByTestId(`boss-card-${boss}`).getByRole('button', { name: 'Fight' }).click();
    await expect.poll(async () => (await world(page)).land.place).toBe(boss);
    await expect(page.getByTestId('cast')).toContainText(PLACE_TEXT[boss].name);
    await page.waitForTimeout(300);
    const { calls, places } = await page.evaluate(() => { const { view } = (window as W).__tiny; return { calls: view.renderer.info.render.calls, places: view.places.size }; });
    expect(calls, boss).toBeLessThan(140);
    expect(places).toBeLessThan(3);
  }
  expect(problems).toEqual([]);
});

test('the spellbook tells what every place is good for', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Spellbook' }).click();
  await page.getByRole('tab', { name: 'Places' }).click();
  for (const { name, tips } of Object.values(PLACE_TEXT)) {
    await expect(page.getByRole('heading', { name })).toBeAttached();
    await expect(page.getByText(tips[0])).toBeAttached();
  }
});
