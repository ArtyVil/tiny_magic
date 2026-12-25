import { describe, expect, test } from 'vitest';
import { distance, hitPlayer, swiftness } from '../src/game/combat';
import { BOSS_LIST, type BossId } from '../src/game/elements';
import { CHILL_SECONDS, TIDE_SECONDS } from '../src/game/mechanics';
import { kitOf, loadout } from '../src/game/loadout';
import { DRILLS, GONE, aside, covered, heightAt, isReady, layLand, placeOf, solidsOf, thingsOf, type PlaceId } from '../src/game/places';
import { ARENA_RADIUS, createTeamWorld, createWorld, setKit, step, type World } from '../src/game/world';
import { still } from './helpers';

const PLACES: PlaceId[] = [...BOSS_LIST, 'training', 'duel'];
const fight = (boss: BossId) => { const w = createWorld('fight', boss, kitOf({ character: 'arlo', elements: ['fire', 'water', 'storm'] })); w.golem!.timer = 999; return w; };
const run = (w: World, seconds: number, input = still) => { const all = []; for (let t = 0; t < seconds; t += 0.02) all.push(...step(w, 0.02, input, () => 0.5)); return all; };
/** Puts a wizard beside, or on, one of the place's things. */
const standAt = (w: World, i: number, off = 0) => { const s = thingsOf(w.land)[i]; Object.assign(w.player, { x: s.x + off, z: s.z }); return s; };
/** A spell that lands there now. */
const spellAt = (w: World, kind: 'fire' | 'water' | 'storm' | 'nature', spot: { x: number; z: number }) =>
  w.effects.push({ id: w.nextId++, kind, x: spot.x, z: spot.z, angle: 0, age: 0, life: 1, power: 1, size: 1, stage: 1, by: 1 });

describe('where things stand', () => {
  test('practice has its own place and every boss has one', () => {
    expect(placeOf('practice', 'dragon')).toBe('training');
    for (const boss of BOSS_LIST) expect(placeOf('fight', boss)).toBe(boss);
    expect(createWorld('practice').land.place).toBe('training');
    expect(createWorld('fight', 'roc').land.place).toBe('roc');
  });

  test.each(PLACES)('%s keeps everything inside the circle, apart from each other and off the starting places', place => {
    for (const seats of [1, 2, 3, 4]) {
      const land = layLand(place, seats), things = thingsOf(land);
      expect(things.length).toBeGreaterThan(0);
      things.forEach((a, i) => {
        expect(Math.hypot(a.x, a.z) + (a.solid ?? 0)).toBeLessThan(ARENA_RADIUS - 0.6);
        for (const b of things.slice(i + 1)) expect(distance(a, b)).toBeGreaterThan(2 + (a.solid ?? 0) + (b.solid ?? 0));
      });
    }
    for (const x of [0, 2.6, -2.6, 5.2]) if (place !== 'duel') for (const s of solidsOf(layLand(place, 4))) expect(distance(s, { x, z: 7 })).toBeGreaterThan(s.r + 0.6);
  });

  test('a fair duel looks the same from every side', () => {
    for (const seats of [2, 3, 4]) {
      const things = thingsOf(layLand('duel', seats)), turn = (Math.PI * 2) / seats;
      for (const s of things) {
        const x = s.x * Math.cos(turn) - s.z * Math.sin(turn), z = s.x * Math.sin(turn) + s.z * Math.cos(turn);
        expect(things.some(o => Math.hypot(o.x - x, o.z - z) < 0.01)).toBe(true);
      }
    }
  });
});

describe('solid things', () => {
  test('nobody walks through one, from any side', () => {
    const w = fight('golem'), s = solidsOf(w.land)[0];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, p = { x: s.x + Math.sin(a) * 0.3, z: s.z + Math.cos(a) * 0.3 };
      expect(aside(w.land, p, 0.5)).toBe(true);
      expect(distance(p, s)).toBeCloseTo(s.r + 0.5);
    }
    const middle = { x: s.x, z: s.z };
    aside(w.land, middle, 0.5);
    expect(distance(middle, s)).toBeCloseTo(s.r + 0.5);
  });

  test('a wizard who walks into a column slides round it', () => {
    const w = fight('golem'), s = solidsOf(w.land)[0];
    Object.assign(w.player, { x: s.x + 0.2, z: s.z + 3 });
    run(w, 2, { ...still, moveZ: 1 });
    expect(w.player.z).toBeLessThan(s.z - 0.5);
  });

  test('a tall one covers what is behind it, and a low one does not', () => {
    const golem = layLand('golem', 1), s = solidsOf(golem)[0], titan = layLand('titan', 1), low = solidsOf(titan)[0];
    expect(covered(golem, { x: s.x, z: s.z + 4 }, { x: s.x, z: s.z - 4 })).toBe(true);
    expect(covered(golem, { x: s.x + 3, z: s.z + 4 }, { x: s.x + 3, z: s.z - 4 })).toBe(false);
    expect(covered(golem, { x: s.x, z: s.z + 4 }, { x: s.x, z: s.z + 2 })).toBe(false);
    expect(low.low).toBe(true);
    expect(covered(titan, { x: low.x, z: low.z + 4 }, { x: low.x, z: low.z - 4 })).toBe(false);
  });
});

describe('the Buried Hall', () => {
  /** The golem runs at a wizard who stands behind a column. */
  const bait = () => {
    const w = fight('golem'), g = w.golem!, s = solidsOf(w.land)[0], back = -Math.sign(s.z || 1);
    Object.assign(g, { x: s.x, z: s.z + back * 5, state: 'attack', attack: 'charge', timer: 1.4, angle: back < 0 ? Math.PI : 0 });
    Object.assign(w.player, { x: s.x, z: s.z - back * 3 });
    return { w, g, s };
  };
  test('a golem that charges into a column brings it down, and is stunned with its stoneskin cracked', () => {
    const { w, g } = bait(), hp = w.player.hp, events = run(w, 0.8);
    expect(events.some(e => e.type === 'toppled')).toBe(true);
    expect(g.state).toBe('held');
    expect(g.crackedLeft).toBeGreaterThan(3);
    expect(w.player.hp).toBe(hp);
    expect(w.land.rests[0]).toBe(GONE);
    expect(solidsOf(w.land)).toHaveLength(thingsOf(w.land).length - 1);
  });
  test('a fallen column stops nobody any more', () => {
    const { w, s } = bait();
    run(w, 0.8);
    const p = { x: s.x, z: s.z };
    expect(aside(w.land, p, 0.5)).toBe(false);
  });
  test('a column stops a rock, and a fireball too', () => {
    const w = fight('golem'), s = solidsOf(w.land)[0], hp = w.player.hp;
    Object.assign(w.player, { x: s.x, z: s.z + 3 });
    w.rocks.push({ id: 1, x: s.x, z: s.z - 4, dx: 0, dz: 1, friendly: false, left: 3 });
    const events = run(w, 1);
    expect(w.rocks).toHaveLength(0);
    expect(w.player.hp).toBe(hp);
    expect(events.some(e => e.type === 'chipped')).toBe(true);
    Object.assign(w.golem!, { x: s.x, z: s.z - 5 });
    const before = w.golem!.hp;
    w.player.staff = [{ kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 9 }];
    step(w, 0.02, { ...still, release: true }, () => 0.5);
    run(w, 1);
    expect(w.golem!.hp).toBe(before);
    expect(w.effects.some(e => e.kind === 'fire' && !e.stage)).toBe(false);
  });
});

describe('the Elder’s Bones', () => {
  test('heat can’t burn a wizard in a pool', () => {
    const w = fight('dragon'), s = standAt(w, 0), hp = w.player.hp;
    Object.assign(w.golem!, { x: s.x + 2.5, z: s.z, state: 'rest' });
    run(w, 3);
    expect(w.player.hp).toBe(hp);
    w.land.rests[0] = w.time + 99;
    run(w, 3);
    expect(w.player.hp).toBeLessThan(hp);
  });
  test('a pool takes the breath for whoever stands in it and boils away, until Water fills it', () => {
    const w = fight('dragon'), s = standAt(w, 0), hp = w.player.hp;
    Object.assign(w.golem!, { x: s.x, z: s.z - 5, state: 'warn', attack: 'breath', timer: 0.01, angle: Math.PI });
    const events = run(w, 0.1);
    expect(w.player.hp).toBe(hp);
    expect(events.some(e => e.type === 'boiled')).toBe(true);
    expect(isReady(w, 0)).toBe(false);
    spellAt(w, 'water', s);
    expect(run(w, 0.1).some(e => e.type === 'woken')).toBe(true);
    expect(isReady(w, 0)).toBe(true);
  });
});

describe('the Last Hearth', () => {
  test('beside a burning brazier a blow doesn’t chill, and an old chill thaws', () => {
    const w = fight('titan');
    standAt(w, 0, 1.4);
    w.player.chill = CHILL_SECONDS;
    run(w, 0.1);
    expect(w.player.chill).toBe(0);
    hitPlayer(w, 5, { x: 0, z: 0 });
    expect(w.player.chill).toBe(0);
    expect(w.player.frozen).toBe(0);
  });
  test('its blows put a brazier out, and a Fire spell lights it again', () => {
    const w = fight('titan'), s = thingsOf(w.land)[0];
    Object.assign(w.golem!, { x: s.x, z: s.z - 2, state: 'warn', attack: 'slam', timer: 0.01 });
    expect(run(w, 0.1).some(e => e.type === 'doused')).toBe(true);
    expect(isReady(w, 0)).toBe(false);
    spellAt(w, 'fire', s);
    run(w, 0.1);
    expect(isReady(w, 0)).toBe(true);
  });
  test('it also lights itself after a while', () => {
    const w = fight('titan');
    w.land.rests[0] = w.time + 2;
    run(w, 2.2);
    expect(isReady(w, 0)).toBe(true);
  });
});

describe('the Broken Stair', () => {
  test('a rod takes the bolt for a wizard beside it, ends their recharge and rests', () => {
    const w = fight('roc'), s = standAt(w, 0, 1.2), hp = w.player.hp;
    w.player.castPause = 2;
    w.golem!.marks = [{ x: s.x + 1, z: s.z, t: 0.01, struck: false }];
    const events = run(w, 0.1);
    expect(events.some(e => e.type === 'grounded')).toBe(true);
    expect(w.player.hp).toBe(hp);
    expect(w.player.castPause).toBe(0);
    expect(isReady(w, 0)).toBe(false);
    w.golem!.marks = [{ x: s.x + 1, z: s.z, t: 0.01, struck: false }];
    run(w, 0.1);
    expect(w.player.hp).toBeLessThan(hp);
  });
});

describe('the Elder Roots', () => {
  test('a star well gives mana once, and then has to fill', () => {
    const w = fight('tree');
    w.player.mana = 10;
    standAt(w, 0);
    expect(run(w, 0.1).some(e => e.type === 'drank')).toBe(true);
    expect(w.player.mana).toBeGreaterThan(30);
    const { mana } = w.player;
    run(w, 0.1);
    expect(w.player.mana).toBeLessThan(mana + 3);
  });
  test('nobody drinks who has nearly all their mana', () => {
    const w = fight('tree');
    w.player.mana = loadout(w.player.kit)!.mana;
    standAt(w, 0);
    expect(run(w, 0.1).some(e => e.type === 'drank')).toBe(false);
    expect(isReady(w, 0)).toBe(true);
  });
});

describe('the Drowned Rotunda', () => {
  test('the tide doesn’t slow a wizard on a raised stone', () => {
    const w = fight('kraken');
    w.golem!.tide = TIDE_SECONDS;
    const wading = swiftness(w, w.player), s = standAt(w, 0);
    expect(swiftness(w, w.player)).toBeGreaterThan(wading);
    expect(heightAt(w.land, s)).toBeGreaterThan(0.2);
    expect(heightAt(w.land, { x: 0, z: 0 })).toBe(0);
  });
});

describe('the Rune Garden', () => {
  const garden = () => createWorld('practice', 'golem', kitOf({ character: 'arlo', elements: ['fire', 'water', 'storm'] }));
  const of = (w: World, use: string) => thingsOf(w.land).findIndex(s => s.use === use);

  test('a star pool fills mana and ends every cooldown', () => {
    const w = garden();
    Object.assign(w.player, { mana: 0, castPause: 2, ready: { fire: 99 } });
    standAt(w, of(w, 'pool'));
    run(w, 0.1);
    expect(w.player.mana).toBe(loadout(w.player.kit)!.mana);
    expect(w.player.ready).toEqual({});
    expect(w.player.castPause).toBe(0);
  });
  test('standing on a plate for a moment changes what the target does', () => {
    const w = garden();
    expect(w.land.drill).toBe('still');
    for (const drill of DRILLS) {
      standAt(w, of(w, drill));
      run(w, 0.2);
      if (drill !== 'still') expect(w.land.drill).not.toBe(drill); // not by running across
      run(w, 0.8);
      expect(w.land.drill).toBe(drill);
    }
  });
  test('a moving target moves, and stays inside', () => {
    const w = garden(), g = w.golem!, seen: number[] = [];
    w.land.drill = 'moving';
    for (let i = 0; i < 40; i++) { run(w, 0.25); seen.push(g.x); expect(Math.hypot(g.x, g.z)).toBeLessThan(ARENA_RADIUS - 2); }
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(6);
    w.land.drill = 'still';
    run(w, 4);
    expect(Math.hypot(g.x, g.z + 1)).toBeLessThan(0.2);
  });
  test('a sparring target warns and throws, but nobody can fall in practice', () => {
    const w = garden();
    w.land.drill = 'sparring';
    const events = run(w, 30);
    expect(events.filter(e => e.type === 'warn').length).toBeGreaterThan(5);
    expect(events.some(e => e.type === 'player-hit')).toBe(true);
    expect(w.player.hp).toBeGreaterThanOrEqual(1);
    expect(w.player.down).toBe(false);
    expect(w.phase).toBe('practice');
    w.land.drill = 'still';
    run(w, 20);
    expect(w.player.hp).toBe(w.player.maxHp); // and they get well again
  });
  test('a new build starts fresh but the target keeps its drill', () => {
    const w = garden();
    w.land.drill = 'moving';
    setKit(w.player, kitOf({ character: 'sable', elements: ['fire', 'water', 'storm'] }));
    run(w, 0.1);
    expect(w.land.drill).toBe('moving');
  });
});

test('a team shares its place', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'a' }, { id: 2, slot: 1, name: 'b' }], 'titan');
  expect(w.land).toMatchObject({ place: 'titan', seats: 2 });
  expect(JSON.parse(JSON.stringify(w.land))).toEqual(w.land);
});
