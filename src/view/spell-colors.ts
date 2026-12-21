import type { SpellKind } from '../spells';

/** Bright enough to read as text on the dusk sky. */
export const SPELL_COLORS: Record<SpellKind, number> = {
  fire: 0xff7a3d, stone: 0xe0b862, wind: 0x8ff0c8, frost: 0x8fd4ff, storm: 0xffe45c,
  steam: 0xeee4f5, lavawall: 0xff8f3a, firewhirl: 0xffa24d, blast: 0xffb83d, icewall: 0xa5e0f5,
  blizzard: 0xbdf3f5, hail: 0xd3e8ff, sandstorm: 0xecd58a, rocks: 0xdfb583, tornado: 0xc4f5ae,
  water: 0x4aa8ff, geyser: 0x7fd0ff, glacier: 0x9fe8ff, mudpit: 0xb08a5a, waterspout: 0x5fc0ff, thunderstorm: 0xa9b4ff,
};
export const colorOf = (kind: SpellKind): number => SPELL_COLORS[kind];
export const cssColor = (kind: SpellKind) => `#${colorOf(kind).toString(16).padStart(6, '0')}`;
