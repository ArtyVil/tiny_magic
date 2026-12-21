import { MIX_PAIRS, type MixId, type SpellId, type SpellKind } from '../spells';

export type BossId = 'golem' | 'dragon';

/** How much of its damage each element does to each boss. 1 is normal. Each boss is weak to two elements and resists two. */
export const AFFINITY: Record<BossId, Record<SpellId, number>> = {
  golem: { fire: 1.5, storm: 1.5, frost: 1, stone: 1, water: 0.65, wind: 0.65 },
  dragon: { water: 1.5, frost: 1.5, wind: 1, storm: 1, fire: 0.65, stone: 0.65 },
};

/** A mixed spell takes the average of its two elements. Damage from a thrown rock is always normal. */
export function multiplier(boss: BossId, kind: SpellKind | 'rock'): number {
  if (kind === 'rock') return 1;
  const pair = MIX_PAIRS[kind as MixId], table = AFFINITY[boss];
  return pair ? (table[pair[0]] + table[pair[1]]) / 2 : table[kind as SpellId];
}

/** What the spellbook tells a player about a boss. */
export const WEAK_TO: Record<BossId, SpellId[]> = { golem: ['fire', 'storm'], dragon: ['water', 'frost'] };
export const RESISTS: Record<BossId, SpellId[]> = { golem: ['water', 'wind'], dragon: ['fire', 'stone'] };
