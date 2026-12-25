import { expect, test } from '@playwright/test';
import { bossesMade, countLinks, open, practise, world, type W } from './game';
import { MIX_IDS, SIGNATURES, SPELLS } from '../../src/spells';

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

test('no spell makes the graphics card prepare a new kind of surface, which can hold up a frame', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tiny-magic', JSON.stringify({ settings: { quality: 2 } }))); // on its own it may turn shadows off halfway
  await countLinks(page);
  await open(page);
  await practise(page);
  await bossesMade(page);
  await page.waitForTimeout(500);
  const kinds = [...KINDS, ...SIGNATURES.map(s => s.id)];
  const prepared = await page.evaluate(async all => {
    const w = window as W, { world, controls } = w.__tiny, frames = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, found: Record<string, number> = {};
    for (const kind of all) {
      const before = w.links;
      Object.assign(world.player, { staff: [{ kind, power: 1, size: 1, great: false, readyIn: 0, left: 9 }], castPause: 0, x: 0, z: 5 });
      controls.aim = 0;
      await frames(2);
      controls.castAll();
      await frames(24);
      if (w.links > before) found[kind] = w.links - before;
    }
    return found;
  }, kinds);
  expect(prepared).toEqual({});
});

test('lowering the graphics quality saves work without holding up a frame', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tiny-magic', JSON.stringify({ settings: { quality: 2 } }));
    const w = window as W, gl = WebGL2RenderingContext.prototype as W;
    Object.assign(w, { links: 0, draws: 0 });
    for (const [name, count] of [['linkProgram', 'links'], ['drawElements', 'draws'], ['drawArrays', 'draws'], ['drawElementsInstanced', 'draws']]) {
      const old = gl[name];
      gl[name] = function (...a: unknown[]) { w[count]++; return old.apply(this, a); };
    }
  });
  await open(page);
  await practise(page);
  await bossesMade(page);
  await page.waitForTimeout(500);
  const found = await page.evaluate(async () => {
    const w = window as W, { view } = w.__tiny, links = w.links, draws: number[] = [];
    for (const level of [2, 1, 0]) {
      view.setQuality(level);
      await new Promise(requestAnimationFrame);
      const before = w.draws;
      for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
      draws.push((w.draws - before) / 10);
    }
    return { prepared: w.links - links, draws };
  });
  expect(found.prepared).toBe(0);
  expect(found.draws[1]).toBeLessThan(found.draws[0] * 0.8); // the shadows are not drawn any more
  expect(found.draws[2]).toBeLessThanOrEqual(found.draws[1] + 1); // small things drift into view
});
