import { chromium, expect, firefox, test } from '@playwright/test';
import { open, world, type W } from '../game';

// Real mouse capture only works in a visible window: npx playwright test --project=mouse
// Leave the mouse and keyboard alone while it runs.
const BROWSERS = { chrome: () => chromium.launch({ headless: false, channel: 'chrome' }), edge: () => chromium.launch({ headless: false, channel: 'msedge' }), firefox: () => firefox.launch({ headless: false }) };

for (const [name, launch] of Object.entries(BROWSERS)) test(`${name} captures the mouse and gives it back`, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ baseURL: 'http://localhost:5198', viewport: { width: 1000, height: 600 } });
    await open(page, { realMouse: true });
    const captured = () => page.evaluate(() => document.pointerLockElement !== null), paused = async () => (await world(page)).paused;
    await page.getByRole('button', { name: 'Start practice' }).click();
    await expect.poll(captured).toBe(true);
    await expect.poll(paused).toBe(false);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('dialog', { name: 'Spellbook' })).toBeVisible();
    await expect.poll(captured).toBe(false);
    expect(await paused()).toBe(true);
    await page.keyboard.press('Escape');
    if (await page.getByRole('button', { name: 'Resume' }).isVisible()) await page.getByRole('button', { name: 'Resume' }).click();
    await expect.poll(captured, { timeout: 8000 }).toBe(true);
    await expect.poll(paused).toBe(false);
    await page.evaluate(() => document.exitPointerLock()); // what the browser does when the player presses Esc
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
    expect(await paused()).toBe(true);
    await page.getByRole('button', { name: 'Resume' }).click();
    await expect.poll(captured, { timeout: 8000 }).toBe(true);
    await expect.poll(paused).toBe(false);
    const aim = await page.evaluate(() => (window as W).__tiny.controls.aim);
    await page.mouse.move(700, 300);
    await page.mouse.move(760, 300);
    await expect.poll(() => page.evaluate(() => (window as W).__tiny.controls.aim)).not.toBe(aim);
  } finally {
    await browser.close();
  }
});
