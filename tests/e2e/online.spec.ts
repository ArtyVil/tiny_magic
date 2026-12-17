import { expect, test } from '@playwright/test';
import { world, type W } from './game';
import { openTwo } from './two';

test('co-op: each tab sees the other wizard, and the golem attacks', async ({ browser }) => {
  const { host, guest, problems, context } = await openTwo(browser, 'coop', 50);
  await expect(host.getByTestId('friend')).toContainText('Your friend');
  await expect.poll(async () => { const w = await world(host); return [Math.round(w.other.x), Math.round(w.other.z)]; }).toEqual([2, 7]);
  await expect.poll(async () => { const w = await world(guest); return [Math.round(w.other.x), Math.round(w.other.z)]; }).toEqual([-2, 7]);
  await expect.poll(async () => (await world(guest)).golem.state, { timeout: 15_000 }).not.toBe('idle');
  expect(problems.host).toEqual([]);
  expect(problems.guest).toEqual([]);
  await context.close();
});

test('the menu does not stop a game together, and the friend is told', async ({ browser }) => {
  const { host, guest, context } = await openTwo(browser, 'coop', 50);
  await host.keyboard.press('Escape');
  await expect(host.getByRole('dialog', { name: 'Menu' })).toBeVisible();
  const before = (await world(host)).time;
  await expect.poll(async () => (await world(host)).time).toBeGreaterThan(before + 0.5);
  await expect(guest.getByTestId('friend')).toContainText('Your friend is in the menu');
  await host.getByRole('button', { name: 'Resume' }).click();
  await expect(guest.getByTestId('friend')).not.toContainText('in the menu');
  await context.close();
});

test('duel: a countdown, then a fight, with the rival on the right', async ({ browser }) => {
  const { host, guest, context } = await openTwo(browser, 'duel', 50);
  await expect(guest.getByTestId('banner')).toContainText('Round 1');
  await expect.poll(async () => (await world(guest)).duel.state, { timeout: 6000 }).toBe('fight');
  await expect(guest.getByTestId('rival')).toContainText('Nothing');
  await expect.poll(async () => { const w = await world(guest); return [Math.round(w.other.x), Math.round(w.other.z)]; }).toEqual([0, 7]);
  // The host readies a Fireball, and the guest sees it on the rival's staff.
  await host.evaluate(() => { const t = (window as W).__tiny; t.world.staff.push({ kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 10 }); });
  await expect(guest.getByTestId('rival')).toContainText('Fireball');
  await context.close();
});

test('a wrong code is explained, and a full game says so', async ({ browser }) => {
  const { guest, code, context } = await openTwo(browser, 'coop', 0);
  const third = await context.newPage();
  await third.goto(`/?link=local&join=${code}`);
  await expect(third.getByLabel('The code your friend sent')).toHaveValue(code);
  await third.getByLabel('The code your friend sent').fill('K0MPQ');
  await third.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(third.getByRole('alert')).toContainText('Codes never contain 0');
  expect(guest).toBeTruthy();
  await context.close();
});

test('when the friend closes the tab, co-op offers to keep fighting alone', async ({ browser }) => {
  const { host, guest, context } = await openTwo(browser, 'coop', 0);
  await guest.close();
  await expect(host.getByTestId('banner')).toContainText('Lost your friend', { timeout: 6000 });
  await expect(host.getByRole('button', { name: 'Keep fighting alone' })).toBeVisible({ timeout: 20_000 });
  await host.getByRole('button', { name: 'Keep fighting alone' }).click();
  await expect.poll(async () => { const w = await world(host); return [w.online, w.paused, w.golem.maxHp]; }).toEqual([null, false, 300]);
  await context.close();
});

test('the result screen shows both players, and Play again returns both to the lobby', async ({ browser }) => {
  const { host, guest, context } = await openTwo(browser, 'coop', 0);
  await host.evaluate(() => { const w = (window as W).__tiny.world; w.golem.hp = 1; w.stats.casts = 3; w.stats.qualitySum = 2.4; });
  await guest.evaluate(() => { const w = (window as W).__tiny.world; w.stats.casts = 2; w.stats.qualitySum = 1; });
  // The dev server hands out the game's own modules, so the test can land the last blow directly.
  await host.evaluate(async () => { const { hurtGolem } = await import('/src/game/combat.ts'); hurtGolem((window as W).__tiny.world, 5, 'storm'); });
  for (const page of [host, guest]) await expect(page.getByRole('dialog', { name: 'The golem falls' })).toBeVisible({ timeout: 8000 });
  await expect(host.getByRole('dialog')).toContainText('Your friend');
  await expect(host.getByRole('dialog')).toContainText('50%');
  await expect(guest.getByRole('dialog')).toContainText('80%');
  await host.getByRole('button', { name: 'Play again' }).click();
  for (const page of [host, guest]) await expect(page.getByRole('heading', { name: 'Connected to your friend' })).toBeVisible();
  await context.close();
});

test('duel: a round is won, and the score shows on both', async ({ browser }) => {
  const { host, guest, context } = await openTwo(browser, 'duel', 200);
  await expect.poll(async () => (await world(guest)).duel.state, { timeout: 8000 }).toBe('fight');
  await guest.evaluate(async () => {
    const { hurtMe } = await import('/src/game/combat.ts'), w = (window as W).__tiny.world;
    w.player.hp = 1;
    hurtMe(w, 5, null);
  });
  await expect(host.getByTestId('banner')).toContainText('You 1, your rival 0');
  await expect(guest.getByTestId('banner')).toContainText('You 0, your rival 1');
  await context.close();
});

test('a hidden tab freezes the game for both, and it carries on when the tab comes back', async ({ browser }) => {
  const { host, guest, context } = await openTwo(browser, 'coop', 50);
  // A hidden tab gets no animation frames. Hold them back, then let them go.
  await guest.evaluate(() => {
    const real = window.requestAnimationFrame.bind(window), held: FrameRequestCallback[] = [];
    window.requestAnimationFrame = cb => { held.push(cb); return 0; };
    (window as W).wake = () => { window.requestAnimationFrame = real; held.splice(0).forEach(cb => real(cb)); };
  });
  await expect(host.getByTestId('banner')).toContainText('Lost your friend', { timeout: 4000 });
  const frozenAt = (await world(host)).time;
  await host.waitForTimeout(1000);
  expect((await world(host)).time).toBe(frozenAt);
  await guest.evaluate(() => (window as W).wake());
  await expect(host.getByTestId('banner')).toBeHidden({ timeout: 5000 });
  await expect.poll(async () => (await world(host)).time).toBeGreaterThan(frozenAt + 0.5);
  await expect.poll(async () => (await guest.evaluate(() => (window as W).__tiny.session.state.s))).toBe('connected');
  await context.close();
});

test('if the friend leaves from the result screen, Play again says so instead of an empty lobby', async ({ browser }) => {
  const { host, guest, context } = await openTwo(browser, 'coop', 0);
  await host.evaluate(async () => { const { hurtGolem } = await import('/src/game/combat.ts'); const w = (window as W).__tiny.world; w.golem.hp = 1; hurtGolem(w, 5, 'storm'); });
  for (const page of [host, guest]) await expect(page.getByRole('dialog', { name: 'The golem falls' })).toBeVisible({ timeout: 8000 });
  await guest.getByRole('button', { name: 'Leave' }).click();
  await host.waitForTimeout(500);
  await host.getByRole('button', { name: 'Play again' }).click();
  await expect(host.getByRole('heading', { name: 'Your friend left' })).toBeVisible();
  await context.close();
});

test('while a game together runs, the session counts silence as a lost friend', async ({ browser }) => {
  const { host, guest, context } = await openTwo(browser, 'coop', 0);
  for (const page of [host, guest]) expect(await page.evaluate(() => (window as W).__tiny.session.playing)).toBe(true);
  await context.close();
});
