import { expect, test, type Page } from '@playwright/test';
import { open, world, type W } from './game';

test.use({ actionTimeout: 15_000 });
const full = (page: Page) => page.evaluate(() => document.fullscreenElement !== null);
const playing = async (page: Page) => !(await world(page)).paused;

test('full screen goes on and off from the title, the settings and the pause menu, and stays through play', async ({ page }) => {
  const problems = await open(page);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect.poll(() => full(page)).toBe(true);
  await expect(page.getByRole('button', { name: 'Leave full screen' })).toBeVisible();
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => playing(page)).toBe(true);
  expect(await full(page)).toBe(true);
  await page.keyboard.press('Escape'); // the browser hands this to the game while it has the keyboard
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toBeVisible();
  expect(await full(page)).toBe(true);
  await pause.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => playing(page)).toBe(true);
  expect(await page.evaluate(() => document.pointerLockElement !== null)).toBe(true); // the mouse is back as well
  await page.keyboard.press('Escape');
  await pause.getByRole('button', { name: 'Settings' }).click();
  const setting = page.getByRole('dialog', { name: 'Settings' }).getByLabel('Full screen', { exact: true });
  await expect(setting).toBeChecked();
  await setting.uncheck();
  await expect.poll(() => full(page)).toBe(false);
  await page.keyboard.press('Escape');
  await pause.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => full(page)).toBe(true);
  await pause.getByRole('button', { name: 'Leave full screen' }).click();
  await expect.poll(() => full(page)).toBe(false);
  await pause.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => playing(page)).toBe(true);
  expect(await full(page)).toBe(false); // the player left it on purpose
  expect(problems).toEqual([]);
});

test('where Esc leaves full screen and the game at once, Resume goes back to both', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => playing(page)).toBe(true);
  await page.evaluate(async () => { document.exitPointerLock(); await document.exitFullscreen(); }); // what Firefox does on Esc
  await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => full(page)).toBe(true);
  await expect.poll(() => playing(page)).toBe(true);
});

test('a browser that can’t do it offers no button, and the settings say what to do instead', async ({ page }) => {
  await page.addInitScript(() => { for (const name of ['fullscreenEnabled', 'webkitFullscreenEnabled']) Object.defineProperty(Document.prototype, name, { get: () => false }); });
  await open(page);
  await expect(page.getByRole('button', { name: 'Full screen' })).toBeHidden();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toContainText('Add to Home Screen');
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByLabel('Full screen', { exact: true })).toBeHidden();
});

test('a browser that refuses leaves the game as it was', async ({ page }) => {
  await page.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('Not now')); });
  const problems = await open(page);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => playing(page)).toBe(true);
  expect(await page.evaluate(() => (window as W).__tiny.controls.active)).toBe(true);
  expect(problems).toEqual([]);
});
