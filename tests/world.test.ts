import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { ARENA_RADIUS, cast, createWorld, step, type Input, type World } from '../src/game/world';
import type { MixId, SpellId } from '../src/spells';

const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
const score = (quality: number, o: { spell?: SpellId; mix?: MixId; great?: boolean } = {}): CastScore =>
  ({ kind: 'judged', spell: o.spell ?? 'fire', quality, mix: o.mix ?? null, great: o.great ?? false, hits: [], swapped: [] });
const retry: CastScore = { kind: 'retry', reason: 'no-words' };
const never = () => 0.999999;
/** Runs the world for a while in normal frames. */
function run(w: World, seconds: number, input: Partial<Input> = {}) {
  const events = [];
  for (let t = 0; t < seconds - 1e-6; t += 0.02) events.push(...step(w, 0.02, { ...still, ...input }, Math.random));
  return events.map(e => e.type);
}

test('a good cast waits on the staff for 12 seconds', () => {
  const w = createWorld('practice');
  expect(cast(w, score(1), never)).toMatchObject({ outcome: 'work', kind: 'fire' });
  expect(w.staff[0]).toMatchObject({ kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 12 });
  run(w, 11.9);
  expect(w.staff).not.toEqual([]);
  expect(run(w, 0.2)).toContain('expired');
  expect(w.staff).toEqual([]);
});

test('a click releases the ready spell once', () => {
  const w = createWorld('practice');
  expect(run(w, 0.02, { release: true })).not.toContain('release');
  cast(w, score(1), never);
  expect(run(w, 0.02, { release: true })).toContain('release');
  expect(w.staff).toEqual([]);
  expect(w.effects.map(e => e.kind)).toEqual(['fire']);
});

test('a great spell is 50% stronger and larger but needs one more second', () => {
  const w = createWorld('practice');
  cast(w, score(1, { great: true }), never);
  expect(w.staff[0]).toMatchObject({ power: 1.5, size: 1.5, readyIn: 1, left: 12 });
  run(w, 0.9, { release: true });
  expect(w.staff).not.toEqual([]);
  run(w, 0.2, { release: true });
  expect(w.staff).toEqual([]);
});

test('a weak cast has half power', () => {
  const w = createWorld('practice');
  expect(cast(w, score(0.75), () => 0.8).outcome).toBe('weak');
  expect(w.staff[0]).toMatchObject({ kind: 'fire', power: 0.5, size: 1 });
});

test('a changed cast becomes the mixed spell and is discovered once', () => {
  const w = createWorld('practice');
  for (let i = 0; i < 2; i++) expect(cast(w, score(0.95, { mix: 'steam' }), never)).toMatchObject({ outcome: 'altered', kind: 'steam' });
  expect(w.staff[0]?.kind).toBe('steam');
  expect(w.stats.found).toEqual(['steam']);
});

test('a fizzle keeps the held spell and pauses casting', () => {
  const w = createWorld('practice');
  cast(w, score(1, { spell: 'frost' }), never);
  expect(w.staff[0]?.kind).toBe('frost');
  expect(cast(w, score(0.1), never).outcome).toBe('fizzle');
  expect(w.staff[0]?.kind).toBe('frost');
  expect(w.player.castPause).toBe(1);
  const before = structuredClone(w);
  expect(cast(w, score(1), never)).toMatchObject({ outcome: null, odds: null });
  expect(w).toEqual(before);
  run(w, 1.02);
  expect(cast(w, score(1), never).outcome).toBe('work');
});

test('a free retry costs nothing and only counts retries in a row', () => {
  const w = createWorld('practice');
  cast(w, score(1), never);
  const before = structuredClone(w);
  expect(cast(w, retry, never)).toEqual({ score: retry, odds: null, outcome: null, kind: null, replaced: null });
  cast(w, retry, never);
  expect(w).toEqual({ ...before, stats: { ...before.stats, retriesInRow: 2 } });
  cast(w, score(1), never);
  expect(w.stats.retriesInRow).toBe(0);
});

test('casts and accuracy are counted', () => {
  const w = createWorld('practice');
  cast(w, score(1), never);
  cast(w, score(0.6), () => 0);
  expect(w.stats).toMatchObject({ casts: 2, qualitySum: 1.6 });
});

test('a misfire goes off at the feet and can hurt but never defeat the player', () => {
  const w = createWorld('fight'), misfire = () => 0.2; // past the 10% that works
  expect(cast(w, score(0.3), misfire).outcome).toBe('misfire');
  expect(w.effects[0]).toMatchObject({ kind: 'fire', power: 0.25, x: w.player.x, z: w.player.z });
  expect(w.player.hp).toBe(95);
  w.player.hp = 1;
  cast(w, score(0.3), misfire);
  run(w, 2);
  expect(w.player.hp).toBe(1);
  expect(w.phase).toBe('fight');
});

test('nobody can leave the arena', () => {
  for (const [moveX, moveZ] of [[1, 0], [0, 1], [0, -1], [-1, 1]]) {
    const w = createWorld('practice');
    for (let i = 0; i < 600; i++) {
      step(w, 0.1, { ...still, moveX, moveZ, dodge: i % 9 === 0 }, Math.random);
      expect(Math.hypot(w.player.x, w.player.z)).toBeLessThanOrEqual(ARENA_RADIUS);
    }
  }
});

test('moves relative to where the player looks, slower while chanting, no faster diagonally', () => {
  const walked = (input: Partial<Input>) => {
    const w = createWorld('practice'), { x, z } = w.player;
    run(w, 1, input);
    return { x: w.player.x - x, z: w.player.z - z, far: Math.hypot(w.player.x - x, w.player.z - z) };
  };
  expect(walked({ moveZ: 1 })).toMatchObject({ x: expect.closeTo(0), z: expect.closeTo(-5) });
  expect(walked({ moveZ: -1, aim: Math.PI }).z).toBeCloseTo(-5);
  expect(walked({ moveX: 1 }).x).toBeCloseTo(5);
  expect(walked({ moveX: -1, moveZ: 1 }).far).toBeCloseTo(5);
  expect(walked({ moveZ: 1, chanting: true }).far).toBeCloseTo(3);
  expect(walked({ moveZ: 1, drawing: true }).far).toBeCloseTo(1.5);
});

test('a dodge covers 4 units and then needs a moment', () => {
  const w = createWorld('practice'), x = w.player.x;
  step(w, 0.02, { ...still, moveX: 1, dodge: true }, Math.random);
  run(w, 0.3);
  expect(w.player.x - x).toBeCloseTo(4, 0);
  const again = w.player.x;
  step(w, 0.02, { ...still, moveX: -1, dodge: true }, Math.random);
  run(w, 0.3);
  expect(Math.abs(w.player.x - again)).toBeLessThan(0.2);
  run(w, 1);
  step(w, 0.02, { ...still, moveX: -1, dodge: true }, Math.random);
  run(w, 0.3);
  expect(w.player.x).toBeCloseTo(again - 4, 0);
});

test('a long gap between frames never becomes a burst of missed time', () => {
  const w = createWorld('fight');
  step(w, 30, still, Math.random);
  expect(w.time).toBeCloseTo(0.1);
});

test('a paused world does not change', () => {
  const w = createWorld('fight');
  cast(w, score(1), never);
  w.paused = true;
  const before = structuredClone(w);
  run(w, 1, { moveZ: 1, release: true, dodge: true });
  expect(w).toEqual(before);
});

test('the staff recharges after a release, so quick drawing cannot cast without pause', () => {
  const w = createWorld('practice');
  cast(w, score(1), never);
  run(w, 0.02, { release: true });
  expect(cast(w, score(1), never).outcome).toBeNull();
  run(w, 2, { drawing: true }); // slowed time recharges slowly too
  expect(cast(w, score(1), never).outcome).toBeNull();
  run(w, 2);
  expect(cast(w, score(1), never).outcome).toBe('work');
});

/** A staff holding fire first, then frost. */
function two(o: { great?: boolean } = {}) {
  const w = createWorld('practice');
  cast(w, score(1, o), never);
  cast(w, score(1, { spell: 'frost' }), never);
  return w;
}
const held = (w: World) => w.staff.map(s => s.kind);

test('the staff holds two spells, and clicks release them in the order they were cast', () => {
  const w = two();
  expect(held(w)).toEqual(['fire', 'frost']);
  run(w, 0.02, { release: true });
  expect(held(w)).toEqual(['frost']);
  run(w, 0.02, { release: true }); // no wait between the two
  expect(held(w)).toEqual([]);
  expect(w.effects.map(e => e.kind)).toEqual(['fire', 'frost']);
});

test('both spells can be released at the same moment', () => {
  const w = two();
  expect(run(w, 0.02, { releaseAll: true }).filter(t => t === 'release')).toHaveLength(2);
  expect(held(w)).toEqual([]);
  expect(w.effects.map(e => e.kind)).toEqual(['fire', 'frost']);
});

test('releasing both with one spell held just releases that one', () => {
  const w = createWorld('practice');
  cast(w, score(1), never);
  expect(run(w, 0.02, { releaseAll: true }).filter(t => t === 'release')).toHaveLength(1);
  expect(run(w, 0.02, { releaseAll: true })).not.toContain('release');
});

test('each release adds its own recharge, so two at once cost the same as two in a row', () => {
  const both = two(), inTurn = two();
  run(both, 0.02, { releaseAll: true });
  run(inTurn, 0.02, { release: true });
  run(inTurn, 0.02, { release: true });
  expect(both.player.castPause).toBeCloseTo(5, 1);
  expect(inTurn.player.castPause).toBeCloseTo(5, 1);
});

test('a third cast takes the place of the oldest, and says so', () => {
  const w = two();
  expect(cast(w, score(1, { spell: 'stone' }), never).replaced).toBe('fire');
  expect(held(w)).toEqual(['frost', 'stone']);
  expect(cast(createWorld('practice'), score(1), never).replaced).toBeNull();
});

test('a great spell still gathering strength does not hold up the other one', () => {
  const w = two({ great: true });
  run(w, 0.02, { release: true });
  expect(held(w)).toEqual(['fire']);
  run(w, 0.02, { releaseAll: true });
  expect(held(w)).toEqual(['fire']);
  run(w, 1);
  run(w, 0.02, { releaseAll: true });
  expect(held(w)).toEqual([]);
});

test('each held spell fades on its own clock', () => {
  const w = createWorld('practice');
  cast(w, score(1), never);
  run(w, 6);
  cast(w, score(1, { spell: 'frost' }), never);
  run(w, 6.1);
  expect(held(w)).toEqual(['frost']);
  run(w, 6);
  expect(held(w)).toEqual([]);
});

test('an online world has a second wizard and starts unstarted', () => {
  const w = createWorld('fight', { mode: 'duel', host: true });
  expect(w.other).toMatchObject({ x: 0, z: -7, hp: 100, downed: false });
  expect(w.golem).toBeNull();
  expect(w.started).toBe(false);
  expect(createWorld('fight').other).toBeNull();
  expect(createWorld('fight').started).toBe(true);
});

test('a frozen world does not move', () => {
  const w = createWorld('practice');
  w.frozen = true;
  run(w, 1, { moveZ: 1 });
  expect(w.player.z).toBe(7);
});

test('online, drawing never slows time', () => {
  const w = createWorld('fight', { mode: 'coop', host: true });
  step(w, 0.05, { ...still, drawing: true }, Math.random);
  expect(w.time).toBeCloseTo(0.05);
});

test('online, a drawn spell recharges in 1.5 seconds and a spoken one in 2.5', () => {
  const online = () => Object.assign(createWorld('fight', { mode: 'coop', host: true }), { started: true });
  const drawn = online();
  cast(drawn, score(1), never, 'rune');
  run(drawn, 0.02, { release: true });
  expect(drawn.player.castPause).toBeCloseTo(1.5, 1);
  const spoken = online();
  cast(spoken, score(1), never, 'chant');
  run(spoken, 0.02, { release: true });
  expect(spoken.player.castPause).toBeCloseTo(2.5, 1);
  const solo = createWorld('practice');
  cast(solo, score(1), never, 'rune');
  run(solo, 0.02, { release: true });
  expect(solo.player.castPause).toBeCloseTo(2.5, 1);
});
