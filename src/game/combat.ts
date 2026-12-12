import type { SpellKind } from '../spells';
import { GOLEM_BODY } from './golem';
import { keepInside, type World } from './world';

interface Spot { x: number; z: number }

const SHIELD_HALF_ANGLE = Math.PI / 3;
const STAGGER_SECONDS = 1.2;

export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
export const ahead = (p: Spot, angle: number, far: number): Spot => ({ x: p.x + Math.sin(angle) * far, z: p.z - Math.cos(angle) * far });
export const angleTo = (from: Spot, to: Spot) => Math.atan2(to.x - from.x, from.z - to.z);
/** The smallest turn between two directions, from 0 to π. */
export const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Whether a Shield stops something coming from this spot. */
export function blocked(w: World, from: Spot): boolean {
  return w.effects.some(e => e.kind === 'stone') && turnBetween(angleTo(w.player, from), w.player.aim) <= SHIELD_HALF_ANGLE;
}

/** Hurts the player unless they are dodging or shielded from that side. */
export function hitPlayer(w: World, amount: number, from: Spot): void {
  if (w.phase === 'won' || w.phase === 'lost') return; // the fight is already decided
  if (w.player.dodge.left > 0) return void w.events.push({ type: 'dodged' });
  if (blocked(w, from)) return void w.events.push({ type: 'blocked' });
  w.player.hp = Math.max(0, w.player.hp - amount);
  w.events.push({ type: 'player-hit', amount });
  if (w.player.hp === 0) {
    w.phase = 'lost';
    w.events.push({ type: 'lost' });
  }
}

/** `steady` is damage over time, which the game shows without a hit reaction each frame. */
export function hurtGolem(w: World, amount: number, kind: SpellKind | 'rock', steady = false): void {
  const g = w.golem;
  if (!g || w.phase === 'won' || w.phase === 'lost') return;
  g.hp = Math.max(g.dummy ? 1 : 0, g.hp - amount);
  g.sinceHit = 0;
  w.events.push({ type: 'golem-hit', amount, kind, steady });
  if (g.hp === 0) {
    w.phase = 'won';
    w.events.push({ type: 'won' });
  }
}

/** Breaks off whatever the golem is preparing or doing. */
export function interrupt(w: World): void {
  const g = w.golem;
  if (!g || g.dummy || !g.attack) return;
  g.state = 'rest';
  g.attack = null;
  g.timer = STAGGER_SECONDS;
  w.events.push({ type: 'interrupted' });
}

/** Moves the golem directly away from a spot. The arena's edge stops it. */
export function pushGolem(w: World, from: Spot, far: number): void {
  const g = w.golem;
  if (!g || g.dummy) return;
  const to = ahead(g, angleTo(from, g), far);
  g.x = to.x;
  g.z = to.z;
  if (keepInside(g, GOLEM_BODY)) interrupt(w);
}
