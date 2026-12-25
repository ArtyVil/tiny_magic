import type { Page } from '@playwright/test';
import { type W, world } from './game';

/** Moves, aims, dodges and releases like a careful player, through the same key and mouse events. Casting is up to the caller. */
export const startBot = (page: Page) => page.evaluate(() => {
  const tiny = (window as W).__tiny, held = new Set<string>();
  const key = (code: string, on: boolean) => {
    if (on === held.has(code)) return;
    if (on) held.add(code); else held.delete(code);
    document.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
  };
  (window as W).bot = setInterval(() => {
    const w = tiny.world, p = w.player, g = w.golem, far = Math.hypot(p.x - g.x, p.z - g.z);
    if (w.paused || w.phase !== 'fight') return;
    const aim = Math.atan2(g.x - p.x, p.z - g.z), drawing = tiny.controls.strokeSoFar().length > 0;
    if (!drawing) tiny.controls.aim = aim;
    const right = p.x * Math.cos(aim) + p.z * Math.sin(aim) <= 0; // move towards the middle, not into the edge
    const danger = g.state === 'warn' || g.state === 'attack' || w.rocks.length > 0;
    key('KeyD', danger && right);
    key('KeyA', danger && !right);
    key('KeyW', far > 9);
    key('KeyS', far < 5);
    const strike = (g.attack === 'slam' && g.state === 'warn' && g.timer < 0.15 && far < 4.6) || (g.attack === 'charge' && g.state === 'attack' && far < 4.8)
      || w.rocks.some((r: W) => !r.friendly && Math.hypot(r.x - p.x, r.z - p.z) < 3);
    key('ShiftLeft', strike);
    if (w.staff.length && far < 12 && !drawing) for (const type of ['mousedown', 'mouseup']) document.dispatchEvent(new MouseEvent(type, { button: 0 }));
  }, 16);
});

/** Keeps casting until the fight is over, and gives back how it went. */
export async function fightWith(page: Page, castOne: (n: number) => Promise<void>) {
  await startBot(page);
  for (let n = 0, end = Date.now() + 240_000; Date.now() < end;) {
    const w = await world(page);
    if (w.phase !== 'fight') break;
    if (w.staff.length || w.player.castPause > 0) await page.waitForTimeout(80);
    else {
      await castOne(n++);
      await page.waitForTimeout(80); // lets the game judge it before looking again
    }
  }
  return world(page);
}
