import { test } from '@playwright/test';
import { drawRune, world, type W } from '../game';
import { me, team, walkTo } from '../team';

/** Screenshots of playing with friends, for a person to look at. */
test('team', async ({ browser }) => {
  const { pages: [a, b, c] } = await team(browser, ['Ada', 'Grace', 'Katherine']), shot = (name: string) => a.screenshot({ path: `report/team-${name}.png` });
  await a.setViewportSize({ width: 1280, height: 720 });
  await a.evaluate(() => (window as W).__tiny.view.setQuality(3));
  await a.waitForTimeout(500);
  await shot('lobby');
  for (const page of [a, b, c]) await page.getByRole('button', { name: 'Practise first' }).click();
  await a.waitForTimeout(500);
  await shot('practice');
  for (const page of [a, b, c]) await page.keyboard.press('Enter');
  for (const page of [a, b, c]) await page.waitForFunction(() => (window as W).__tiny.world.phase === 'fight', null, { timeout: 10_000 });
  await walkTo(b, 2, 3);
  await walkTo(c, -3, 4);
  await drawRune(b, 'star');
  await drawRune(c, 'triangle');
  await a.waitForTimeout(400);
  await shot('fight');
  await a.waitForFunction(() => (window as W).__tiny.world.players.some((p: W) => p.down), null, { timeout: 80_000 });
  await a.waitForTimeout(700);
  await shot('down');
  const w = await world(a), fallen = (w.players as W[]).find(p => p.down)!;
  if (fallen.id !== (await me(a)).id) await walkTo(a, fallen.x + 1, fallen.z, 1);
  else await walkTo(b, fallen.x + 1, fallen.z, 1);
  await a.waitForTimeout(900);
  await shot('help');
});
