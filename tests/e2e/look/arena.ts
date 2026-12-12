import { test } from '@playwright/test';
import { drawRune, open, practise, type W } from '../game';
const shot = (page: any, n: string) => page.screenshot({ path: `test-results/look/${n}.png` });
test('shots', async ({ page }) => {
  const p = await open(page);
  await page.waitForTimeout(500);
  await shot(page, 'title');
  await practise(page);
  await page.waitForTimeout(300);
  await drawRune(page, 'star', 100, { hold: true });
  await page.waitForTimeout(200);
  await shot(page, 'drawing');
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(400);
  await shot(page, 'practice');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  for (const [attack, timer] of [['slam', 0.5], ['throw', 0.6], ['charge', 0.5]]) {
    await page.evaluate(([a, t]) => { const w = (window as W).__tiny.world; w.player.hp = 100; Object.assign(w.player, { x: 0, z: 3 }); Object.assign(w.golem, { x: 0, z: -3, state: 'warn', attack: a, timer: 1.4 }); setTimeout(() => { w.paused = true; }, 900); }, [attack, timer]);
    await page.waitForTimeout(1000);
    await shot(page, attack as string);
    await page.evaluate(() => { (window as W).__tiny.world.paused = false; });
  }
  console.log(p);
});
