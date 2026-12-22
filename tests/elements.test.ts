import { beforeEach, expect, test } from 'vitest';
import { SKIN } from '../src/game/mechanics';
import { scoreChant, type HeardWord } from '../src/casting/chant';
import { hurtGolem } from '../src/game/combat';
import { AFFINITY, multiplier } from '../src/game/elements';
import { DAMAGE, release, stepEffects } from '../src/game/effects';
import { createWorld, type World } from '../src/game/world';
import { DEFAULT_LOADOUT, LOADOUT_SIZE, MIX_IDS, MIX_PAIRS, SPELLS, isLoadout, type SpellKind } from '../src/spells';

beforeEach(() => { SKIN.armored = SKIN.cracked = 1; }); // stoneskin is covered in tests/mechanics.test.ts
const words = (text: string): HeardWord[] => text.split(' ').map(word => ({ word, conf: 1 }));
const lost = (w: World) => w.golem!.maxHp - w.golem!.hp;
const hit = (w: World, kind: SpellKind, amount = 10) => { const before = w.golem!.hp; hurtGolem(w, amount, kind); return before - w.golem!.hp; };
const arena = (boss: 'golem' | 'dragon', distance = 3): World => {
  const w = createWorld('fight', boss);
  Object.assign(w.player, { x: 0, z: 6, aim: 0 });
  Object.assign(w.golem!, { x: 0, z: 6 - distance });
  return w;
};
function use(w: World, kind: SpellKind) {
  w.staff = [{ kind, power: 1, size: 1, great: false, readyIn: 0, left: 5 }];
  release(w, 0);
}
function run(w: World, seconds: number) { for (let t = 0; t < seconds - 1e-6; t += 0.02) stepEffects(w, 0.02); }

test('each boss is weak to two elements, resists two, and takes normal damage from two', () => {
  for (const boss of ['golem', 'dragon'] as const) {
    const values = Object.values(AFFINITY[boss]);
    expect(values.filter(v => v > 1)).toHaveLength(2);
    expect(values.filter(v => v < 1)).toHaveLength(2);
    expect(values.filter(v => v === 1)).toHaveLength(2);
  }
});

test('the golem is hurt by fire and lightning, and the dragon by water and frost', () => {
  const golem = arena('golem'), dragon = arena('dragon');
  expect(hit(golem, 'fire')).toBeCloseTo(15);
  expect(hit(golem, 'storm')).toBeCloseTo(15);
  expect(hit(golem, 'water')).toBeCloseTo(6.5);
  expect(hit(dragon, 'water')).toBeCloseTo(15);
  expect(hit(dragon, 'frost')).toBeCloseTo(15);
  expect(hit(dragon, 'fire')).toBeCloseTo(6.5);
  expect(hit(dragon, 'stone')).toBeCloseTo(6.5);
});

test('a mixed spell takes the average of its two elements', () => {
  expect(multiplier('golem', 'blast')).toBeCloseTo(1.5); // fire and lightning
  expect(multiplier('dragon', 'geyser')).toBeCloseTo((0.65 + 1.5) / 2);
  expect(multiplier('golem', 'rocks')).toBeCloseTo(1.25);
  for (const m of MIX_IDS) expect(multiplier('golem', m)).toBeCloseTo((AFFINITY.golem[MIX_PAIRS[m][0]] + AFFINITY.golem[MIX_PAIRS[m][1]]) / 2);
  expect(multiplier('dragon', 'rock')).toBe(1);
});

test('every element is the best choice against some boss, and none is best against both', () => {
  for (const s of SPELLS) {
    const best = (['golem', 'dragon'] as const).filter(b => AFFINITY[b][s.id] > 1);
    expect(best.length, s.id).toBeLessThanOrEqual(1);
  }
  expect(SPELLS.filter(s => AFFINITY.golem[s.id] > 1 || AFFINITY.dragon[s.id] > 1)).toHaveLength(4);
});

test('water soaks: lightning hits a soaked boss harder, and it cannot burn', () => {
  const dry = arena('golem'), wet = arena('golem');
  expect(hit(dry, 'storm')).toBeCloseTo(15);
  use(wet, 'water');
  run(wet, 0.1);
  expect(wet.golem!.soakLeft).toBeGreaterThan(4);
  expect(hit(wet, 'storm')).toBeCloseTo(22.5);
  expect(hit(wet, 'thunderstorm')).toBeCloseTo(10 * 1.075 * 1.5); // fire and lightning average, then soaked
});

test('fire does not set a soaked boss alight, and water puts out a burn', () => {
  const w = arena('golem', 8);
  use(w, 'water');
  run(w, 0.1);
  w.staff = [{ kind: 'fire', power: 1, size: 1, great: false, readyIn: 0, left: 5 }];
  release(w, 0);
  run(w, 1);
  expect(w.golem!.burnLeft).toBe(0);
  const fresh = arena('golem', 8);
  use(fresh, 'fire');
  run(fresh, 1);
  expect(fresh.golem!.burnLeft).toBeGreaterThan(0);
  use(fresh, 'water');
  run(fresh, 0.4); // the wave takes a moment to reach it
  expect(fresh.golem!.burnLeft).toBe(0);
});

test('frost lasts longer on a soaked boss', () => {
  const dry = arena('dragon'), wet = arena('dragon');
  use(dry, 'frost');
  use(wet, 'water');
  run(wet, 0.1);
  use(wet, 'frost');
  expect(dry.golem!.slowLeft).toBeCloseTo(4, 0);
  expect(wet.golem!.slowLeft).toBeCloseTo(6, 0);
});

test('water is the dragon’s answer: it puts out the breath that is building', () => {
  const w = arena('dragon');
  Object.assign(w.golem!, { state: 'warn', attack: 'breath', timer: 1 });
  use(w, 'water');
  run(w, 0.3);
  expect(w.golem!.attack).toBeNull();
  expect(w.events.some(e => e.type === 'interrupted')).toBe(true);
});

test.each([
  ['geyser', 24 * 1.075], ['glacier', 18 * 0.825], ['thunderstorm', 5 * 1.075 * 1.5 * 4], // the rain soaks it before each strike ['mudpit', 0], ['waterspout', 0],
] as const)('the new mix %s works on a golem in front of it', (kind, damage) => {
  const w = arena('golem', 6);
  use(w, kind);
  run(w, 3.6);
  if (kind === 'mudpit' || kind === 'waterspout') expect(w.golem!.soakLeft).toBeGreaterThan(0);
  else expect(lost(w)).toBeCloseTo(damage, 0);
});

test('a glacier holds the boss still for a moment', () => {
  const w = arena('golem', 6);
  use(w, 'glacier');
  run(w, 0.7);
  expect(w.golem!.state).toBe('held');
});

test('exactly five different elements make a loadout', () => {
  expect(isLoadout(DEFAULT_LOADOUT)).toBe(true);
  expect(DEFAULT_LOADOUT).toHaveLength(LOADOUT_SIZE);
  expect(isLoadout(['fire', 'water', 'wind', 'frost', 'storm'])).toBe(true);
  expect(isLoadout(['fire', 'fire', 'wind', 'frost', 'storm'])).toBe(false);
  expect(isLoadout(['fire', 'wind', 'frost', 'storm'])).toBe(false);
  expect(isLoadout(['fire', 'stone', 'wind', 'frost', 'storm', 'water'])).toBe(false);
  expect(isLoadout(['fire', 'stone', 'wind', 'frost', 'mud'])).toBe(false);
  expect(isLoadout('fire')).toBe(false);
});

test('a chant of an element left at home is not heard as that element', () => {
  const noFrost = ['fire', 'stone', 'wind', 'storm', 'water'] as const;
  const s = scoreChant(words('fall cold frost and freeze'), 10, [...noFrost]);
  expect(s.kind === 'judged' ? s.quality : 0).toBeLessThan(0.3); // none of its words belong to anything carried
  const water = scoreChant(words('pour deep water and drown'), 10, [...noFrost]);
  expect(water).toMatchObject({ kind: 'judged', spell: 'water', quality: 1, mix: null });
});

test('words of a left-behind element never make a changed spell', () => {
  const noFrost = ['fire', 'stone', 'wind', 'storm', 'water'] as const;
  const s = scoreChant(words('rise bright frost and burn'), 10, [...noFrost]);
  expect(s).toMatchObject({ kind: 'judged', spell: 'fire', mix: null });
  const withFrost = scoreChant(words('rise bright frost and burn'), 10, DEFAULT_LOADOUT);
  expect(withFrost).toMatchObject({ kind: 'judged', spell: 'fire', mix: 'steam' });
  const geyser = scoreChant(words('rise bright water and burn'), 10, [...noFrost]);
  expect(geyser).toMatchObject({ kind: 'judged', spell: 'fire', mix: 'geyser' });
});

test('surf is a wave: it reaches the boss after a moment, hits once, pushes, and misses what is beside it', () => {
  const w = arena('golem', 8);
  use(w, 'water');
  run(w, 0.1);
  expect(lost(w)).toBe(0); // still rolling
  run(w, 0.4);
  expect(lost(w)).toBeCloseTo(DAMAGE.water * 0.65);
  expect(w.golem!.z).toBeLessThan(6 - 8); // shoved back
  run(w, 1);
  expect(lost(w)).toBeCloseTo(DAMAGE.water * 0.65); // only once
  const aside = arena('golem', 8);
  Object.assign(aside.golem!, { x: 9 });
  use(aside, 'water');
  run(aside, 1.2);
  expect(lost(aside)).toBe(0);
});

test('surf washes away fireballs that are in its way, but not behind it', () => {
  const w = arena('dragon', 12);
  w.rocks.push({ id: 90, x: 0, z: -2, dx: 0, dz: 1, friendly: false, left: 3, fire: true }, { id: 91, x: 0, z: 9, dx: 0, dz: 1, friendly: false, left: 3, fire: true });
  use(w, 'water');
  run(w, 0.5);
  expect(w.rocks.map(r => r.id)).toEqual([91]);
});
