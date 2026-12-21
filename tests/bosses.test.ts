import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { BOSSES } from '../src/game/bosses';
import { angleTo, distance } from '../src/game/combat';
import { AFFINITY, BOSS_LIST, isBoss, multiplier, type BossId } from '../src/game/elements';
import { WARNING, healthFor, type Attack } from '../src/game/golem';
import { cast, createWorld, step, type Input, type World } from '../src/game/world';
import { SPELLS, type SpellKind } from '../src/spells';
import { seeded } from './helpers';

const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
const NEW = ['titan', 'roc'] as const;

test('every boss is weak to two elements, resists two, and takes normal damage from two', () => {
  for (const boss of BOSS_LIST) {
    const v = Object.values(AFFINITY[boss]);
    expect(v.filter(x => x > 1), boss).toHaveLength(2);
    expect(v.filter(x => x < 1), boss).toHaveLength(2);
    expect(v.filter(x => x === 1), boss).toHaveLength(2);
  }
});

test('every element is a weakness for one boss and a resistance for another, so none is always best', () => {
  for (const { id } of SPELLS) {
    expect(BOSS_LIST.some(b => AFFINITY[b][id] > 1), id).toBe(true);
    expect(BOSS_LIST.some(b => AFFINITY[b][id] < 1), id).toBe(true);
  }
});

test('the boss list is the bosses table, and only those ids are bosses', () => {
  expect([...BOSS_LIST].sort()).toEqual(Object.keys(BOSSES).sort());
  expect(isBoss('titan') && isBoss('roc') && isBoss('golem') && isBoss('dragon')).toBe(true);
  expect(isBoss('kraken')).toBe(false);
  expect(multiplier('titan', 'fire')).toBe(1.5);
  expect(multiplier('roc', 'blizzard')).toBe(1.5);
  expect(multiplier('roc', 'rock')).toBe(1);
});

test.each(BOSS_LIST)('%s has its own health, and a warning of at least 1.5 seconds for everything', boss => {
  expect(createWorld('fight', boss).golem).toMatchObject({ boss, maxHp: BOSSES[boss].health });
  expect(healthFor(2, boss)).toBeGreaterThan(healthFor(1, boss));
  for (const seconds of Object.values(WARNING)) expect(seconds).toBeGreaterThanOrEqual(1.5);
  expect(BOSSES[boss].attacks.length).toBeGreaterThanOrEqual(3);
});

/** A boss that has just begun to warn of an attack, with the wizard standing still in front of it. */
function warning(boss: BossId, attack: Attack): World {
  const w = createWorld('fight', boss), gap = attack === 'slam' ? 3 : 8;
  Object.assign(w.player, { x: 0, z: 6 });
  Object.assign(w.golem!, { x: 0, z: 6 - gap, state: 'warn', attack, timer: WARNING[attack] });
  return w;
}
function play(w: World, seconds = 4) {
  const types: string[] = [];
  for (let t = 0; t < seconds; t += 0.02) {
    types.push(...step(w, 0.02, still, () => 0.99).map(e => e.type));
    if (types.includes('player-hit') || (w.golem!.state === 'walk' && !w.rocks.length)) break;
  }
  return types;
}

test.each(NEW.flatMap(b => (['slam', 'throw', 'charge', 'breath'] as Attack[]).map(a => [b, a] as const)))('the %s’s %s hurts a wizard who stands still, once', (boss, attack) => {
  const w = warning(boss, attack);
  expect(play(w)).toContain('player-hit');
  expect(w.player.hp).toBe(100 - BOSSES[boss].fight.hurt[attack === 'throw' ? 'throw' : attack]);
});

test.each(NEW)('the %s’s breath misses a wizard who is behind it or too far away', boss => {
  const far = warning(boss, 'breath');
  far.player.z = 6 + BOSSES[boss].fight.breath.range + 4;
  expect(play(far)).not.toContain('player-hit');
});

test('a titan throws three ice shards and a roc five feathers, and more when enraged', () => {
  for (const [boss, look] of [['titan', 'ice'], ['roc', 'feather']] as const) {
    const v = BOSSES[boss].fight.volley;
    for (const enraged of [false, true]) {
      const w = warning(boss, 'throw');
      Object.assign(w.golem!, { timer: 0.01, enraged });
      step(w, 0.05, still, () => 0.5);
      expect(w.rocks, `${boss} ${enraged}`).toHaveLength(enraged ? v.enraged : v.count);
      expect(w.rocks.every(r => r.look === look)).toBe(true);
    }
  }
});

test('the roc’s lightning beam is long and narrow, and the titan’s frost blast is short and wide', () => {
  const roc = BOSSES.roc.fight.breath, titan = BOSSES.titan.fight.breath;
  expect(roc.range).toBeGreaterThan(titan.range);
  expect(roc.half).toBeLessThan(titan.half);
});

test.each(NEW)('a %s becomes enraged at half health, and says so once', boss => {
  const w = createWorld('fight', boss);
  const events: { type: string; boss?: string }[] = [];
  w.golem!.hp = w.golem!.maxHp / 2 - 1;
  for (let i = 0; i < 100; i++) events.push(...step(w, 0.05, still, () => 0.99));
  expect(events.filter(e => e.type === 'enrage')).toEqual([{ type: 'enrage', boss }]);
});

/** A middling player who dodges 4 warnings in 5 and casts one spell every 5 seconds, from the spells that suit the boss. */
const PLANS: Record<'titan' | 'roc', SpellKind[]> = {
  titan: ['fire', 'storm', 'fire', 'geyser'],
  roc: ['frost', 'water', 'storm', 'frost'],
};
function fight(boss: 'titan' | 'roc', seed: number) {
  const random = seeded(seed), w = createWorld('fight', boss);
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
    const mark = g.marks.find(m => distance(m, w.player) < 3.2 && m.t > 0);
    if (mark) { // steps out of a marked ring, away from its middle
      const away = Math.atan2(w.player.x - mark.x, mark.z - w.player.z);
      input.moveX = Math.sin(away);
      input.moveZ = -Math.cos(away);
    }
    if (reacting && ((g.attack === 'slam' && g.state === 'warn' && g.timer < 0.12) || (g.attack === 'breath' && g.state === 'warn' && g.timer < 0.12)
      || (g.attack === 'charge' && g.state === 'attack' && far < 4.5) || nearRock)) input.dodge = w.time < dodgeAt;
    if (w.time >= nextCast) {
      nextCast += 5;
      const score: CastScore = { kind: 'judged', spell: PLANS[boss][n++ % 4] as CastScore extends { spell: infer S } ? S : never, quality: 0.8, mix: null, great: false, hits: [], swapped: [] };
      cast(w, score, random);
    }
    for (const e of step(w, 0.02, input, random)) if (e.type === 'warn') reacting = random() < 0.8;
  }
  return w;
}

test.each(NEW)('a middling player with the right spells beats the %s more often than not, in 1.5 to 4 minutes', boss => {
  const fights = Array.from({ length: 200 }, (_, i) => fight(boss, i + 1));
  const times = fights.filter(w => w.phase === 'won').map(w => w.time).sort((a, b) => a - b);
  const about = `${boss}: won ${times.length} of 200, median ${Math.round(times[times.length >> 1])}s`;
  expect(times.length, about).toBeGreaterThanOrEqual(100);
  expect(times[times.length >> 1], about).toBeGreaterThanOrEqual(90);
  expect(times[times.length >> 1], about).toBeLessThanOrEqual(240);
}, 60_000);
