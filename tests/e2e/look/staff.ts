import { test } from '@playwright/test';
import { drawRune, open, practise, type W } from '../game';

test('two spells on the staff', async ({ page }) => {
  for (const [width, height] of [[1280, 720], [1024, 600]]) {
    await page.setViewportSize({ width, height });
    await open(page);
    await practise(page);
    const shot = (n: string) => page.screenshot({ path: `test-results/look/${n}-${height}.png` });
    await shot('staff-empty');
    await drawRune(page, 'triangle');
    await page.waitForTimeout(500);
    await drawRune(page, 'star');
    await page.waitForTimeout(500);
    await shot('staff-two');
    await drawRune(page, 'zigzag');
    await page.waitForTimeout(400);
    await shot('staff-replaced');
    await page.evaluate(() => { (window as W).__tiny.controls.aim = 0; });
    await page.keyboard.press('Space');
    await page.waitForTimeout(160);
    await shot('staff-both');
  }
});
