export type SpellId = 'fire' | 'stone' | 'wind' | 'frost' | 'storm';
export type MixId =
  | 'steam' | 'lavawall' | 'firewhirl' | 'blast' | 'icewall'
  | 'blizzard' | 'hail' | 'sandstorm' | 'rocks' | 'tornado';
export type SpellKind = SpellId | MixId;
export type RuneId = 'triangle' | 'circle' | 'wave' | 'star' | 'zigzag';

export interface Spell { id: SpellId; name: string; chant: string[]; rune: RuneId }

export const SPELLS: Spell[] = [
  { id: 'fire', name: 'Fireball', chant: ['rise', 'bright', 'flame', 'and', 'burn'], rune: 'triangle' },
  { id: 'stone', name: 'Shield', chant: ['stand', 'strong', 'stone', 'and', 'guard'], rune: 'circle' },
  { id: 'wind', name: 'Wind', chant: ['blow', 'wild', 'wind', 'and', 'push'], rune: 'wave' },
  { id: 'frost', name: 'Frost', chant: ['fall', 'cold', 'frost', 'and', 'freeze'], rune: 'star' },
  { id: 'storm', name: 'Lightning', chant: ['strike', 'swift', 'storm', 'and', 'break'], rune: 'zigzag' },
];

export const MIX_NAMES: Record<MixId, string> = {
  steam: 'Steam cloud', lavawall: 'Lava wall', firewhirl: 'Fire whirl', blast: 'Blast', icewall: 'Ice wall',
  blizzard: 'Blizzard', hail: 'Hail', sandstorm: 'Sandstorm', rocks: 'Falling rocks', tornado: 'Tornado',
};

/** The two spells behind each mix, in alphabetical order. */
export const MIX_PAIRS: Record<MixId, [SpellId, SpellId]> = {
  steam: ['fire', 'frost'], lavawall: ['fire', 'stone'], firewhirl: ['fire', 'wind'], blast: ['fire', 'storm'],
  icewall: ['frost', 'stone'], blizzard: ['frost', 'wind'], hail: ['frost', 'storm'],
  sandstorm: ['stone', 'wind'], rocks: ['stone', 'storm'], tornado: ['storm', 'wind'],
};

export const MIX_IDS = Object.keys(MIX_NAMES) as MixId[];

export function mixOf(a: SpellId, b: SpellId): MixId {
  const [x, y] = [a, b].sort();
  return MIX_IDS.find(m => MIX_PAIRS[m][0] === x && MIX_PAIRS[m][1] === y)!;
}

export function nameOf(kind: SpellKind): string {
  return MIX_NAMES[kind as MixId] ?? SPELLS.find(s => s.id === kind)!.name;
}

export const VOCAB: string[] = [...new Set([...SPELLS.flatMap(s => s.chant), 'great'])];
