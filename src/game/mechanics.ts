import { distance, hurtPlayer, popBubble, standing } from './combat';
import type { Golem } from './golem';
import type { World } from './world';

/**
 * What makes each boss play differently, beyond its attacks. Each is a rule of its own:
 * - the golem wears stoneskin that halves damage until a rock turned back at it cracks the skin
 * - the dragon's heat burns anyone close, until water has soaked it
 * - the titan's frostbite freezes a wizard it hits twice in a row, so they cannot cast
 * - the roc marks where each wizard stands, and a bolt falls there a moment later
 */
/** The golem's stoneskin: how much damage gets through, and how much once cracked. Kept in a table so tests can set it to 1. */
export const SKIN = { armored: 0.6, cracked: 1.25 };
export const CRACKED_SECONDS = 10;
export const HEAT_RADIUS = 4.5, ENRAGED_HEAT_RADIUS = 6, HEAT_PER_SECOND = 2;
export const CHILL_SECONDS = 6, FREEZE_SECONDS = 2;
export const MARK_EVERY = 8, ENRAGED_MARK_EVERY = 5.5, MARK_WARNING = 1.6, MARK_RADIUS = 2.2, MARK_DAMAGE = 10, MARK_AFTER = 0.3;

/** A spot the roc has marked, which counts down to a bolt. `t` runs from MARK_WARNING down to -MARK_AFTER, when it is gone. */
export interface Mark { x: number; z: number; t: number; struck: boolean }

export const emptyMechanics = (): Pick<Golem, 'crackedLeft' | 'marks' | 'markIn'> => ({ crackedLeft: 0, marks: [], markIn: MARK_EVERY });

/** How much damage the boss takes before its weakness to the element. */
export function defence(g: Golem): number {
  if (g.boss !== 'golem' || g.dummy) return 1;
  return g.crackedLeft > 0 ? SKIN.cracked : SKIN.armored;
}

/** A rock thrown back at the golem, or a Boulder, splits its skin for a while. */
export function crack(w: World, seconds = CRACKED_SECONDS): void {
  const g = w.golem;
  if (!g || g.boss !== 'golem' || g.dummy) return;
  g.crackedLeft = Math.max(g.crackedLeft, seconds);
  w.events.push({ type: 'cracked' });
}

/** The titan's cold: a first hit chills, and a second while still chilled freezes. Gives whether this one froze them. */
export function chill(w: World, p: World['players'][number]): void {
  if (p.chill > 0) {
    p.chill = 0;
    p.frozen = FREEZE_SECONDS;
    w.events.push({ type: 'frozen', who: p.id });
  } else {
    p.chill = CHILL_SECONDS;
    w.events.push({ type: 'chilled', who: p.id });
  }
}

export const frozen = (p: { frozen: number }) => p.frozen > 0;

export function stepMechanics(w: World, g: Golem, dt: number): void {
  for (const p of w.players) { // these run down for everyone, whichever boss is left
    p.chill = Math.max(0, p.chill - dt);
    p.frozen = Math.max(0, p.frozen - dt);
  }
  if (g.dummy || w.phase === 'won' || w.phase === 'lost') return;
  g.crackedLeft = Math.max(0, g.crackedLeft - dt);
  if (g.boss === 'dragon') heat(w, g, dt);
  if (g.boss === 'roc') marks(w, g, dt);
}

/** The dragon burns whoever stands close, a little at a time. Soaking it puts the fire out. */
function heat(w: World, g: Golem, dt: number): void {
  if (g.soakLeft > 0 || g.state === 'held') return;
  const radius = g.enraged ? ENRAGED_HEAT_RADIUS : HEAT_RADIUS;
  for (const p of w.players) {
    if (!standing(p) || p.dodge.left > 0 || distance(p, g) > radius) { p.heat = Math.max(0, p.heat - dt); continue; }
    p.heat += HEAT_PER_SECOND * dt;
    if (p.heat >= 1) { const burn = Math.floor(p.heat); p.heat -= burn; hurtPlayer(w, burn, p); }
  }
}

/** The roc marks each wizard's spot, and a moment later a bolt lands there. Moving out of the ring, or dodging, is the answer. */
function marks(w: World, g: Golem, dt: number): void {
  if (g.state !== 'held' && (g.markIn -= dt * (g.slowLeft > 0 ? g.speedScale : 1)) <= 0) {
    g.markIn = g.enraged ? ENRAGED_MARK_EVERY : MARK_EVERY;
    for (const p of w.players) if (standing(p)) g.marks.push({ x: p.x, z: p.z, t: MARK_WARNING, struck: false });
    if (g.marks.length) w.events.push({ type: 'marked' });
  }
  for (const m of g.marks) {
    m.t -= dt;
    if (m.t > 0 || m.struck) continue;
    m.struck = true;
    w.events.push({ type: 'bolt', x: m.x, z: m.z });
    for (const p of w.players) if (standing(p) && p.dodge.left <= 0 && distance(p, m) <= MARK_RADIUS && !popBubble(w, p)) hurtPlayer(w, MARK_DAMAGE, p);
  }
  g.marks = g.marks.filter(m => m.t > -MARK_AFTER);
}
