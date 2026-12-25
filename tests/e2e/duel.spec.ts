import { expect, test } from '@playwright/test';
import { open, practise, world, type W } from './game';
import { me, startFight, team } from './team';

test('a duel against a shadow: it fights back, and the result leads to another', async ({ page }) => {
  const problems = await open(page);
  await page.getByRole('button', { name: 'Duel a shadow' }).click();
  await page.getByRole('button', { name: 'Fierce' }).click();
  await expect(page.getByRole('button', { name: 'Fierce' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Casts fast')).toBeVisible();
  await page.getByRole('button', { name: 'Start the duel' }).click();
  await expect(page.getByTestId('cast')).toContainText('The Circle of Blades');
  await expect(page.getByTestId('golem-health')).toContainText('The shadow 100 / 100');
  let w = await world(page);
  expect(w).toMatchObject({ phase: 'fight', land: { place: 'duel' }, duel: { winner: null }, golem: { rival: 2 } });
  await expect.poll(async () => (await world(page)).player.hp, { timeout: 40_000 }).toBeLessThan(100);

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-status')).toContainText('The shadow');
  await expect(page.getByTestId('pause-status')).toContainText('Duel');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(async () => (await world(page)).paused).toBe(false);
  await page.evaluate(() => { const { world: w } = (window as W).__tiny; w.players[1].hp = 0.1; Object.assign(w.players[1], { x: 13, z: 0 }); w.time = 130; });
  await expect(page.getByRole('heading', { name: 'You win the duel' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Duel again' }).click();
  await expect.poll(async () => { const now = await world(page); return now.phase === 'fight' && now.time < 5; }).toBe(true);
  await page.evaluate(() => { const { world: w } = (window as W).__tiny; Object.assign(w.player, { hp: 0.1, x: 13, z: 0 }); w.time = 130; });
  await expect(page.getByRole('heading', { name: 'The shadow wins the duel' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Practice', exact: true }).click();
  w = await world(page);
  expect(w).toMatchObject({ phase: 'practice', duel: null, land: { place: 'training' } });
  expect(problems).toEqual([]);
});

test('a shadow is a character of its own, and can be chosen', async ({ page }) => {
  const problems = await open(page, { characters: true });
  await page.evaluate(() => { (window as W).__tiny.saved.build = { character: 'arlo', elements: ['fire', 'wind', 'storm'] }; });
  await page.getByRole('button', { name: 'Duel a shadow' }).click();
  await page.getByRole('group', { name: 'Whose shadow' }).getByRole('button', { name: 'Linden' }).click();
  await page.getByRole('button', { name: 'Start the duel' }).click();
  await expect(page.getByTestId('golem-health')).toContainText('Linden’s shadow');
  expect(problems).toEqual([]);
});

test('two friends fight each other: each looks at the other, hits count, and each hears how it ended', async ({ browser }) => {
  const { all, pages: [a, b] } = await team(browser);
  await a.getByTestId('duel').click();
  await expect(b.getByTestId('duel')).toHaveAttribute('aria-pressed', 'true');
  await startFight([a, b]);
  await expect(a.getByTestId('golem-health')).toContainText('Grace');
  await expect(b.getByTestId('golem-health')).toContainText('Ada');
  expect((await me(a)).z).toBeGreaterThan(8);
  expect((await me(b)).z).toBeLessThan(-8);
  expect(Math.abs(await b.evaluate(() => (window as W).__tiny.controls.aim))).toBeCloseTo(Math.PI, 1);
  await expect(a.getByTestId('friends')).toContainText('Rival');

  await b.evaluate(() => { const t = (window as W).__tiny; t.match.leave(); });
  await expect(a.getByRole('heading', { name: 'You win the duel' })).toBeVisible({ timeout: 10_000 });
  await expect(a.getByTestId('golem-health')).toBeHidden(); // nobody is left to show
  await a.getByRole('button', { name: 'Back to the lobby' }).click();
  await expect(a.getByTestId('members')).toBeVisible();
  const { time } = await world(a);
  await expect.poll(async () => { const w = await world(a); return w.duel === null && w.time !== time; }).toBe(true); // the game goes on behind the lobby
  expect(all.flatMap(c => c.problems)).toEqual([]);
});

test('four friends choose who fights with whom', async ({ browser }) => {
  const { all, pages } = await team(browser, ['Ada', 'Grace', 'Alan', 'Edsger']);
  await pages[0].getByTestId('duel').click();
  await expect(pages[3].getByText('Everyone fights everyone.')).toBeVisible();
  await pages[1].getByRole('button', { name: 'With Edsger' }).click();
  await expect(pages[3].getByRole('button', { name: 'With Grace' })).toHaveAttribute('aria-pressed', 'true');
  await expect(pages[0].getByText('Ada and Alan against Grace and Edsger.')).toBeVisible();
  await pages[0].setViewportSize({ width: 1280, height: 720 });
  await expect(pages[0].getByRole('button', { name: 'I’m ready' })).toBeInViewport({ ratio: 1 });
  await startFight(pages);
  expect((await world(pages[0])).players.map((p: W) => p.side)).toEqual([0, 1, 0, 1]);
  expect(all.flatMap(c => c.problems)).toEqual([]);
});

test('back in practice after a duel, a boss can be chosen again', async ({ page }) => {
  await open(page);
  await practise(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Duel a shadow' }).click();
  await page.getByRole('button', { name: 'Start the duel' }).click();
  await expect.poll(async () => (await world(page)).duel !== null).toBe(true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Choose a boss' }).click();
  await page.getByTestId('boss-card-dragon').getByRole('button', { name: 'Fight' }).click();
  await expect.poll(async () => (await world(page)).golem.boss).toBe('dragon');
  expect(await world(page)).toMatchObject({ duel: null, land: { place: 'dragon' } });
});

test('a second wizard brings no light of their own, which would make every surface anew and stop the picture', async ({ page }) => {
  await open(page);
  await practise(page);
  const lights = () => page.evaluate(() => { let n = 0; (window as W).__tiny.view.scene.traverseVisible((o: { isLight?: boolean }) => { if (o.isLight) n++; }); return n; });
  const alone = await lights();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Duel a shadow' }).click();
  await page.getByRole('button', { name: 'Start the duel' }).click();
  await expect.poll(async () => (await world(page)).players.length).toBe(2);
  await page.waitForTimeout(300);
  expect(await lights()).toBe(alone);
  // The one there is shines on whoever holds a spell, first of all on the player here.
  const glow = () => page.evaluate(() => { const { glow: g } = (window as W).__tiny.view; return { bright: g.intensity, x: g.position.x, z: g.position.z }; });
  await page.evaluate(() => { const { world: w } = (window as W).__tiny; w.players[1].staff = [{ kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 9 }]; w.players[1].stun = 9; });
  await expect.poll(async () => { const g = await glow(), { players } = await world(page); return g.bright > 0 && Math.hypot(g.x - players[1].x, g.z - players[1].z) < 1.5; }).toBe(true);
  await page.evaluate(() => { (window as W).__tiny.world.player.staff = [{ kind: 'storm', power: 1, size: 1, great: false, readyIn: 0, left: 9 }]; });
  await expect.poll(async () => { const g = await glow(), { player } = await world(page); return g.bright > 0 && Math.hypot(g.x - player.x, g.z - player.z) < 1.5; }).toBe(true);
});
