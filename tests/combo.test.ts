import { expect, test } from 'vitest';
import { COMBO_WINDOW, MERGE_BONUS, release } from '../src/game/effects';
import { createTeamWorld, stepTeam, type Act, type World } from '../src/game/world';
import { ELEMENTS, MIX_PAIRS, type SpellKind } from '../src/spells';

/** Two wizards side by side, a few steps from a boss that is straight ahead of both. */
function pair(): World {
  const w = createTeamWorld('practice', [{ id: 1, slot: 0, name: 'Ada' }, { id: 2, slot: 1, name: 'Grace' }]);
  Object.assign(w.players[0], { x: -2, z: 6, aim: 0 });
  Object.assign(w.players[1], { x: 2, z: 6, aim: 0 });
  Object.assign(w.golem!, { x: 0, z: -2 });
  return w;
}
const spell = (kind: SpellKind, power = 1) => ({ kind, power, size: 1, great: false, readyIn: 0, left: 12 });
const cast = (w: World, who: number, kind: SpellKind, power = 1) => { const p = w.players[who]; release(w, p.aim, spell(kind, power), p); };
const run = (w: World, seconds: number) => { for (let t = 0; t < seconds; t += 0.02) stepTeam(w, 0.02, new Map<number, Act>(), () => 0.5); };

test('two wizards casting different elements at the boss together make the mixed spell', () => {
  const w = pair();
  cast(w, 0, 'fire');
  run(w, 0.3);
  cast(w, 1, 'water');
  expect(w.effects.map(e => e.kind)).toEqual(['geyser']);
  expect(w.effects[0].by).toBe(2);
  expect(w.events.find(e => e.type === 'combo')).toMatchObject({ kind: 'geyser', by: 2, with: 1 });
});

test('every pair of elements has a combo, and it is the mix that both elements make', () => {
  const ids = ELEMENTS.map(e => e.id);
  for (const a of ids) for (const b of ids) {
    if (a >= b) continue;
    const w = pair();
    cast(w, 0, a);
    cast(w, 1, b);
    const kinds = w.effects.map(e => e.kind), made = Object.entries(MIX_PAIRS).find(([, [x, y]]) => [x, y].sort().join() === [a, b].sort().join())![0];
    expect(kinds, `${a}+${b}`).toEqual([made]);
  }
});

test('a combo is stronger than either spell alone, and the order does not matter', () => {
  const w = pair();
  cast(w, 1, 'water', 0.8);
  cast(w, 0, 'fire', 1);
  expect(w.effects[0].kind).toBe('geyser');
  expect(w.effects[0].power).toBeCloseTo(0.9 * MERGE_BONUS);
});

test('a combo needs two different wizards, two different elements and a short wait', () => {
  const same = pair();
  cast(same, 0, 'fire');
  cast(same, 0, 'water'); // one wizard on their own does not combine
  expect(same.effects.map(e => e.kind).sort()).toEqual(['fire', 'water']);
  const twin = pair();
  cast(twin, 0, 'fire');
  cast(twin, 1, 'fire'); // the same element does not combine
  expect(twin.effects.map(e => e.kind)).toEqual(['fire', 'fire']);
  const late = pair();
  cast(late, 0, 'fire');
  run(late, COMBO_WINDOW + 0.2);
  cast(late, 1, 'water');
  expect(late.events.some(e => e.type === 'combo')).toBe(false);
});

test('spells that land far apart do not combine', () => {
  const w = pair();
  w.golem!.x = 30; // out of reach, so both go to a fixed spot ahead
  Object.assign(w.players[1], { x: 20, aim: 0 });
  cast(w, 0, 'fire');
  cast(w, 1, 'water');
  expect(w.effects.map(e => e.kind).sort()).toEqual(['fire', 'water']);
});

test('a Shield joins a spell from a friend, and a mixed spell does not join another', () => {
  const w = pair();
  cast(w, 0, 'stone');
  Object.assign(w.players[1], { x: -1.5 });
  cast(w, 1, 'fire');
  expect(w.effects.map(e => e.kind)).toEqual(['lavawall']);
  const again = pair();
  cast(again, 0, 'steam');
  cast(again, 1, 'water');
  expect(again.events.some(e => e.type === 'combo')).toBe(false);
});

test('a fallen wizard’s spell cannot be joined', () => {
  const w = pair();
  cast(w, 0, 'fire');
  w.players[0].down = true;
  cast(w, 1, 'water');
  expect(w.events.some(e => e.type === 'combo')).toBe(false);
});

test('on their own a wizard never makes a combo', () => {
  const w = createTeamWorld('practice', [{ id: 1, slot: 0, name: 'Ada' }]);
  Object.assign(w.golem!, { x: 0, z: -2 });
  Object.assign(w.players[0], { x: 0, z: 6, aim: 0 });
  cast(w, 0, 'fire');
  cast(w, 0, 'water');
  expect(w.events.some(e => e.type === 'combo')).toBe(false);
});
