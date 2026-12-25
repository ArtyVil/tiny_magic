import { ahead, angleTo, distance, evading, hitPlayer, hurtGolem, standing, turnBetween } from './combat';
import { crack, emptyMechanics, stepMechanics, type Mark, type Sapling } from './mechanics';
import { STEAM_RADIUS } from './effects';
import { BOSSES, type Volley } from './bosses';
import type { BossId } from './elements';
import { ARENA_RADIUS, keepInside, type Player, type World } from './world';

export const GOLEM_HEALTH = BOSSES.golem.health;
export const DRAGON_HEALTH = BOSSES.dragon.health;
/** The practice dummy has far more, so it takes a long time to wear down while you try spells. */
export const DUMMY_HEALTH = 999;
/** Extra health for each wizard after the first. */
const HEALTH_EACH = 0.9;
/** How much faster it gets over an attack for each wizard after the first. It only ever goes for one at a time. */
const REST_LESS = 0.8;
/** Extra health against a team that all have a weapon to fight with between spells. */
export const ARMED_HEALTH = 0.3;
export function healthFor(wizards: number, boss: BossId = 'golem', armed = 0): number {
  return Math.round(BOSSES[boss].health * (1 + HEALTH_EACH * (wizards - 1)) * (1 + (ARMED_HEALTH * armed) / Math.max(1, wizards)));
}
export const GOLEM_BODY = 1.2;
export const SLAM_RADIUS = BOSSES.golem.fight.slam;
export const slamRadius = (boss: BossId) => BOSSES[boss].fight.slam;
/** The most any breath reaches, for drawing. Each boss has its own reach and width in `BOSSES`. */
export const breathOf = (boss: BossId) => BOSSES[boss].fight.breath;
/** Seconds of warning before each attack. Never less than 1.5, so a ready spell or a dodge is always a fair answer. */
export const WARNING = { slam: 1.5, throw: 1.8, charge: 1.6, breath: 1.9, roots: 1.7, breach: 1.8 } as const;
/** The tree's root lanes: how far and wide they are, and the turn from one to the next. */
export const LANE_LENGTH = 14.5, LANE_HALF = 0.9;
const LANE_GAP = 0.6, LANES = 3, ENRAGED_LANES = 5;
/** The kraken's breach: how wide it bursts up, and how long before that its ring stops following. */
export const BREACH_RADIUS = 3.2, BREACH_LOCK = 0.8;
/** How fast the ring follows, and how far short of its middle the kraken lands, so that it shoves a wizard there back and not past it. */
const BREACH_FOLLOWS = 4.5, BREACH_SHORT = 0.5;
const DAMAGE = 20;
const SLAM_FROM = 3.2, CLOSE = 5, APPROACH_SECONDS = 3, RECOVER_SECONDS = 0.4;
export const ROCK_SPEED = 11;
const ROCK_SECONDS = 3, CHARGE_SECONDS = 1.4, CHARGE_REACH = 2;
const PLAYER_BODY = 0.5, STEAM_MISS_CHANCE = 0.6, MISS_ANGLE = 0.6;

export type Attack = 'slam' | 'throw' | 'charge' | 'breath' | 'roots' | 'breach';
export interface Golem {
  x: number; z: number; angle: number; hp: number; maxHp: number;
  /** The wizard it is after, and the one who hurt it last. */
  target: number; hurtBy: number;
  state: 'walk' | 'warn' | 'attack' | 'rest' | 'held'; attack: Attack | null;
  /** Seconds left in this state. */
  timer: number;
  /** 1 normally, 0.5 while slowed. */
  speedScale: number; slowLeft: number; /** Seconds left of being held to the spot by vines. It can still attack. */ rootLeft: number; burnLeft: number; burnPower: number; sinceHit: number;
  /** Seconds left of being soaked by Water: Lightning hits harder and fire can't burn. */
  soakLeft: number;
  /** Seconds left of being open, so everything hurts it more, and of being blinded, so its blows hurt less. */
  exposedLeft: number; weakLeft: number;
  /** What a Doom mark has gathered so far, or null without one. */
  doomHeld: number | null;
  /** Which boss this is, and whether the dragon has been driven into a rage. */
  boss: BossId; enraged: boolean;
  /** Boss mechanics: seconds the golem's stoneskin stays cracked, the roc's marked spots and when it marks next. */
  crackedLeft: number; marks: Mark[]; markIn: number;
  /** The tree's saplings, when it plants next and how many it has planted. */
  saplings: Sapling[]; plantIn: number; planted: number;
  /** The kraken's tide: seconds until it is gone, counting the time it takes to rise, and seconds until the next. */
  tide: number; tideIn: number;
  /** Where the kraken is about to come up. */
  spot: { x: number; z: number } | null;
  /** The attack it is walking up to make. */
  next: Attack | null;
  /** This attack goes wide, because steam hid its target. */
  misses: boolean;
  /** Wizards who have dodged through this charge. */
  passed: number[];
  /** The practice target: it never moves, attacks or falls. */
  dummy: boolean;
}
export interface Rock { /** What it looks like. Plain rocks are the golem's. */ look?: Exclude<Volley['look'], 'rock'>; id: number; x: number; z: number; dx: number; dz: number; friendly: boolean; left: number; /** Wizards who have dodged through it. */ passed?: number[]; /** Who turned it around. */ by?: number }

/** Whether a boss never leaves its spot. */
export const rooted = (boss: BossId) => BOSSES[boss].fight.walk === 0;

/** `armed` is how many of the wizards have a weapon. */
export function createGolem(dummy: boolean, wizards = 1, boss: BossId = 'golem', armed = 0): Golem {
  const hp = dummy ? DUMMY_HEALTH : healthFor(wizards, boss, armed);
  return {
    x: 0, z: dummy ? -1 : rooted(boss) ? 0 : -8, angle: Math.PI, hp, maxHp: hp, target: 1, hurtBy: 0, state: 'rest', attack: null, timer: 2,
    speedScale: 1, slowLeft: 0, rootLeft: 0, burnLeft: 0, burnPower: 0, sinceHit: 99, soakLeft: 0, exposedLeft: 0, weakLeft: 0, doomHeld: null, boss, enraged: false, ...emptyMechanics(), spot: null, next: null, misses: false, passed: [], dummy,
  };
}

export function stepGolem(w: World, dt: number, random: () => number): void {
  const g = w.golem;
  if (!g) return;
  if (!g.dummy && g.state !== 'held') act(w, g, dt, random);
  stepMechanics(w, g, dt);
  stepRocks(w, dt);
  if (!w.online) keepApart(w.player, g); // online, each wizard's own computer does this
}

function act(w: World, g: Golem, dt: number, random: () => number) {
  const p = decoy(w) ?? choosing(w, g), prof = BOSSES[g.boss].fight, haste = g.hp <= g.maxHp / 2 ? prof.haste : 1;
  if (haste > 1 && !g.enraged) { g.enraged = true; w.events.push({ type: 'enrage', boss: g.boss }); }
  const fixed = g.state === 'attack' || (g.state === 'warn' && g.attack === 'roots'); // the lanes stay where they first show
  if (p && !fixed) g.angle = angleTo(g, p);
  if (!p && (g.state === 'rest' || g.state === 'walk')) return rest(g); // nobody to fight
  const far = p ? distance(g, p) : Infinity;
  const hurries = g.state === 'rest' || g.state === 'walk';
  const eager = g.state === 'rest' ? 1 + REST_LESS * (w.players.length - 1) : 1;
  g.timer -= dt * g.speedScale * (hurries ? haste * eager : 1);

  switch (g.state) {
    case 'rest':
      if (g.timer > 0) break;
      g.state = 'walk';
      g.timer = APPROACH_SECONDS;
      g.next = choose(far, random(), g.boss);
      break;
    case 'walk':
      if (g.next === 'slam' && far > SLAM_FROM && g.timer > 0 && !rooted(g.boss)) {
        move(g, prof.walk * haste * g.speedScale * dt);
        break;
      }
      // Too far to slam after all this walking: throw or charge instead.
      g.attack = g.next === 'slam' && far > CLOSE ? (random() < 0.5 ? 'throw' : prof.rush ?? 'charge') : g.next;
      if (g.attack === 'breach' && g.rootLeft > 0) g.attack = 'throw'; // vines hold it up here
      g.spot = p && g.attack === 'breach' ? { x: p.x, z: p.z } : null;
      g.state = 'warn';
      g.timer = WARNING[g.attack!];
      w.events.push({ type: 'warn', attack: g.attack });
      break;
    case 'warn':
      if (g.attack === 'breach' && g.spot && p && g.timer > BREACH_LOCK) { // the ring follows, and then stops
        g.spot = ahead(g.spot, angleTo(g.spot, p), Math.min(distance(g.spot, p), BREACH_FOLLOWS * dt));
        keepInside(g.spot, GOLEM_BODY);
      }
      if (g.timer <= 0) strike(w, g, random);
      break;
    case 'attack':
      if (g.attack === 'charge') charge(w, g, dt);
      if (g.timer <= 0) rest(g);
      break;
  }
}

/** A Snowman that still stands draws the boss away from the wizards. */
const decoy = (w: World) => w.effects.find(e => e.kind === 'snowman' && !e.stage);

/** The wizard it is after. Between attacks it turns to whoever hurt it last, or else the nearest. */
function choosing(w: World, g: Golem): Player | undefined {
  const there = w.players.filter(standing), find = (id: number) => there.find(p => p.id === id);
  if (g.state === 'warn' || g.state === 'attack') return find(g.target);
  const p = find(g.hurtBy) ?? find(g.target) ?? there.sort((a, b) => distance(a, g) - distance(b, g))[0];
  if (p) g.target = p.id;
  return p;
}

function choose(far: number, r: number, boss: BossId): Attack {
  const picks = BOSSES[boss].fight.picks;
  if (picks) {
    if (far < CLOSE) return r < picks.closeBreath ? 'breath' : 'slam'; // fire in the face, or the close-in sweep
    return r < picks.farBreath ? 'breath' : r < picks.farBreath + picks.farVolley ? 'throw' : BOSSES[boss].fight.rush ?? 'charge';
  }
  if (far < CLOSE) return 'slam'; // a rock or a charge from here would leave no time to dodge
  const slam = 0.3;
  return r < slam ? 'slam' : r < slam + (1 - slam) / 2 ? 'throw' : 'charge';
}

function strike(w: World, g: Golem, random: () => number) {
  const p = w.players.find(q => q.id === g.target);
  const hidden = !!p && w.effects.some(e => e.kind === 'steam' && distance(e, p) <= STEAM_RADIUS * e.size);
  g.misses = hidden && random() < STEAM_MISS_CHANCE;
  if (g.misses) g.angle += MISS_ANGLE;
  g.state = 'attack';
  g.timer = g.attack === 'charge' ? CHARGE_SECONDS : RECOVER_SECONDS;
  const ring = g.attack === 'breach' && g.spot ? g.spot : g;
  if (ring !== g) Object.assign(g, ahead(ring, angleTo(ring, g), Math.min(BREACH_SHORT, distance(ring, g))), { spot: null }); // up it comes
  w.events.push({ type: g.attack!, x: g.x, z: g.z });
  const hurt = BOSSES[g.boss].fight.hurt, reach = BOSSES[g.boss].fight.breath, volley = BOSSES[g.boss].fight.volley;
  if (g.attack === 'slam' && !g.misses) for (const q of w.players) if (distance(g, q) <= slamRadius(g.boss)) hitPlayer(w, hurt.slam, g, q);
  if (g.attack === 'roots' && !g.misses) for (const q of w.players) if (inLanes(g, q, PLAYER_BODY)) hitPlayer(w, hurt.charge, g, q);
  if (g.attack === 'breach' && !g.misses) for (const q of w.players) if (distance(ring, q) <= BREACH_RADIUS) hitPlayer(w, hurt.charge, g, q);
  if (g.attack === 'breath' && !g.misses) {
    for (const q of w.players) {
      if (distance(g, q) - PLAYER_BODY <= reach.range && turnBetween(angleTo(g, q), g.angle) <= reach.half) hitPlayer(w, hurt.breath, g, q);
    }
  }
  if (g.attack === 'throw') {
    const from = ahead(g, g.angle, GOLEM_BODY), fan = g.enraged ? volley.enraged : volley.count;
    for (let i = 0; i < fan; i++) {
      const way = g.angle + (i - (fan - 1) / 2) * volley.fan;
      w.rocks.push({ id: w.nextId++, x: from.x, z: from.z, dx: Math.sin(way), dz: -Math.cos(way), friendly: false, left: ROCK_SECONDS, ...(volley.look !== 'rock' && { look: volley.look }) });
    }
  }
}

/** The directions the tree's roots will burst up in. */
export function lanesOf(g: Pick<Golem, 'angle' | 'enraged'>): number[] {
  const n = g.enraged ? ENRAGED_LANES : LANES;
  return Array.from({ length: n }, (_, i) => g.angle + (i - (n - 1) / 2) * LANE_GAP);
}
/** Whether something this wide is on one of the lanes. */
export function inLanes(g: Golem, p: { x: number; z: number }, body: number): boolean {
  const far = distance(g, p), way = angleTo(g, p);
  return far <= LANE_LENGTH && lanesOf(g).some(lane => turnBetween(way, lane) < Math.PI / 2 && Math.sin(turnBetween(way, lane)) * far <= LANE_HALF + body);
}

function charge(w: World, g: Golem, dt: number) {
  const atEdge = move(g, BOSSES[g.boss].fight.chargeSpeed * g.speedScale * dt);
  for (const p of w.players) {
    if (g.misses || !standing(p) || g.passed.includes(p.id) || distance(g, p) > CHARGE_REACH) continue;
    if (evading(w, p)) g.passed.push(p.id);
    else g.timer = 0;
    hitPlayer(w, BOSSES[g.boss].fight.hurt.charge, g, p);
  }
  if (atEdge) g.timer = 0;
}

function rest(g: Golem) {
  Object.assign(g, { state: 'rest', attack: null, next: null, spot: null, misses: false, passed: [], timer: BOSSES[g.boss].fight.rest });
}

/** Walks the way it faces. Returns true at the arena's edge. */
function move(g: Golem, far: number): boolean {
  Object.assign(g, ahead(g, g.angle, g.rootLeft > 0 ? 0 : far));
  return keepInside(g, GOLEM_BODY);
}

function stepRocks(w: World, dt: number) {
  w.rocks = w.rocks.filter(rock => {
    rock.x += rock.dx * ROCK_SPEED * dt;
    rock.z += rock.dz * ROCK_SPEED * dt;
    rock.left -= dt;
    if (rock.friendly) {
      if (w.golem && distance(rock, w.golem) <= GOLEM_BODY + 0.5) {
        crack(w); // a rock turned back splits the golem's stoneskin
        hurtGolem(w, DAMAGE, 'rock', false, rock.by);
        return false;
      }
    } else for (const p of w.players) {
      if (!standing(p) || rock.passed?.includes(p.id) || distance(rock, p) > PLAYER_BODY + 0.4) continue;
      const dodging = evading(w, p);
      hitPlayer(w, w.golem ? BOSSES[w.golem.boss].fight.hurt.throw : DAMAGE, { x: rock.x - rock.dx * 3, z: rock.z - rock.dz * 3 }, p); // judged from where it came
      if (!dodging) return false;
      (rock.passed ??= []).push(p.id);
    }
    return rock.left > 0 && Math.hypot(rock.x, rock.z) < ARENA_RADIUS + 4;
  });
}

/** A wizard can't walk through the golem. */
export function keepApart(p: Player, g: Golem): void {
  const least = GOLEM_BODY + PLAYER_BODY;
  if (p.dodge.left > 0 || distance(p, g) >= least) return;
  Object.assign(p, ahead(g, angleTo(g, p), least));
  if (keepInside(p, PLAYER_BODY) && !g.dummy && distance(p, g) < least) Object.assign(g, ahead(p, angleTo(p, g), least));
}
