import { PLAYER_BODY, ahead, angleTo, cancelCast, distance, hurtMe, strikes, turnBetween } from './combat';
import {
  BLIZZARD_RADIUS, BURN_DAMAGE, BURN_SECONDS, HOLD_SECONDS, SLOW_SECONDS, TORNADO_PULL_SECONDS, TORNADO_RADIUS, TORNADO_SPEED, WHIRL_RADIUS,
  touchesWall, type Effect,
} from './effects';
import { keepInside, type Player, type World } from './world';

/** No spell may hurt a wizard until this long after that wizard's own screen shows it. */
export const DUEL_WARNING = 0.5;
/** Spells that strike at once against the golem. In a duel they mark the ground first, then strike once. */
export const INSTANT: ReadonlySet<string> = new Set(['storm', 'frost', 'wind', 'blast', 'sandstorm']);

export const isDuel = (w: World) => w.online?.mode === 'duel';

type Spot = { x: number; z: number };

/** Whether something of this width is inside a cone from the effect. The body looks wider when close. */
export function coneHits(e: Effect, to: Spot, body: number, range: number, degrees: number): boolean {
  if (Math.max(0, distance(e, to) - body) > range) return false;
  const nearby = Math.asin(Math.min(1, body / Math.max(body, distance(e, to))));
  return turnBetween(angleTo(e, to), e.angle) <= (degrees / 2) * (Math.PI / 180) + nearby;
}

/** Whether something of this width is in a straight line from the effect. */
export function lineHits(e: Effect, to: Spot, body: number, range: number, halfWidth: number): boolean {
  if (Math.max(0, distance(e, to) - body) > range) return false;
  const turn = turnBetween(angleTo(e, to), e.angle);
  return turn < Math.PI / 2 && Math.sin(turn) * distance(e, to) <= halfWidth + body;
}

const within = (e: Effect, p: Player, radius: number) => distance(e, p) - PLAYER_BODY <= radius;

function push(p: Player, from: Spot, far: number) {
  Object.assign(p, ahead(p, angleTo(from, p), far));
  keepInside(p, PLAYER_BODY);
}

/** The fireball's blast on the local wizard, in a duel. */
export function fireOnMe(w: World, e: Effect, radius: number): void {
  if (!isDuel(w) || e.owner !== 'other' || !within(e, w.player, radius)) return;
  if (hurtMe(w, 14 * e.power, e)) w.player.burnLeft = BURN_SECONDS * e.power;
}

/** One stone of hail or the falling rocks landing, in a duel. */
export function dropOnMe(w: World, e: Effect, radius: number, amount: number): void {
  if (isDuel(w) && e.owner === 'other' && within(e, w.player, radius)) hurtMe(w, amount, null);
}

/** Judges a duel spell from the other wizard against the local wizard, each frame. Only this computer decides this. */
export function hitWizard(w: World, e: Effect, before: number, dt: number): void {
  const p = w.player, age = e.age - DUEL_WARNING, was = before - DUEL_WARNING;
  if (age < 0 || p.downed) return;
  const { power, size } = e;
  if (INSTANT.has(e.kind)) {
    if (e.struck) return;
    e.struck = true;
    switch (e.kind) {
      case 'storm':
        if (lineHits(e, p, PLAYER_BODY, 14 * size, 0.8 * size)) hurtMe(w, 10 * power, e, { cancels: true });
        break;
      case 'frost':
        if (coneHits(e, p, PLAYER_BODY, 9 * size, 40) && hurtMe(w, 4 * power, e)) p.slowLeft = Math.max(p.slowLeft, SLOW_SECONDS * power);
        break;
      case 'wind':
        if (coneHits(e, p, PLAYER_BODY, 8 * size, 60) && strikes(w, e)) push(p, e, 5 * power);
        break;
      case 'sandstorm':
        if (coneHits(e, p, PLAYER_BODY, 8 * size, 60) && strikes(w, e)) { push(p, e, 4 * power); cancelCast(w); }
        break;
      case 'blast':
        if (coneHits(e, p, PLAYER_BODY, 4 * size, 180)) hurtMe(w, 22 * power, e);
        break;
    }
    return;
  }
  switch (e.kind) {
    case 'lavawall':
      if (touchesWall(e, p, PLAYER_BODY)) hurtMe(w, 8 * power * dt, null, { steady: true });
      break;
    case 'icewall':
      if (touchesWall(e, p, PLAYER_BODY)) p.slowLeft = Math.max(p.slowLeft, 0.2);
      break;
    case 'firewhirl':
      if (within(e, p, WHIRL_RADIUS * size)) hurtMe(w, 6 * power * dt, null, { steady: true });
      break;
    case 'blizzard':
      if (within(e, p, BLIZZARD_RADIUS * size)) {
        hurtMe(w, 2 * power * dt, null, { steady: true });
        p.slowLeft = Math.max(p.slowLeft, 0.2);
      }
      break;
    case 'tornado':
      if (distance(e, p) > TORNADO_RADIUS * size) break;
      if (age < TORNADO_PULL_SECONDS) Object.assign(p, ahead(p, angleTo(p, e), Math.min(distance(p, e), TORNADO_SPEED * dt)));
      else if (was < TORNADO_PULL_SECONDS && hurtMe(w, 8 * power, null)) p.holdLeft = HOLD_SECONDS * power;
      break;
  }
}

/** Burning on the local wizard. */
export function settleWizard(w: World, dt: number): void {
  const p = w.player;
  if (p.burnLeft <= 0) return;
  hurtMe(w, BURN_DAMAGE * Math.min(dt, p.burnLeft), null, { steady: true });
  p.burnLeft = Math.max(0, p.burnLeft - dt);
}
