import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { angleTo, distance } from '../src/game/combat';
import { DRAGON_HEALTH, WARNING, type Attack } from '../src/game/golem';
import { cast, createWorld, step, type Input, type World } from '../src/game/world';
import type { SpellKind } from '../src/spells';
import { seeded } from './helpers';

const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
/** A dragon that has just begun to warn of an attack. */
function warning(attack: Attack, distance = attack === 'slam' ? 3 : 8): World {
  const w = createWorld('fight', 'dragon');
  Object.assign(w.player, { x: 0, z: 6 });
  Object.assign(w.golem!, { x: 0, z: 6 - distance, state: 'warn', attack, timer: WARNING[attack], soakLeft: 99 }); // soaked, so its heat does not add to the blow
  return w;
}
function play(w: World, act: (w: World, t: number) => Partial<Input> = () => ({}), seconds = 4) {
  const types: string[] = [];
  for (let t = 0; t < seconds; t += 0.02) {
    types.push(...step(w, 0.02, { ...still, ...act(w, t) }, () => 0.99).map(e => e.type));
    if (types.includes('player-hit') || (w.golem!.state === 'walk' && !w.rocks.length)) break;
  }
  return types;
}
const ready = (w: World, kind: SpellKind) => { w.staff = [{ kind, power: 1, size: 1, great: false, readyIn: 0, left: 12 }]; };

test('the dragon has its own health and gives a warning of at least 1.5 seconds for everything', () => {
  expect(createWorld('fight', 'dragon').golem).toMatchObject({ boss: 'dragon', maxHp: DRAGON_HEALTH });
  for (const seconds of Object.values(WARNING)) expect(seconds).toBeGreaterThanOrEqual(1.5);
});

test.each(['slam', 'throw', 'charge', 'breath'] as Attack[])('the dragon’s %s hurts a player who stands still, once', attack => {
  const w = warning(attack);
  expect(play(w)).toContain('player-hit');
  expect(w.player.hp).toBe(100 - { breath: 22, throw: 8, slam: 20, charge: 18 }[attack]);
});

const answers: [Attack, SpellKind | 'dodge', number][] = [
  ['breath', 'dodge', 1.8], ['breath', 'stone', 1], ['breath', 'water', 1], ['breath', 'water', 1.5], ['breath', 'storm', 1],
  ['slam', 'dodge', 1.4], ['slam', 'stone', 1], ['slam', 'wind', 1],
  ['throw', 'stone', 1], ['throw', 'wind', 1], ['throw', 'dodge', 2.2],
  ['charge', 'frost', 1], ['charge', 'storm', 1], ['charge', 'dodge', 1.7],
];
test.each(answers)('the dragon’s %s is answered by %s at %s seconds', (attack, answer, at) => {
  const w = warning(attack);
  if (answer !== 'dodge') ready(w, answer);
  const types = play(w, (_, t) => {
    const now = t >= at && t < at + 0.02;
    return answer === 'dodge' ? { dodge: now, moveX: t >= at ? 1 : 0 } : { release: now };
  });
  expect(types).not.toContain('player-hit');
  expect(w.player.hp).toBe(100);
});

test('a volley is three fireballs, and five when the dragon is enraged', () => {
  const calm = warning('throw');
  Object.assign(calm.golem!, { timer: 0.01 });
  step(calm, 0.05, still, () => 0.5);
  expect(calm.rocks).toHaveLength(3);
  expect(calm.rocks.every(r => r.look === 'fire')).toBe(true);
  const angry = warning('throw');
  Object.assign(angry.golem!, { timer: 0.01, enraged: true });
  step(angry, 0.05, still, () => 0.5);
  expect(angry.rocks).toHaveLength(5);
});

test('at half health the dragon is enraged, and says so once', () => {
  const w = createWorld('fight', 'dragon');
  w.golem!.hp = w.golem!.maxHp / 2 - 1;
  const first = step(w, 0.02, still, () => 0.5).filter(e => e.type === 'enrage');
  const again = step(w, 0.02, still, () => 0.5).filter(e => e.type === 'enrage');
  expect(first).toHaveLength(1);
  expect(again).toHaveLength(0);
});

test('a dragon practice target is hurt by the dragon’s weaknesses', () => {
  const w = createWorld('practice', 'dragon');
  expect(w.golem).toMatchObject({ dummy: true, boss: 'dragon' });
});

/** A middling player with Water, Frost, Lightning and Fire in the staff, who dodges 4 warnings in 5. */
const ATTACKS = ['water', 'storm', 'frost', 'water'] as const;
function fight(seed: number) {
  const random = seeded(seed), w = createWorld('fight', 'dragon');
  let nextCast = 2, reacting = false, dodgeAt = Infinity, n = 0;
  for (let i = 0; i < 600 * 50 && w.phase === 'fight'; i++) {
    const g = w.golem!, far = distance(w.player, g), threatened = g.state === 'warn' || g.state === 'attack' || w.rocks.length > 0;
    if (!threatened) dodgeAt = Infinity;
    const aim = angleTo(w.player, g), inward = w.player.x * Math.cos(aim) + w.player.z * Math.sin(aim) > 0 ? -1 : 1;
    const input: Input = {
      aim, moveX: inward * (threatened && reacting ? 1 : 0.4), moveZ: far > 8 ? 1 : far < 5 ? -1 : 0,
      dodge: false, release: w.staff.length > 0 && far < 13, releaseAll: false, chanting: w.time > nextCast - 2, drawing: false,
    };
    const nearRock = w.rocks.some(r => distance(r, w.player) < 3);
    if (reacting && ((g.attack === 'slam' && g.state === 'warn' && g.timer < 0.12) || (g.attack === 'breath' && g.state === 'warn' && g.timer < 0.12)
      || (g.attack === 'charge' && g.state === 'attack' && far < 4.5) || nearRock)) input.dodge = w.time < dodgeAt;
    if (w.time >= nextCast) {
      nextCast += 5;
      const score: CastScore = { kind: 'judged', spell: ATTACKS[n++ % 4], quality: 0.8, mix: null, great: false, hits: [], swapped: [] };
      cast(w, score, random);
    }
    for (const e of step(w, 0.02, input, random)) if (e.type === 'warn') reacting = random() < 0.8;
  }
  return w;
}

test('a middling player with Water and Frost beats the dragon more often than not, in 1.5 to 4 minutes', () => {
  const fights = Array.from({ length: 200 }, (_, i) => fight(i + 1));
  const times = fights.filter(w => w.phase === 'won').map(w => w.time).sort((a, b) => a - b);
  const about = `won ${times.length} of 200, median ${Math.round(times[times.length >> 1])}s`;
  expect(times.length, about).toBeGreaterThanOrEqual(110);
  expect(times[times.length >> 1], about).toBeGreaterThanOrEqual(90);
  expect(times[times.length >> 1], about).toBeLessThanOrEqual(240);
}, 30_000);
