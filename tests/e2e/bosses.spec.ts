import { expect, test } from '@playwright/test';
import { BOSSES } from '../../src/game/bosses';
import { BOSS_LIST } from '../../src/game/elements';
import { bossesMade, countLinks, links, open, world, type W } from './game';
import { host, join, computer } from './team';

test.describe.configure({ mode: 'parallel' });

for (const boss of BOSS_LIST) test(`the ${BOSSES[boss].name} can be picked from the menu, and all it does is drawn without a problem`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tiny-magic', JSON.stringify({ settings: { quality: 2 } }))); // on its own it may change halfway
  await countLinks(page);
  const problems = await open(page);
  await bossesMade(page);
  await page.getByRole('button', { name: 'Choose a boss' }).click();
  await page.getByTestId(`boss-card-${boss}`).getByRole('button', { name: 'Fight' }).click();
  await expect.poll(async () => { const w = await world(page); return [w.phase, w.paused, w.golem.boss]; }).toEqual(['fight', false, boss]);
  await expect(page.getByText(BOSSES[boss].name, { exact: false }).first()).toBeVisible();
  const before = await links(page);
  for (const attack of ['slam', 'throw', 'breath', BOSSES[boss].fight.rush ?? 'charge']) for (const enraged of [false, true]) {
    if (attack === 'breath' && !BOSSES[boss].fight.breath.range) continue;
    await page.evaluate(([attack, enraged]) => {
      const { world: w } = (window as W).__tiny, p = w.player;
      Object.assign(p, { x: 0, z: 8, hp: 100 });
      Object.assign(w.golem, { attack, enraged, state: 'warn', timer: 0.25, spot: attack === 'breach' ? { x: 2, z: 3 } : null });
    }, [attack, enraged] as const);
    await expect.poll(async () => (await world(page)).golem.state).toBe('rest');
  }
  expect(await links(page) - before, 'surfaces prepared in the middle of the fight').toBe(0);
  // A hit lights it up for a moment only.
  const light = () => page.evaluate(b => {
    return (window as W).__tiny.view.boss(b).skin.emissiveIntensity as number;
  }, boss);
  await page.evaluate(() => {
    const { world: w, view } = (window as W).__tiny;
    Object.assign(w.golem, { hp: w.golem.maxHp, enraged: false, state: 'rest', timer: 99, soakLeft: 0, slowLeft: 0, burnLeft: 0, tide: 0, tideIn: 99 });
    view.react([{ type: 'golem-hit', kind: 'stone', amount: 5, scale: 1 }], w.me, w);
  });
  await expect.poll(light, { timeout: 4000 }).toBeLessThan(0.05);
  // And it falls.
  await page.evaluate(() => { const { world: w } = (window as W).__tiny; w.golem.hp = 0; w.phase = 'won'; });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 8000 });
  expect(problems).toEqual([]);
});

test('the tide comes up on screen, and a Frost spell takes it away', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Choose a boss' }).click();
  await page.getByTestId('boss-card-kraken').getByRole('button', { name: 'Fight' }).click();
  await expect.poll(async () => (await world(page)).paused).toBe(false);
  const level = () => page.evaluate(() => (window as W).__tiny.view.boss('kraken').level as number);
  expect(await level()).toBeLessThan(0.02);
  await page.evaluate(() => { Object.assign((window as W).__tiny.world.golem, { state: 'rest', timer: 99, tideIn: 0.01 }); });
  await expect(page.getByText('High tide!')).toBeVisible();
  await expect.poll(level).toBeGreaterThan(0.4);
  await page.evaluate(() => { (window as W).__tiny.world.staff.push({ kind: 'frost', power: 1, size: 1, great: false, readyIn: 0, left: 9 }); });
  await page.mouse.click(640, 360);
  await expect(page.getByText('The tide freezes')).toBeVisible();
  await expect.poll(level, { timeout: 8000 }).toBeLessThan(0.05);
});

test('a boss that comes between the camera and the wizard turns see-through until it is out of the way', async ({ page }) => {
  await open(page);
  const fight = async (boss: string) => {
    await page.getByTestId(`boss-card-${boss}`).getByRole('button', { name: 'Fight' }).click();
    await expect.poll(async () => { const w = await world(page); return [w.golem.boss, w.paused]; }).toEqual([boss, false]);
  };
  const put = (z: number) => page.evaluate(z => {
    const { world: w, controls } = (window as W).__tiny;
    Object.assign(w.player, { x: 0, z: 2 });
    Object.assign(w.golem, { x: 0, z, state: 'rest', timer: 99 });
    controls.aim = 0;
  }, z);
  const skin = (boss: string) => page.evaluate(b => { const { transparent, opacity } = (window as W).__tiny.view.boss(b).skin; return { transparent, opacity: Math.round(opacity * 10) / 10 }; }, boss);
  await page.getByRole('button', { name: 'Choose a boss' }).click();
  await fight('kraken');
  await put(-6);
  await expect.poll(() => skin('kraken')).toEqual({ transparent: false, opacity: 1 });
  await put(5);
  await expect.poll(() => skin('kraken')).toEqual({ transparent: true, opacity: 0.2 });
  await put(-6);
  await expect.poll(() => skin('kraken')).toEqual({ transparent: false, opacity: 1 });
  await put(5);
  await expect.poll(() => skin('kraken')).toEqual({ transparent: true, opacity: 0.2 });
  await page.keyboard.press('Escape'); // a new fight with another boss leaves nothing faded behind
  await page.getByRole('button', { name: 'Choose a boss' }).click();
  await fight('dragon');
  await expect.poll(() => skin('kraken')).toEqual({ transparent: false, opacity: 1 });
});

test('a team can pick any of the bosses in the lobby, even on a small screen', async ({ browser }) => {
  const a = await computer(browser), b = await computer(browser);
  await a.page.setViewportSize({ width: 667, height: 375 });
  await join(b.page, 'Grace', await host(a.page, 'Ada'));
  for (const boss of BOSS_LIST) {
    const pick = a.page.getByTestId(`boss-${boss}`);
    await pick.click();
    await expect(b.page.getByTestId(`boss-${boss}`)).toHaveAttribute('aria-pressed', 'true');
    const box = (await pick.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(667);
  }
  await a.page.screenshot({ path: 'test-results/lobby-small.png' });
  await b.page.screenshot({ path: 'test-results/lobby.png' });
});
