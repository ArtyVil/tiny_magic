import { describe, expect, test } from 'vitest';
import { KITS, NEUTRAL, kitOf } from '../src/game/loadout';
import { solidsOf } from '../src/game/places';
import { SHADOW_SKILLS, Shadow, type ShadowSkill } from '../src/game/shadow';
import { createDuel, step, type Player, type World } from '../src/game/world';
import type { CharacterId, ElementId } from '../src/spells';
import { seeded, still } from './helpers';

const kit = (c: CharacterId, ...e: ElementId[]) => kitOf({ character: c, elements: e as [ElementId, ElementId, ElementId] });
const ARLO = kit('arlo', 'fire', 'wind', 'storm'), LINDEN = kit('linden', 'nature', 'water', 'stone');
const start = (a: number, b: number): World => createDuel([{ id: 1, slot: 0, name: 'You', kit: a }, { id: 2, slot: 1, name: 'A shadow', kit: b }], 0, false);
/** Plays until the duel is over or the time is up, with the shadow against someone who stands still or against another shadow. */
function play(w: World, skill: ShadowSkill, seed: number, o: { seconds?: number; rival?: ShadowSkill; each?: (shadow: Player) => void } = {}) {
  const random = seeded(seed), shadow = new Shadow(skill, random), other = o.rival && new Shadow(o.rival, random), [me, it] = w.players, events = [];
  while (w.phase === 'fight' && w.time < (o.seconds ?? 180)) {
    events.push(...step(w, 1 / 30, other ? other.play(w, me) : still, random, new Map([[it.id, shadow.play(w, it)]])));
    o.each?.(it);
  }
  return events;
}

describe('a shadow', () => {
  test('of any skill beats someone who only stands there, and a better one is quicker', () => {
    const took = SHADOW_SKILLS.map(({ id }) => {
      const w = start(ARLO, LINDEN);
      play(w, id, 7);
      expect(w.duel!.winner, id).toBe(1);
      return w.time;
    });
    expect(took[2]).toBeLessThan(took[0]);
  });

  test('casts only what its build can, pays for it, and uses its weapon', () => {
    const w = start(ARLO, kit('sable', 'frost', 'storm', 'fire')), events = play(w, 'fierce', 3, { seconds: 25 });
    const it = w.players[1], casts = events.filter(e => e.type === 'cast' && e.who === it.id);
    expect(casts.length).toBeGreaterThan(3);
    expect(it.stats.casts).toBe(casts.length);
    expect(events.some(e => e.type === 'strike' && e.who === it.id)).toBe(true);
    expect(events.some(e => e.type === 'release' && e.who === it.id)).toBe(true);
  });

  test('works for a wizard without a build too', () => {
    const w = start(NEUTRAL, NEUTRAL);
    play(w, 'fair', 5);
    expect(w.duel!.winner).toBe(1);
  });

  test('keeps out of the ring of fire as it closes', () => {
    const w = start(ARLO, LINDEN);
    w.time = 118;
    Object.assign(w.players[0], { hp: 9999, maxHp: 9999, x: 0, z: 2 });
    let burnt = 0;
    play(w, 'fair', 11, { seconds: 150, each: p => { if (w.time > 125 && Math.hypot(p.x, p.z) > w.land.safe) burnt++; } });
    expect(burnt / (25 * 30)).toBeLessThan(0.15);
  });

  test('does not get stuck behind a standing stone', () => {
    const w = start(ARLO, LINDEN), [me, it] = w.players, stone = solidsOf(w.land).find(s => !s.low)!, far = Math.hypot(stone.x, stone.z);
    Object.assign(me, { x: stone.x * (1 - 3 / far), z: stone.z * (1 - 3 / far), hp: 9999, maxHp: 9999 });
    Object.assign(it, { x: stone.x * (1 + 2 / far), z: stone.z * (1 + 2 / far) });
    play(w, 'fair', 2, { seconds: 20 });
    expect(me.hp).toBeLessThan(9999 - 20);
  });

  test('a better one gets out of the way of more fireballs', () => {
    const hits = (skill: ShadowSkill) => {
      let sum = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const w = start(NEUTRAL, LINDEN), random = seeded(seed), shadow = new Shadow(skill, random), [me, it] = w.players;
        Object.assign(me, { hp: 9999, maxHp: 9999 });
        Object.assign(it, { hp: 9999, maxHp: 9999 });
        for (let i = 0; i < 900; i++) {
          if (i % 60 === 0) me.staff = [{ kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 9 }];
          step(w, 1 / 30, { ...still, aim: Math.atan2(it.x - me.x, me.z - it.z), release: i % 60 === 0 }, random, new Map([[2, shadow.play(w, it)]]));
        }
        sum += 9999 - it.hp;
      }
      return sum;
    };
    expect(hits('fierce')).toBeLessThan(hits('gentle') * 0.8);
  });
});

test('a duel takes about a minute, and either side may win, whatever the builds', () => {
  const times: number[] = [];
  let first = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const random = seeded(seed), any = () => Math.floor(random() * KITS), w = start(any(), any());
    play(w, 'fair', seed, { rival: 'fair' });
    times.push(w.time);
    first += w.duel!.winner === 0 ? 1 : 0;
  }
  times.sort((a, b) => a - b);
  expect(times[20]).toBeGreaterThan(38);
  expect(times[20]).toBeLessThan(75);
  expect(first).toBeGreaterThan(9);
  expect(first).toBeLessThan(31);
}, 30_000);
