import { CHARACTER_IDS, ELEMENTS, MIX_IDS, MIX_PAIRS, SPELLS, mixOf, signaturesOf, type CastId, type Castable, type CharacterId, type ElementId, type SignatureId, type SpellKind } from '../spells';
import { CLASHES, CLASH_COST, CLASH_MERGE, CONSTELLATIONS, FAVOURED, GUARD, HARMONIES, STRAINED, STRAINED_COST, TRAITS, type Constellation, type Harmony, type HarmonyId } from './attunement';
import { CHARACTERS, type Character } from './characters';
import { SPECS } from './spellbook';
import { readTuning, type Tuning } from './specials';

/** A character with exactly three different elements. */
export interface Build { character: CharacterId; elements: [ElementId, ElementId, ElementId] }

/** Everything a build changes, worked out once, so a fight only has to look numbers up. */
export interface Loadout {
  build: Build; character: Character;
  /** What this wizard can cast: their own four, then three for each element. */
  spells: readonly Castable[];
  maxHp: number; speed: number; mana: number; regen: number;
  /** Multiplies the time the staff takes to recharge. */
  recharge: number;
  /** Health regained each second. */
  mend: number;
  /** Multipliers for how long slows and burns last, for healing received, and for how long Shields and walls stand. */
  slow: number; burn: number; healing: number; walls: number;
  /** Extra damage of lightning on a soaked boss, and of everything on a boss below half health. */
  conducts: number; finisher: number;
  /** Strength of each spell, with the changed spells its elements can make. */
  power: Partial<Record<SpellKind, number>>;
  cost: Partial<Record<CastId, number>>; cooldown: Partial<Record<CastId, number>>;
  /** How much of a blow of each element gets through. */
  taken: Record<ElementId, number>;
  has: Record<ElementId, boolean>;
  harmonies: Harmony[]; clashes: [ElementId, ElementId][]; constellation: Constellation | null;
  /** Signature spells that work differently because of an element. */
  twisted: ReadonlySet<SignatureId>;
  mergeBonus(a: ElementId, b: ElementId): number;
}

/** No build can go past these, whatever it adds up to. */
export const LIMITS = { power: [0.75, 1.35], taken: [0.7, 1.35], speed: [0.85, 1.25], recharge: [0.75, 1.25] } as const;
const within = (v: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, v));

const ids = ELEMENTS.map(e => e.id);
/** Every choice of three elements, in a fixed order. */
const TRIOS = ids.flatMap((a, i) => ids.slice(i + 1).flatMap((b, j) => ids.slice(i + j + 2).map(c => [a, b, c] as Build['elements'])));
/** How many builds there are. Each has a number, which is all a wizard has to carry. */
export const KITS = CHARACTER_IDS.length * TRIOS.length;
/** The wizard without a build, who has every element spell and no mana. */
export const NEUTRAL = -1;

export const buildOf = (kit: number): Build => ({ character: CHARACTER_IDS[Math.floor(kit / TRIOS.length)], elements: [...TRIOS[kit % TRIOS.length]] });

/** The number of a build. */
export function kitOf({ character, elements }: Build): number {
  const trio = TRIOS.findIndex(t => t.every(e => elements.includes(e)));
  return CHARACTER_IDS.indexOf(character) * TRIOS.length + trio;
}

/** Checks a build that was saved or came over the network. */
export function readBuild(v: unknown): Build | null {
  const b = v as Partial<Record<keyof Build, unknown>> | null;
  if (!b || typeof b !== 'object' || !CHARACTER_IDS.includes(b.character as CharacterId) || !Array.isArray(b.elements) || b.elements.length !== 3) return null;
  const elements = ids.filter(e => (b.elements as unknown[]).includes(e));
  return elements.length === 3 ? { character: b.character as CharacterId, elements: b.elements as Build['elements'] } : null;
}

const ready: (Loadout | undefined)[] = new Array(KITS);
const tuned = new Map<CharacterId, Tuning>();
/** Changes how strong a character is, in every build of theirs. Whoever plays them already keeps their health and mana until the next fight. */
export function tune(character: CharacterId, tuning: Tuning): void {
  tuned.set(character, tuning);
  for (let kit = CHARACTER_IDS.indexOf(character) * TRIOS.length, i = 0; i < TRIOS.length; i++) delete ready[kit + i];
}
/** The loadout with this number, or null for a wizard without a build. */
export function loadout(kit: number): Loadout | null {
  if (!(kit >= 0 && kit < KITS) || !Number.isInteger(kit)) return null;
  return ready[kit] ??= compile(buildOf(kit));
}

function compile(build: Build): Loadout {
  const { elements } = build, character = CHARACTERS[build.character], by = tuned.get(build.character) ?? readTuning(null), traits = elements.map(e => TRAITS[e]);
  const sum = (key: 'power' | 'health' | 'speed' | 'recharge' | 'cost' | 'regen' | 'cooldown' | 'slow' | 'mend') => traits.reduce((s, t) => s + (t[key] ?? 0), 0);
  const has = Object.fromEntries(ids.map(e => [e, elements.includes(e)])) as Record<ElementId, boolean>;
  const both = ([a, b]: readonly [ElementId, ElementId]) => has[a] && has[b];
  const harmonies = HARMONIES.filter(h => both(h.pair)), clashes = CLASHES.filter(both);
  const helps = (id: HarmonyId) => harmonies.some(h => h.id === id);

  const own = signaturesOf(build.character), spells: Castable[] = [...own, ...SPELLS.filter(s => elements.includes(s.element))];
  const power: Loadout['power'] = {}, cost: Loadout['cost'] = {}, cooldown: Loadout['cooldown'] = {};
  for (const e of elements) {
    const suits = character.favours.includes(e) ? FAVOURED : character.strained === e ? STRAINED : 0;
    const strength = within(character.power * (1 + sum('power') + suits), LIMITS.power);
    const price = 1 + sum('cost') + (character.strained === e ? STRAINED_COST : 0) + (clashes.some(c => c.includes(e)) ? CLASH_COST : 0);
    for (const s of SPELLS) if (s.element === e) { power[s.id] = strength; cost[s.id] = Math.round(SPECS[s.id].cost * price); }
  }
  for (const s of own) {
    const strikes = SPECS[s.id].damage !== undefined;
    power[s.id] = within(character.power * (1 + sum('power') + (strikes && has.stone ? 0.12 : 0)), LIMITS.power);
    cost[s.id] = Math.round(SPECS[s.id].cost * (1 + sum('cost')));
  }
  for (const m of MIX_IDS) {
    const [a, b] = MIX_PAIRS[m];
    if (has[a] && has[b]) power[m] = (power[a]! + power[b]!) / 2;
  }
  for (const id of Object.keys(power) as SpellKind[]) power[id]! *= by.strength;
  for (const s of spells) cooldown[s.id] = SPECS[s.id].cooldown * (1 + sum('cooldown'));
  const taken = Object.fromEntries(ids.map(e => [e, within(1 + traits.reduce((s, t) => s + (t.fears.includes(e) ? GUARD : t.resists.includes(e) ? -GUARD : 0), 0) - (helps('overgrown') ? 0.08 : 0), LIMITS.taken)])) as Record<ElementId, number>;
  const clashing = new Set(clashes.map(c => mixOf(...c)));
  return {
    build, character, spells, power, cost, cooldown, taken, has, harmonies, clashes,
    maxHp: Math.round((character.hp + sum('health')) * by.health), speed: within(character.speed * (1 + sum('speed')), LIMITS.speed) * by.speed,
    mana: Math.round(character.mana * by.mana), regen: character.regen * (1 + sum('regen')) * by.regen, mend: sum('mend'),
    recharge: within(1 + sum('recharge') - (helps('jetstream') ? 0.08 : 0), LIMITS.recharge),
    slow: 1 + sum('slow') + (helps('permafrost') ? 0.2 : 0), burn: helps('wildflame') ? 1.5 : 1, healing: helps('springtide') ? 1.2 : 1, walls: helps('rampart') ? 1.3 : 1,
    conducts: helps('conductor') ? 0.15 : 0, finisher: helps('finisher') ? 0.15 : 0,
    constellation: CONSTELLATIONS.find(c => c.elements.every(e => has[e])) ?? null,
    twisted: new Set(own.map(s => s.id).filter(id => has[SPECS[id].twist!.element])),
    mergeBonus: (a, b) => (clashing.has(mixOf(a, b)) ? CLASH_MERGE : 1),
  };
}
