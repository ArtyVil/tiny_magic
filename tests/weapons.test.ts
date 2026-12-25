import { beforeEach, expect, test } from 'vitest';
import { ARMED_HEALTH } from '../src/game/golem';
import type { BossId } from '../src/game/elements';
import { SKIN } from '../src/game/mechanics';
import { kitOf } from '../src/game/loadout';
import { toGolem } from '../src/game/effects';
import { BEAM, BOLT, CIRCLES_LAST, ECHO, FLAME, MOON, POUND, POUND_HEALS, SPIRIT, SPIRIT_MANA, STREAK_HONES, SWEEP, WEAPONS } from '../src/game/weapons';
import { createTeamWorld, createWorld, removePlayer, setKit, step, stepTeam, type GameEvent, type Input, type ReadySpell, type World } from '../src/game/world';
import { CHARACTER_IDS, type CharacterId, type ElementId, type SpellKind } from '../src/spells';

beforeEach(() => { SKIN.armored = SKIN.cracked = 1; });
const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, strike: false, chanting: false, drawing: false };
const kit = (character: CharacterId, ...e: ElementId[]) => kitOf({ character, elements: e as [ElementId, ElementId, ElementId] });
/** The kraken is neither weak to any of these nor resists them. */
const KIT = Object.fromEntries(CHARACTER_IDS.map(c => [c, kit(c, 'stone', 'wind', 'frost')])) as Record<CharacterId, number>;

/** A fight against a boss that stands still this far from the wizard, surface to feet. */
function fight(who: CharacterId, far = 3, k = KIT[who], boss: BossId = 'kraken'): World {
  const w = createWorld('fight', boss, k);
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  Object.assign(w.golem!, { x: 0, z: 6 - far - 1.2, dummy: true, hp: 999, maxHp: 999 });
  return w;
}
function run(w: World, seconds: number, input: Partial<Input> = {}): GameEvent[] {
  const all: GameEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.02) all.push(...step(w, 0.02, { ...still, ...input }, () => 0.5));
  return all;
}
const click = (w: World) => step(w, 0.02, { ...still, release: true }, () => 0.5);
const weaponHits = (events: GameEvent[]) => events.filter(e => e.type === 'golem-hit' && e.weapon);
const lost = (w: World) => 999 - w.golem!.hp;
const spell = (kind: SpellKind): ReadySpell => ({ kind, power: 1, size: 1, great: false, readyIn: 0, left: 12 });

test('a click with nothing held attacks with the weapon of each character', () => {
  for (const who of CHARACTER_IDS) {
    const w = fight(who, 2), events = [...click(w), ...run(w, 1.5)];
    expect(events.find(e => e.type === 'strike'), who).toMatchObject({ who: 1 });
    expect(weaponHits(events), who).toHaveLength(1);
    expect(lost(w), who).toBeGreaterThan(1);
  }
});

test('a wizard without a build has no weapon, and the click still does nothing', () => {
  const w = fight('arlo', 2, -1);
  expect([...click(w), ...run(w, 1, { strike: true })].filter(e => e.type === 'strike' || e.type === 'golem-hit')).toEqual([]);
  expect(w.strikes).toEqual([]);
});

test('a click with a spell held lets the spell go and leaves the weapon alone', () => {
  const w = fight('wick');
  w.staff.push(spell('stone'));
  const events = click(w);
  expect(events.some(e => e.type === 'release')).toBe(true);
  expect(events.some(e => e.type === 'strike')).toBe(false);
});

test('the attack button works while a spell is held, and leaves the spell where it is', () => {
  const w = fight('wick');
  w.staff.push(spell('stone'));
  expect(run(w, 0.1, { strike: true }).some(e => e.type === 'strike')).toBe(true);
  expect(w.staff).toHaveLength(1);
});

test('holding the button attacks no faster than the weapon allows', () => {
  for (const who of CHARACTER_IDS) {
    const w = fight(who, 14 - 1.2 - 6), many = run(w, 6, { strike: true }).filter(e => e.type === 'strike').length;
    expect(many, who).toBeGreaterThan(5);
    expect(many, who).toBeLessThanOrEqual(Math.ceil(6 / WEAPONS[who].every));
  }
});

test('a click a moment too early still counts, and one much too early is forgotten', () => {
  const soon = fight('arlo'), early = fight('arlo'), { every } = WEAPONS.arlo;
  click(soon);
  run(soon, every - 0.15);
  click(soon);
  expect(run(soon, 0.3).some(e => e.type === 'strike')).toBe(true);
  const slow = fight('linden', 2);
  click(slow);
  click(slow);
  expect(run(slow, 2).some(e => e.type === 'strike')).toBe(false);
  expect(early.strikes).toEqual([]);
});

test('a frozen, fallen or vanished wizard cannot attack', () => {
  const frozen = fight('arlo');
  frozen.player.frozen = 1;
  expect(click(frozen).some(e => e.type === 'strike')).toBe(false);
  const hidden = fight('arlo');
  hidden.staff.push(spell('runestorm'));
  click(hidden);
  expect(run(hidden, 0.5, { strike: true }).some(e => e.type === 'strike')).toBe(false);
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A', kit: KIT.arlo }, { id: 2, slot: 1, name: 'B', kit: KIT.wick }]);
  w.players[0].down = true;
  expect(stepTeam(w, 0.02, new Map([[1, { aim: 0, release: true, releaseAll: false }]]), () => 0.5).some(e => e.type === 'strike')).toBe(false);
});

test('accurate casts in a row make the weapon hit harder', () => {
  const plain = fight('linden', 2), sharp = fight('linden', 2);
  sharp.player.streak = 3;
  click(plain); run(plain, 0.5);
  click(sharp); run(sharp, 0.5);
  expect(lost(plain)).toBeCloseTo(SWEEP);
  expect(lost(sharp)).toBeCloseTo(SWEEP * (1 + 3 * STREAK_HONES));
});

test('the weapon neither spends mana nor waits for the magic to recharge', () => {
  const w = fight('wick');
  w.player.castPause = 5;
  const { mana } = w.player;
  click(w);
  expect(w.strikes).toHaveLength(1);
  expect(w.player.mana).toBeGreaterThanOrEqual(mana);
  expect(w.player.castPause).toBeGreaterThan(4.9);
});

// Arlo

test('Arlo: a bolt flies straight and not very far', () => {
  const near = fight('arlo', 8), far = fight('arlo', 11), wide = fight('arlo', 6);
  for (const w of [near, far]) { click(w); run(w, 1); }
  step(wide, 0.02, { ...still, release: true, aim: 0.8 }, () => 0.5);
  run(wide, 1, { aim: 0.8 });
  expect(lost(near)).toBeCloseTo(BOLT);
  expect(lost(far)).toBe(0);
  expect(lost(wide)).toBe(0);
});

test('Arlo: each hit leaves a circle, up to three, and the next spell fires them all in its own element', () => {
  const w = fight('arlo', 3);
  run(w, 4 * WEAPONS.arlo.every, { strike: true });
  run(w, 0.3);
  expect(w.player.weapon.count).toBe(3);
  w.staff.push(spell('frost'));
  const events = [...click(w), ...run(w, 1.2)], echoes = weaponHits(events);
  expect(w.player.weapon.count).toBe(0);
  expect(echoes).toHaveLength(3);
  for (const e of echoes) expect(e).toMatchObject({ kind: 'frost', amount: ECHO });
});

test('Arlo: circles that wait too long fade', () => {
  const w = fight('arlo', 3);
  click(w);
  run(w, 1);
  expect(w.player.weapon.count).toBe(1);
  run(w, CIRCLES_LAST);
  expect(w.player.weapon.count).toBe(0);
});

test('Arlo: after a dodge the next attack is a beam, which reaches farther and hits harder', () => {
  const w = fight('arlo', 10);
  step(w, 0.02, { ...still, dodge: true, moveX: 1 }, () => 0.5);
  run(w, 0.3);
  Object.assign(w.player, { x: 0, z: 6 });
  const events = [...click(w), ...run(w, 0.4)];
  expect(events.find(e => e.type === 'strike')).toMatchObject({ kind: 'beam' });
  expect(lost(w)).toBeCloseTo(BEAM);
  run(w, 1);
  expect(click(w).find(e => e.type === 'strike')).toMatchObject({ kind: 'bolt' });
});

// Sable

test('Sable: the orbs take turns, one for each element, and come back before they go again', () => {
  const w = fight('sable', 6), events = run(w, 1.3, { strike: true });
  expect(events.filter(e => e.type === 'strike')).toHaveLength(3);
  expect(weaponHits(events).map(e => e.kind)).toEqual(['stone', 'wind', 'frost']);
  const again = run(w, 3, { strike: true });
  expect(again.filter(e => e.type === 'strike').length).toBeGreaterThanOrEqual(2);
  expect(w.strikes.length).toBeLessThanOrEqual(3);
});

test('Sable: the orbs are back sooner from a boss that is close', () => {
  const count = (far: number) => { const w = fight('sable', far); return weaponHits(run(w, 12, { strike: true })).length; };
  expect(count(2)).toBeGreaterThan(count(11));
});

test('Sable: three different orbs that hit in time slow the boss, and one or two do not', () => {
  const w = fight('sable', 4);
  click(w);
  run(w, 0.4);
  click(w);
  run(w, 0.5);
  expect(w.golem!.slowLeft).toBe(0);
  click(w);
  const events = run(w, 0.5);
  expect(events.some(e => e.type === 'aligned' && e.who === 1)).toBe(true);
  expect(w.golem!.slowLeft).toBeGreaterThan(1);
});

test('Sable: a spell takes every orb at hand with it', () => {
  const w = fight('sable', 5);
  w.staff.push(spell('stone'));
  const events = [...click(w), ...run(w, 0.8)];
  expect(weaponHits(events)).toHaveLength(3);
  expect(events.some(e => e.type === 'aligned')).toBe(true);
});

test('Sable: an orb that misses flies out, turns round and comes back', () => {
  const w = fight('sable', 5);
  step(w, 0.02, { ...still, release: true, aim: Math.PI }, () => 0.5);
  run(w, 0.4, { aim: Math.PI });
  expect(w.strikes[0].z).toBeGreaterThan(8);
  run(w, 3, { aim: Math.PI });
  expect(w.strikes).toEqual([]);
  expect(lost(w)).toBe(0);
});


// Linden

test('Linden: the staff has to be close', () => {
  const near = fight('linden', 3), far = fight('linden', 5), behind = fight('linden', 1);
  for (const w of [near, far]) { click(w); run(w, 0.5); }
  step(behind, 0.02, { ...still, release: true, aim: Math.PI }, () => 0.5);
  run(behind, 0.5, { aim: Math.PI });
  expect(lost(near)).toBeCloseTo(SWEEP);
  expect(lost(far)).toBe(0);
  expect(lost(behind)).toBe(0);
});

test('Linden: every third hit in a row is a ground slam that heals', () => {
  const w = fight('linden', 2);
  w.player.hp = 50;
  const kinds = run(w, 5, { strike: true }).filter(e => e.type === 'strike').map(e => e.kind);
  expect(kinds.slice(0, 6)).toEqual(['sweep', 'sweep', 'pound', 'sweep', 'sweep', 'pound']);
  const fresh = fight('linden', 2);
  fresh.player.hp = 50;
  run(fresh, 2.2, { strike: true });
  expect(fresh.player.hp).toBeCloseTo(50 + POUND_HEALS);
  expect(lost(fresh)).toBeCloseTo(2 * SWEEP + POUND);
});

test('Linden: swings at the air count for nothing', () => {
  const w = fight('linden', 9);
  w.player.hp = 50;
  expect(run(w, 5, { strike: true }).filter(e => e.type === 'strike').every(e => e.kind === 'sweep')).toBe(true);
  expect(w.player.hp).toBe(50);
});

test('Linden: the swing after a spell is a ground slam', () => {
  const w = fight('linden', 2);
  w.staff.push(spell('stone'));
  click(w);
  expect(click(w).find(e => e.type === 'strike')).toMatchObject({ kind: 'pound' });
});

test('Linden: the ground slam crushes saplings around it, and a swing does not', () => {
  const w = fight('linden', 2, KIT.linden, 'tree'), grown = (x: number) => ({ id: x, x, z: 6, age: 5 });
  w.golem!.saplings = [grown(3), grown(7)];
  click(w);
  run(w, 1);
  expect(w.golem!.saplings).toHaveLength(2);
  w.player.weapon.charged = 99;
  click(w);
  const events = run(w, 0.5);
  expect(events.filter(e => e.type === 'trampled')).toHaveLength(1);
  expect(w.golem!.saplings.map(s => s.x)).toEqual([7]);
});

test('the extra health against weapons does not make the saplings heal faster', () => {
  const healed = (kit?: number) => {
    const w = createWorld('fight', 'tree', kit);
    Object.assign(w.player, { x: 0, z: 13 });
    Object.assign(w.golem!, { hp: 100, timer: 99, state: 'rest', plantIn: 99, saplings: [{ id: 1, x: 9, z: -9, age: 9 }] });
    run(w, 2);
    return w.golem!.hp - 100;
  };
  expect(healed()).toBeGreaterThan(1);
  expect(healed(KIT.linden)).toBeCloseTo(healed());
});

test('Linden: the ground slam heals friends close by, and only if it hits', () => {
  const far = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A', kit: KIT.linden }, { id: 2, slot: 1, name: 'B', kit: KIT.wick }, { id: 3, slot: 2, name: 'C', kit: KIT.wick }]);
  Object.assign(far.golem!, { x: 0, z: 3, dummy: true, hp: 999, maxHp: 999 });
  Object.assign(far.players[0], { x: 0, z: 6 });
  Object.assign(far.players[1], { x: 3, z: 6, hp: 40 });
  Object.assign(far.players[2], { x: 13, z: 0, hp: 40 });
  far.players[0].weapon.charged = 9;
  const go = (aim: number) => { for (let i = 0; i < 60; i++) stepTeam(far, 0.02, new Map([[1, { aim, release: i === 0, releaseAll: false }]]), () => 0.5); };
  go(0);
  expect(far.players[1].hp).toBeCloseTo(40 + POUND_HEALS);
  expect(far.players[2].hp).toBe(40);
  far.players[0].weapon.charged = 99;
  far.golem!.z = -12;
  go(0);
  expect(far.players[1].hp).toBeCloseTo(40 + POUND_HEALS);
});

// Wick

test('Wick: flames find the boss by themselves, even behind them', () => {
  const w = fight('wick', 8);
  step(w, 0.02, { ...still, release: true, aim: Math.PI }, () => 0.5);
  run(w, 2, { aim: Math.PI });
  expect(lost(w)).toBeCloseTo(FLAME);
});

test('Wick: three hits fill the lanterns, and the next attack lets loose three spirits that give back mana', () => {
  const w = fight('wick', 3);
  for (let i = 0; i < 3; i++) { click(w); run(w, 1); }
  expect(w.player.weapon.count).toBe(3);
  w.player.mana = 10;
  const before = lost(w), first = click(w);
  expect(first.find(e => e.type === 'strike')).toMatchObject({ kind: 'spirit' });
  expect(w.player.weapon.count).toBe(0);
  expect(w.player.mana).toBeGreaterThanOrEqual(10 + SPIRIT_MANA);
  expect(weaponHits(run(w, 1.4))).toHaveLength(3);
  expect(lost(w) - before).toBeCloseTo(3 * SPIRIT);
});

test('Wick: every spell catches a soul too, and spirits do not', () => {
  const w = fight('wick', 3);
  w.staff.push(spell('stone'), spell('stone'));
  click(w);
  expect(w.player.weapon.count).toBe(1);
  click(w);
  expect(w.player.weapon.count).toBe(2);
  w.player.weapon.count = 3;
  click(w);
  run(w, 2);
  expect(w.player.weapon.count).toBe(0);
});

// All of them

test('attacks take the three elements in turn, and hurt a boss as those do', () => {
  for (const who of CHARACTER_IDS) {
    const w = fight(who, 2, kit(who, 'fire', 'water', 'frost'), 'dragon'), seen = weaponHits(run(w, 2.9, { strike: true })).slice(0, 3); // it fears water and frost, and resists fire
    expect(seen.map(e => e.kind), who).toEqual(['fire', 'frost', 'water']);
    expect(seen.map(e => e.scale), who).toEqual([0.65, 1.5, 1.5]);
  }
});

test('merging two spells is one spell to the weapon', () => {
  const w = fight('wick', 3, kit('wick', 'fire', 'water', 'frost'));
  w.staff.push(spell('fire'), spell('water'));
  step(w, 0.02, { ...still, releaseAll: true }, () => 0.5);
  expect(w.player.weapon.count).toBe(1);
});

test('a new build starts with an untouched weapon', () => {
  const w = fight('wick');
  w.player.weapon.count = 3;
  setKit(w.player, KIT.arlo);
  expect(w.player.weapon).toMatchObject({ count: 0, next: 0, charged: 0 });
});

test('nothing a weapon sends out stays for good', () => {
  for (const who of CHARACTER_IDS) for (const aim of [0, 1.5, Math.PI]) {
    const w = fight(who, 5);
    for (let i = 0; i < 300; i++) {
      if (i % 40 === 0) w.staff = [spell('stone')];
      step(w, 0.02, { ...still, aim, strike: true, release: i % 40 === 20, moveX: Math.sin(i / 9) }, () => 0.5);
      expect(w.strikes.length).toBeLessThan(12);
      for (const s of w.strikes) expect(Number.isFinite(s.x + s.z + s.angle + s.age)).toBe(true);
    }
    run(w, 5, { aim });
    expect(w.strikes, `${who} ${aim}`).toEqual([]);
  }
});

test('the weapon can win a fight, and leaves nothing to hit afterwards', () => {
  const w = fight('linden', 2);
  Object.assign(w.golem!, { dummy: false, hp: 1, state: 'rest', timer: 9 });
  click(w);
  expect(run(w, 0.5).some(e => e.type === 'won')).toBe(true);
  expect(toGolem(w, w.player)).toBeLessThan(3);
});

test('a boss has more health against weapons, by how many of the team have one', () => {
  const plain = createWorld('fight', 'dragon').golem!.maxHp, team = (...kits: number[]) => createTeamWorld('fight', kits.map((k, i) => ({ id: i + 1, slot: i, name: '', kit: k })), 'dragon');
  expect(plain).toBe(340);
  expect(createWorld('fight', 'dragon', KIT.arlo).golem!.maxHp).toBe(Math.round(340 * (1 + ARMED_HEALTH)));
  const mixed = team(KIT.arlo, -1);
  expect(mixed.golem!.maxHp).toBe(Math.round(340 * 1.9 * (1 + ARMED_HEALTH / 2)));
  removePlayer(mixed, 1);
  expect(mixed.golem!.maxHp).toBe(340);
});
