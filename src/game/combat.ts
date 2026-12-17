import type { SpellKind } from '../spells';
import { GOLEM_BODY } from './golem';
import { keepInside, type Owner, type World } from './world';

interface Spot { x: number; z: number }

const SHIELD_HALF_ANGLE = Math.PI / 3;
/** How wide a wizard is, for anything that hits one. */
export const PLAYER_BODY = 0.5;
const STAGGER_SECONDS = 1.2;

export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
export const ahead = (p: Spot, angle: number, far: number): Spot => ({ x: p.x + Math.sin(angle) * far, z: p.z - Math.cos(angle) * far });
export const angleTo = (from: Spot, to: Spot) => Math.atan2(to.x - from.x, from.z - to.z);
/** The smallest turn between two directions, from 0 to π. */
export const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Only the host's computer, or a computer playing alone, changes the golem. The guest's copy follows the host's reports. */
export const runsGolem = (w: World) => !w.online || w.online.host;

/** How close behind a partner's Shield a wizard must stand to be covered by it. */
const COVER = 2;

/** Whether a Shield stops something coming from this spot: the local wizard's own, or in co-op a partner's Shield the wizard stands behind. */
export function blocked(w: World, from: Spot): boolean {
  const facing = (p: { x: number; z: number; aim: number }) => turnBetween(angleTo(p, from), p.aim) <= SHIELD_HALF_ANGLE;
  if (w.effects.some(e => e.kind === 'stone' && e.owner === 'me') && facing(w.player)) return true;
  const o = w.other;
  return !!o && w.online?.mode === 'coop' && w.effects.some(e => e.kind === 'stone' && e.owner === 'other') && facing(o)
    && distance(w.player, o) <= COVER && distance(w.player, from) > distance(o, from);
}

/** Whether a blow from this spot reaches the local wizard: not while dodging, shielded from that side, or after the end. `from` null can't be blocked. */
export function strikes(w: World, from: Spot | null): boolean {
  if (w.phase === 'won' || w.phase === 'lost' || w.player.downed) return false; // the fight is already decided
  if (w.player.dodge.left > 0) return void w.events.push({ type: 'dodged' }), false;
  if (from && blocked(w, from)) return void w.events.push({ type: 'blocked' }), false;
  return true;
}

/** Breaks off a chant or rune the local wizard is making. */
export function cancelCast(w: World): void {
  if (w.player.casting) w.events.push({ type: 'cast-cancelled' });
}

/**
 * Hurts the local wizard, in any mode. Only this computer ever decides this.
 * `steady` damage over time ignores dodging and shields. Returns whether it landed.
 */
export function hurtMe(w: World, amount: number, from: Spot | null, o: { steady?: boolean; cancels?: boolean } = {}): boolean {
  if (o.steady ? w.phase === 'won' || w.phase === 'lost' || w.player.downed : !strikes(w, from)) return false;
  w.player.hp = Math.max(0, w.player.hp - amount);
  w.events.push({ type: o.steady ? 'player-hurt' : 'player-hit', amount });
  if (o.cancels) cancelCast(w);
  if (w.player.hp === 0) fall(w);
  return true;
}

/** The local wizard has no health left. */
function fall(w: World) {
  if (!w.online) {
    w.phase = 'lost';
    w.events.push({ type: 'lost' });
  } else if (w.online.mode === 'coop' && !w.player.downed) {
    w.player.downed = true; // knocked down: the partner can revive
    w.player.reviving = 0;
    w.events.push({ type: 'downed' });
  } else if (w.online.mode === 'duel' && !w.player.downed) {
    w.player.downed = true; // out until the next round
    w.events.push({ type: 'fell' });
    if (!w.online.host) w.outbox.push({ t: 'fell' });
  }
}

/** Hurts the player unless they are dodging or shielded from that side. */
export function hitPlayer(w: World, amount: number, from: Spot): void {
  hurtMe(w, amount, from);
}

/** `steady` is damage over time, which the game shows without a hit reaction each frame. */
export function hurtGolem(w: World, amount: number, kind: SpellKind | 'rock', steady = false, by: Owner = 'me'): void {
  const g = w.golem;
  if (!g || w.phase === 'won' || w.phase === 'lost') return;
  w.events.push({ type: 'golem-hit', amount, kind, steady });
  if (!runsGolem(w)) return; // the host's computer decides, and its next report shows it
  g.hp = Math.max(g.dummy ? 1 : 0, g.hp - amount);
  g.sinceHit = 0;
  g.hurt.push({ at: w.time, by, amount });
  if (g.hp === 0) {
    w.phase = 'won';
    w.events.push({ type: 'won' });
    if (w.online) w.outbox.push({ t: 'over', won: true, casts: w.stats.casts, qualitySum: w.stats.qualitySum });
  }
}

/** Breaks off whatever the golem is preparing or doing. */
export function interrupt(w: World): void {
  const g = w.golem;
  if (!g || g.dummy || !g.attack) return;
  if (!runsGolem(w)) return counter(w);
  g.state = 'rest';
  g.attack = null;
  g.timer = STAGGER_SECONDS;
  w.events.push({ type: 'interrupted' });
}

/**
 * On the guest's computer, the guest's own spell stopping an attack aimed at the guest always counts for the guest:
 * it ignores that attack from then on and tells the host, whose golem stops if it still can.
 */
function counter(w: World) {
  const g = w.golem!;
  if (g.target !== 'me' || (g.state !== 'warn' && g.state !== 'attack') || g.cancelled.includes(g.attackId)) return;
  g.cancelled.push(g.attackId);
  g.charging = false;
  w.outbox.push({ t: 'interrupt', attackId: g.attackId });
  w.events.push({ type: 'interrupted' });
}

/** Moves the golem directly away from a spot. The arena's edge stops it. */
export function pushGolem(w: World, from: Spot, far: number): void {
  const g = w.golem;
  if (!g || g.dummy || !runsGolem(w)) return;
  const to = ahead(g, angleTo(from, g), far);
  g.x = to.x;
  g.z = to.z;
  if (keepInside(g, GOLEM_BODY)) interrupt(w);
}
