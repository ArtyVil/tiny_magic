import { test } from '@playwright/test';
import { drawRune, open, practise, type W } from '../game';
test('menus', async ({ page }) => {
  for (const [w, h] of [[1280, 720], [1024, 600]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    const shot = (n: string) => page.screenshot({ path: `test-results/look/${n}-${h}.png` });
    await page.evaluate(() => { (window as W).__tiny.saved.found.splice(0, 9, 'steam', 'rocks'); });
    await page.getByRole('button', { name: 'Spellbook' }).click(); await shot('book');
    await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Settings' }).click(); await shot('settings');
    await page.keyboard.press('Escape'); await practise(page);
    await page.evaluate(() => { const l = (window as W).__tiny.listener; l.state = 'ready'; l.microphone = true; l.start = async () => {}; l.stop = async () => ({ heard: 'rise bright frost and'.split(' ').map(word => ({ word, conf: 1 })), clarity: 9 }); (window as W).__tiny.random = () => 0.05; });
    await page.keyboard.down('KeyE'); await page.waitForTimeout(80); await page.keyboard.up('KeyE'); await page.waitForTimeout(250); await shot('cast');
    await page.keyboard.press('Escape'); await page.waitForTimeout(100); await shot('pause');
    await page.getByRole('button', { name: 'Restart the fight' }).click();
    await page.evaluate(() => { const g = (window as W).__tiny.world; g.golem.hp = 0; g.phase = 'won'; g.time = 154; g.stats = { casts: 23, qualitySum: 20.2, found: ['steam'], retriesInRow: 0 }; });
    await page.waitForTimeout(2200); await shot('result');
  }
});
