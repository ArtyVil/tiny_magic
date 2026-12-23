import { ahead, angleTo, distance, hitPlayer, hurtGolem, standing, turnBetween } from './combat';
import { crack, emptyMechanics, stepMechanics, type Mark } from './mechanics';
import { STEAM_RADIUS } from './effects';
import { BOSSES } from './bosses';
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
export const healthFor = (wizards: number, boss: BossId = 'golem') => BOSSES[boss].health * (1 + HEALTH_EACH * (wizards - 1));
export const GOLEM_BODY = 1.2;
export const SLAM_RADIUS = BOSSES.golem.fight.slam;
export const slamRadius = (boss: BossId) => BOSSES[boss].fight.slam;
/** The most any breath reaches, for drawing. Each boss has its own reach and width in `BOSSES`. */
export const breathOf = (boss: BossId) => BOSSES[boss].fight.breath;
/** Seconds of warning before each attack. Never less than 1.5, so a ready spell or a dodge is always a fair answer. */
export const WARNING = { slam: 1.5, throw: 1.8, charge: 1.6, breath: 1.9 } as const;
const PROFILE = { golem: BOSSES.golem.fight, dragon: BOSSES.dragon.fight, titan: BOSSES.titan.fight, roc: BOSSES.roc.fight } as const;
const DAMAGE = 20;
const SLAM_FROM = 3.2, CLOSE = 5, APPROACH_SECONDS = 3, RECOVER_SECONDS = 0.4;
const ROCK_SPEED = 11, ROCK_SECONDS = 3, CHARGE_SECONDS = 1.4, CHARGE_REACH = 2;
const PLAYER_BODY = 0.5, STEAM_MISS_CHANCE = 0.6, MISS_ANGLE = 0.6;

export type Attack = 'slam' | 'throw' | 'charge' | 'breath';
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
  /** Which boss this is, and whether the dragon has been driven into a rage. */
  boss: BossId; enraged: boolean;
  /** Boss mechanics: seconds the golem's stoneskin stays cracked, the roc's marked spots and when it marks next. */
  crackedLeft: number; marks: Mark[]; markIn: number;
  /** The attack it is walking up to make. */
  next: Attack | null;
  /** This attack goes wide, because steam hid its target. */
  misses: boolean;
  /** Wizards who have dodged through this charge. */
  passed: number[];
  /** The practice target: it never moves, attacks or falls. */
  dummy: boolean;
}
export interface Rock { /** What it looks like. Plain rocks are the golem's. */ look?: 'fire' | 'ice' | 'feather'; id: number; x: number; z: number; dx: number; dz: number; friendly: boolean; left: number; /** Wizards who have dodged through it. */ passed?: number[]; /** Who turned it around. */ by?: number }

export function createGolem(dummy: boolean, wizards = 1, boss: BossId = 'golem'): Golem {
  const hp = dummy ? DUMMY_HEALTH : healthFor(wizards, boss);
  return {
    x: 0, z: dummy ? -1 : -8, angle: Math.PI, hp, maxHp: hp, target: 1, hurtBy: 0, state: 'rest', attack: null, timer: 2,
    speedScale: 1, slowLeft: 0, rootLeft: 0, burnLeft: 0, burnPower: 0, sinceHit: 99, soakLeft: 0, boss, enraged: false, ...emptyMechanics(), next: null, misses: false, passed: [], dummy,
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
  const p = decoy(w) ?? choosing(w, g), prof = PROFILE[g.boss], haste = g.hp <= g.maxHp / 2 ? prof.haste : 1;
  if (haste > 1 && !g.enraged) { g.enraged = true; w.events.push({ type: 'enrage', boss: g.boss }); }
  if (p && g.state !== 'attack') g.angle = angleTo(g, p);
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
      if (g.next === 'slam' && far > SLAM_FROM && g.timer > 0) {
        move(g, prof.walk * haste * g.speedScale * dt);
        break;
      }
      // Too far to slam after all this walking: throw or charge instead.
      g.attack = g.next === 'slam' && far > CLOSE ? (random() < 0.5 ? 'throw' : 'charge') : g.next;
      g.state = 'warn';
      g.timer = WARNING[g.attack!];
      w.events.push({ type: 'warn', attack: g.attack });
      break;
    case 'warn':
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
  const picks = PROFILE[boss].picks;
  if (picks) {
    if (far < CLOSE) return r < picks.closeBreath ? 'breath' : 'slam'; // fire in the face, or the close-in sweep
    return r < picks.farBreath ? 'breath' : r < picks.farBreath + picks.farVolley ? 'throw' : 'charge';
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
  w.events.push({ type: g.attack!, x: g.x, z: g.z });
  const hurt = PROFILE[g.boss].hurt, reach = PROFILE[g.boss].breath, volley = PROFILE[g.boss].volley;
  if (g.attack === 'slam' && !g.misses) for (const q of w.players) if (distance(g, q) <= slamRadius(g.boss)) hitPlayer(w, hurt.slam, g, q);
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

function charge(w: World, g: Golem, dt: number) {
  const atEdge = move(g, PROFILE[g.boss].chargeSpeed * g.speedScale * dt);
  for (const p of w.players) {
    if (g.misses || !standing(p) || g.passed.includes(p.id) || distance(g, p) > CHARGE_REACH) continue;
    if (p.dodge.left > 0) g.passed.push(p.id);
    else g.timer = 0;
    hitPlayer(w, PROFILE[g.boss].hurt.charge, g, p);
  }
  if (atEdge) g.timer = 0;
}

function rest(g: Golem) {
  Object.assign(g, { state: 'rest', attack: null, next: null, misses: false, passed: [], timer: PROFILE[g.boss].rest });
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
      const dodging = p.dodge.left > 0;
      hitPlayer(w, w.golem ? PROFILE[w.golem.boss].hurt.throw : DAMAGE, { x: rock.x - rock.dx * 3, z: rock.z - rock.dz * 3 }, p); // judged from where it came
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
