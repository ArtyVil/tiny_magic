import { beforeEach, expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { bonusFor, MOST_BONUS } from '../src/game/boons';
import { heal, hitPlayer, hurtGolem, hurtPlayer } from '../src/game/combat';
import { ATTUNED_POWER, CHAIN_RESTS, CHAIN_SECONDS } from '../src/game/attunement';
import { CHARACTERS, MOMENTUM, OVERGROWTH_WARD, PATIENCE_EACH, PATIENCE_MOST, SPARE_PARTS, SPARE_WARD } from '../src/game/characters';
import { DOOM_LEAST, DOOM_MOST, DOOM_SHARE, EXPOSED, REWIND_HEALS, WEAKENED } from '../src/game/signatures';
import { SKIN } from '../src/game/mechanics';
import { kitOf, loadout } from '../src/game/loadout';
import { SPECS, ULTIMATE_WAIT } from '../src/game/spellbook';
import type { BossId } from '../src/game/elements';
import { cast, createTeamWorld, createWorld, step, type Input, type ReadySpell, type World } from '../src/game/world';
import type { CastId, CharacterId, ElementId, SpellKind } from '../src/spells';

beforeEach(() => { SKIN.armored = SKIN.cracked = 1; });
const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
const kit = (character: CharacterId, ...e: ElementId[]) => kitOf({ character, elements: e as [ElementId, ElementId, ElementId] });
function fight(k: number, boss: BossId = 'golem', far = 6): World {
  const w = createWorld('fight', boss, k);
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  Object.assign(w.golem!, { x: 0, z: 6 - far, timer: 99 });
  return w;
}
const perfect = (spell: CastId): CastScore => ({ kind: 'judged', spell, quality: 1, mix: null, great: false, hits: [], swapped: [] });
const run = (w: World, seconds: number, input: Partial<Input> = {}) => { const events = []; for (let t = 0; t < seconds - 1e-6; t += 0.05) events.push(...step(w, 0.05, { ...still, ...input }, () => 0.5)); return events; };
const held = (kind: SpellKind, power = 1): ReadySpell => ({ kind, power, size: 1, great: false, readyIn: 0, left: 12 });
/** Lets one spell go and gives the events. */
const letGo = (w: World, ...kinds: SpellKind[]) => { w.staff = kinds.map(k => held(k)); return step(w, 0.05, { ...still, release: kinds.length === 1, releaseAll: kinds.length > 1 }, () => 0.5); };

test('a wizard without a build plays as before: no mana, no cooldowns, 100 health', () => {
  const w = createWorld('fight');
  expect(w.player).toMatchObject({ kit: -1, maxHp: 100, hp: 100 });
  for (let i = 0; i < 6; i++) { w.staff = []; expect(cast(w, perfect('phoenix'), () => 0).outcome).toBe('work'); }
});

test('a build sets health and mana', () => {
  const w = fight(kit('linden', 'nature', 'stone', 'water')), l = loadout(w.player.kit)!;
  expect(w.player).toMatchObject({ maxHp: 131, hp: 131, mana: l.mana });
});

test('a cast costs mana and starts its cooldown', () => {
  const w = fight(kit('arlo', 'fire', 'wind', 'frost')), before = w.player.mana, l = loadout(w.player.kit)!;
  expect(cast(w, perfect('fire'), () => 0).outcome).toBe('work');
  expect(w.player.mana).toBeCloseTo(before - l.cost.fire!);
  const again = cast(w, perfect('fire'), () => 0);
  expect(again).toMatchObject({ outcome: null, refused: 'cooling' });
  expect(w.player.mana).toBeCloseTo(before - l.cost.fire!);
  run(w, l.cooldown.fire! + 0.1);
  expect(cast(w, perfect('fire'), () => 0).outcome).toBe('work');
});

test('without the mana for it a spell is refused, and that costs nothing', () => {
  const w = fight(kit('arlo', 'fire', 'wind', 'frost'));
  Object.assign(w.player, { mana: 5, streak: 2 });
  expect(cast(w, perfect('fire'), () => 0)).toMatchObject({ outcome: null, refused: 'mana' });
  expect(w.player).toMatchObject({ mana: 5, streak: 2, stats: { casts: 0 } });
});

test('a spell from outside the build is refused', () => {
  const w = fight(kit('arlo', 'fire', 'wind', 'frost'));
  for (const spell of ['water', 'doom'] as const) expect(cast(w, perfect(spell), () => 0)).toMatchObject({ outcome: null, refused: 'unknown' });
});

test('a fizzle or a misfire costs no mana and starts no cooldown', () => {
  const w = fight(kit('arlo', 'fire', 'wind', 'frost')), before = w.player.mana, poor: CastScore = { ...perfect('fire'), quality: 0.4 } as CastScore;
  for (const luck of [0.35, 0.99]) {
    w.player.castPause = 0;
    expect(['misfire', 'fizzle']).toContain(cast(w, poor, () => luck).outcome);
  }
  expect(w.player.mana).toBe(before);
  expect(w.player.ready.fire ?? 0).toBeLessThanOrEqual(w.time);
});

test('mana comes back, but never past the most', () => {
  const w = fight(kit('wick', 'fire', 'wind', 'frost')), l = loadout(w.player.kit)!;
  w.player.mana = 10;
  run(w, 2);
  expect(w.player.mana).toBeCloseTo(10 + 2 * l.regen, 0);
  run(w, 30);
  expect(w.player.mana).toBe(l.mana);
});

test('an ultimate cannot open a fight, and can be tried at once in practice', () => {
  const k = kit('arlo', 'fire', 'wind', 'frost'), w = fight(k);
  expect(cast(w, perfect('runestorm'), () => 0).refused).toBe('cooling');
  run(w, ULTIMATE_WAIT + 0.1);
  expect(cast(w, perfect('runestorm'), () => 0).outcome).toBe('work');
  expect(cast(createWorld('practice', 'golem', k), perfect('runestorm'), () => 0).outcome).toBe('work');
});

test('a blow of an element you resist hurts less, and one you fear hurts more', () => {
  const hurt = (k: number, boss: BossId) => { const w = fight(k, boss); hitPlayer(w, 20, w.golem!); return w.player.maxHp - w.player.hp; };
  const plain = kit('arlo', 'wind', 'frost', 'nature'); // fire: feared by frost and nature
  expect(hurt(plain, 'dragon')).toBeCloseTo(20 * loadout(plain)!.taken.fire);
  expect(loadout(plain)!.taken.fire).toBeGreaterThan(1.2);
  const wet = kit('arlo', 'water', 'stone', 'wind');
  expect(hurt(wet, 'dragon')).toBeLessThan(20 * 0.8);
});

test('healing stops at your own full health, and only Linden turns the rest into a ward', () => {
  const w = fight(kit('linden', 'frost', 'stone', 'storm'));
  w.player.hp = w.player.maxHp - 4;
  heal(w.player, 10);
  expect(w.player).toMatchObject({ hp: w.player.maxHp, ward: 6 });
  heal(w.player, 500);
  expect(w.player.ward).toBe(OVERGROWTH_WARD);
  hurtPlayer(w, 12, w.player);
  expect(w.player).toMatchObject({ hp: w.player.maxHp, ward: 3 });
  hurtPlayer(w, 12, w.player);
  expect(w.player).toMatchObject({ hp: w.player.maxHp - 9, ward: 0 });
  const other = fight(kit('wick', 'frost', 'stone', 'storm'));
  heal(other.player, 50);
  expect(other.player.ward).toBe(0);
});

test('Momentum: a dodge makes the next spell stronger, once', () => {
  const w = fight(kit('arlo', 'fire', 'frost', 'nature'));
  step(w, 0.05, { ...still, dodge: true }, () => 0.5);
  expect(bonusFor(w, w.player, held('fire'))).toBeCloseTo(0.2);
  letGo(w, 'stone');
  expect(bonusFor(w, w.player, held('fire'))).toBe(0);
  const other = fight(kit('wick', 'fire', 'frost', 'nature'));
  step(other, 0.05, { ...still, dodge: true }, () => 0.5);
  expect(bonusFor(other, other.player, held('fire'))).toBe(0);
});

test('Patience: a held spell grows for Sable, up to a limit', () => {
  const w = fight(kit('sable', 'fire', 'frost', 'wind')), spell = held('fire');
  spell.left -= 2;
  expect(bonusFor(w, w.player, spell)).toBeCloseTo(0.08);
  spell.left = 0.5;
  expect(bonusFor(w, w.player, spell)).toBeCloseTo(0.2);
});

test('bonuses add up and stop at the limit', () => {
  const w = fight(kit('sable', 'fire', 'frost', 'wind')), spell = held('fire');
  spell.left = 0.5;
  for (const b of ['momentum', 'kindled', 'attuned', 'lit'] as const) w.player.until[b] = w.time + 5;
  expect(bonusFor(w, w.player, spell)).toBe(MOST_BONUS);
});

test('releasing all three elements attunes you, and then the chain rests', () => {
  const w = fight(kit('arlo', 'fire', 'frost', 'wind')); // no constellation
  letGo(w, 'fire');
  letGo(w, 'icelance');
  expect(w.player.chain).toEqual(['fire', 'frost']);
  const events = letGo(w, 'windblade');
  expect(events).toContainEqual(expect.objectContaining({ type: 'attuned', who: 1 }));
  expect(w.player.chain).toEqual([]);
  expect(bonusFor(w, w.player, held('fire'))).toBeCloseTo(ATTUNED_POWER);
  letGo(w, 'fire');
  expect(w.player.chain).toEqual([]); // resting
  run(w, CHAIN_RESTS);
  letGo(w, 'fire');
  expect(w.player.chain).toEqual(['fire']);
});

test('a merged spell counts for both of its elements, and an own spell for none', () => {
  const w = fight(kit('arlo', 'fire', 'frost', 'wind'));
  letGo(w, 'volley');
  expect(w.player.chain).toEqual([]);
  letGo(w, 'fire', 'frost');
  expect([...w.player.chain].sort()).toEqual(['fire', 'frost']);
});

test('a chain that takes too long is lost', () => {
  const w = fight(kit('arlo', 'fire', 'frost', 'wind'));
  letGo(w, 'fire');
  run(w, CHAIN_SECONDS + 0.1);
  letGo(w, 'frost');
  expect(w.player.chain).toEqual(['frost']);
});

test('the Forge gives a ward and the Spring Rain heals', () => {
  const forge = fight(kit('wick', 'fire', 'stone', 'water'));
  letGo(forge, 'fire'); letGo(forge, 'boulder');
  expect(forge.player.ward).toBe(0);
  letGo(forge, 'jet');
  expect(forge.player.ward).toBe(18);
  const rain = fight(kit('wick', 'wind', 'water', 'nature'));
  rain.player.hp = 50;
  letGo(rain, 'wind'); letGo(rain, 'jet');
  const before = rain.player.hp;
  letGo(rain, 'sprout');
  expect(rain.player.hp - before).toBeGreaterThan(9);
});

test('clashing elements merge harder than friendly ones', () => {
  const lost = (k: number, a: SpellKind, b: SpellKind) => { const w = fight(k, 'roc', 4); w.staff = [held(a), held(b)]; step(w, 0.05, { ...still, releaseAll: true }, () => 0.5); return w.effects[0]?.power ?? 0; };
  expect(lost(kit('wick', 'fire', 'frost', 'storm'), 'fire', 'frost')).toBeCloseTo(1.5 * 1.25);
  expect(lost(kit('wick', 'fire', 'nature', 'storm'), 'fire', 'nature')).toBeCloseTo(1.5);
});

test('Last spark hits harder only below half health', () => {
  const w = fight(kit('wick', 'fire', 'storm', 'nature'), 'roc'), g = w.golem!;
  hurtGolem(w, 10, 'fire', false, 1);
  expect(g.maxHp - g.hp).toBeCloseTo(10);
  g.hp = g.maxHp * 0.4;
  const before = g.hp;
  hurtGolem(w, 10, 'fire', false, 1);
  expect(before - g.hp).toBeCloseTo(11.5);
});

test('slows last longer with Frost, and longer still with Water', () => {
  const slowed = (k: number) => { const w = fight(k, 'golem', 4); letGo(w, 'frost'); return w.golem!.slowLeft; };
  const plain = slowed(-1), cold = slowed(kit('wick', 'frost', 'fire', 'wind')), deep = slowed(kit('wick', 'frost', 'water', 'wind'));
  expect(cold / plain).toBeCloseTo(1.25, 1);
  expect(deep / plain).toBeCloseTo(1.45, 1);
});

test('the fastest and slowest builds move at different speeds', () => {
  const walked = (k: number) => { const w = fight(k, 'golem', 14); const from = w.player.x; run(w, 1, { moveX: 1 }); return w.player.x - from; };
  expect(walked(kit('arlo', 'wind', 'fire', 'storm')) / walked(kit('linden', 'stone', 'nature', 'frost'))).toBeGreaterThan(1.25);
});

test('in a team everyone has their own build', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A', kit: kit('arlo', 'fire', 'wind', 'storm') }, { id: 2, slot: 1, name: 'B', kit: kit('linden', 'nature', 'stone', 'water') }, { id: 3, slot: 2, name: 'C' }]);
  expect(w.players.map(p => p.maxHp)).toEqual([82, 131, 100]);
});

test('every number in the spellbook is what a build starts from', () => {
  const l = loadout(kit('wick', 'fire', 'frost', 'nature'))!;
  expect(l.cost.nature).toBe(Math.round(SPECS.nature.cost * 1.15)); // frost and nature clash
  expect(l.cooldown.nature).toBeCloseTo(SPECS.nature.cooldown * 1.1);
  expect(loadout(kit('wick', 'wind', 'frost', 'water'))!.cost.wind).toBe(SPECS.wind.cost);
});

test('what a card says about a passive or a spell is what the rules do', () => {
  const percent = (v: number) => `${Math.round(v * 100)}%`, said = (id: CastId) => `${SPECS[id].text} ${SPECS[id].status} ${SPECS[id].twist?.text}`;
  expect(CHARACTERS.arlo.passive.text).toContain(percent(MOMENTUM));
  for (const v of [PATIENCE_EACH, PATIENCE_MOST]) expect(CHARACTERS.sable.passive.text).toContain(percent(v));
  expect(CHARACTERS.linden.passive.text).toContain(` ${OVERGROWTH_WARD} damage`);
  expect(CHARACTERS.wick.passive.text).toContain(`${SPARE_PARTS} mana`);
  expect(CHARACTERS.wick.passive.text).toContain(` ${SPARE_WARD} damage`);
  expect(said('flare')).toContain(percent(1 - WEAKENED));
  for (const v of [percent(DOOM_SHARE), `at least ${DOOM_LEAST}`, `at most ${DOOM_MOST}`]) expect(said('doom')).toContain(v);
  expect(said('rewind')).toContain(`up to ${REWIND_HEALS}`);
  for (const id of ['eclipse', 'stag', 'mine'] as const) expect(said(id)).toContain(percent(EXPOSED - 1));
  const most = Math.max(...Object.values(CHARACTERS).map(c => c.hp)), least = Math.min(...Object.values(CHARACTERS).map(c => c.hp));
  for (const c of Object.values(CHARACTERS)) {
    expect(c.strengths.includes('The most health'), c.name).toBe(c.hp === most);
    expect(c.weaknesses.includes('The least health'), c.name).toBe(c.hp === least);
  }
});
