import type { CastScore } from '../casting/chant';
import { oddsFor, roll, type Odds, type Outcome } from '../casting/odds';
import type { MixId, SpellKind } from '../spells';
import { combine, misfire, release, stepEffects, type Effect } from './effects';
import { COOP_HEALTH, GOLEM_HEALTH, createGolem, stepGolem, type Golem, type Rock } from './golem';
import type { Message } from './messages';
import { stepOther } from './remote';
import { settleWizard } from './wizard-hits';
import { fighting, newDuel, stepDuel, type Duel } from './duel';

export const ARENA_RADIUS = 14;
export const PLAYER_HEALTH = 100;
export const READY_SECONDS = 12;
/** How many cast spells the staff can hold. */
export const STAFF_SLOTS = 2;
const WALK_SPEED = 5, CHANT_SPEED = 0.6, DRAW_TIME_SCALE = 0.3;
const DODGE_DISTANCE = 4, DODGE_SECONDS = 0.25, DODGE_WAIT = 1.2;
/** Keeps drawing, which slows time, from being far faster than speaking. */
const RECHARGE = 2.5;
/** Online, time can't slow while drawing, so drawn spells recharge faster instead. */
export const RECHARGE_DRAWN_ONLINE = 1.5;
const FIZZLE_PAUSE = 1, GREAT = 1.5, GREAT_DELAY = 1, WEAK = 0.5, MISFIRE = 0.25, MISFIRE_HURT = 5;
const LONGEST_FRAME = 0.1;
/** A partner revives a knocked-down wizard by standing this close for this long. */
export const REVIVE_REACH = 2, REVIVE_SECONDS = 3;

export type { Effect, Golem, Rock };
/** Whose spell or wizard something is, seen from this computer. */
export type Owner = 'me' | 'other';
/** A game with a friend on another computer. */
export interface Online { mode: 'coop' | 'duel'; host: boolean }
export interface ReadySpell { kind: SpellKind; power: number; size: number; great: boolean; readyIn: number; left: number; /** Drawn as a rune rather than spoken. */ drawn?: boolean }
export interface CastResult { score: CastScore; odds: Odds | null; outcome: Outcome | null; kind: SpellKind | null; /** The held spell that made room for this one. */ replaced: SpellKind | null }
/** moveZ 1 is forward and moveX 1 is right, seen from the player. `aim` 0 looks along -z and grows clockwise. */
export interface Input { moveX: number; moveZ: number; aim: number; dodge: boolean; /** Releases the spell held longest. */ release: boolean; /** Releases every held spell at once. */ releaseAll: boolean; chanting: boolean; drawing: boolean }
export interface Player {
  x: number; z: number; aim: number; hp: number; castPause: number;
  dodge: { x: number; z: number; left: number }; dodgeWait: number;
  /** Knocked down in co-op: can't move or cast until revived. */
  downed: boolean;
  /** Seconds of walking at half speed, and of not moving at all. */
  slowLeft: number; holdLeft: number; burnLeft: number;
  /** Seconds the partner has stood close while this wizard is down. */
  reviving: number;
  /** In a menu, during online play. */
  away: boolean;
  casting: 'chant' | 'draw' | null;
}
export interface World {
  time: number; phase: 'practice' | 'fight' | 'won' | 'lost'; paused: boolean;
  player: Player; /** Spells held on the staff, oldest first. */ staff: ReadySpell[]; golem: Golem | null; effects: Effect[]; rocks: Rock[]; nextId: number;
  online: Online | null;
  /** The friend's wizard, as last reported, and the spells on its staff. */
  other: Player | null; otherStaff: SpellKind[];
  /** Where the friend last said its wizard was. The wizard glides there. */
  otherAt: { x: number; z: number } | null;
  /** Messages for the other computer. The network code takes them each frame. */
  outbox: Message[];
  /** Stopped because the friend's computer has gone quiet. */
  frozen: boolean;
  /** Online, false until both players have pressed Start. */
  started: boolean;
  /** The rounds of a duel. */
  duel: Duel | null;
  /** Host only, in co-op: releases of the last second that could still combine. */
  recent: { owner: Owner; kind: SpellKind; at: number; power: number }[];
  /** The friend's casts, for the result screen, once the game is over. */
  otherStats: { casts: number; qualitySum: number } | null;
  /** What has happened since the last step. step() hands these over and clears them. */
  events: GameEvent[];
  stats: { casts: number; qualitySum: number; retriesInRow: number; found: MixId[] };
}
export type GameEvent = { type: string; [k: string]: unknown };

/** Where the local wizard starts. Both computers share one arena, so the guest starts elsewhere. */
export function startOf(online: Online | null): { x: number; z: number; aim: number } {
  if (!online) return { x: 0, z: 7, aim: 0 };
  if (online.mode === 'coop') return { x: online.host ? -2 : 2, z: 7, aim: 0 };
  return online.host ? { x: 0, z: 7, aim: 0 } : { x: 0, z: -7, aim: Math.PI };
}

export const newPlayer = ({ x, z, aim }: { x: number; z: number; aim: number }): Player => ({
  x, z, aim, hp: PLAYER_HEALTH, castPause: 0, dodge: { x: 0, z: 0, left: 0 }, dodgeWait: 0,
  downed: false, slowLeft: 0, holdLeft: 0, burnLeft: 0, reviving: 0, away: false, casting: null,
});

export function createWorld(phase: 'practice' | 'fight', online: Online | null = null): World {
  return {
    time: 0, phase, paused: false, staff: [], effects: [], rocks: [], nextId: 1, events: [],
    player: newPlayer(startOf(online)),
    online, other: online ? newPlayer(startOf({ ...online, host: !online.host })) : null, duel: online?.mode === 'duel' ? newDuel() : null, otherStats: null, recent: [], otherStaff: [], otherAt: null, outbox: [], frozen: false, started: !online,
    golem: online?.mode === 'duel' ? null : online ? createGolem(false, COOP_HEALTH) : createGolem(phase === 'practice'),
    stats: { casts: 0, qualitySum: 0, retriesInRow: 0, found: [] },
  };
}

/** Decides what a chant or rune does. A judged score with no outcome means casting was still paused. */
export function cast(w: World, score: CastScore, random: () => number, how: 'chant' | 'rune' = 'chant'): CastResult {
  if (score.kind === 'retry') {
    w.stats.retriesInRow++;
    return { score, odds: null, outcome: null, kind: null, replaced: null };
  }
  if (w.player.castPause > 0 || w.player.downed || !fighting(w)) return { score, odds: null, outcome: null, kind: null, replaced: null };

  w.stats.casts++;
  w.stats.qualitySum += score.quality;
  w.stats.retriesInRow = 0;
  const odds = oddsFor(score.quality, score.mix !== null), outcome = roll(odds, random());
  const kind = score.mix ?? score.spell;
  let replaced: SpellKind | null = null;
  if (outcome === 'fizzle') w.player.castPause = FIZZLE_PAUSE;
  else if (outcome === 'misfire') {
    misfire(w, kind, MISFIRE);
    w.player.hp = Math.max(Math.min(1, w.player.hp), w.player.hp - MISFIRE_HURT);
  } else {
    const great = score.great ? GREAT : 1;
    if (w.staff.length === STAFF_SLOTS) replaced = w.staff.shift()!.kind;
    w.staff.push({
      kind, great: score.great, size: great, power: great * (outcome === 'weak' ? WEAK : 1),
      readyIn: score.great ? GREAT_DELAY : 0, left: READY_SECONDS, drawn: how === 'rune',
    });
    if (outcome === 'altered' && !w.stats.found.includes(score.mix!)) w.stats.found.push(score.mix!);
  }
  return { score, odds, outcome, kind, replaced };
}

export function step(w: World, realSeconds: number, input: Input, random: () => number): GameEvent[] {
  if (w.paused || w.frozen || w.phase === 'won' || w.phase === 'lost') return [];
  const dt = Math.min(realSeconds, LONGEST_FRAME) * (input.drawing && !w.online ? DRAW_TIME_SCALE : 1);
  w.time += dt;
  stepDuel(w, dt);
  if (!fighting(w) || w.player.downed) input = { ...input, moveX: 0, moveZ: 0, dodge: false, release: false, releaseAll: false };
  movePlayer(w, dt, input);
  stepOther(w, dt);
  stepStaff(w, dt, input);
  stepEffects(w, dt);
  settleWizard(w, dt);
  stepGolem(w, dt, random);
  if (w.online?.mode === 'coop') stepDowned(w, dt);
  const { events } = w;
  w.events = [];
  return events;
}

/** Revives the local wizard when the partner stands close long enough. The host ends the fight when both are down. */
function stepDowned(w: World, dt: number) {
  const p = w.player, o = w.other;
  if (p.downed) {
    p.reviving = o && !o.downed && Math.hypot(o.x - p.x, o.z - p.z) <= REVIVE_REACH ? p.reviving + dt : 0;
    if (p.reviving >= REVIVE_SECONDS) {
      Object.assign(p, { downed: false, reviving: 0, hp: PLAYER_HEALTH / 2 });
      w.events.push({ type: 'revived' });
    }
  }
  if (w.online?.host && p.downed && o?.downed && w.phase === 'fight') {
    w.phase = 'lost';
    w.events.push({ type: 'lost' });
    w.outbox.push({ t: 'over', won: false, casts: w.stats.casts, qualitySum: w.stats.qualitySum });
  }
}

/** The friend has gone for good: play on alone, with the golem scaled down to one wizard. This computer now runs the golem. */
export function goAlone(w: World): void {
  w.online = null;
  w.other = w.otherAt = null;
  w.otherStaff = [];
  w.frozen = false;
  w.started = true;
  const g = w.golem, alone = GOLEM_HEALTH / COOP_HEALTH; // back to one wizard's fight
  if (g) Object.assign(g, { hp: g.hp * alone, maxHp: g.maxHp * alone, charging: false, reported: null, cancelled: [], target: 'me' });
  if (w.player.downed && w.phase === 'fight') {
    w.phase = 'lost';
    w.events.push({ type: 'lost' });
  }
}

function movePlayer({ player: p, events }: World, dt: number, input: Input) {
  p.aim = input.aim;
  p.casting = input.chanting ? 'chant' : input.drawing ? 'draw' : null;
  p.castPause = Math.max(0, p.castPause - dt);
  const held = p.holdLeft > 0 || p.downed, slowed = p.slowLeft > 0;
  p.holdLeft = Math.max(0, p.holdLeft - dt);
  p.slowLeft = Math.max(0, p.slowLeft - dt);
  if (held) return;
  p.dodgeWait = Math.max(0, p.dodgeWait - dt);
  const size = Math.hypot(input.moveX, input.moveZ), scale = size > 1 ? 1 / size : 1;
  const sin = Math.sin(input.aim), cos = Math.cos(input.aim);
  const x = (input.moveX * cos + input.moveZ * sin) * scale, z = (input.moveX * sin - input.moveZ * cos) * scale;

  if (input.dodge && p.dodgeWait <= 0) {
    const way = size ? { x: x / Math.hypot(x, z), z: z / Math.hypot(x, z) } : { x: -sin, z: cos }; // standing still: step back
    p.dodge = { ...way, left: DODGE_SECONDS };
    p.dodgeWait = DODGE_WAIT;
    events.push({ type: 'dodge' });
  }
  const dodging = Math.min(p.dodge.left, dt), walking = dt - dodging;
  const speed = WALK_SPEED * (input.chanting ? CHANT_SPEED : 1) * (slowed ? 0.5 : 1);
  p.dodge.left -= dodging;
  p.x += p.dodge.x * dodging * (DODGE_DISTANCE / DODGE_SECONDS) + x * speed * walking;
  p.z += p.dodge.z * dodging * (DODGE_DISTANCE / DODGE_SECONDS) + z * speed * walking;
  keepInside(p, 0.6);
}

/** Moves something back inside the edge of the arena. Returns true if it was outside. */
export function keepInside(p: { x: number; z: number }, radius: number): boolean {
  const from = Math.hypot(p.x, p.z), most = ARENA_RADIUS - radius;
  if (from <= most) return false;
  p.x *= most / from;
  p.z *= most / from;
  return true;
}

function stepStaff(w: World, dt: number, input: Input) {
  const waiting = w.staff.filter(s => s.readyIn <= 0);
  const going = input.releaseAll ? waiting : input.release ? waiting.slice(0, 1) : [];
  for (const spell of going) {
    w.events.push({ type: 'release', kind: spell.kind });
    const e = release(w, input.aim, spell);
    if (e && w.online) {
      w.outbox.push({ t: 'release', id: e.id, kind: e.kind, power: e.power, size: e.size, aim: e.angle, x: e.x, z: e.z, combined: false });
      combine(w, 'me', e.kind, e.power, input.aim);
    }
    w.player.castPause += w.online && spell.drawn ? RECHARGE_DRAWN_ONLINE : RECHARGE; // each spell costs its own recharge, however they are released
  }
  for (const spell of w.staff) {
    if (spell.readyIn > 0) spell.readyIn = Math.max(0, spell.readyIn - dt);
    else if ((spell.left -= dt) <= 0) w.events.push({ type: 'expired', kind: spell.kind });
  }
  w.staff = w.staff.filter(s => s.left > 0);
}
