import type { CastScore } from '../casting/chant';
import { MIX_PAIRS, SPELLS, spellOf, type MixId } from '../spells';
import { isBoss, type BossId } from '../game/elements';
import type { CastResult, GameEvent, Stats, World } from '../game/world';

/** Why someone can't be in a game. `moved` means the same player opened it somewhere else. */
export type Refusal = 'missing' | 'full' | 'started' | 'gone' | 'moved';

export type ToServer =
  /** `key` takes back a place after losing the connection. */
  | { t: 'hello'; name: string; key?: string }
  | { t: 'move'; x: number; z: number; aim: number; dodge?: boolean; release?: boolean; releaseAll?: boolean }
  | { t: 'cast'; score: CastScore }
  | { t: 'ready'; on: boolean }
  /** Picks who the team fights next. Only while practising. */
  | { t: 'boss'; boss: BossId }
  | { t: 'ping' }
  | { t: 'leave' };

export type Shown = Pick<World, 'time' | 'phase' | 'players' | 'golem' | 'effects' | 'rocks'>;
export interface State {
  t: 'state';
  /** The server's own clock, in seconds. */
  at: number;
  /** Counts arenas. When it changes, everyone is back at their starting place. */
  round: number;
  ready: number[];
  /** Who the team fights next. */
  boss: BossId;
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
  | { t: 'over'; phase: 'won' | 'lost'; time: number; stats: Stats; boss: BossId }
  | State;

export const readBoss = (v: unknown): BossId | null => (isBoss(v) ? v : null);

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
  const spell = SPELLS.find(k => k.id === s.spell)?.id;
  if (!spell) return null;
  const mix = s.mix === null ? null : Object.hasOwn(MIX_PAIRS, String(s.mix)) ? (s.mix as MixId) : undefined;
  if (mix === undefined || (mix && !MIX_PAIRS[mix].includes(spellOf(spell).element))) return null;
  const list = (x: unknown): unknown[] => (Array.isArray(x) ? x.slice(0, 8) : []);
  return {
    kind: 'judged', spell, quality: s.quality, mix, great: s.great === true,
    hits: list(s.hits).map(Boolean), swapped: list(s.swapped).filter((x): x is string => typeof x === 'string').map(x => x.slice(0, 12)),
  };
}
