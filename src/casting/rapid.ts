import { SIGNATURES, SPELLS, type CastId, type Castable } from '../spells.js';

/** After this many casts of a spell, saying its name is enough. */
export const RAPID_AT = 100;
/** How accurate a rapid cast counts as. It always works, and the full chant said perfectly still hits harder. */
export const RAPID_QUALITY = 0.9;
const MOST = 1_000_000;

/** How often each spell has worked, wherever it was cast. */
export type Casts = Partial<Record<CastId, number>>;
const IDS: CastId[] = [...SPELLS, ...SIGNATURES].map(s => s.id);

/** Reads counts that were saved. Anything that isn't one is left out. */
export function readCasts(v: unknown): Casts {
  const from = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(IDS.flatMap(id => (Object.hasOwn(from, id) && Number.isInteger(from[id]) && (from[id] as number) > 0 ? [[id, Math.min(MOST, from[id] as number)]] : [])));
}
const both = (a: Casts, b: Casts, how: (x: number, y: number) => number): Casts => readCasts(Object.fromEntries(IDS.map(id => [id, how(a[id] ?? 0, b[id] ?? 0)])));
/** Two copies of the same counting: the longer one is right. */
export const mostCasts = (a: Casts, b: Casts): Casts => both(a, b, Math.max);
/** Two countings that have nothing to do with each other. */
export const addCasts = (a: Casts, b: Casts): Casts => both(a, b, (x, y) => x + y);

export const rapidIn = (casts: Casts): Set<CastId> => new Set(IDS.filter(id => (casts[id] ?? 0) >= RAPID_AT));

/** Names that are heard as something else: one the voice model has no word for, one that it takes "bubble" for unless it is two words, and two that it often mistakes. */
const HEARD_AS: Partial<Record<CastId, string[]>> = { runestorm: ['rune storm'], fire: ['fire ball', 'fireball'], orb: ['ball lightning', 'fall lightning'], heartwood: ['heart of the forest', 'heart of forest', 'heart the forest', 'heart forest'] };
/** Every way that the name of this spell may be heard. The first is how it is said. */
export const nameForms = ({ id, name }: Castable): string[][] => (HEARD_AS[id] ?? [name.toLowerCase()]).map(form => form.split(' '));
/** The words to listen for, for a rapid cast of this spell. */
export const nameWords = (spell: Castable): string[] => nameForms(spell)[0];
