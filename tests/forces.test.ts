import { expect, test } from 'vitest';
import { Forces, type Felt } from '../src/view/forces';
import { createDuel, createWorld, type GameEvent, type World } from '../src/game/world';
import type { Effect } from '../src/game/effects';
import { MIX_IDS, SIGNATURES, SPELL_IDS, type SpellKind } from '../src/spells';

const effect = (kind: SpellKind, more: Partial<Effect> = {}): Effect => ({ id: 1, kind, x: 0, z: 0, angle: 0, age: 0, life: 4, power: 1, size: 1, stage: 0, by: 0, ...more });
const feel = (w: World, events: GameEvent[] = [], f = new Forces()): Felt => f.feel(w, events, 1 / 60);

test('a fireball that goes off throws things and burns the ground where it was', () => {
  const { blasts, stamps } = feel(createWorld('practice'), [{ type: 'explode', kind: 'fire', x: 3, z: -4 }]);
  expect(blasts).toMatchObject([{ x: 3, z: -4 }]);
  const mark = stamps.find(s => s.scorch > 0)!;
  expect(mark).toMatchObject({ x: 3, z: -4 });
  expect(mark.heat).toBeGreaterThan(0);
});

test('wind blows only the way it was cast, and only once', () => {
  const f = new Forces(), w = createWorld('practice');
  w.effects = [effect('wind', { angle: 1 })];
  expect(feel(w, [], f).blasts).toMatchObject([{ angle: 1 }]);
  expect(feel(w, [], f).blasts).toEqual([]);
});

test('frost whitens the ground in front of whoever cast it', () => {
  const w = createWorld('practice');
  w.effects = [effect('frost', { x: 0, z: 5 })];
  const white = feel(w).stamps.filter(s => s.frost > 0);
  expect(white.length).toBeGreaterThan(2);
  for (const s of white) expect(s.z).toBeLessThan(5);
});

test('every spell can be felt without an error, and its numbers make sense', () => {
  for (const kind of [...SPELL_IDS, ...MIX_IDS, ...SIGNATURES.map(s => s.id)]) {
    const f = new Forces(), w = createWorld('fight');
    w.effects = [effect(kind)];
    for (let i = 0; i < 30; i++) {
      w.effects[0].age += 1 / 60;
      const felt = feel(w, i === 10 ? [{ type: 'explode', kind, x: 1, z: 1 }] : [], f);
      for (const list of Object.values(felt)) for (const one of list) for (const v of Object.values(one)) if (typeof v === 'number') expect(Number.isFinite(v), kind).toBe(true);
    }
  }
});

test('a wizard who walks pushes with their own speed, and leaves a left and a right foot by turns', () => {
  const f = new Forces(), w = createWorld('practice'), feet: number[] = [];
  let push = feel(w, [], f).pushes[0];
  const x = w.player.x;
  for (let i = 0; i < 60; i++) {
    w.player.z -= 5 / 60;
    const felt = feel(w, [], f);
    push = felt.pushes[0];
    feet.push(...felt.stamps.filter(s => s.shape === 'foot').map(s => Math.sign(s.x - x)));
  }
  expect(push.vz).toBeCloseTo(-5, 0);
  expect(feet.length).toBeGreaterThan(5);
  for (let i = 1; i < feet.length; i++) expect(feet[i]).toBe(-feet[i - 1]);
});

test('a wizard who is suddenly somewhere else throws nothing about', () => {
  const f = new Forces(), w = createWorld('practice');
  feel(w, [], f);
  w.player.x += 9;
  const [push] = feel(w, [], f).pushes;
  expect(Math.hypot(push.vx, push.vz)).toBe(0);
});

test('a boss pushes and slams, the practice target and the rival’s stand-in do not', () => {
  const fight = createWorld('fight');
  expect(feel(fight).pushes.length).toBe(2);
  expect(feel(fight, [{ type: 'slam', x: 1, z: 2 }]).blasts).toMatchObject([{ x: 1, z: 2 }]);
  expect(feel(createWorld('practice')).pushes.length).toBe(1);
  const who = (id: number) => ({ id, slot: id - 1, name: '' });
  expect(feel(createDuel([who(1), who(2)], 0, false)).pushes.length).toBe(2);
});

test('a breath burns only what it reaches', () => {
  const w = createWorld('fight', 'dragon');
  w.golem!.angle = 0;
  const { blasts, stamps } = feel(w, [{ type: 'breath', x: 0, z: 0 }]);
  expect(blasts[0].half).toBeGreaterThan(0);
  expect(stamps.filter(s => s.scorch > 0).every(s => s.z < 0)).toBe(true);
});

test('looking at the world never changes it', () => {
  const f = new Forces(), w = createWorld('fight', 'dragon');
  w.effects = [effect('tornado'), effect('water', { id: 2 }), effect('fire', { id: 3 })];
  const before = JSON.stringify(w);
  for (let i = 0; i < 20; i++) feel(w, [{ type: 'slam', x: 0, z: 0 }, { type: 'enrage', boss: 'dragon' }, { type: 'dodge', who: w.me }], f);
  expect(JSON.stringify(w)).toBe(before);
});
