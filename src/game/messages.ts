import type { MixId, SpellKind } from '../spells';
import type { Attack, Golem } from './golem';

/** What the host's computer tells the friend's about the golem, many times a second. */
export type GolemSnapshot = Pick<Golem, 'x' | 'z' | 'angle' | 'hp' | 'state' | 'attack' | 'timer' | 'speedScale' | 'slowLeft' | 'burnLeft' | 'misses'>
  & { attackId: number; target: 'host' | 'guest' | null };

/** Everything the two computers say to each other. Audio and heard words are never in here. */
export type Message =
  | { t: 'hello'; version: string; mode?: 'coop' | 'duel' }
  | { t: 'start' }
  | { t: 'me'; x: number; z: number; aim: number; hp: number; downed: boolean; dodging: boolean; staff: SpellKind[]; casting: 'chant' | 'draw' | null; away: boolean; slowed: boolean }
  | { t: 'release'; id: number; kind: SpellKind; power: number; size: number; aim: number; x: number; z: number; combined: boolean }
  | { t: 'deflect'; id: number; angle: number }
  | { t: 'golem'; g: GolemSnapshot }
  | { t: 'strike'; attackId: number; attack: Attack; x: number; z: number; angle: number; misses: boolean }
  | { t: 'interrupt'; attackId: number }
  | { t: 'found'; mix: MixId }
  | { t: 'fell' }
  | { t: 'round'; round: number; hostWins: number; guestWins: number; state: 'countdown' | 'fight' | 'between' | 'over'; left: number }
  | { t: 'over'; won: boolean; casts: number; qualitySum: number }
  | { t: 'ping'; at: number } | { t: 'pong'; at: number }
  | { t: 'again' } | { t: 'bye' };
