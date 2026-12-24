import { expect, test, type Browser, type Page } from '@playwright/test';
import { drawRune, open, world, type W } from './game';
import { friendsOf, host, join, me, walkTo } from './team';
import { CHARACTERS } from '../../src/game/characters';
import { kitOf, loadout, type Build } from '../../src/game/loadout';
import { castOf, type CastId } from '../../src/spells';

/** One more computer, where this character was chosen before. */
async function computer(browser: Browser, build: Build | null, path = '/') {
  const context = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await context.newPage();
  await page.addInitScript(d => { if (!localStorage.getItem('tiny-magic')) localStorage.setItem('tiny-magic', d); }, JSON.stringify({ settings: { quality: 0 }, build }));
  return { context, page, problems: await open(page, { path, characters: true }) };
}
const ARLO: Build = { character: 'arlo', elements: ['fire', 'wind', 'storm'] }, LINDEN: Build = { character: 'linden', elements: ['nature', 'stone', 'water'] }, SABLE: Build = { character: 'sable', elements: ['frost', 'water', 'storm'] };
/** Draws a spell until the staff holds it. The dice are rolled by the server, so a cast may fizzle. */
async function hold(page: Page, id: CastId) {
  await expect(async () => {
    if (!(await me(page)).staff.some((s: W) => s.kind === id)) await drawRune(page, castOf(id).rune, 100);
    await expect.poll(async () => (await me(page)).staff.some((s: W) => s.kind === id), { timeout: 3000 }).toBe(true);
  }).toPass({ timeout: 40_000 });
}
/** Lets go of the spell on top until the staff is empty. */
const letGo = (page: Page) => expect(async () => {
  await page.keyboard.press('Space');
  await expect.poll(async () => (await me(page)).staff.length, { timeout: 1500 }).toBe(0);
}).toPass({ timeout: 20_000 });

test('friends see who the others play, and a change shows up for everyone', async ({ browser }) => {
  const a = await computer(browser, ARLO), code = await host(a.page, 'Ada'), b = await computer(browser, LINDEN, `/#${code}`);
  await b.page.getByLabel('Your name').fill('Grace');
  await b.page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(b.page.getByTestId('members')).toContainText('Arlo, skirmisher, with Fire, Wind and Lightning');
  await expect(a.page.getByTestId('members')).toContainText('Linden, guardian, with');
  expect((await friendsOf(a.page))[0].maxHp).toBe(loadout(kitOf(LINDEN))!.maxHp);

  await b.page.getByRole('button', { name: 'Change character' }).click();
  await b.page.getByRole('group', { name: 'Wizards' }).getByRole('button', { name: /Wick/ }).click();
  await b.page.getByRole('button', { name: 'Play as Wick' }).click();
  await expect(b.page.getByTestId('code')).toHaveText(code);
  await expect(a.page.getByTestId('members')).toContainText('Wick, tinkerer, with');
  await expect.poll(async () => (await me(b.page)).kit).toBe(kitOf({ character: 'wick', elements: CHARACTERS.wick.start }));
  await b.page.reload();
  await expect(b.page.getByTestId('code')).toHaveText(code);
  expect((await me(b.page)).kit).toBe(kitOf({ character: 'wick', elements: CHARACTERS.wick.start }));
  await b.page.getByRole('button', { name: 'Practise first' }).click();
  await expect(b.page.locator('[data-spell=lantern]')).toBeVisible();
  await a.page.getByRole('button', { name: 'Practise first' }).click();
  await expect(a.page.getByTestId('friends')).toContainText('Grace, Wick');
  expect([...a.problems, ...b.problems]).toEqual([]);
});

test('someone who follows a link without a character chooses one, and then joins', async ({ browser }) => {
  const a = await computer(browser, ARLO), code = await host(a.page, 'Ada'), b = await computer(browser, null, `/#${code}`);
  await b.page.getByLabel('Your name').fill('Grace');
  await b.page.getByRole('button', { name: 'Join', exact: true }).click();
  await b.page.getByRole('group', { name: 'Wizards' }).getByRole('button', { name: /Sable/ }).click();
  await b.page.getByRole('button', { name: 'Join as Sable' }).click();
  await expect(b.page.getByTestId('code')).toHaveText(code);
  await expect(a.page.getByTestId('members')).toContainText('Grace');
  await expect(a.page.getByTestId('members')).toContainText('Sable, controller');
  expect([...a.problems, ...b.problems]).toEqual([]);
});

test('a Blade dash, Bark skin and Rewind all work with friends', async ({ browser }) => {
  test.setTimeout(240_000);
  const a = await computer(browser, ARLO), b = await computer(browser, LINDEN), c = await computer(browser, SABLE), pages = [a.page, b.page, c.page];
  const code = await host(a.page, 'Ada');
  await join(b.page, 'Grace', code);
  await join(c.page, 'Joan', code);
  await expect(a.page.getByTestId('members')).toContainText('Sable');
  for (const p of pages) await p.getByRole('button', { name: 'Practise first' }).click();

  // Ada dashes: their own computer moves them at once, and the server agrees.
  await hold(a.page, 'dash');
  await a.page.evaluate(() => { (window as W).__tiny.controls.aim = Math.PI / 2; });
  await a.page.waitForTimeout(300);
  const from = await me(a.page);
  await letGo(a.page);
  await expect.poll(async () => (await me(a.page)).x - from.x).toBeGreaterThan(4);
  await a.page.waitForTimeout(500);
  const seen = (await friendsOf(b.page)).find(p => p.name === 'Ada')!;
  expect(Math.abs(seen.x - (await me(a.page)).x)).toBeLessThan(0.05);

  // Grace's bark covers Joan, who stands near.
  await walkTo(c.page, 1.5, 7);
  await walkTo(b.page, 2.5, 7);
  await hold(b.page, 'barkskin');
  await letGo(b.page);
  await expect.poll(async () => (await world(c.page)).effects.filter((e: W) => e.kind === 'barkskin').length).toBeGreaterThan(0);

  // Joan walks off and is put back where they stood.
  await hold(c.page, 'rewind');
  const stood = await me(c.page);
  await c.page.waitForTimeout(3200);
  await c.page.evaluate(() => { (window as W).__tiny.controls.aim = -Math.PI / 2; });
  await c.page.keyboard.down('KeyW');
  await c.page.waitForTimeout(900);
  await c.page.keyboard.up('KeyW');
  expect(Math.abs((await me(c.page)).x - stood.x)).toBeGreaterThan(2);
  await letGo(c.page);
  await expect.poll(async () => Math.hypot((await me(c.page)).x - stood.x, (await me(c.page)).z - stood.z)).toBeLessThan(1);

  // A spell that is cooling down is refused by the same rules, and says so.
  await drawRune(b.page, castOf('barkskin').rune);
  await expect(b.page.getByTestId('cast')).toContainText('isn’t ready');
  await startFightFromPractice(pages);
  expect((await me(b.page)).ready.heartwood).toBeGreaterThan(10);
  expect([...a.problems, ...b.problems, ...c.problems]).toEqual([]);
});

async function startFightFromPractice(pages: Page[]) {
  for (const p of pages) await p.keyboard.press('Enter');
  for (const p of pages) await expect.poll(async () => (await world(p)).phase, { timeout: 12_000 }).toBe('fight');
}
