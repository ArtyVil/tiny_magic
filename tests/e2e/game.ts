import { expect, type Page } from '@playwright/test';
import { RUNE_SHAPES } from '../../src/casting/rune';
import type { RuneId } from '../../src/spells';

export type W = Record<string, any>;

/** Opens the game. Headless Chrome can't capture the mouse, so this stands in for that one browser feature. */
export async function open(page: Page, o: { voice?: boolean; path?: string } = {}) {
  const problems: string[] = [];
  page.on('pageerror', e => problems.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(m.text()); });
  if (!o.voice) await page.route(/:\d+\/voice\//, r => r.abort());
  await page.addInitScript(() => {
    let locked: Element | null = null;
    const change = (to: Element | null) => { locked = to; document.dispatchEvent(new Event('pointerlockchange')); };
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked });
    Element.prototype.requestPointerLock = function () { change(this); return Promise.resolve(); };
    Document.prototype.exitPointerLock = () => change(null);
  });
  await page.goto(o.path ?? '/');
  await page.waitForFunction(() => (window as W).__tiny);
  return problems;
}
export const world = (page: Page) => page.evaluate(() => (window as W).__tiny.world) as Promise<W>;

/** Goes from the title to the practice area. */
export async function practise(page: Page) {
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(async () => { const w = await world(page); return w.phase === 'practice' && !w.paused; }).toBe(true);
  await page.mouse.move(640, 360);
  await page.evaluate(() => { (window as W).__tiny.controls.aim = 0; }); // undo the turn from that mouse move
}

/** Draws a rune with the right mouse button held, the way a player would. */
export async function drawRune(page: Page, rune: RuneId, size = 100, o: { part?: number; hold?: boolean } = {}) {
  const corners = RUNE_SHAPES[rune].map(([x, y]) => [x * size, y * size]);
  const path: number[][] = [];
  for (let i = 1; i < corners.length; i++) for (let k = 0; k < Math.ceil(40 / corners.length) + 1; k++) {
    const t = k / (Math.ceil(40 / corners.length) + 1);
    path.push([corners[i - 1][0] + (corners[i][0] - corners[i - 1][0]) * t, corners[i - 1][1] + (corners[i][1] - corners[i - 1][1]) * t]);
  }
  path.push(corners.at(-1)!);
  const steps = path.slice(0, Math.ceil(path.length * (o.part ?? 1)));
  await page.mouse.move(500 + steps[0][0], 360 + steps[0][1]);
  await page.mouse.down({ button: 'right' });
  for (const [x, y] of steps) await page.mouse.move(500 + x, 360 + y);
  if (!o.hold) await page.mouse.up({ button: 'right' });
}
