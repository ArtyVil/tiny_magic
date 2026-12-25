import { describe, expect, test } from 'vitest';
import { distance, hurtGolem, standing } from '../src/game/combat';
import { DUEL_POWER, RING_FIRST, RING_LEAST, against, facing, foesOf, sidesFor, stormRadius } from '../src/game/duel';
import { release } from '../src/game/effects';
import { NEUTRAL, kitOf } from '../src/game/loadout';
import { solidsOf } from '../src/game/places';
import { ARENA_RADIUS, createDuel, movePlayer, step, stepTeam, type Act, type Player, type World } from '../src/game/world';
import { CHARACTER_IDS, SIGNATURES, SPELLS, type CharacterId, type ElementId, type SpellKind } from '../src/spells';
import { seeded, still } from './helpers';

const kit = (c: CharacterId, ...e: ElementId[]) => kitOf({ character: c, elements: e as [ElementId, ElementId, ElementId] });
const who = (n: number, kits: number[] = []) => Array.from({ length: n }, (_, i) => ({ id: i + 1, slot: i, name: `W${i + 1}`, kit: kits[i] ?? NEUTRAL }));
/** Two wizards who face each other this far apart, with nothing between them. */
function pair(far = 6, kits: number[] = []): { w: World; a: Player; b: Player } {
  const w = createDuel(who(2, kits), 0), [a, b] = w.players;
  Object.assign(a, { x: 0, z: far / 2 + 3, aim: 0 });
  Object.assign(b, { x: 0, z: 3 - far / 2, aim: Math.PI });
  return { w, a, b };
}
const run = (w: World, seconds: number, acts: Map<number, Act> = new Map()) => {
  const all = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.02) all.push(...stepTeam(w, 0.02, acts, () => 0.5));
  return all;
};
const give = (p: Player, kind: SpellKind, power = 1) => { p.staff = [{ kind, power, size: 1, great: false, readyIn: 0, left: 9 }]; };
const fire = (w: World, p: Player, kind: SpellKind, aim = p.aim) => { give(p, kind); p.aim = aim; return run(w, 0.02, new Map([[p.id, { aim, release: true, releaseAll: false }]])); };

describe('sides', () => {
  test('everyone alone, or any of the three ways to make two pairs', () => {
    expect(sidesFor(3, 0)).toEqual([0, 1, 2]);
    expect(sidesFor(4, 1)).toEqual([0, 0, 1, 1]);
    expect(sidesFor(4, 2)).toEqual([0, 1, 0, 1]);
    expect(sidesFor(4, 3)).toEqual([0, 1, 1, 0]);
    expect(sidesFor(3, 2)).toEqual([0, 1, 2]); // three can't make pairs
  });
  test('everyone starts as far from the middle as the others, looks at it, and pairs stand together', () => {
    for (const [n, format] of [[2, 0], [3, 0], [4, 0], [4, 1], [4, 2]]) {
      const w = createDuel(who(n), format);
      for (const p of w.players) {
        expect(Math.hypot(p.x, p.z)).toBeCloseTo(Math.hypot(w.players[0].x, w.players[0].z));
        expect(Math.hypot(p.x + Math.sin(p.aim) * 20, p.z - Math.cos(p.aim) * 20)).toBeLessThan(12);
        for (const s of solidsOf(w.land)) expect(distance(p, s)).toBeGreaterThan(s.r + 1);
        for (const q of w.players) if (q !== p && q.side === p.side) for (const r of foesOf(w, p)) expect(distance(p, q)).toBeLessThan(distance(p, r));
      }
    }
  });
});

describe('hitting each other', () => {
  test('a fireball hurts the rival it reaches, burns them, and not the wizard who threw it', () => {
    const { w, a, b } = pair();
    fire(w, a, 'fire');
    const events = run(w, 1);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(b.body!.burnLeft).toBeGreaterThan(0);
    expect(a.hp).toBe(a.maxHp);
    expect(events.some(e => e.type === 'player-hit' && e.who === b.id)).toBe(true);
    expect(events.some(e => e.type === 'struck' && e.who === a.id && e.on === b.id)).toBe(true);
    const { hp } = b;
    run(w, 2);
    expect(b.hp).toBeLessThan(hp); // it goes on burning
  });
  test('a spell does the same share of its strength, and a wizard’s own elements soften it', () => {
    const plain = pair(), fireproof = pair(6, [NEUTRAL, kit('arlo', 'fire', 'water', 'storm')]);
    for (const { w, a } of [plain, fireproof]) { fire(w, a, 'storm'); run(w, 0.4); }
    expect(plain.b.maxHp - plain.b.hp).toBeCloseTo(13 * DUEL_POWER, 1);
    expect(fireproof.b.maxHp - fireproof.b.hp).not.toBeCloseTo(plain.b.maxHp - plain.b.hp, 1);
  });
  test('a dodge, a Shield, a Bubble and Parry each save a wizard', () => {
    const dodge = pair();
    dodge.b.dodge.left = 9;
    fire(dodge.w, dodge.a, 'storm');
    run(dodge.w, 0.4);
    expect(dodge.b.hp).toBe(dodge.b.maxHp);
    for (const [kind, said] of [['stone', 'blocked'], ['bubble', 'popped'], ['parry', 'parried']] as [SpellKind, string][]) {
      const { w, a, b } = pair(6, [NEUTRAL, kit('arlo', 'fire', 'water', 'storm')]);
      fire(w, b, kind);
      const events = [...fire(w, a, 'storm'), ...run(w, 0.4)];
      expect(b.hp, kind).toBe(b.maxHp);
      expect(events.some(e => e.type === said && e.who === b.id), kind).toBe(true);
      expect(a.hp < a.maxHp, `${kind} strikes back`).toBe(kind !== 'bubble');
    }
  });
  test('a dodge that arrives just after the hit still counts', () => {
    const { w, a, b } = pair();
    fire(w, a, 'storm');
    run(w, 0.06);
    b.dodge.left = 0.25;
    run(w, 0.4);
    expect(b.hp).toBe(b.maxHp);
  });
  test('two who parry each other’s blows don’t do so for ever', () => {
    const k = kit('arlo', 'fire', 'water', 'storm'), { w, a, b } = pair(6, [k, k]);
    fire(w, a, 'parry');
    fire(w, b, 'parry');
    fire(w, a, 'storm');
    run(w, 1);
    expect(a.hp + b.hp).toBeLessThan(a.maxHp + b.maxHp);
  });
  test('weapons work too', () => {
    for (const c of CHARACTER_IDS) {
      const { w, a, b } = pair(3, [kit(c, 'stone', 'wind', 'frost')]);
      run(w, 2, new Map([[a.id, { aim: 0, release: false, releaseAll: false, strike: true }]]));
      expect(b.hp, c).toBeLessThan(b.maxHp);
      expect(a.hp, c).toBe(a.maxHp);
    }
  });
});

describe('what spells do to a wizard', () => {
  test('frost slows them', () => {
    const { w, a, b } = pair(5);
    fire(w, a, 'frost');
    expect(b.body!.slowLeft).toBeGreaterThan(1);
    const p = { ...b, dodge: { ...b.dodge } }, z = p.z;
    movePlayer(p, 0.1, { ...still, aim: 0, moveZ: 1 });
    expect(Math.abs(p.z - z)).toBeGreaterThan(0.4);
  });
  test('vines hold them until they dodge', async () => {
    const { swiftness } = await import('../src/game/combat'), { dodged } = await import('../src/game/boons');
    const { w, a, b } = pair(5);
    fire(w, a, 'nature');
    run(w, 0.5);
    expect(swiftness(w, b)).toBe(0);
    dodged(w, b);
    expect(swiftness(w, b)).toBeGreaterThan(0.3);
  });
  test('wind pushes them away, and tells their own computer', () => {
    const { w, a, b } = pair(5), events = fire(w, a, 'wind');
    expect(events.find(e => e.type === 'shoved')).toMatchObject({ who: b.id });
    const z = b.z;
    for (let i = 0; i < 20; i++) movePlayer(b, 0.02, { ...still, aim: b.aim });
    expect(b.z).toBeLessThan(z - 2);
    expect(Math.hypot(b.x, b.z)).toBeLessThan(ARENA_RADIUS);
  });
  test('a hold keeps them from casting, but never for long', () => {
    const { w, a, b } = pair(6);
    fire(w, a, 'glacier');
    const events = run(w, 0.7);
    expect(events.some(e => e.type === 'frozen' && e.who === b.id)).toBe(true);
    expect(b.frozen).toBeGreaterThan(0);
    expect(b.frozen).toBeLessThanOrEqual(1.5);
    run(w, 1.6);
    expect(b.frozen).toBe(0);
  });
  test('breaking off costs them a moment of recharge, and not again at once', () => {
    const { w, a, b } = pair(5);
    against(w, b, () => { hurtGolem(w, 1, 'fire', false, a.id); });
    fire(w, a, 'stormbees');
    run(w, 1);
    const once = b.castPause;
    expect(b.stats.casts).toBe(0);
    expect(once).toBeLessThan(1);
  });
});

describe('cover', () => {
  const behind = () => {
    const { w, a, b } = pair(), s = solidsOf(w.land)[0];
    Object.assign(a, { x: s.x, z: s.z + 4, aim: 0 });
    Object.assign(b, { x: s.x, z: s.z - 4, aim: Math.PI });
    return { w, a, b };
  };
  test('a standing stone stops a fireball, lightning and frost', () => {
    for (const kind of ['fire', 'storm', 'frost', 'icelance'] as SpellKind[]) {
      const { w, a, b } = behind();
      fire(w, a, kind);
      run(w, 1.2);
      expect(b.hp, kind).toBe(b.maxHp);
    }
  });
  test('a spell that comes down from above reaches behind it', () => {
    const { w, a, b } = behind();
    fire(w, a, 'hail');
    run(w, 2.5);
    expect(b.hp).toBeLessThan(b.maxHp);
  });
  test('a wall stops the other side’s shots, and lets your own through', () => {
    const { w, a, b } = pair(10);
    fire(w, b, 'icewall');
    fire(w, a, 'fire');
    run(w, 1.2);
    expect(b.hp).toBe(b.maxHp);
    fire(w, b, 'fire');
    run(w, 1.2);
    expect(a.hp).toBeLessThan(a.maxHp);
  });
  test('a snowman takes one shot', () => {
    const { w, a, b } = pair(10);
    w.effects.push({ id: 99, kind: 'snowman', x: 0, z: 2, angle: 0, age: 0, life: 8, power: 1, size: 1, stage: 0, by: b.id });
    fire(w, a, 'icelance');
    run(w, 0.5);
    expect(b.hp).toBe(b.maxHp);
    expect(w.effects.some(e => e.kind === 'snowman' && !e.stage)).toBe(false);
  });
});

describe('friends in a pair', () => {
  const four = () => { const w = createDuel(who(4), 1); return { w, p: w.players }; };
  test('help only their own side', () => {
    const { w, p } = four();
    for (const q of p) q.hp = 50;
    Object.assign(p[1], { x: p[0].x + 1, z: p[0].z });
    Object.assign(p[2], { x: p[0].x - 1, z: p[0].z });
    fire(w, p[0], 'bloom');
    run(w, 1);
    expect(p[0].hp).toBeGreaterThan(51);
    expect(p[1].hp).toBeGreaterThan(51);
    expect(p[2].hp).toBeLessThanOrEqual(50);
  });
  test('can’t hurt each other', () => {
    const { w, p } = four();
    Object.assign(p[0], { x: 0, z: 5, aim: 0 });
    Object.assign(p[1], { x: 0, z: 2 });
    fire(w, p[0], 'fire');
    run(w, 0.5);
    expect(p[1].hp).toBe(p[1].maxHp);
  });
  test('help each other up, and a rival beside them doesn’t', () => {
    const { w, p } = four();
    Object.assign(p[0], { down: true, hp: 0, x: 0, z: 5 });
    Object.assign(p[2], { x: 0.5, z: 5 });
    run(w, 1);
    expect(p[0].help).toBe(0);
    Object.assign(p[1], { x: -0.5, z: 5 });
    run(w, 3.2);
    expect(p[0].down).toBe(false);
  });
});

describe('how it ends', () => {
  test('the last side standing wins', () => {
    const { w, a, b } = pair();
    b.hp = 1;
    fire(w, a, 'storm');
    const events = run(w, 0.4);
    expect(w.phase).toBe('won');
    expect(w.duel!.winner).toBe(a.side);
    expect(events.find(e => e.type === 'settled')).toMatchObject({ side: a.side });
    expect(w.players.filter(standing)).toHaveLength(1);
  });
  test('a pair fights on until both are down, and someone who leaves for good is out', async () => {
    const { removePlayer } = await import('../src/game/world');
    const w = createDuel(who(4), 1);
    w.players[2].hp = 0.1; w.players[2].body!.burnLeft = 3; w.players[2].body!.burnPower = 5; w.players[2].sore = 2;
    run(w, 1.5);
    expect(w.players[2].down).toBe(true);
    expect(w.phase).toBe('fight');
    removePlayer(w, 4);
    expect(w.phase).toBe('won');
    expect(w.duel!.winner).toBe(0);
  });
  test('after a while a ring of fire closes in and burns whoever stays outside', () => {
    expect(stormRadius(RING_FIRST - 1)).toBe(ARENA_RADIUS);
    expect(stormRadius(RING_FIRST + 500)).toBe(RING_LEAST);
    const { w, a, b } = pair();
    w.time = RING_FIRST + 60;
    Object.assign(a, { x: 12, z: 0 });
    Object.assign(b, { x: 0, z: 0 });
    run(w, 2);
    expect(w.land.safe).toBe(RING_LEAST);
    expect(a.hp).toBeLessThan(a.maxHp - 5);
    expect(b.hp).toBe(b.maxHp);
  });
  test('it always ends, even if nobody does anything', () => {
    const { w } = pair();
    Object.assign(w.players[0], { x: 0, z: 11 });
    Object.assign(w.players[1], { x: 0, z: -11 });
    run(w, 240);
    expect(w.phase).toBe('won');
  });
  test('a Phoenix gives back less health than against a boss, and burns a rival who is close', () => {
    const { w, a, b } = pair(3);
    fire(w, b, 'phoenix');
    b.hp = 1;
    fire(w, a, 'storm');
    run(w, 0.6); // one hit after the other, each with its moment to dodge
    expect(b).toMatchObject({ down: false, hp: 20 });
    expect(a.hp).toBeLessThan(a.maxHp);
  });
  test('holding the star alone makes a wizard recharge faster', () => {
    const { w, a, b } = pair();
    Object.assign(a, { x: 0, z: 1 });
    Object.assign(b, { x: 0, z: 9 });
    run(w, 0.2);
    expect(a.until.lit).toBeGreaterThan(w.time);
    Object.assign(b, { x: 0, z: -1 });
    run(w, 1);
    expect(a.until.lit).toBeLessThan(w.time);
  });
});

test('the boss stand-in is always the rival a wizard looks at', () => {
  const w = createDuel(who(3), 0);
  const [a, b, c] = w.players;
  Object.assign(a, { x: 0, z: 0 }); Object.assign(b, { x: 5, z: 0 }); Object.assign(c, { x: -5, z: 0 });
  a.aim = Math.PI / 2;
  facing(w);
  expect(w.golem!.rival).toBe(b.id);
  a.aim = -Math.PI / 2;
  facing(w);
  expect(w.golem!.rival).toBe(c.id);
  b.down = c.down = true;
  facing(w);
  expect(w.golem).not.toBeNull();
});

test('every spell and every weapon can be used in a duel of any size without breaking it', () => {
  const kinds = [...SPELLS, ...SIGNATURES].map(s => s.id) as SpellKind[], mixes: SpellKind[] = ['steam', 'lavawall', 'firewhirl', 'blast', 'icewall', 'blizzard', 'hail', 'sandstorm', 'rocks', 'tornado', 'geyser', 'glacier', 'mudpit', 'waterspout', 'thunderstorm', 'wildfire', 'thornwall', 'petalstorm', 'winterrose', 'stormbees', 'raingarden'];
  const random = seeded(4);
  for (const kind of [...kinds, ...mixes]) for (const n of [2, 4]) {
    const w = createDuel(who(n, CHARACTER_IDS.map(c => kit(c, 'fire', 'water', 'storm'))), n === 4 ? 1 : 0);
    w.players.forEach((p, i) => { Object.assign(p, { x: Math.sin(i * 1.7) * 4, z: Math.cos(i * 1.7) * 4 }); });
    for (let i = 0; i < 160; i++) {
      const acts = new Map<number, Act>();
      for (const p of w.players) {
        const foe = foesOf(w, p)[0], aim = foe ? Math.atan2(foe.x - p.x, p.z - foe.z) : 0;
        if (i % 80 === p.id) give(p, kind, 0.4);
        acts.set(p.id, { aim, release: i % 80 === p.id + 1, releaseAll: false, strike: i % 3 === 0 });
        movePlayer(p, 0.03, { ...still, aim, moveX: random() - 0.5 }, true);
      }
      stepTeam(w, 0.03, acts, random);
      facing(w);
    }
    for (const p of w.players) expect(Number.isFinite(p.x + p.z + p.hp + p.castPause + p.frozen), `${kind} ${n}`).toBe(true);
    expect(() => JSON.stringify(w)).not.toThrow();
    expect(w.golem, kind).not.toBeNull();
  }
});

test('alone against a shadow, both wizards act', () => {
  const w = createDuel(who(2), 0, false), [me, shadow] = w.players;
  give(me, 'storm');
  Object.assign(me, { x: 0, z: 5 });
  Object.assign(shadow, { x: 0, z: 0 });
  step(w, 0.02, { ...still, release: true }, () => 0.5, new Map([[shadow.id, { ...still, aim: Math.PI, moveZ: 1 }]]));
  expect(shadow.hp).toBeLessThan(shadow.maxHp);
  expect(shadow.z).toBeGreaterThan(0);
  release(w, 0, { kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 9 }, shadow);
  expect(w.effects.some(e => e.by === shadow.id)).toBe(true);
});

test('played alone, a duel is won or lost for the wizard on this computer', () => {
  for (const [falls, phase] of [[1, 'won'], [0, 'lost']] as const) {
    const w = createDuel(who(2), 0, false);
    Object.assign(w.players[falls], { hp: 0.5, x: 13, z: 0 });
    w.time = 130;
    for (let i = 0; i < 60; i++) step(w, 0.05, still, () => 0.5);
    expect(w).toMatchObject({ phase, duel: { winner: 1 - falls } });
  }
});
