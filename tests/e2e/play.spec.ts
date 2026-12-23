import { expect, test } from '@playwright/test';
import { drawRune, open, practise, world, type W } from './game';

let problems: string[];
test.beforeEach(async ({ page }) => { problems = await open(page); await practise(page); });
test.afterEach(() => expect(problems).toEqual([]));

test('moves, looks and dodges', async ({ page }) => {
  const before = (await world(page)).player;
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await world(page)).player.z).toBeLessThan(before.z - 1);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(150);
  const after = (await world(page)).player;
  await page.mouse.move(840, 360);
  await expect.poll(async () => (await world(page)).player.aim).toBeGreaterThan(0.1);
  await page.keyboard.press('ShiftLeft');
  await expect.poll(async () => (await world(page)).player.z).toBeGreaterThan(after.z + 2);
});

test('a drawn triangle makes fire ready, and a click releases it', async ({ page }) => {
  await drawRune(page, 'triangle');
  await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe('fire');
  await page.mouse.move(640, 360);
  await page.evaluate(() => { (window as W).__tiny.controls.aim = 0; });
  await page.mouse.click(640, 360);
  await expect.poll(async () => (await world(page)).staff).toEqual([]);
  await expect.poll(async () => (await world(page)).golem.hp).toBeLessThan(999);
});

test('the view stays still and time slows while drawing', async ({ page }) => {
  await drawRune(page, 'star', 100, { part: 0.2, hold: true });
  await page.waitForTimeout(150);
  const { aim } = (await world(page)).player;
  for (let i = 0; i < 10; i++) await page.mouse.move(700 + i * 20, 300);
  const a = await world(page), from = Date.now();
  await page.waitForTimeout(800);
  const b = await world(page);
  expect(b.player.aim).toBe(aim);
  expect((b.time - a.time) / ((Date.now() - from) / 1000)).toBeLessThan(0.5);
  await page.mouse.up({ button: 'right' });
});

test('losing focus cancels a stroke and a held key, without casting or getting stuck', async ({ page }) => {
  await page.keyboard.down('KeyW');
  await drawRune(page, 'circle', 100, { hold: true });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(100);
  const w = await world(page);
  expect(w.staff).toEqual([]);
  expect(w.stats.casts).toBe(0);
  await page.waitForTimeout(300);
  expect((await world(page)).player.z).toBeCloseTo(w.player.z);
  await page.mouse.up({ button: 'right' });
  await page.keyboard.up('KeyW');
  if ((await world(page)).paused) await page.getByRole('button', { name: 'Resume' }).click();
  await page.mouse.move(640, 360);
  await drawRune(page, 'circle');
  await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe('stone');
});

test('losing focus while chanting lets go of the key', async ({ page }) => {
  await page.evaluate(() => {
    const l = (window as W).__tiny.listener;
    l.calls = [];
    l.state = 'ready';
    l.microphone = true;
    l.start = async () => { l.calls.push('start'); };
    l.stop = async () => { l.calls.push('stop'); return { heard: ['rise', 'bright', 'flame', 'and', 'burn'].map(word => ({ word, conf: 1 })), clarity: 9 }; };
  });
  const calls = () => page.evaluate(() => (window as W).__tiny.listener.calls);
  await page.keyboard.down('KeyE');
  await expect.poll(calls).toEqual(['start']);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(calls).toEqual(['start', 'stop']);
  await page.waitForTimeout(200);
  expect((await world(page)).staff).toEqual([]);
  await page.keyboard.up('KeyE');
  if ((await world(page)).paused) await page.getByRole('button', { name: 'Resume' }).click();
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(100);
  await page.keyboard.up('KeyE');
  await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe('fire');
});

test('hiding the tab pauses, and no time is missed', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const w = await world(page);
  expect(w.paused).toBe(true);
  await page.waitForTimeout(600);
  expect((await world(page)).time).toBe(w.time);
});

test('the right-click menu never opens', async ({ page }) => {
  const shown = await page.evaluate(() => document.querySelector('canvas')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  expect(shown).toBe(false);
});

test('a good cast made while the staff recharges is kept, shown and cast', async ({ page }) => {
  await open(page);
  await practise(page);
  await page.evaluate(() => { (window as W).__tiny.world.player.castPause = 1.5; });
  await drawRune(page, 'triangle');
  await expect(page.getByText('Fireball is next')).toBeVisible();
  await drawRune(page, 'triangle', 4); // far too small: a free retry
  await expect(page.getByText('That try cost nothing.')).toBeVisible();
  await expect.poll(async () => (await world(page)).staff[0]?.kind, { timeout: 15_000 }).toBe('fire');
});

test('if the browser keeps the mouse, the game stays paused', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { Element.prototype.requestPointerLock = (() => { setTimeout(() => document.dispatchEvent(new Event('pointerlockerror')), 10); }) as never; });
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  expect((await world(page)).paused).toBe(true);
});

test('without 3D graphics, the page explains what to do', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith('webgl') ? null : get.call(this, kind as never, ...rest as never[]); } as never;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('3D graphics');
  expect(problems.splice(0)).toEqual(['Error: 3D graphics are not available.']); // stops the game on purpose
});

test('two spells are held, shown, and released one by one or together', async ({ page }) => {
  const held = async () => (await world(page)).staff.map((s: W) => s.kind);
  const slots = page.getByTestId('slot');
  const castTwo = async () => {
    await drawRune(page, 'triangle');
    await expect.poll(held).toEqual(['fire']);
    await drawRune(page, 'star');
    await expect.poll(held).toEqual(['fire', 'frost']);
  };
  await expect(slots).toHaveText(['Empty', 'Empty']);
  await castTwo();
  await expect(slots.nth(0)).toContainText('Fireball');
  await expect(slots.nth(1)).toContainText('Frost');
  await expect(page.getByText('Space to merge them into Steam cloud')).toBeVisible();
  await page.mouse.click(640, 360);
  await expect.poll(held).toEqual(['frost']);
  await expect(slots.nth(0)).toContainText('Frost');
  await page.mouse.click(640, 360);
  await expect.poll(held).toEqual([]);
  await page.evaluate(() => { (window as W).__tiny.world.player.castPause = 0; });
  await castTwo();
  await page.keyboard.press('Space');
  await expect.poll(held).toEqual([]);
  expect((await world(page)).player.castPause).toBeGreaterThan(1.5); // two recharges of 1.3 after four clean casts, so both spells went into it
  await expect(page.getByTestId('cast')).toContainText('Steam cloud');
});
