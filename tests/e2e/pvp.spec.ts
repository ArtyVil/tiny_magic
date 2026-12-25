import { expect, test, type Page } from '@playwright/test';
import { world, type W } from './game';
import { computer, me, startFight } from './team';

const lookFor = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'PvP', exact: true }).click();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Find an opponent' }).click();
  await expect(page.getByRole('heading', { name: 'PvP' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'I’m ready' })).toBeVisible();
};
const codeOf = (page: Page) => page.evaluate(() => (window as W).__tiny.match.code as string);
const others = async (page: Page) => { const w = await world(page); return (w.players as W[]).filter(p => p.id !== w.me).map(p => p.name); };

test('two players who look for an opponent find each other, duel, and one goes on to somebody else', async ({ browser }) => {
  const a = await computer(browser), b = await computer(browser);
  await lookFor(a.page, 'Ada');
  await expect(a.page.getByText('Looking for an opponent…')).toBeVisible();
  await expect(a.page.getByRole('button', { name: 'Find another opponent' })).toBeHidden();
  await expect(a.page.getByTestId('code')).toHaveCount(0);
  await a.page.getByRole('button', { name: 'I’m ready' }).click(); // practises while waiting
  await expect(a.page.getByTestId('lobby-status')).toHaveText('PvP. Looking for an opponent');

  await lookFor(b.page, 'Grace');
  await expect(a.page.getByTestId('cast')).toContainText('Grace is here to duel you');
  await expect(b.page.getByTestId('members')).toContainText('Ada');
  await b.page.getByRole('button', { name: 'I’m ready' }).click();
  for (const { page } of [a, b]) await expect.poll(async () => { const w = await world(page); return [w.phase, w.land.place]; }, { timeout: 10_000 }).toEqual(['fight', 'duel']);

  await b.page.evaluate(() => (window as W).__tiny.match.leave());
  await expect(a.page.getByRole('heading', { name: 'You win the duel' })).toBeVisible({ timeout: 10_000 });
  await a.page.getByRole('button', { name: 'Back to the lobby' }).click();
  await expect.poll(() => others(a.page), { timeout: 10_000 }).toEqual([]);
  await expect(a.page.getByText('Looking for an opponent…')).toBeVisible();

  const c = await computer(browser);
  await lookFor(c.page, 'Eve');
  await expect.poll(() => others(a.page), { timeout: 15_000 }).toEqual(['Eve']);
  await expect(a.page.getByRole('button', { name: 'Find another opponent' })).toBeVisible();
  await startFight([a.page, c.page]);
  for (const d of [a, b, c]) { expect(d.problems).toEqual([]); await d.context.close(); }
});

test('two who ended up waiting in different rooms are brought together', async ({ browser }) => {
  const all = [await computer(browser), await computer(browser), await computer(browser), await computer(browser)], [a, b, c, d] = all.map(x => x.page);
  await lookFor(a, 'Ada');
  await lookFor(b, 'Grace');
  await expect.poll(() => others(a)).toEqual(['Grace']);
  await lookFor(c, 'Eve');
  await lookFor(d, 'Dan');
  await expect.poll(() => others(c)).toEqual(['Dan']);
  expect(await codeOf(a)).not.toBe(await codeOf(c));
  for (const page of [b, d]) await page.getByRole('button', { name: 'Leave the game' }).click(); // two are left, each alone
  await expect.poll(() => others(a), { timeout: 20_000 }).toEqual(['Eve']);
  await expect.poll(() => others(c)).toEqual(['Ada']);
  expect(await codeOf(a)).toBe(await codeOf(c));
  await startFight([a, c]);
  for (const x of all) { expect(x.problems).toEqual([]); await x.context.close(); }
});

test('a friend is invited straight to a duel', async ({ browser }) => {
  const a = await computer(browser), b = await computer(browser);
  await a.page.getByRole('button', { name: 'PvP', exact: true }).click();
  await a.page.getByLabel('Your name').fill('Ada');
  await a.page.getByRole('button', { name: 'Invite a friend' }).click();
  const code = (await a.page.getByTestId('code').textContent())!;
  await expect(a.page.getByTestId('duel')).toHaveAttribute('aria-pressed', 'true');
  await b.page.getByRole('button', { name: 'PvP', exact: true }).click();
  await b.page.getByLabel('Your name').fill('Grace');
  await b.page.getByLabel('A friend’s code').fill(code);
  await b.page.getByRole('button', { name: 'Join', exact: true }).click();
  await startFight([a.page, b.page]);
  expect((await world(a.page)).duel).toMatchObject({ winner: null });
  expect((await me(b.page)).name).toBe('Grace');
  for (const d of [a, b]) { expect(d.problems).toEqual([]); await d.context.close(); }
});
