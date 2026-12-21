import { MIX_PAIRS, type MixId, type SpellId, type SpellKind } from '../spells';

export type BossId = 'golem' | 'dragon' | 'titan' | 'roc';
/** In the order the boss menu shows them. */
export const BOSS_LIST: BossId[] = ['golem', 'dragon', 'titan', 'roc'];
export const isBoss = (v: unknown): v is BossId => BOSS_LIST.includes(v as BossId);

/**
 * How much of its damage each element does to each boss. 1 is normal.
 * Every boss is weak to two elements, resists two, and takes normal damage from two.
 * Every element is a weakness for at least one boss and a resistance for at least one.
 */
export const AFFINITY: Record<BossId, Record<SpellId, number>> = {
  golem: { fire: 1.5, storm: 1.5, frost: 1, stone: 1, water: 0.65, wind: 0.65 },
  dragon: { water: 1.5, frost: 1.5, wind: 1, storm: 1, fire: 0.65, stone: 0.65 },
  titan: { fire: 1.5, stone: 1.5, wind: 1, storm: 1, frost: 0.65, water: 0.65 },
  roc: { wind: 1.5, frost: 1.5, fire: 1, water: 1, storm: 0.65, stone: 0.65 },
};

/** A mixed spell takes the average of its two elements. Damage from a thrown rock is always normal. */
export function multiplier(boss: BossId, kind: SpellKind | 'rock'): number {
  if (kind === 'rock') return 1;
  const pair = MIX_PAIRS[kind as MixId], table = AFFINITY[boss];
  return pair ? (table[pair[0]] + table[pair[1]]) / 2 : table[kind as SpellId];
}
