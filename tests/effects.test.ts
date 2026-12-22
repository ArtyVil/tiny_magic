import { beforeEach, expect, test } from 'vitest';
import { AFFINITY } from '../src/game/elements';
import { SKIN } from '../src/game/mechanics';
import { blocked, hitPlayer, hurtGolem } from '../src/game/combat';
import { DAMAGE, release, stepEffects } from '../src/game/effects';
import { DUMMY_HEALTH, GOLEM_HEALTH } from '../src/game/golem';
import { createWorld, type World } from '../src/game/world';
import type { SpellKind } from '../src/spells';

const HP = GOLEM_HEALTH;
// These tests measure the spells themselves, so the golem takes ordinary damage from every element. tests/elements.test.ts covers the weaknesses.
beforeEach(() => {
  for (const id of Object.keys(AFFINITY.golem) as (keyof typeof AFFINITY.golem)[]) AFFINITY.golem[id] = 1;
  SKIN.armored = SKIN.cracked = 1; // no stoneskin either; tests/mechanics.test.ts covers it
});
/** A golem that stands still `distance` ahead of the player. */
function arena(distance = 3, side = 0): World {
  const w = createWorld('fight');
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  Object.assign(w.golem!, { x: side, z: 6 - distance });
  return w;
}
function use(w: World, kind: SpellKind, o: { power?: number; size?: number; aim?: number } = {}) {
  w.staff = [{ kind, power: o.power ?? 1, size: o.size ?? 1, great: false, readyIn: 0, left: 5 }];
  release(w, o.aim ?? 0);
  return w;
}
function run(w: World, seconds: number) {
  for (let t = 0; t < seconds - 1e-6; t += 0.02) stepEffects(w, 0.02);
  return w;
}
const lost = (w: World) => HP - w.golem!.hp;
const away = (w: World) => Math.hypot(w.golem!.x - w.player.x, w.golem!.z - w.player.z);
const types = (w: World) => w.events.map(e => e.type);

test('fire flies out, explodes, then burns', () => {
  const w = use(arena(8), 'fire');
  run(w, 0.2);
  expect(lost(w)).toBe(0);
  run(w, 0.4);
  expect(lost(w)).toBeGreaterThanOrEqual(DAMAGE.fire);
  expect(lost(w)).toBeLessThan(DAMAGE.fire + 1);
  run(w, 4);
  expect(lost(w)).toBeCloseTo(DAMAGE.fire + 6, 0);
});

test('stone blocks from the front only, for 5 seconds, and follows where the player looks', () => {
  const w = use(arena(), 'stone');
  const front = { x: 0, z: 0 }, behind = { x: 0, z: 12 }, beside = { x: 8, z: 6 };
  expect([front, behind, beside].map(p => blocked(w, p))).toEqual([true, false, false]);
  w.player.aim = Math.PI;
  expect([front, behind].map(p => blocked(w, p))).toEqual([false, true]);
  run(w, 4.9);
  expect(blocked(w, behind)).toBe(true);
  run(w, 0.2);
  expect(blocked(w, behind)).toBe(false);
});

test('wind pushes the golem back and turns rocks around', () => {
  const w = arena(4);
  w.rocks.push({ id: 99, x: 0, z: 1, dx: 0, dz: 1, friendly: false, left: 3 });
  run(use(w, 'wind'), 0.7);
  expect(away(w)).toBeCloseTo(9, 0);
  expect(w.rocks[0]).toMatchObject({ friendly: true });
  expect(w.rocks[0].dz).toBeLessThan(0);
});

test('wind makes the golem drop a rock, and staggers it against the edge', () => {
  const holding = arena(4);
  Object.assign(holding.golem!, { state: 'warn', attack: 'throw', timer: 1 });
  expect(run(use(holding, 'wind'), 0.5).golem!.attack).toBeNull();
  const edge = arena(3);
  edge.player.z = -9;
  Object.assign(edge.golem!, { z: -12, state: 'warn', attack: 'slam', timer: 1 });
  expect(run(use(edge, 'wind'), 0.5).golem!.attack).toBeNull();
});

test('frost slows for 4 seconds and stops a charge', () => {
  const w = arena(5);
  Object.assign(w.golem!, { state: 'attack', attack: 'charge', timer: 1 });
  run(use(w, 'frost'), 0.1);
  expect(lost(w)).toBe(DAMAGE.frost);
  expect(w.golem).toMatchObject({ speedScale: 0.5, attack: null });
  run(w, 3.8);
  expect(w.golem!.speedScale).toBe(0.5);
  run(w, 0.3);
  expect(w.golem!.speedScale).toBe(1);
});

test('storm hits at once and interrupts a warning', () => {
  const w = arena(12);
  Object.assign(w.golem!, { state: 'warn', attack: 'slam', timer: 1 });
  use(w, 'storm');
  expect(lost(w)).toBe(DAMAGE.storm);
  expect(w.golem).toMatchObject({ state: 'rest', attack: null });
  expect(types(w)).toContain('interrupted');
});

test('steam hides the player inside it for 6 seconds', () => {
  const w = run(use(arena(), 'steam'), 5.9), steam = w.effects[0];
  expect(Math.hypot(steam.x - w.player.x, steam.z - w.player.z)).toBeLessThan(5);
  expect(run(w, 0.2).effects).toEqual([]);
});

test('lava wall burns the golem while it touches', () => {
  expect(lost(run(use(arena(4), 'lavawall'), 1))).toBeCloseTo(8, 0);
  expect(lost(run(use(arena(9), 'lavawall'), 1))).toBe(0);
});

test('fire whirl moves forward and burns what it reaches', () => {
  const w = use(arena(8), 'firewhirl');
  expect(lost(run(w, 0.5))).toBe(0);
  run(w, 2);
  expect(lost(w)).toBeGreaterThan(5);
  expect(w.effects[0].z).toBeCloseTo(6 - 10, 0);
});

test('blast is strong, short and forward', () => {
  expect(lost(use(arena(4), 'blast'))).toBe(22);
  expect(lost(use(arena(7), 'blast'))).toBe(0);
  expect(lost(use(arena(3), 'blast', { aim: Math.PI }))).toBe(0);
});

test('ice wall slows the golem and stops rocks', () => {
  const w = use(arena(4), 'icewall');
  w.rocks.push({ id: 99, x: 0, z: 2, dx: 0, dz: 1, friendly: false, left: 3 });
  run(w, 0.1);
  expect(w.golem!.speedScale).toBe(0.5);
  expect(w.rocks).toEqual([]);
});

test('blizzard slows and slightly hurts an area', () => {
  const w = run(use(arena(8), 'blizzard'), 5.1);
  expect(lost(w)).toBeCloseTo(10, 0);
  expect(run(use(arena(8), 'blizzard'), 1).golem!.speedScale).toBe(0.5);
});

test('hail is six small hits over two seconds', () => {
  const w = run(use(arena(8), 'hail'), 0.9);
  expect(lost(w)).toBeGreaterThan(0);
  expect(lost(w)).toBeLessThan(24);
  expect(lost(run(w, 1.5))).toBe(24);
});

test('sandstorm pushes and interrupts', () => {
  const w = arena(4);
  Object.assign(w.golem!, { state: 'warn', attack: 'charge', timer: 1 });
  run(use(w, 'sandstorm'), 0.5);
  expect(w.golem!.attack).toBeNull();
  expect(away(w)).toBeCloseTo(8, 0);
});

test('falling rocks land after a delay, inside the marked circle only', () => {
  const w = run(use(arena(8), 'rocks'), 1.4);
  expect(lost(w)).toBe(0);
  expect(lost(run(w, 0.2))).toBe(28);
  const moved = run(use(arena(8), 'rocks'), 1);
  moved.golem!.x = 8;
  expect(lost(run(moved, 1))).toBe(0);
});

test('tornado pulls the golem in, then holds it', () => {
  const w = arena(8);
  use(w, 'tornado');
  const eye = { x: w.effects[0].x, z: w.effects[0].z };
  w.golem!.x += 5;
  run(w, 3.1);
  expect(Math.hypot(w.golem!.x - eye.x, w.golem!.z - eye.z)).toBeLessThan(1);
  expect(w.golem!.state).toBe('held');
  expect(lost(w)).toBe(8);
  expect(run(w, 1.1).golem!.state).not.toBe('held');
});

test.each(['frost', 'storm', 'blast', 'lavawall', 'blizzard', 'hail', 'rocks', 'tornado', 'firewhirl', 'wind', 'sandstorm'] as SpellKind[])(
  '%s does nothing to a golem far behind the player', kind => {
    const w = arena(-7.5);
    w.player.z = -3;
    w.golem!.z = 12;
    run(use(w, kind), 5);
    expect(lost(w)).toBe(0);
    expect(w.golem).toMatchObject({ x: 0, z: 12, speedScale: 1 });
  });

test('half power halves damage, duration and push', () => {
  expect(lost(use(arena(4), 'storm', { power: 0.5 }))).toBe(DAMAGE.storm / 2);
  expect(lost(run(use(arena(4), 'fire', { power: 0.5 }), 5))).toBeCloseTo((DAMAGE.fire + 6) / 2);
  expect(blocked(run(use(arena(), 'stone', { power: 0.5 }), 2.6), { x: 0, z: 0 })).toBe(false);
  expect(away(run(use(arena(4), 'wind', { power: 0.5 }), 1))).toBeCloseTo(6.5, 0);
});

test('great size reaches further', () => {
  expect(lost(use(arena(6.5), 'blast'))).toBe(0);
  expect(lost(use(arena(6.5), 'blast', { size: 1.5 }))).toBe(22);
});

test('the practice dummy never moves, never falls and recovers', () => {
  const w = createWorld('practice'), { x, z } = w.golem!;
  Object.assign(w.player, { x, z: z + 3 });
  for (let i = 0; i < 20; i++) use(w, 'blast');
  run(use(w, 'wind'), 1);
  run(use(w, 'tornado'), 5);
  expect(w.golem).toMatchObject({ x, z, hp: DUMMY_HEALTH });
  expect(w.phase).toBe('practice');
});

test('a hit landing in the same moment as the win cannot turn it into a loss', () => {
  const w = arena();
  w.player.hp = 5;
  hurtGolem(w, HP, 'fire');
  hitPlayer(w, 20, w.golem!);
  expect(w.phase).toBe('won');
  expect(w.player.hp).toBe(5);
  expect(types(w)).not.toContain('lost');
});

test.each(['lavawall', 'blizzard'] as const)('%s damage follows the power of the spell', kind => {
  const hurt = (power: number) => {
    const w = use(arena(2.5), kind, { power });
    return lost(run(w, 1));
  };
  expect(hurt(1)).toBeGreaterThan(0);
  expect(hurt(0.5)).toBeCloseTo(hurt(1) / 2, 1);
});
