/** Characters that belong to one admin each, and that nobody else can play. The first is still to be made. Kept free of imports, because the accounts server uses it too. */
export const SPECIAL = new Set<string>();

/** What can be changed about a special character. Each is a multiplier, and 1 is how they were made. */
export const TUNABLE = ['health', 'speed', 'strength', 'mana', 'regen'] as const;
export type Tuning = Record<(typeof TUNABLE)[number], number>;
export const TUNING_RANGE = [0.5, 2] as const;

/** Reads a tuning. Anything missing or damaged is 1. */
export function readTuning(v: unknown): Tuning {
  const [low, high] = TUNING_RANGE, given = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(TUNABLE.map(key => { const n = given[key]; return [key, typeof n === 'number' && Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : 1]; })) as Tuning;
}
