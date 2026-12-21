export type SpellId = 'fire' | 'stone' | 'wind' | 'frost' | 'storm' | 'water';
export type MixId =
  | 'steam' | 'lavawall' | 'firewhirl' | 'blast' | 'icewall'
  | 'blizzard' | 'hail' | 'sandstorm' | 'rocks' | 'tornado'
  | 'geyser' | 'glacier' | 'mudpit' | 'waterspout' | 'thunderstorm';
export type SpellKind = SpellId | MixId;
export type RuneId = 'triangle' | 'circle' | 'wave' | 'star' | 'zigzag' | 'spiral';

export interface Spell { id: SpellId; name: string; chant: string[]; rune: RuneId }

export const SPELLS: Spell[] = [
  { id: 'fire', name: 'Fireball', chant: ['rise', 'bright', 'flame', 'and', 'burn'], rune: 'triangle' },
  { id: 'stone', name: 'Shield', chant: ['stand', 'strong', 'stone', 'and', 'guard'], rune: 'circle' },
  { id: 'wind', name: 'Wind', chant: ['blow', 'wild', 'wind', 'and', 'push'], rune: 'wave' },
  { id: 'frost', name: 'Frost', chant: ['fall', 'cold', 'frost', 'and', 'freeze'], rune: 'star' },
  { id: 'storm', name: 'Lightning', chant: ['strike', 'swift', 'storm', 'and', 'break'], rune: 'zigzag' },
  { id: 'water', name: 'Water', chant: ['pour', 'deep', 'water', 'and', 'drown'], rune: 'spiral' },
];

/** A wizard carries exactly this many of the six elements, and picks which in the spellbook. */
export const LOADOUT_SIZE = 5;
/** Frost stays in the default five. Swap it for Water in the spellbook. */
export const DEFAULT_LOADOUT: SpellId[] = ['fire', 'stone', 'wind', 'frost', 'storm'];

/** Whether this is a valid loadout: exactly five different, known elements. */
export const isLoadout = (v: unknown): v is SpellId[] =>
  Array.isArray(v) && v.length === LOADOUT_SIZE && new Set(v).size === LOADOUT_SIZE && v.every(id => SPELLS.some(s => s.id === id));

export const MIX_NAMES: Record<MixId, string> = {
  steam: 'Steam cloud', lavawall: 'Lava wall', firewhirl: 'Fire whirl', blast: 'Blast', icewall: 'Ice wall',
  blizzard: 'Blizzard', hail: 'Hail', sandstorm: 'Sandstorm', rocks: 'Falling rocks', tornado: 'Tornado',
  geyser: 'Geyser', glacier: 'Glacier', mudpit: 'Mud pit', waterspout: 'Waterspout', thunderstorm: 'Thunderstorm',
};

/** The two spells behind each mix, in alphabetical order. */
export const MIX_PAIRS: Record<MixId, [SpellId, SpellId]> = {
  steam: ['fire', 'frost'], lavawall: ['fire', 'stone'], firewhirl: ['fire', 'wind'], blast: ['fire', 'storm'],
  icewall: ['frost', 'stone'], blizzard: ['frost', 'wind'], hail: ['frost', 'storm'],
  sandstorm: ['stone', 'wind'], rocks: ['stone', 'storm'], tornado: ['storm', 'wind'],
  geyser: ['fire', 'water'], glacier: ['frost', 'water'], mudpit: ['stone', 'water'], thunderstorm: ['storm', 'water'], waterspout: ['water', 'wind'],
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
