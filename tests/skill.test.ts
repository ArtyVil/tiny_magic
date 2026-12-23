import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { accuracyPower } from '../src/casting/odds';
import { MERGE_BONUS } from '../src/game/effects';
import { cast, createTeamWorld, createWorld, rechargeFor, step, stepTeam, type Input, type ReadySpell, type World } from '../src/game/world';
import { SPELLS, mixOf, type SpellId, type SpellKind } from '../src/spells';

const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
const held = (kind: SpellKind, o: Partial<ReadySpell> = {}): ReadySpell => ({ kind, power: 1, size: 1, great: false, weak: false, readyIn: 0, left: 12, ...o });
const score = (quality: number, spell: SpellId = 'fire'): CastScore => ({ kind: 'judged', spell, quality, mix: null, great: false, hits: [], swapped: [] });
const never = () => 0.999999, always = () => 0;
function both(...staff: ReadySpell[]) {
  const w = createWorld('practice');
  w.staff = staff;
  const events = step(w, 0.02, { ...still, releaseAll: true }, always);
  return { w, events, kinds: w.effects.map(e => e.kind) };
}

test('releasing two different elements together makes their mixed spell, for every pair', () => {
  for (const { id: a, element: x } of SPELLS) for (const { id: b, element: y } of SPELLS) if (x !== y) expect(both(held(a), held(b)).kinds, `${a}+${b}`).toEqual([mixOf(a, b)]);
});

test('a merge is stronger than its two spells’ average, costs both recharges and is discovered', () => {
  const { w, events } = both(held('fire', { power: 0.8 }), held('water', { size: 1.5 }));
  expect(w.effects[0]).toMatchObject({ size: 1.5, by: 1 });
  expect(w.effects[0].power).toBeCloseTo(0.9 * MERGE_BONUS);
  expect(w.player.castPause).toBeCloseTo(5, 1);
  expect(w.staff).toEqual([]);
  expect(w.stats.found).toEqual(['geyser']);
  expect(events.filter(e => e.type === 'release')).toEqual([{ type: 'release', kind: 'geyser', who: 1 }]);
  expect(events.find(e => e.type === 'merge')).toMatchObject({ kind: 'geyser', who: 1 });
});

test('the same element twice, or a spell that is already mixed, is released separately', () => {
  expect(both(held('fire'), held('fire')).kinds).toEqual(['fire', 'fire']);
  expect(both(held('fire'), held('hail')).kinds).toEqual(['fire', 'hail']);
});

test('a spell still gathering is left on the staff and does not merge', () => {
  const { w, kinds } = both(held('fire'), held('water', { readyIn: 1 }));
  expect(kinds).toEqual(['fire']);
  expect(w.staff.map(s => s.kind)).toEqual(['water']);
});

test('a merged Blast goes off at the boss, not at the caster’s feet', () => {
  const w = createWorld('fight', 'golem');
  Object.assign(w.golem!, { x: 0, z: -3 });
  w.staff = [held('fire'), held('storm')];
  step(w, 0.02, { ...still, releaseAll: true }, always);
  expect(w.golem!.hp).toBeLessThan(w.golem!.maxHp);
});

test('a wizard in a team merges their own spells too, without joining a friend’s', () => {
  const w = createTeamWorld('practice', [{ id: 1, slot: 0, name: 'Ada' }, { id: 2, slot: 1, name: 'Grace' }]);
  w.players[0].staff = [held('fire'), held('water')];
  w.players[1].staff = [held('wind')];
  stepTeam(w, 0.02, new Map([[1, { aim: 0, release: false, releaseAll: true }], [2, { aim: 0, release: true, releaseAll: false }]]), always);
  expect(w.effects.map(e => e.kind)).toEqual(['geyser', 'wind']);
});

test('a cleaner cast is stronger', () => {
  const power = (q: number) => { const w = createWorld('practice'); cast(w, score(q), always); return w.staff[0].power; };
  expect(power(0.8)).toBeCloseTo(1);
  expect(power(1)).toBeCloseTo(1.25);
  expect(power(0.6)).toBeCloseTo(0.75);
  expect(power(0.3)).toBeCloseTo(0.75);
  for (let q = 0.3; q < 1; q += 0.01) expect(accuracyPower(q + 0.01)).toBeGreaterThanOrEqual(accuracyPower(q));
});

test('accurate casts in a row shorten the recharge, up to a limit', () => {
  const w = createWorld('practice');
  for (const streak of [1, 2, 3, 3]) { cast(w, score(0.95), never); expect(w.player.streak).toBe(streak); }
  step(w, 0.02, { ...still, release: true }, always);
  expect(w.player.castPause).toBeCloseTo(rechargeFor(3));
  expect(rechargeFor(0)).toBe(2.5);
  expect(rechargeFor(3)).toBeLessThan(rechargeFor(1));
  expect(rechargeFor(3)).toBeGreaterThanOrEqual(1);
});

test('a miss ends the streak, a middling cast that works keeps it, and a free retry changes nothing', () => {
  const after = (s: CastScore, random: () => number) => { const w = createWorld('practice'); w.player.streak = 2; cast(w, s, random); return w.player.streak; };
  expect(after(score(0.75), always)).toBe(2);
  expect(after({ kind: 'retry', reason: 'no-words' }, always)).toBe(2);
  expect(after(score(0.75), () => 0.8)).toBe(0); // weak
  expect(after(score(0.2), always)).toBe(0); // fizzle
  expect(after(score(0.4), () => 0.55)).toBe(0); // misfire
});
