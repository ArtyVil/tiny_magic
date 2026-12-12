import type { CastScore } from '../casting/chant';
import { oddsFor, roll, type Odds, type Outcome } from '../casting/odds';
import type { MixId, SpellKind } from '../spells';
import { addEffect, release, type Effect } from './effects';

export const ARENA_RADIUS = 14;
export const PLAYER_HEALTH = 100;
export const READY_SECONDS = 12;
const WALK_SPEED = 5, CHANT_SPEED = 0.6, DRAW_TIME_SCALE = 0.3;
const DODGE_DISTANCE = 4, DODGE_SECONDS = 0.25, DODGE_WAIT = 1.2;
const FIZZLE_PAUSE = 1, GREAT = 1.5, GREAT_DELAY = 1, WEAK = 0.5, MISFIRE = 0.25, MISFIRE_HURT = 5;
const LONGEST_FRAME = 0.1;

export type { Effect };
export interface Golem { x: number; z: number; hp: number }
export interface ReadySpell { kind: SpellKind; power: number; size: number; great: boolean; readyIn: number; left: number }
export interface CastResult { score: CastScore; odds: Odds | null; outcome: Outcome | null; kind: SpellKind | null }
/** moveZ 1 is forward and moveX 1 is right, seen from the player. `aim` 0 looks along -z and grows clockwise. */
export interface Input { moveX: number; moveZ: number; aim: number; dodge: boolean; release: boolean; chanting: boolean; drawing: boolean }
export interface Player {
  x: number; z: number; aim: number; hp: number; castPause: number;
  dodge: { x: number; z: number; left: number }; dodgeWait: number;
}
export interface World {
  time: number; phase: 'practice' | 'fight' | 'won' | 'lost'; paused: boolean;
  player: Player; ready: ReadySpell | null; golem: Golem | null; effects: Effect[]; nextId: number;
  stats: { casts: number; qualitySum: number; retriesInRow: number; found: MixId[] };
}
export type GameEvent = { type: string; [k: string]: unknown };

export function createWorld(phase: 'practice' | 'fight'): World {
  return {
    time: 0, phase, paused: false, ready: null, effects: [], nextId: 1,
    player: { x: 0, z: 7, aim: 0, hp: PLAYER_HEALTH, castPause: 0, dodge: { x: 0, z: 0, left: 0 }, dodgeWait: 0 },
    golem: null,
    stats: { casts: 0, qualitySum: 0, retriesInRow: 0, found: [] },
  };
}

/** Decides what a chant or rune does. A judged score with no outcome means casting was still paused. */
export function cast(w: World, score: CastScore, random: () => number): CastResult {
  if (score.kind === 'retry') {
    w.stats.retriesInRow++;
    return { score, odds: null, outcome: null, kind: null };
  }
  if (w.player.castPause > 0) return { score, odds: null, outcome: null, kind: null };

  w.stats.casts++;
  w.stats.qualitySum += score.quality;
  w.stats.retriesInRow = 0;
  const odds = oddsFor(score.quality, score.mix !== null), outcome = roll(odds, random());
  const kind = score.mix ?? score.spell;
  if (outcome === 'fizzle') w.player.castPause = FIZZLE_PAUSE;
  else if (outcome === 'misfire') {
    addEffect(w, { kind, x: w.player.x, z: w.player.z, angle: w.player.aim, power: MISFIRE, size: MISFIRE });
    w.player.hp = Math.max(Math.min(1, w.player.hp), w.player.hp - MISFIRE_HURT);
  } else {
    const great = score.great ? GREAT : 1;
    w.ready = {
      kind, great: score.great, size: great, power: great * (outcome === 'weak' ? WEAK : 1),
      readyIn: score.great ? GREAT_DELAY : 0, left: READY_SECONDS,
    };
    if (outcome === 'altered' && !w.stats.found.includes(score.mix!)) w.stats.found.push(score.mix!);
  }
  return { score, odds, outcome, kind };
}

export function step(w: World, realSeconds: number, input: Input, _random: () => number): GameEvent[] {
  if (w.paused || w.phase === 'won' || w.phase === 'lost') return [];
  const dt = Math.min(realSeconds, LONGEST_FRAME) * (input.drawing ? DRAW_TIME_SCALE : 1);
  const events: GameEvent[] = [];
  w.time += dt;
  movePlayer(w, dt, input, events);
  stepReady(w, dt, input, events);
  return events;
}

function movePlayer({ player: p }: World, dt: number, input: Input, events: GameEvent[]) {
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

function stepReady(w: World, dt: number, input: Input, events: GameEvent[]) {
  if (!w.ready) return;
  if (w.ready.readyIn > 0) {
    w.ready.readyIn = Math.max(0, w.ready.readyIn - dt);
    return;
  }
  if (input.release) {
    events.push({ type: 'release', kind: w.ready.kind });
    release(w, input.aim);
    return;
  }
  w.ready.left -= dt;
  if (w.ready.left <= 0) {
    events.push({ type: 'expired', kind: w.ready.kind });
    w.ready = null;
  }
}
