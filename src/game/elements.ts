import { elementsOf, type ElementId, type SpellKind } from '../spells';

export type BossId = 'golem' | 'dragon' | 'titan' | 'roc' | 'tree' | 'kraken';
/** In the order the boss menu shows them. */
export const BOSS_LIST: BossId[] = ['golem', 'dragon', 'titan', 'roc', 'tree', 'kraken'];
export const isBoss = (v: unknown): v is BossId => BOSS_LIST.includes(v as BossId);

/**
 * How much of its damage each element does to each boss. 1 is normal.
 * Every boss is weak to at least two elements and resists at least two.
 * Every element is a weakness for at least one boss and a resistance for at least one.
 */
export const AFFINITY: Record<BossId, Record<ElementId, number>> = {
  golem: { fire: 1.5, storm: 1.5, frost: 1, stone: 1, water: 0.65, wind: 0.65, nature: 1.5 },
  dragon: { water: 1.5, frost: 1.5, wind: 1, storm: 1, fire: 0.65, stone: 0.65, nature: 0.65 },
  titan: { fire: 1.5, stone: 1.5, wind: 1, storm: 1, frost: 0.65, water: 0.65, nature: 1 },
  roc: { wind: 1.5, frost: 1.5, fire: 1, water: 1, storm: 0.65, stone: 0.65, nature: 1 },
  tree: { fire: 1.5, wind: 1.5, frost: 1, water: 1, stone: 1, storm: 0.65, nature: 0.65 },
  kraken: { storm: 1.5, nature: 1.5, wind: 1, stone: 1, frost: 1, fire: 0.65, water: 0.65 },
};

/** What each boss attacks with. The roc strikes with its wings, but its beam and marks are lightning. */
export const WIELDS: Record<BossId, { blows: ElementId; breath: ElementId }> = {
  golem: { blows: 'stone', breath: 'stone' }, dragon: { blows: 'fire', breath: 'fire' }, titan: { blows: 'frost', breath: 'frost' },
  roc: { blows: 'wind', breath: 'storm' }, tree: { blows: 'nature', breath: 'nature' }, kraken: { blows: 'water', breath: 'water' },
};

/** A mixed spell takes the average of its two elements. Damage from a thrown rock or a character's own spell is always normal. */
export function multiplier(boss: BossId, kind: SpellKind | 'rock'): number {
  if (kind === 'rock') return 1;
  const made = elementsOf(kind);
  if (!made.length) return 1;
  return made.reduce((sum, e) => sum + AFFINITY[boss][e], 0) / made.length;
}
