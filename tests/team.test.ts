import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { hitPlayer, hurtGolem } from '../src/game/combat';
import { release } from '../src/game/effects';
import { GOLEM_HEALTH } from '../src/game/golem';
import { cast, createTeamWorld, removePlayer, stepTeam, type Act, type GameEvent, type ReadySpell, type World } from '../src/game/world';
import type { SpellKind } from '../src/spells';

const team = (n: number, phase: 'practice' | 'fight' = 'fight') => createTeamWorld(phase, Array.from({ length: n }, (_, i) => ({ id: i + 1, slot: i, name: `W${i + 1}` })));
const held = (kind: SpellKind): ReadySpell => ({ kind, power: 1, size: 1, great: false, readyIn: 0, left: 12 });
const p = (w: World, id: number) => w.players.find(q => q.id === id)!;
/** Plays on and gives back every event. `still` holds the golem harmless. */
function run(w: World, seconds: number, acts: Map<number, Act> = new Map(), still = true) {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.02) {
    if (still) Object.assign(w.golem!, { state: 'rest', timer: 9 });
    events.push(...stepTeam(w, 0.02, acts, () => 0.99));
  }
  return events;
}
const judged = (over: Partial<Extract<CastScore, { kind: 'judged' }>> = {}): CastScore => ({ kind: 'judged', spell: 'fire', quality: 1, mix: null, great: false, hits: [], swapped: [], ...over });
/** Puts wizards at given spots, with the golem in the middle. */
function place(w: World, ...spots: [number, number][]) {
  spots.forEach(([x, z], i) => Object.assign(w.players[i], { x, z }));
  Object.assign(w.golem!, { x: 0, z: 0 });
}

test.each([[1, 1], [2, 1.7], [3, 2.4], [4, 3.1]])('with %i wizards the golem has %f times the health', (n, times) => {
  const g = team(n).golem!;
  expect(g.hp).toBeCloseTo(GOLEM_HEALTH * times);
  expect(g.maxHp).toBe(g.hp);
});

test('wizards start apart', () => {
  const xs = team(4).players.map(q => q.x).sort((a, b) => a - b);
  for (let i = 1; i < 4; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(1.8);
});

test('each wizard casts, holds and releases their own spells', () => {
  const w = team(2);
  cast(w, judged(), () => 0, p(w, 1));
  cast(w, judged({ spell: 'frost' }), () => 0, p(w, 2));
  expect(w.players.map(q => q.staff.map(s => s.kind))).toEqual([['fire'], ['frost']]);
  const events = run(w, 0.02, new Map([[2, { aim: 1, release: true, releaseAll: false }]]));
  expect(w.players.map(q => q.staff.length)).toEqual([1, 0]);
  expect(p(w, 1).castPause).toBe(0);
  expect(p(w, 2).castPause).toBeGreaterThan(2);
  expect(events).toContainEqual({ type: 'release', kind: 'frost', who: 2 });
  expect(w.effects[0]).toMatchObject({ kind: 'frost', by: 2, x: p(w, 2).x });
});

test('a fireball passes through a friend without hurting them', () => {
  const w = team(2);
  place(w, [0, 8], [0, 5]);
  release(w, 0, held('fire'), p(w, 1));
  run(w, 1);
  expect(p(w, 2).hp).toBe(100);
  expect(w.golem!.hp).toBeLessThan(w.golem!.maxHp);
});

test('a misfire hurts only its caster', () => {
  const w = team(2);
  place(w, [0, 8], [0.5, 8]);
  const rolls = Array.from({ length: 100 }, (_, i) => i / 100);
  const roll = rolls.find(r => cast(team(2), judged({ quality: 0.5 }), () => r).outcome === 'misfire')!;
  expect(cast(w, judged({ quality: 0.5 }), () => roll, p(w, 2)).outcome).toBe('misfire');
  expect(w.players.map(q => q.hp)).toEqual([100, 95]);
});

test('a Shield covers only its caster, and two wizards can each have one', () => {
  const w = team(2);
  place(w, [0, 6], [2, 6]);
  release(w, 0, held('stone'), p(w, 1));
  hitPlayer(w, 20, w.golem!, p(w, 1));
  hitPlayer(w, 20, w.golem!, p(w, 2));
  run(w, 0.4);
  expect(w.players.map(q => q.hp)).toEqual([100, 80]);
  release(w, 0, held('stone'), p(w, 2));
  expect(w.effects.filter(e => e.kind === 'stone').map(e => e.by)).toEqual([1, 2]);
});

test('a slam hurts everyone close to it', () => {
  const w = team(3);
  place(w, [0, 2.5], [2.5, 0], [0, 9]);
  Object.assign(w.golem!, { state: 'warn', attack: 'slam', timer: 0.01, target: 1 });
  run(w, 0.4, new Map(), false);
  expect(w.players.map(q => q.hp)).toEqual([80, 80, 100]);
});

test('a thrown rock hits the first wizard in its way', () => {
  const w = team(2);
  place(w, [0, 9], [0, 5]);
  w.rocks.push({ id: 9, x: 0, z: 1, dx: 0, dz: 1, friendly: false, left: 3 });
  run(w, 2);
  expect(w.players.map(q => q.hp)).toEqual([100, 80]);
});

test.each(['rock', 'charge'])('one wizard dodging a %s doesn’t save the wizard behind', attack => {
  const w = team(2);
  place(w, [0, 9], [0, 5]);
  p(w, 2).dodge.left = 0.25;
  if (attack === 'rock') w.rocks.push({ id: 9, x: 0, z: 4, dx: 0, dz: 1, friendly: false, left: 3 });
  else Object.assign(w.golem!, { z: 3, angle: Math.PI, state: 'attack', attack: 'charge', timer: 1.4, target: 1 });
  run(w, 1.2, new Map(), attack === 'rock');
  expect(w.players.map(q => q.hp)).toEqual([80, 100]);
});

test('the golem goes for whoever hurt it last, but never turns in the middle of an attack', () => {
  const w = team(2);
  place(w, [-6, 0], [6, 0]);
  const targetAfter = (seconds: number) => { run(w, seconds, new Map(), false); return w.golem!.target; };
  hurtGolem(w, 5, 'fire', false, 2);
  Object.assign(w.golem!, { state: 'rest', timer: 0 });
  expect(targetAfter(0.04)).toBe(2);
  Object.assign(w.golem!, { state: 'warn', attack: 'throw', timer: 1 });
  hurtGolem(w, 5, 'fire', false, 1);
  expect(targetAfter(0.5)).toBe(2);
  Object.assign(w.golem!, { state: 'rest', attack: null, timer: 0 });
  expect(targetAfter(0.04)).toBe(1);
});

test('a burn that is only ticking doesn’t win the golem’s attention back', () => {
  const w = team(2);
  place(w, [0, 8], [8, 0]);
  release(w, 0, held('fire'), p(w, 1));
  run(w, 1);
  expect(w.golem!.hurtBy).toBe(1);
  hurtGolem(w, 5, 'storm', false, 2);
  run(w, 0.1);
  expect(w.golem!.hurtBy).toBe(2);
});

test('the golem leaves fallen and missing wizards alone', () => {
  const w = team(3);
  place(w, [0, 3], [3, 0], [0, 9]);
  p(w, 1).down = true;
  p(w, 2).away = true;
  hurtGolem(w, 5, 'fire', false, 1);
  Object.assign(w.golem!, { state: 'rest', timer: 0 });
  run(w, 0.04, new Map(), false);
  expect(w.golem!.target).toBe(3);
  Object.assign(w.golem!, { state: 'warn', attack: 'slam', timer: 0.01, x: 0, z: 0 });
  run(w, 0.4, new Map(), false);
  expect(w.players.map(q => q.hp)).toEqual([100, 100, 100]);
});

test('with nobody to fight, the golem waits', () => {
  const w = team(2);
  for (const q of w.players) q.away = true;
  run(w, 12, new Map(), false);
  expect(w.phase).toBe('fight');
  expect(w.golem!.state).toBe('rest');
});

test('at 0 health a wizard falls, drops their spells and can’t act, and the fight goes on', () => {
  const w = team(2);
  place(w, [0, 8], [8, 0]);
  Object.assign(p(w, 1), { hp: 20, staff: [held('fire')] });
  hitPlayer(w, 20, w.golem!, p(w, 1));
  expect(run(w, 0.3)).toContainEqual({ type: 'down', who: 1 });
  expect(w.phase).toBe('fight');
  expect(p(w, 1)).toMatchObject({ hp: 0, down: true, staff: [] });
  expect(cast(w, judged(), () => 0, p(w, 1)).outcome).toBeNull();
  hitPlayer(w, 20, w.golem!, p(w, 1));
  expect(run(w, 0.3).filter(e => e.type === 'player-hit')).toEqual([]);
});

test('a friend standing close for 3 seconds brings a fallen wizard back with 40 health', () => {
  const w = team(2);
  place(w, [0, 8], [1.5, 8]);
  Object.assign(p(w, 1), { hp: 0, down: true });
  run(w, 2.9);
  expect(p(w, 1).down).toBe(true);
  expect(p(w, 1).help).toBeGreaterThan(0.9);
  expect(run(w, 0.2)).toContainEqual({ type: 'revived', who: 1, by: 2 });
  expect(p(w, 1)).toMatchObject({ hp: 40, down: false, help: 0 });
});

test('help fades when the friend walks off, and a friend who has dropped out can’t help', () => {
  const w = team(2);
  place(w, [0, 8], [1.5, 8]);
  Object.assign(p(w, 1), { hp: 0, down: true });
  run(w, 2);
  p(w, 2).x = 9;
  run(w, 3);
  expect(p(w, 1).help).toBe(0);
  Object.assign(p(w, 2), { x: 1.5, away: true });
  run(w, 4);
  expect(p(w, 1).down).toBe(true);
});

test('two helpers are no faster than one', () => {
  const w = team(3);
  place(w, [0, 8], [1, 8], [-1, 8]);
  Object.assign(p(w, 1), { hp: 0, down: true });
  run(w, 2.5);
  expect(p(w, 1).down).toBe(true);
});

test('the team loses only when everyone is down', () => {
  const w = team(2);
  place(w, [0, 8], [8, 0]);
  for (const q of w.players) q.hp = 20;
  hitPlayer(w, 20, w.golem!, p(w, 1));
  run(w, 0.3);
  expect(w.phase).toBe('fight');
  hitPlayer(w, 20, w.golem!, p(w, 2));
  expect(run(w, 0.3).map(e => e.type)).toContain('lost');
  expect(w.phase).toBe('lost');
});

test('when the last wizard standing leaves for good, the fight is lost', () => {
  const w = team(2);
  Object.assign(p(w, 1), { hp: 0, down: true });
  removePlayer(w, 2);
  expect(w.phase).toBe('lost');
});

test('when someone leaves, the golem keeps the same share of its smaller health', () => {
  const w = team(3);
  w.golem!.hp = w.golem!.maxHp / 2;
  w.golem!.target = 3;
  removePlayer(w, 3);
  expect(w.players.map(q => q.id)).toEqual([1, 2]);
  expect(w.golem!.maxHp).toBeCloseTo(GOLEM_HEALTH * 1.7);
  expect(w.golem!.hp).toBeCloseTo((GOLEM_HEALTH * 1.7) / 2);
  run(w, 1, new Map(), false); // its target is gone, and nothing breaks
});

test('a dodge or Shield that arrives just after the blow still counts', () => {
  const hit = (late: (w: World) => void) => {
    const w = team(2);
    place(w, [0, 8], [8, 0]);
    hitPlayer(w, 20, w.golem!, p(w, 1));
    run(w, 0.1);
    late(w);
    return { events: run(w, 0.3).map(e => e.type), hp: p(w, 1).hp };
  };
  expect(hit(() => {})).toMatchObject({ hp: 80 });
  expect(hit(w => { p(w, 1).dodge.left = 0.25; })).toMatchObject({ hp: 100, events: expect.arrayContaining(['dodged']) });
  expect(hit(w => release(w, 0, held('stone'), p(w, 1)))).toMatchObject({ hp: 100, events: expect.arrayContaining(['blocked']) });
});

test('a win is final even if a blow was about to land', () => {
  const w = team(2);
  p(w, 1).hp = 20;
  hitPlayer(w, 20, w.golem!, p(w, 1));
  hurtGolem(w, 9999, 'fire', false, 2);
  run(w, 0.4);
  expect(w.phase).toBe('won');
  expect(p(w, 1)).toMatchObject({ hp: 20, down: false });
});

test('friends are told about each cast, but not about retries', () => {
  const w = team(2, 'practice');
  cast(w, { kind: 'retry', reason: 'no-words' }, () => 0, p(w, 2));
  cast(w, judged(), () => 0, p(w, 2));
  expect(run(w, 0.02)).toEqual([{ type: 'cast', who: 2, outcome: 'work', kind: 'fire' }]);
});
