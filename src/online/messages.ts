import type { CastScore } from '../casting/chant';
import { MIX_PAIRS, SIGNATURES, SPELLS, isSpell, spellOf, type MixId } from '../spells';
import { FORMATS } from '../game/duel';
import { isBoss, type BossId } from '../game/elements';
import { NEUTRAL, kitOf, readBuild, type Build } from '../game/loadout';
import type { CastResult, GameEvent, Stats, World } from '../game/world';

/** Why someone can't be in a game. `moved` means the same player opened it somewhere else, `locked` that their character is someone else's, and `slow` that a found opponent had to wait too long for them. */
export type Refusal = 'missing' | 'full' | 'started' | 'gone' | 'moved' | 'locked' | 'slow';

export type ToServer =
  /** `key` takes back a place after losing the connection. Without a build comes the wizard of older versions. A special character needs a `pass` from the accounts server. */
  | { t: 'hello'; name: string; key?: string; build?: Build; pass?: string }
  /** Changes character or elements. Only while practising. */
  | { t: 'build'; build: Build; pass?: string }
  | { t: 'move'; x: number; z: number; aim: number; dodge?: boolean; release?: boolean; releaseAll?: boolean; /** Keeps attacking with the weapon. */ strike?: boolean }
  | { t: 'cast'; score: CastScore }
  | { t: 'ready'; on: boolean }
  /** Picks who the team fights next. Only while practising. */
  | { t: 'boss'; boss: BossId }
  /** Picks a duel instead: 0 for everyone alone, or one of the ways to make two pairs. A server of before there were duels ignores it. */
  | { t: 'duel'; format: number }
  | { t: 'ping' }
  | { t: 'leave' };

export type Shown = Pick<World, 'time' | 'phase' | 'players' | 'golem' | 'effects' | 'strikes' | 'rocks'> & { /** Missing from a server of before there were places. */ land?: World['land']; duel?: World['duel'] };
export interface State {
  t: 'state';
  /** The server's own clock, in seconds. */
  at: number;
  /** Counts arenas. When it changes, everyone is back at their starting place. */
  round: number;
  ready: number[];
  /** Who the team fights next. */
  boss: BossId;
  /** How they fight each other instead, or null for the boss. */
  duel?: number | null;
  /** The server found these two for each other. */
  quick?: boolean;
  /** Seconds until the fight starts, once everyone is ready. */
  starting: number | null;
  w: Shown;
  events: GameEvent[];
}
export type ToClient =
  | { t: 'you'; id: number; key: string; code: string }
  | { t: 'no'; why: Refusal }
  /** Puts the wizard back where the server has them. */
  | { t: 'put'; x: number; z: number }
  | { t: 'cast'; result: CastResult }
  /** Somebody else is waiting for an opponent too: look for one again to meet them. */
  | { t: 'again' }
  | { t: 'over'; phase: 'won' | 'lost'; time: number; stats: Stats; boss: BossId; /** After a duel, the names of those who won. */ winners?: string[] }
  | State;

export const readBoss = (v: unknown): BossId | null => (isBoss(v) ? v : null);
export const readFormat = (v: unknown): number | null => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < FORMATS ? (v as number) : null);

/** The number of a build that came over the network, or null for anything that isn't one. */
export function readKit(v: unknown): number | null {
  const build = readBuild(v);
  return build && kitOf(build);
}
export const kitOrNeutral = (v: unknown): number => readKit(v) ?? NEUTRAL;

export const CODE_LENGTH = 4;
/** No vowels, so a code never spells a word, and nothing that looks like something else. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const newCode = (random: () => number) => Array.from({ length: CODE_LENGTH }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
/** Tidies a typed code. Gives null if it can't be one. */
export function readCode(text: string): string | null {
  const code = text.toUpperCase().replace(/[^A-Z]/g, '');
  return code.length === CODE_LENGTH && [...code].every(c => LETTERS.includes(c)) ? code : null;
}

export const NAME_LENGTH = 14;
export const readName = (v: unknown) => (typeof v === 'string' ? [...v.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, NAME_LENGTH).join('').trim() : '') || 'Wizard';

/** Checks a score that came over the network. */
export function readScore(v: unknown): Extract<CastScore, { kind: 'judged' }> | null {
  const s = v as Record<string, unknown> | null;
  if (!s || s.kind !== 'judged' || typeof s.quality !== 'number' || !(s.quality >= 0 && s.quality <= 1)) return null;
  const spell = (SPELLS.find(k => k.id === s.spell) ?? SIGNATURES.find(k => k.id === s.spell))?.id;
  if (!spell) return null;
  const mix = s.mix === null ? null : Object.hasOwn(MIX_PAIRS, String(s.mix)) ? (s.mix as MixId) : undefined;
  if (mix === undefined || (mix && !(isSpell(spell) && MIX_PAIRS[mix].includes(spellOf(spell).element)))) return null;
  const list = (x: unknown): unknown[] => (Array.isArray(x) ? x.slice(0, 8) : []);
  return {
    kind: 'judged', spell, quality: s.quality, mix, great: s.great === true,
    hits: list(s.hits).map(Boolean), swapped: list(s.swapped).filter((x): x is string => typeof x === 'string').map(x => x.slice(0, 12)), ...(s.rapid === true && { rapid: true }),
  };
}
