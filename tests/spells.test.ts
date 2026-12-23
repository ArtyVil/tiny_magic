import { beforeEach, expect, test } from 'vitest';
import { hitPlayer, hurtPlayer } from '../src/game/combat';
import { DAMAGE, OVERCHARGED, SHATTER, release, stepEffects } from '../src/game/effects';
import { CRACKED_SECONDS, SKIN } from '../src/game/mechanics';
import { createTeamWorld, createWorld, step, type Input, type World } from '../src/game/world';
import { ELEMENTS, MIX_IDS, MIX_PAIRS, SPELLS, SPELLS_EACH, mixOf, spellsOf, type SpellKind } from '../src/spells';
import { scoreChant } from '../src/casting/chant';

beforeEach(() => { SKIN.armored = SKIN.cracked = 1; });
const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
const lost = (w: World) => w.golem!.maxHp - w.golem!.hp;
/** A boss that takes normal damage from what is tested, standing `far` in front of the wizard. */
function arena(boss: 'golem' | 'dragon' | 'titan' | 'roc' = 'golem', far = 6): World {
  const w = createWorld('fight', boss);
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  Object.assign(w.golem!, { x: 0, z: 6 - far, timer: 99 });
  return w;
}
const held = (kind: SpellKind, power = 1) => ({ kind, power, size: 1, great: false, readyIn: 0, left: 9 });
function use(w: World, kind: SpellKind, power = 1) { release(w, w.player.aim, held(kind, power)); }
function run(w: World, seconds: number) { for (let t = 0; t < seconds - 1e-6; t += 0.02) stepEffects(w, 0.02); }

test('there are seven elements with three spells each, all said and drawn differently', () => {
  expect(ELEMENTS).toHaveLength(7);
  for (const { id } of ELEMENTS) { expect(spellsOf(id)).toHaveLength(SPELLS_EACH); expect(spellsOf(id)[0].id).toBe(id); }
  expect(new Set(SPELLS.map(s => s.rune)).size).toBe(21);
  const words = SPELLS.flatMap(s => s.chant).filter(x => x !== 'and');
  expect(new Set(words).size).toBe(words.length);
});

test('every pair of elements has a mix, whichever of their spells are used, and one element has none with itself', () => {
  expect(MIX_IDS).toHaveLength(21);
  for (const a of SPELLS) for (const b of SPELLS) {
    const mix = mixOf(a.id, b.id);
    if (a.element === b.element) expect(mix).toBeNull();
    else expect([...MIX_PAIRS[mix!]].sort()).toEqual([a.element, b.element].sort());
  }
});

test('a word from the same element is only a wrong word, and one from another element changes the spell', () => {
  const say = (text: string) => scoreChant(text.split(' ').map(word => ({ word, conf: 1 })), 10);
  expect(say('rise bright ember and burn')).toMatchObject({ spell: 'fire', mix: null, swapped: ['ember'] });
  expect(say('rise bright ivy and burn')).toMatchObject({ spell: 'fire', mix: 'wildfire' });
  expect(say('climb tangled acorn and splash')).toMatchObject({ spell: 'nature', mix: 'raingarden' });
});

test('wisps find the boss without being aimed, strike three times and set it alight', () => {
  const w = arena('roc');
  w.player.aim = Math.PI; // facing away
  use(w, 'wisps');
  run(w, 2.2);
  expect(w.events.filter(e => e.type === 'golem-hit' && !e.steady)).toHaveLength(3);
  expect(lost(w)).toBeGreaterThan(DAMAGE.wisps * 3);
  expect(w.effects).toEqual([]);
});

test('a phoenix gets a falling wizard back up once', () => {
  const w = arena();
  use(w, 'phoenix');
  hurtPlayer(w, 500, w.player);
  expect(w.phase).toBe('fight');
  expect(w.player).toMatchObject({ down: false, hp: 35 });
  expect(w.effects).toEqual([]);
  hurtPlayer(w, 500, w.player);
  expect(w.phase).toBe('lost');
});

test('a boulder shoves the boss, breaks rocks on its way and cracks stoneskin for a while', () => {
  const w = arena('golem', 7);
  w.rocks.push({ id: 90, x: 0, z: 3, dx: 0, dz: 1, friendly: false, left: 3 });
  use(w, 'boulder');
  run(w, 1.5);
  expect(w.rocks).toEqual([]);
  expect(lost(w)).toBeCloseTo(DAMAGE.boulder);
  expect(w.golem!.z).toBeLessThan(6 - 7 - 2);
  expect(w.golem!.crackedLeft).toBeGreaterThan(0);
  expect(w.golem!.crackedLeft).toBeLessThan(CRACKED_SECONDS);
});

test.each(['slam', 'charge'] as const)('a quake trips a boss out of a %s, on any side', attack => {
  const w = arena('roc', 4);
  w.player.aim = Math.PI;
  Object.assign(w.golem!, { state: 'warn', attack, timer: 1 });
  use(w, 'quake');
  expect(w.golem!.attack).toBeNull();
  expect(lost(w)).toBeCloseTo(DAMAGE.quake * 0.65);
});

test('a tailwind makes its wizard and friends close by faster', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A' }, { id: 2, slot: 1, name: 'B' }, { id: 3, slot: 3, name: 'C' }]);
  Object.assign(w.players[2], { x: -10 });
  use(w, 'tailwind');
  expect(w.effects.map(e => e.by).sort()).toEqual([1, 2]);
  const slow = arena(), fast = arena();
  use(fast, 'tailwind');
  for (const x of [slow, fast]) step(x, 0.1, { ...still, moveX: 1 }, () => 0.5);
  expect(fast.player.x / slow.player.x).toBeCloseTo(1.4);
});

test('a wind blade cuts on the way out and on the way back', () => {
  const w = arena('golem', 6);
  use(w, 'windblade');
  run(w, 0.8);
  expect(lost(w)).toBeCloseTo(DAMAGE.windblade * 0.65);
  run(w, 1.6);
  expect(lost(w)).toBeCloseTo(DAMAGE.windblade * 0.65 * 2);
  expect(w.effects).toEqual([]);
});

test('an ice lance shatters a slowed boss for more, which ends the slowing', () => {
  const plain = arena('golem', 12), slowed = arena('golem', 12);
  slowed.golem!.slowLeft = 4;
  for (const w of [plain, slowed]) { use(w, 'icelance'); run(w, 0.6); }
  expect(lost(plain)).toBeCloseTo(DAMAGE.icelance);
  expect(lost(slowed)).toBeCloseTo(DAMAGE.icelance * SHATTER);
  expect(slowed.golem!.slowLeft).toBe(0);
});

test('the boss goes for a snowman, which bursts when it is hit', () => {
  const w = arena('golem', 8);
  use(w, 'snowman');
  const man = w.effects[0];
  Object.assign(w.golem!, { state: 'rest', timer: 0.01 });
  Object.assign(w.player, { x: -8 }); // well away from it
  let threatened = false;
  for (let t = 0; t < 7.5 && !man.stage; t += 0.02) {
    step(w, 0.02, still, () => 0.1);
    threatened ||= w.golem!.state === 'warn';
  }
  expect(threatened).toBe(true);
  expect(man.stage).toBe(1);
  expect(w.player.hp).toBe(100);
});

test('ball lightning zaps while the boss is near, and harder once it is soaked', () => {
  const dry = arena('dragon', 5), wet = arena('dragon', 5);
  for (const w of [dry, wet]) use(w, 'orb');
  wet.golem!.soakLeft = 9;
  run(dry, 1.7);
  run(wet, 1.7);
  expect(lost(dry)).toBeCloseTo(DAMAGE.orb * 2);
  expect(lost(wet)).toBeCloseTo(DAMAGE.orb * 2 * 1.5);
});

test('an overcharge goes into the next spell and is then used up', () => {
  const w = arena('dragon', 6);
  w.staff = [held('overcharge'), held('storm'), held('storm')];
  for (let i = 0; i < 3; i++) step(w, 0.02, { ...still, release: true }, () => 0.5);
  expect(lost(w)).toBeCloseTo(DAMAGE.storm * (OVERCHARGED + 1));
});

test('an overcharge also goes into a merged spell', () => {
  const power = (charged: boolean) => {
    const w = arena();
    if (charged) use(w, 'overcharge');
    w.staff = [held('fire'), held('frost')];
    step(w, 0.02, { ...still, releaseAll: true }, () => 0.5);
    return w.effects.find(e => e.kind === 'steam')!.power;
  };
  expect(power(true) / power(false)).toBeCloseTo(OVERCHARGED);
});

test('a bubble takes one blow from any side', () => {
  const w = arena();
  use(w, 'bubble');
  hitPlayer(w, 20, { x: 0, z: 12 }); // from behind
  expect(w.player.hp).toBe(100);
  expect(w.events.some(e => e.type === 'popped')).toBe(true);
  hitPlayer(w, 20, { x: 0, z: 12 });
  expect(w.player.hp).toBe(80);
});

test('a water jet follows the aim, soaks and pushes', () => {
  const w = arena('roc', 6);
  use(w, 'jet');
  run(w, 1);
  const first = lost(w);
  expect(first).toBeCloseTo(DAMAGE.jet, 0);
  expect(w.golem!.soakLeft).toBeGreaterThan(2);
  expect(w.golem!.z).toBeLessThan(0);
  w.player.aim = Math.PI;
  run(w, 1);
  expect(lost(w)).toBe(first);
});

test('vines hold the boss to the spot and stop a charge, and it can still attack', () => {
  const w = arena('titan', 8), { x, z } = w.golem!;
  Object.assign(w.golem!, { state: 'warn', attack: 'charge', timer: 1 });
  use(w, 'nature');
  run(w, 0.5);
  expect(w.golem!.attack).toBeNull();
  Object.assign(w.golem!, { state: 'walk', next: 'slam', timer: 1 });
  let warned = false;
  for (let t = 0; t < 1.6; t += 0.02) warned ||= step(w, 0.02, still, () => 0.5).some(e => e.type === 'warn');
  expect(w.golem).toMatchObject({ x, z });
  expect(warned).toBe(true);
  run(w, 2);
  expect(lost(w)).toBeCloseTo(DAMAGE.nature + DAMAGE.thorns * 3.1, 0);
});

test('a bloom heals everyone standing in it, up to full health', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A' }, { id: 2, slot: 1, name: 'B' }, { id: 3, slot: 3, name: 'C' }]);
  Object.assign(w.players[0], { hp: 50 });
  Object.assign(w.players[1], { hp: 95 });
  Object.assign(w.players[2], { hp: 50, x: -10 });
  use(w, 'bloom');
  run(w, 6.1);
  expect(w.players[0].hp).toBeCloseTo(65, 0);
  expect(w.players[1].hp).toBe(100);
  expect(w.players[2].hp).toBe(50);
});

test('a sprout throws acorns by itself, and water grows it into a tree that throws harder', () => {
  const w = arena('titan', 8), wet = arena('titan', 8);
  use(w, 'sprout');
  use(wet, 'sprout');
  use(wet, 'bubble'); // any water will do
  run(w, 12.4);
  run(wet, 12.4);
  expect(lost(w)).toBeCloseTo(DAMAGE.sprout * 7);
  expect(lost(wet)).toBeCloseTo(DAMAGE.sprout * 7 * 1.8);
  use(w, 'sprout');
  use(w, 'sprout');
  expect(w.effects).toHaveLength(1); // one each
});

test.each(['wildfire', 'petalstorm', 'winterrose', 'stormbees', 'thornwall'] as const)('the nature mix %s hurts the boss', kind => {
  const w = arena('titan', 4);
  use(w, kind);
  run(w, 6);
  expect(lost(w)).toBeGreaterThan(10);
});

test('a rain garden heals and soaks', () => {
  const w = arena('titan', 4);
  w.player.hp = 40;
  use(w, 'raingarden');
  run(w, 1);
  expect(w.player.hp).toBeCloseTo(44, 0);
  expect(w.golem!.soakLeft).toBeGreaterThan(0);
});

test('a friend’s attack never swallows a helping spell in a team combo', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A' }, { id: 2, slot: 1, name: 'B' }]);
  release(w, 0, held('bloom'), w.players[0]);
  release(w, 0, held('fire'), w.players[1]);
  expect(w.effects.map(e => e.kind)).toEqual(['bloom', 'fire']);
});
