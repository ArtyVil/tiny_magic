import { beforeEach, expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { hitPlayer, hurtGolem } from '../src/game/combat';
import { release } from '../src/game/effects';
import { AFFINITY } from '../src/game/elements';
import { CHILL_SECONDS, CRACKED_SECONDS, FREEZE_SECONDS, HEAT_RADIUS, MARK_DAMAGE, MARK_EVERY, MARK_RADIUS, MARK_WARNING, SKIN } from '../src/game/mechanics';
import { cast, createWorld, step, type Input, type World } from '../src/game/world';
import type { BossId } from '../src/game/elements';

const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
const run = (w: World, seconds: number, input: Partial<Input> = {}) => {
  const types: string[] = [];
  for (let t = 0; t < seconds; t += 0.02) types.push(...step(w, 0.02, { ...still, ...input }, () => 0.99).map(e => e.type));
  return types;
};
/** A fight with a boss that is resting a given distance ahead of the wizard, so it only does what its mechanic does. */
function arena(boss: BossId, distance = 8): World {
  const w = createWorld('fight', boss);
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  Object.assign(w.golem!, { x: 0, z: 6 - distance, state: 'rest', timer: 99 });
  return w;
}
const score: CastScore = { kind: 'judged', spell: 'fire', quality: 1, mix: null, great: false, hits: [], swapped: [] };
beforeEach(() => { SKIN.armored = 0.6; SKIN.cracked = 1.25; AFFINITY.golem.fire = AFFINITY.golem.storm = 1; });

test('the golem’s stoneskin takes 40% off every hit, until a rock turned back at it cracks the skin', () => {
  const w = arena('golem');
  const before = w.golem!.hp;
  hurtGolem(w, 10, 'storm');
  expect(before - w.golem!.hp).toBeCloseTo(6);
  expect(w.events.find(e => e.type === 'golem-hit')).toMatchObject({ armored: true });
  w.rocks.push({ id: 99, x: 0, z: -1.2, dx: 0, dz: -1, friendly: true, left: 2, by: 1 });
  const hp = w.golem!.hp;
  const types = run(w, 0.1);
  expect(types).toContain('cracked');
  expect(hp - w.golem!.hp).toBeCloseTo(20 * 1.25); // the rock itself hits the cracked skin
  expect(w.golem!.crackedLeft).toBeGreaterThan(CRACKED_SECONDS - 0.5);
  const cracked = w.golem!.hp;
  hurtGolem(w, 10, 'storm');
  expect(cracked - w.golem!.hp).toBeCloseTo(12.5);
});

test('the skin grows back after the crack, and a practice dummy never has it', () => {
  const w = arena('golem');
  w.golem!.crackedLeft = CRACKED_SECONDS;
  run(w, CRACKED_SECONDS + 0.2);
  expect(w.golem!.crackedLeft).toBe(0);
  const before = w.golem!.hp;
  hurtGolem(w, 10, 'storm');
  expect(before - w.golem!.hp).toBeCloseTo(6);
  const dummy = createWorld('practice', 'golem');
  const hp = dummy.golem!.hp;
  hurtGolem(dummy, 10, 'storm');
  expect(hp - dummy.golem!.hp).toBeCloseTo(10);
});

test('only the golem has stoneskin', () => {
  for (const boss of ['dragon', 'titan', 'roc'] as const) {
    const w = arena(boss);
    const before = w.golem!.hp;
    hurtGolem(w, 10, 'storm');
    expect(before - w.golem!.hp, boss).toBeCloseTo(10 * (boss === 'dragon' ? 1 : boss === 'titan' ? 1 : 0.65));
  }
});

test('the dragon’s heat burns a wizard who stands close, not one who stands back, and soaking it puts the fire out', () => {
  const close = arena('dragon', HEAT_RADIUS - 1);
  run(close, 3);
  expect(100 - close.player.hp).toBeGreaterThanOrEqual(4);
  const far = arena('dragon', HEAT_RADIUS + 3);
  run(far, 3);
  expect(far.player.hp).toBe(100);
  const wet = arena('dragon', HEAT_RADIUS - 1);
  wet.golem!.soakLeft = 10;
  run(wet, 3);
  expect(wet.player.hp).toBe(100);
});

test('the dragon’s heat reaches further when it is enraged', () => {
  const w = arena('dragon', HEAT_RADIUS + 1);
  w.golem!.hp = w.golem!.maxHp / 2 - 1;
  run(w, 4);
  expect(w.player.hp).toBeLessThan(100);
});

test('the titan’s frostbite chills on the first hit, and freezes on a second one while still chilled', () => {
  const w = arena('titan', 4);
  hitPlayer(w, 5, w.golem!, w.player);
  expect(w.player.chill).toBeCloseTo(CHILL_SECONDS);
  expect(w.player.frozen).toBe(0);
  hitPlayer(w, 5, w.golem!, w.player);
  expect(w.player.frozen).toBeCloseTo(FREEZE_SECONDS);
  expect(w.events.map(e => e.type)).toEqual(expect.arrayContaining(['chilled', 'frozen']));
  const later = arena('titan', 4);
  hitPlayer(later, 5, later.golem!, later.player);
  run(later, CHILL_SECONDS + 0.5);
  hitPlayer(later, 5, later.golem!, later.player);
  expect(later.player.frozen).toBe(0); // the cold had worn off
});

test('a frozen wizard cannot cast or release, and thaws after a moment', () => {
  const w = arena('titan');
  w.player.frozen = FREEZE_SECONDS;
  expect(cast(w, score, () => 0.1).outcome).toBeNull();
  expect(w.staff).toHaveLength(0);
  w.staff = [{ kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 12 }];
  run(w, 0.5, { release: true });
  expect(w.staff).toHaveLength(1);
  run(w, FREEZE_SECONDS);
  expect(w.player.frozen).toBe(0);
  expect(cast(w, score, () => 0.1).outcome).toBe('work');
});

test('other bosses do not freeze', () => {
  for (const boss of ['golem', 'dragon', 'roc'] as const) {
    const w = arena(boss, 4);
    hitPlayer(w, 5, w.golem!, w.player);
    hitPlayer(w, 5, w.golem!, w.player);
    expect(w.player.chill + w.player.frozen, boss).toBe(0);
  }
});

test('the roc marks where a wizard stands, and a bolt lands there after more than 1.5 seconds', () => {
  expect(MARK_WARNING).toBeGreaterThanOrEqual(1.5);
  const w = arena('roc');
  w.golem!.markIn = 0.01;
  const types = run(w, 0.1);
  expect(types).toContain('marked');
  expect(w.golem!.marks).toHaveLength(1);
  expect(w.golem!.marks[0]).toMatchObject({ x: 0, z: 6 });
  const hp = w.player.hp;
  run(w, MARK_WARNING - 0.3);
  expect(w.player.hp).toBe(hp); // not yet
  const bolts = run(w, 0.5);
  expect(bolts).toContain('bolt');
  expect(hp - w.player.hp).toBe(MARK_DAMAGE);
});

test('stepping out of the ring, or dodging, avoids the bolt', () => {
  const out = arena('roc');
  out.golem!.markIn = 0.01;
  run(out, 0.1);
  Object.assign(out.player, { x: MARK_RADIUS + 1 });
  run(out, MARK_WARNING + 0.5);
  expect(out.player.hp).toBe(100);
  const dodged = arena('roc');
  dodged.golem!.markIn = 0.01;
  run(dodged, 0.1);
  run(dodged, MARK_WARNING - 0.35);
  dodged.player.dodge.left = 0.5;
  run(dodged, 0.6);
  expect(dodged.player.hp).toBe(100);
});

test('the roc marks every wizard, and again after a while, and the marks go away', () => {
  const w = arena('roc');
  expect(w.golem!.markIn).toBe(MARK_EVERY);
  w.golem!.markIn = 0.01;
  run(w, MARK_WARNING + 1);
  expect(w.golem!.marks).toHaveLength(0);
  expect(w.golem!.markIn).toBeGreaterThan(0);
});

test('a practice target has no mechanics, and a boss mechanic stops with the fight', () => {
  const dummy = createWorld('practice', 'roc');
  dummy.golem!.markIn = 0.01;
  run(dummy, 0.5);
  expect(dummy.golem!.marks).toHaveLength(0);
  const w = arena('roc');
  release(w, 0, { kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 5 });
  expect(w.player.hp).toBe(100);
});
