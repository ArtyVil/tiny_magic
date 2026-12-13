import type { CastScore } from '../casting/chant';
import { oddsFor, roll, type Odds, type Outcome } from '../casting/odds';
import type { MixId, SpellKind } from '../spells';
import { misfire, release, stepEffects, type Effect } from './effects';
import { createGolem, stepGolem, type Golem, type Rock } from './golem';

export const ARENA_RADIUS = 14;
export const PLAYER_HEALTH = 100;
export const READY_SECONDS = 12;
/** How many cast spells the staff can hold. */
export const STAFF_SLOTS = 2;
const WALK_SPEED = 5, CHANT_SPEED = 0.6, DRAW_TIME_SCALE = 0.3;
const DODGE_DISTANCE = 4, DODGE_SECONDS = 0.25, DODGE_WAIT = 1.2;
/** Keeps drawing, which slows time, from being far faster than speaking. */
const RECHARGE = 2.5;
const FIZZLE_PAUSE = 1, GREAT = 1.5, GREAT_DELAY = 1, WEAK = 0.5, MISFIRE = 0.25, MISFIRE_HURT = 5;
const LONGEST_FRAME = 0.1;

export type { Effect, Golem, Rock };
export interface ReadySpell { kind: SpellKind; power: number; size: number; great: boolean; readyIn: number; left: number }
export interface CastResult { score: CastScore; odds: Odds | null; outcome: Outcome | null; kind: SpellKind | null; /** The held spell that made room for this one. */ replaced: SpellKind | null }
/** moveZ 1 is forward and moveX 1 is right, seen from the player. `aim` 0 looks along -z and grows clockwise. */
export interface Input { moveX: number; moveZ: number; aim: number; dodge: boolean; /** Releases the spell held longest. */ release: boolean; /** Releases every held spell at once. */ releaseAll: boolean; chanting: boolean; drawing: boolean }
export interface Player {
  x: number; z: number; aim: number; hp: number; castPause: number;
  dodge: { x: number; z: number; left: number }; dodgeWait: number;
}
export interface World {
  time: number; phase: 'practice' | 'fight' | 'won' | 'lost'; paused: boolean;
  player: Player; /** Spells held on the staff, oldest first. */ staff: ReadySpell[]; golem: Golem | null; effects: Effect[]; rocks: Rock[]; nextId: number;
  /** What has happened since the last step. step() hands these over and clears them. */
  events: GameEvent[];
  stats: { casts: number; qualitySum: number; retriesInRow: number; found: MixId[] };
}
export type GameEvent = { type: string; [k: string]: unknown };

export function createWorld(phase: 'practice' | 'fight'): World {
  return {
    time: 0, phase, paused: false, staff: [], effects: [], rocks: [], nextId: 1, events: [],
    player: { x: 0, z: 7, aim: 0, hp: PLAYER_HEALTH, castPause: 0, dodge: { x: 0, z: 0, left: 0 }, dodgeWait: 0 },
    golem: createGolem(phase === 'practice'),
    stats: { casts: 0, qualitySum: 0, retriesInRow: 0, found: [] },
  };
}

/** Decides what a chant or rune does. A judged score with no outcome means casting was still paused. */
export function cast(w: World, score: CastScore, random: () => number): CastResult {
  if (score.kind === 'retry') {
    w.stats.retriesInRow++;
    return { score, odds: null, outcome: null, kind: null, replaced: null };
  }
  if (w.player.castPause > 0) return { score, odds: null, outcome: null, kind: null, replaced: null };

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
      readyIn: score.great ? GREAT_DELAY : 0, left: READY_SECONDS,
    });
    if (outcome === 'altered' && !w.stats.found.includes(score.mix!)) w.stats.found.push(score.mix!);
  }
  return { score, odds, outcome, kind, replaced };
}

export function step(w: World, realSeconds: number, input: Input, random: () => number): GameEvent[] {
  if (w.paused || w.phase === 'won' || w.phase === 'lost') return [];
  const dt = Math.min(realSeconds, LONGEST_FRAME) * (input.drawing ? DRAW_TIME_SCALE : 1);
  w.time += dt;
  movePlayer(w, dt, input);
  stepStaff(w, dt, input);
  stepEffects(w, dt);
  stepGolem(w, dt, random);
  const { events } = w;
  w.events = [];
  return events;
}

function movePlayer({ player: p, events }: World, dt: number, input: Input) {
  p.aim = input.aim;
  p.castPause = Math.max(0, p.castPause - dt);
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
  const speed = WALK_SPEED * (input.chanting ? CHANT_SPEED : 1);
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
    release(w, input.aim, spell);
    w.player.castPause += RECHARGE; // each spell costs its own recharge, however they are released
  }
  for (const spell of w.staff) {
    if (spell.readyIn > 0) spell.readyIn = Math.max(0, spell.readyIn - dt);
    else if ((spell.left -= dt) <= 0) w.events.push({ type: 'expired', kind: spell.kind });
  }
  w.staff = w.staff.filter(s => s.left > 0);
}
