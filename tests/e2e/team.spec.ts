import { expect, test } from '@playwright/test';
import { drawRune, open, practise, say, world, type W } from './game';
import { startBot } from './bot';
import { computer, friendsOf, host, join, me, startFight, team, walkTo } from './team';

test('a friend joins by link, and each sees the other arrive, walk and cast', async ({ browser }) => {
  const a = await computer(browser), code = await host(a.page, 'Ada');
  await expect(a.page.getByText('Waiting for a friend to join', { exact: true })).toBeVisible();
  const b = await computer(browser, `/#${code}`);
  await b.page.getByLabel('Your name').fill('Grace');
  await b.page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(b.page.getByTestId('members')).toContainText('Grace (you)');
  await expect(a.page.getByTestId('members')).toContainText('Grace');

  for (const { page } of [a, b]) await page.getByRole('button', { name: 'Practise first' }).click();
  await expect(a.page.getByTestId('friends')).toContainText('Not ready');
  const from = (await friendsOf(a.page))[0].x;
  await b.page.keyboard.down('KeyD');
  await b.page.waitForTimeout(700);
  await b.page.keyboard.up('KeyD');
  await expect.poll(async () => (await friendsOf(a.page))[0].x - from).toBeGreaterThan(2);
  await expect.poll(async () => Math.abs((await friendsOf(a.page))[0].x - (await me(b.page)).x)).toBeLessThan(0.01);

  await drawRune(b.page, 'triangle');
  await expect(b.page.getByTestId('cast')).toContainText('Fireball is ready');
  await expect.poll(async () => (await friendsOf(a.page))[0].staff.length).toBe(1);
  await b.page.evaluate(() => { const { controls, world } = (window as W).__tiny; controls.aim = Math.atan2(world.golem.x - world.player.x, world.player.z - world.golem.z); });
  await b.page.waitForTimeout(100);
  await b.page.keyboard.press('Space');
  await expect.poll(async () => (await world(a.page)).golem.hp).toBeLessThan(999);
  expect([...a.problems, ...b.problems]).toEqual([]);
});

test('wrong codes, full games and started fights are explained', async ({ browser }) => {
  const { all, code, pages } = await team(browser, ['A', 'B', 'C', 'D']);
  const late = await computer(browser);
  await join(late.page, 'Late', 'abc');
  await expect(late.page.getByRole('status').filter({ hasText: 'A code is 4 letters' })).toBeVisible();
  await late.page.getByLabel('A friend’s code').fill('ZZZZ');
  await late.page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(late.page.getByText('No game has that code')).toBeVisible();
  await late.page.getByLabel('A friend’s code').fill(code.toLowerCase());
  await late.page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(late.page.getByText('already has four wizards')).toBeVisible();
  await startFight(pages);
  expect((await world(pages[3])).golem.maxHp).toBe(1073);
  await late.page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(late.page.getByText('already started')).toBeVisible();
  expect(all.flatMap(c => c.problems)).toEqual([]);
});

test('opening a menu takes ready back, so the fight never starts behind one', async ({ browser }) => {
  const { pages: [a, b] } = await team(browser);
  for (const page of [a, b]) await page.getByRole('button', { name: 'I’m ready' }).click();
  await expect(a.getByTestId('lobby-status')).toContainText('The fight starts in');
  await b.keyboard.press('Escape');
  await expect(b.getByRole('heading', { name: 'Your game' })).toBeVisible();
  await a.waitForTimeout(3500);
  expect((await world(a)).phase).toBe('practice');
  await expect(a.getByTestId('lobby-status')).toContainText('Waiting for Grace');
  await b.getByRole('button', { name: 'Practise first' }).click();
  await b.waitForTimeout(200);
  await b.keyboard.press('Enter');
  await expect.poll(async () => (await world(a)).phase, { timeout: 8000 }).toBe('fight');
});

test('a fallen wizard is helped up by a friend, and a menu doesn’t pause the fight', async ({ browser }) => {
  const { pages: [a, b] } = await team(browser);
  await startFight([a, b]);
  await b.keyboard.press('Escape');
  await expect(b.getByRole('heading', { name: 'The fight goes on' })).toBeVisible();
  const { time } = await world(b);
  await expect.poll(async () => (await world(b)).time).toBeGreaterThan(time + 0.5);
  // Ada stands still until she falls. Grace keeps away in the meantime.
  await b.getByRole('button', { name: 'Back to the fight' }).click();
  await walkTo(b, 12, 4);
  await expect.poll(async () => (await me(a)).down || (await me(b)).down, { timeout: 90_000 }).toBe(true);
  const [fallen, friend] = (await me(a)).down ? [a, b] : [b, a];
  await expect(fallen.getByTestId('help')).toContainText('You are down');
  await drawRune(fallen, 'triangle');
  expect((await me(fallen)).staff).toEqual([]);
  await expect(friend.getByTestId('friends')).toContainText('Down. Needs help');
  const at = await me(fallen);
  await walkTo(friend, at.x, at.z);
  await expect(friend.getByTestId('help')).toContainText('Helping');
  await expect.poll(async () => (await me(fallen)).down, { timeout: 8000 }).toBe(false);
  expect((await me(fallen)).hp).toBeGreaterThan(0);
  await expect(fallen.getByTestId('help')).toBeHidden();
});

test('two wizards win a whole fight, see their own results and go back to the lobby', async ({ browser }) => {
  test.setTimeout(300_000);
  const { all, pages } = await team(browser);
  await startFight(pages);
  for (const page of pages) await startBot(page);
  const end = Date.now() + 240_000;
  while (Date.now() < end && (await world(pages[0])).phase === 'fight') await Promise.all(pages.map(async (page, i) => {
    const w = await world(page);
    if (w.player.down || w.player.castPause > 0 || w.player.staff.length) return page.waitForTimeout(80);
    await drawRune(page, (['triangle', 'zigzag', 'star'] as const)[Math.floor(Date.now() / 1000 + i) % 3]);
    await page.waitForTimeout(150);
  }));
  for (const page of pages) {
    await expect(page.getByRole('heading', { name: /The golem (falls|wins)/ })).toBeVisible({ timeout: 8000 });
    expect(Number(await page.locator('.stats dd').nth(1).textContent())).toBeGreaterThan(3);
  }
  console.log('result', await pages[0].locator('h2').textContent(), await pages[0].locator('.stats dd').first().textContent());
  for (const page of pages) await page.getByRole('button', { name: 'Back to the lobby' }).click();
  for (const page of pages) await expect(page.getByRole('heading', { name: 'Your game' })).toBeVisible();
  await pages[0].waitForTimeout(3000);
  for (const page of pages) await page.evaluate(() => clearInterval((window as W).bot));
  await startFight(pages);
  expect(all.flatMap(c => c.problems)).toEqual([]);
});

test('after a reload the same place is taken back, and leaving tells the others', async ({ browser }) => {
  const { pages: [a, b] } = await team(browser);
  await startFight([a, b]);
  const { id } = await me(b);
  await b.reload();
  await expect(b.getByRole('heading', { name: 'The fight goes on' })).toBeVisible();
  expect((await me(b)).id).toBe(id);
  await b.getByRole('button', { name: 'Leave the game' }).click();
  await expect(b.getByRole('button', { name: 'Start practice' })).toBeVisible();
  await expect.poll(async () => (await world(a)).players.length).toBe(1);
  expect((await world(a)).golem.maxHp).toBe(290);
  await b.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(async () => { const w = await world(b); return [w.online, w.paused]; }).toEqual([false, false]);
});

test('a lost connection is shown, held and recovered', async ({ browser }) => {
  const { pages: [a, b] } = await team(browser);
  await startFight([a, b]);
  await b.evaluate(() => { const m = (window as W).__tiny.match; m.server = 'ws://127.0.0.1:1'; m.socket.close(); });
  await expect(a.getByTestId('friends')).toContainText('Connection lost');
  await expect(b.getByTestId('lobby-status')).toContainText('Trying to get back');
  await b.evaluate(() => { (window as W).__tiny.match.server = 'ws://127.0.0.1:8787'; });
  await expect(a.getByTestId('friends')).not.toContainText('Connection lost', { timeout: 8000 });
  await expect(b.getByTestId('lobby-status')).toBeHidden();
});

test('without a match server, single player still works and the problem is explained', async ({ page }) => {
  await page.routeWebSocket(/8787/, ws => ws.close());
  await open(page);
  await page.getByRole('button', { name: 'Play with friends' }).click();
  await page.getByRole('button', { name: 'Start a new game' }).click();
  await expect(page.getByText('can’t be reached')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await practise(page);
});

test('a spoken chant works with friends, and only its result reaches them', async ({ browser }) => {
  const a = await computer(browser), code = await host(a.page, 'Ada'), b = await computer(browser, '/', true), sent: string[] = [];
  b.page.on('websocket', ws => ws.on('framesent', f => sent.push(String(f.payload))));
  await b.page.getByText('Voice is ready').waitFor({ timeout: 120_000 });
  await join(b.page, 'Grace', code);
  await b.page.getByRole('button', { name: 'Practise first' }).click();
  await b.page.keyboard.press('KeyE');
  await b.page.getByRole('button', { name: 'Allow microphone' }).click();
  await b.page.getByRole('button', { name: 'Resume' }).click();
  await b.page.waitForTimeout(500);
  await say(b.page, '0-fire');
  await expect(b.page.getByTestId('cast')).toContainText('Fireball is ready');
  await expect.poll(async () => (await friendsOf(a.page))[0].staff.length).toBe(1);
  expect(sent.filter(m => m.includes('"cast"'))).toHaveLength(1);
  expect(Math.max(...sent.map(m => m.length))).toBeLessThan(400);
});
