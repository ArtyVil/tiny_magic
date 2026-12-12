import { MIX_PAIRS, type MixId, type SpellId, type SpellKind } from '../spells';

export const SPELL_COLORS: Record<SpellId, number> = {
  fire: 0xff7a3d, stone: 0xe0b862, wind: 0x8ff0c8, frost: 0x8fd4ff, storm: 0xffe45c,
};

/** A spell's own colour, or a blend of both for a mix. */
export function colorOf(kind: SpellKind): number {
  const pair = MIX_PAIRS[kind as MixId];
  if (!pair) return SPELL_COLORS[kind as SpellId];
  const [a, b] = pair.map(s => SPELL_COLORS[s]);
  const half = (shift: number) => (((a >> shift) & 255) + ((b >> shift) & 255)) >> 1;
  return (half(16) << 16) | (half(8) << 8) | half(0);
}

export const cssColor = (kind: SpellKind) => `#${colorOf(kind).toString(16).padStart(6, '0')}`;
