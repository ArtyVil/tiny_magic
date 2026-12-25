import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { fakeMicrophone, open, world, type W } from './game';

/** The computers that are on, and which test they belong to. */
let on: { context: BrowserContext; by: string }[] = [];

/** Opens the game on one more computer. Small and at the lowest quality, because several run at once. */
export async function computer(browser: Browser, path = '/', voice = false) {
  // Those of an earlier test are turned off first. They would all go on playing, and with some 18 of them the browser hardly moves.
  const by = test.info().testId + test.info().repeatEachIndex, old = on.filter(c => c.by !== by);
  on = on.filter(c => c.by === by);
  await Promise.all(old.map(c => c.context.close().catch(() => {})));
  const context = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await context.newPage();
  on.push({ context, by });
  await page.addInitScript(() => localStorage.setItem('tiny-magic', JSON.stringify({ settings: { quality: 0 } })));
  return { context, page, problems: (voice && await fakeMicrophone(page), await open(page, { path, voice })) };
}
/** Starts a game with friends and gives back its code. */
export async function host(page: Page, name: string) {
  await page.getByRole('button', { name: 'Play with friends' }).click();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Start a new game' }).click();
  return (await page.getByTestId('code').textContent())!;
}
export async function join(page: Page, name: string, code: string) {
  await page.getByRole('button', { name: 'Play with friends' }).click();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('A friend’s code').fill(code);
  await page.getByRole('button', { name: 'Join', exact: true }).click();
}
export async function team(browser: Browser, names = ['Ada', 'Grace']) {
  const all = [];
  for (const _ of names) all.push(await computer(browser));
  const code = await host(all[0].page, names[0]);
  for (let i = 1; i < names.length; i++) {
    await join(all[i].page, names[i], code);
    await expect(all[i].page.getByTestId('code')).toHaveText(code);
  }
  return { all, code, pages: all.map(c => c.page) };
}
export async function startFight(pages: Page[]) {
  for (const page of pages) await page.getByRole('button', { name: 'I’m ready' }).click();
  for (const page of pages) await expect.poll(async () => (await world(page)).phase, { timeout: 10_000 }).toBe('fight');
}
/** Where this computer's wizard is, after its own menu has closed. */
export const me = async (page: Page) => (await world(page)).player as W;
export const friendsOf = async (page: Page) => { const w = await world(page); return (w.players as W[]).filter(p => p.id !== w.me); };
/** Walks to a spot using the keyboard. */
export const walkTo = (page: Page, x: number, z: number, near = 0.8) => page.evaluate(async ([x, z, near]) => {
  const tiny = (window as W).__tiny, key = (type: string) => document.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW' }));
  key('keydown');
  for (let i = 0; i < 400; i++) {
    const p = tiny.world.player;
    if (Math.hypot(p.x - x, p.z - z) < near) break;
    tiny.controls.aim = Math.atan2(x - p.x, p.z - z);
    await new Promise(done => setTimeout(done, 16));
  }
  key('keyup');
}, [x, z, near]);
