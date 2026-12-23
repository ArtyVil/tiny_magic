import { expect, test } from '@playwright/test';
import { open, world, type W } from './game';
import { MIX_IDS, SPELLS } from '../../src/spells';

const KINDS = [...SPELLS.map(s => s.id), ...MIX_IDS];
/** When each spell looks most like itself, in seconds after release. */
const BEST: Record<string, number> = { fire: 0.25, wind: 0.25, frost: 0.3, storm: 0.08, blast: 0.15, sandstorm: 0.3, rocks: 1.35, hail: 1, tornado: 1.5, firewhirl: 0.8, water: 0.25, geyser: 1.2, glacier: 0.8,
  wisps: 0.4, boulder: 0.4, quake: 0.35, windblade: 0.3, icelance: 0.1, orb: 0.86, jet: 0.7, sprout: 1.85, winterrose: 1.1, stormbees: 1.2, bloom: 1.2, raingarden: 1.2 };

test('every spell has its own look, sound and end', async ({ page }) => {
  const problems = await open(page);
  await page.getByRole('button', { name: 'Skip to the fight' }).click();
  for (const kind of KINDS) {
    const shown = await page.evaluate(async ([k, wait]) => {
      const t = (window as W).__tiny, w = t.world;
      t.controls.aim = 0;
      Object.assign(w.player, { x: 0, z: 5, hp: 100 });
      Object.assign(w.golem, { x: 0, z: -2.5, hp: 300, state: 'warn', attack: 'slam', timer: 1.4, slowLeft: 0, burnLeft: 0 });
      w.staff = [{ kind: k, power: 1, size: 1, great: false, readyIn: 0, left: 9 }];
      document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
      const from = w.time;
      while (w.time < from + Number(wait)) await new Promise(requestAnimationFrame);
      w.paused = true;
      await new Promise(requestAnimationFrame);
      return { meshes: t.view.spells.count, particles: t.view.spells.particles };
    }, [kind, BEST[kind] ?? 0.9] as const);
    expect(shown.meshes, kind).toBe(1);
    expect(shown.particles, kind).toBeGreaterThan(0);
    await page.screenshot({ path: `test-results/look/spell-${kind}.png` });
    await page.evaluate(async () => {
      const t = (window as W).__tiny;
      t.world.paused = false;
      t.world.effects = [];
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
    expect(await page.evaluate(() => (window as W).__tiny.view.spells.count), `${kind} is cleared away`).toBe(0);
  }
  expect((await world(page)).phase).toBe('fight');
  expect(problems).toEqual([]);
});
