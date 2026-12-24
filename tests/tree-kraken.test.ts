import { expect, test } from 'vitest';
import { ahead, distance, hitPlayer, hurtGolem, pushGolem, swiftness } from '../src/game/combat';
import { release, stepEffects } from '../src/game/effects';
import { BREACH_LOCK, BREACH_RADIUS, LANE_LENGTH, WARNING, lanesOf, type Attack } from '../src/game/golem';
import { MOST_SAPLINGS, PLANT_EVERY, SAPLING_HEALS, SAPLING_ROOTS, TIDE_EVERY, TIDE_RISES, TIDE_SECONDS, WADING, flooded } from '../src/game/mechanics';
import { ARENA_RADIUS, createWorld, step, type Input, type World } from '../src/game/world';
import type { SpellKind } from '../src/spells';
import { seeded } from './helpers';

const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
/** A fight with a resting boss, so it only does what its mechanic does. */
function arena(boss: 'tree' | 'kraken', far = 8): World {
  const w = createWorld('fight', boss);
  Object.assign(w.golem!, { x: 0, z: 0, state: 'rest', timer: 99 });
  Object.assign(w.player, { x: 0, z: far, aim: 0 });
  return w;
}
function run(w: World, seconds: number, input: Partial<Input> = {}) {
  const types: string[] = [];
  for (let t = 0; t < seconds - 1e-6; t += 0.02) types.push(...step(w, 0.02, { ...still, ...input }, () => 0.99).map(e => e.type));
  return types;
}
const use = (w: World, kind: SpellKind) => release(w, w.player.aim, { kind, power: 1, size: 1, great: false, readyIn: 0, left: 9 });
const warn = (w: World, attack: Attack, timer = WARNING[attack as keyof typeof WARNING]) => Object.assign(w.golem!, { state: 'warn', attack, timer });

// --- The ancient tree ---

test('the tree stands in the middle and nothing moves it', () => {
  const w = createWorld('fight', 'tree');
  expect(w.golem).toMatchObject({ x: 0, z: 0 });
  run(w, 20);
  expect(w.golem).toMatchObject({ x: 0, z: 0 });
  const calm = arena('tree', 4);
  pushGolem(calm, calm.player, 5);
  use(calm, 'wind');
  use(calm, 'water');
  use(calm, 'tornado');
  run(calm, 2);
  expect(distance(calm.golem!, { x: 0, z: 0 })).toBe(0);
});

test('the tree never charges, and its long reach is roots', () => {
  const seen = new Set<string>();
  const w = createWorld('fight', 'tree');
  const random = seeded(3);
  for (let i = 0; i < 6000; i++) {
    w.player.hp = 100;
    for (const e of step(w, 0.02, still, random)) if (e.type === 'warn') seen.add(e.attack as string);
  }
  expect([...seen].sort()).toEqual(['breath', 'roots', 'throw']);
});

test('saplings sprout away from the tree and heal it, a little at a time and never past full', () => {
  const w = arena('tree');
  w.golem!.hp = 250; // still calm
  expect(run(w, PLANT_EVERY + 0.1)).toContain('planted');
  expect(w.golem!.saplings).toHaveLength(2);
  for (const s of w.golem!.saplings) {
    expect(distance(s, w.golem!)).toBeGreaterThan(5);
    expect(Math.hypot(s.x, s.z)).toBeLessThan(ARENA_RADIUS - 0.6);
  }
  expect(w.golem!.hp).toBe(250); // they have to take root first
  run(w, SAPLING_ROOTS);
  const before = w.golem!.hp;
  run(w, 2);
  expect(w.golem!.hp - before).toBeCloseTo(2 * 2 * SAPLING_HEALS, 0);
  w.golem!.hp = w.golem!.maxHp - 0.1;
  run(w, 1);
  expect(w.golem!.hp).toBe(w.golem!.maxHp);
});

test('walking over a sapling tramples it', () => {
  const w = arena('tree');
  w.golem!.plantIn = 0.01;
  run(w, 0.1);
  const [first] = w.golem!.saplings;
  Object.assign(w.player, { x: first.x, z: first.z });
  expect(run(w, 0.1)).toContain('trampled');
  expect(w.golem!.saplings).toHaveLength(1);
});

test.each(['fire', 'boulder', 'windblade', 'quake'] as const)('%s clears a sapling it reaches', kind => {
  const w = arena('tree', 13);
  w.golem!.saplings = [{ id: 1, x: 8, z: 8, age: 5 }];
  Object.assign(w.player, { x: 12, z: 5, aim: 0 });
  const away = { x: 8 - 12, z: 8 - 5 };
  w.player.aim = Math.atan2(away.x, -away.z);
  use(w, kind);
  run(w, 1.2, { aim: w.player.aim });
  expect(w.golem!.saplings).toEqual([]);
});

test('a healing bloom does not harm a sapling', () => {
  const w = arena('tree', 13);
  w.golem!.saplings = [{ id: 1, x: 2, z: 13, age: 5 }];
  use(w, 'bloom');
  run(w, 0.5);
  expect(w.golem!.saplings).toHaveLength(1);
});

test('a burning tree cannot heal, and water puts the fire out so it can', () => {
  const w = arena('tree');
  Object.assign(w.golem!, { hp: 200, saplings: [{ id: 1, x: 9, z: 0, age: 9 }], burnLeft: 5, burnPower: 0 });
  run(w, 1);
  expect(w.golem!.hp).toBeCloseTo(200);
  use(w, 'water');
  run(w, 1.5);
  const now = w.golem!.hp;
  run(w, 1);
  expect(w.golem!.hp).toBeGreaterThan(now);
});

test('there are never more saplings than the most, and an angry tree plants three at once', () => {
  const w = arena('tree');
  w.golem!.enraged = true;
  w.golem!.plantIn = 0.01;
  run(w, 0.1);
  expect(w.golem!.saplings).toHaveLength(3);
  run(w, PLANT_EVERY * 5);
  expect(w.golem!.saplings.length).toBeLessThanOrEqual(MOST_SAPLINGS);
});

test('roots burst along three lanes that stay where they were first shown, and hurt only wizards on them', () => {
  const hitAt = (angle: number, enraged = false) => {
    const w = arena('tree');
    w.golem!.angle = Math.PI; // towards the player
    w.golem!.enraged = enraged;
    warn(w, 'roots');
    step(w, 0.02, still, () => 0.5);
    Object.assign(w.player, ahead(w.golem!, Math.PI + angle, 8));
    run(w, WARNING.roots + 0.1);
    return w.player.hp < 100;
  };
  const lanes = arena('tree');
  warn(lanes, 'roots');
  expect(lanesOf(lanes.golem!)).toHaveLength(3);
  expect(hitAt(0)).toBe(true);
  expect(hitAt(0.3)).toBe(false); // between two lanes
  expect(hitAt(0.6)).toBe(true);
  expect(hitAt(1.2)).toBe(false);
  expect(hitAt(1.2, true)).toBe(true); // five lanes when enraged
  expect(LANE_LENGTH).toBeGreaterThanOrEqual(ARENA_RADIUS);
});

test('a dodge, a Shield or a quake answers the roots', () => {
  const dodge = arena('tree');
  warn(dodge, 'roots', 0.1);
  dodge.player.dodge.left = 0.3;
  run(dodge, 0.3);
  expect(dodge.player.hp).toBe(100);
  const shield = arena('tree');
  warn(shield, 'roots', 0.2);
  use(shield, 'stone');
  run(shield, 0.4);
  expect(shield.player.hp).toBe(100);
  const quake = arena('tree', 5);
  warn(quake, 'roots', 1);
  use(quake, 'quake');
  expect(quake.golem!.attack).toBeNull();
});

test('a Fire whirl is caught in the tree’s branches and keeps burning it, but sweeps past the kraken', () => {
  const total = (boss: 'tree' | 'kraken', power = 1) => {
    const w = arena(boss, 7), before = w.golem!.hp;
    release(w, 0, { kind: 'firewhirl', power, size: 1, great: false, readyIn: 0, left: 9 });
    run(w, 9);
    return before - w.golem!.hp;
  };
  expect(total('tree')).toBeGreaterThan(30);
  expect(total('kraken')).toBeLessThan(15);
  expect(total('tree', 1.5) / total('tree')).toBeCloseTo(1.5, 1); // a stronger one burns hotter, not longer as well
});

// --- The tide kraken ---

test('the tide rises after a warning, slows wizards while it lasts, and goes down again', () => {
  const w = arena('kraken');
  expect(run(w, TIDE_EVERY + 0.1)).toContain('tide');
  expect(flooded(w.golem!)).toBe(false); // still rising
  expect(swiftness(w, w.player)).toBe(1);
  run(w, TIDE_RISES);
  expect(flooded(w.golem!)).toBe(true);
  expect(swiftness(w, w.player)).toBe(WADING);
  const from = w.player.x;
  run(w, 1, { moveX: 1 });
  expect(w.player.x - from).toBeCloseTo(5 * WADING, 0);
  run(w, TIDE_SECONDS);
  expect(flooded(w.golem!)).toBe(false);
  expect(swiftness(w, w.player)).toBe(1);
  expect(TIDE_RISES).toBeGreaterThanOrEqual(1.5);
});

test('a tailwind carries a wizard over the water', () => {
  const w = arena('kraken');
  w.golem!.tide = TIDE_SECONDS;
  use(w, 'tailwind');
  expect(swiftness(w, w.player)).toBeCloseTo(1.4);
});

test.each(['frost', 'icelance', 'snowman', 'blizzard'] as const)('%s freezes the tide away', kind => {
  const w = arena('kraken');
  w.golem!.tide = TIDE_SECONDS;
  use(w, kind);
  expect(w.events.map(e => e.type)).toContain('tidefrozen');
  expect(flooded(w.golem!)).toBe(false);
  const dry = arena('kraken');
  use(dry, kind);
  expect(dry.events.map(e => e.type)).not.toContain('tidefrozen');
});

test('other spells leave the tide alone', () => {
  const w = arena('kraken');
  w.golem!.tide = TIDE_SECONDS;
  use(w, 'fire');
  use(w, 'storm');
  expect(flooded(w.golem!)).toBe(true);
});

test('lightning hits the kraken harder while the tide is in', () => {
  const lost = (tide: number) => {
    const w = arena('kraken');
    w.golem!.tide = tide;
    run(w, 0.04);
    const before = w.golem!.hp;
    hurtGolem(w, 10, 'storm');
    return before - w.golem!.hp;
  };
  expect(lost(0)).toBeCloseTo(15);
  expect(lost(TIDE_SECONDS)).toBeCloseTo(22.5);
});

test('the kraken dives and comes up under a wizard who stands still', () => {
  const w = arena('kraken', 9);
  warn(w, 'breach');
  w.golem!.spot = { x: 0, z: 9 };
  expect(run(w, WARNING.breach + 0.1)).toContain('player-hit');
  expect(distance(w.golem!, w.player)).toBeLessThan(3);
});

test('its ring follows a wizard at first and then stops, so there is time to step out', () => {
  expect(5 * BREACH_LOCK).toBeGreaterThan(BREACH_RADIUS); // walking speed is enough on dry ground
  const w = arena('kraken', 9);
  warn(w, 'breach');
  w.golem!.spot = { x: 0, z: 9 };
  Object.assign(w.player, { x: 6, z: 6 });
  run(w, WARNING.breach - BREACH_LOCK);
  const locked = { ...w.golem!.spot! };
  expect(distance(locked, { x: 0, z: 9 })).toBeGreaterThan(2);
  run(w, BREACH_LOCK - 0.1, { moveX: 1 });
  expect(distance(w.golem!.spot!, locked)).toBeLessThan(0.2);
});

test('stepping away, a dodge or frost answers the breach', () => {
  const step1 = arena('kraken', 9);
  warn(step1, 'breach', 0.5);
  step1.golem!.spot = { x: 5, z: 9 };
  expect(run(step1, 0.8)).not.toContain('player-hit');
  const dodge = arena('kraken', 9);
  warn(dodge, 'breach', 0.1);
  dodge.golem!.spot = { x: 0, z: 9 };
  dodge.player.dodge.left = 0.3;
  run(dodge, 0.3);
  expect(dodge.player.hp).toBe(100);
  const frost = arena('kraken', 6);
  warn(frost, 'breach', 1);
  frost.golem!.spot = { x: 0, z: 6 };
  use(frost, 'frost');
  expect(frost.golem!.attack).toBeNull();
});

test('a snowman is dived at instead of the wizard, and bursts', () => {
  const w = arena('kraken', 9);
  use(w, 'snowman');
  const man = w.effects[0];
  Object.assign(w.golem!, { state: 'walk', next: 'breach', timer: 1 });
  run(w, WARNING.breach + 0.3);
  expect(man.stage).toBe(1);
  expect(w.player.hp).toBe(100);
});

// --- Both ---

test('a practice target of either boss has no saplings and no tide', () => {
  for (const boss of ['tree', 'kraken'] as const) {
    const w = createWorld('practice', boss);
    Object.assign(w.golem!, { plantIn: 0.01, tideIn: 0.01 });
    run(w, 3);
    expect(w.golem!.saplings).toEqual([]);
    expect(flooded(w.golem!)).toBe(false);
  }
});

test('the other bosses never plant, flood or freeze', () => {
  for (const boss of ['golem', 'dragon', 'titan', 'roc'] as const) {
    const w = createWorld('fight', boss);
    Object.assign(w.golem!, { state: 'rest', timer: 99, plantIn: 0.01, tideIn: 0.01 });
    run(w, 3);
    expect(w.golem!.saplings).toEqual([]);
    expect(flooded(w.golem!)).toBe(false);
  }
  const w = arena('tree');
  hitPlayer(w, 5, w.golem!);
  expect(w.player.chill).toBe(0);
});

test('a wind gust stops a breath while it builds, as the spellbook says', () => {
  const w = createWorld('fight', 'dragon');
  Object.assign(w.golem!, { x: 0, z: 0 });
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  warn(w, 'breath', 1);
  use(w, 'wind');
  stepEffects(w, 0.02);
  expect(w.golem!.attack).toBeNull();
});

test('a wizard caught by the breach is thrown back in front of the kraken, so it never comes up between them and the camera', () => {
  for (const way of [0, 1, 2.5, -2]) {
    const w = arena('kraken'), from = { x: 0, z: 0 };
    Object.assign(w.player, ahead(from, way, 8));
    const facing = Math.atan2(from.x - w.player.x, w.player.z - from.z);
    Object.assign(w.golem!, { state: 'warn', attack: 'breach', timer: WARNING.breach, spot: { x: w.player.x, z: w.player.z } });
    run(w, WARNING.breach + 0.1, { aim: facing });
    expect(w.player.hp).toBeLessThan(100);
    const g = w.golem!, front = (g.x - w.player.x) * Math.sin(facing) - (g.z - w.player.z) * Math.cos(facing);
    expect(front, `from ${way}`).toBeGreaterThan(1); // it is still ahead of them
  }
});
