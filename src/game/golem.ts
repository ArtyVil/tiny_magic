import { ahead, angleTo, distance, hitPlayer, hurtGolem, standing } from './combat';
import { STEAM_RADIUS } from './effects';
import { ARENA_RADIUS, keepInside, type Player, type World } from './world';

export const GOLEM_HEALTH = 300;
/** The practice dummy has far more, so it takes a long time to wear down while you try spells. */
export const DUMMY_HEALTH = 999;
/** Extra health for each wizard after the first. */
const HEALTH_EACH = 0.7;
/** How much faster it gets over an attack for each wizard after the first. It only ever goes for one at a time. */
const REST_LESS = 0.8;
export const healthFor = (wizards: number) => GOLEM_HEALTH * (1 + HEALTH_EACH * (wizards - 1));
export const GOLEM_BODY = 1.2;
export const SLAM_RADIUS = 4;
/** Seconds of warning before each attack. Never less than 1.5, so a ready spell or a dodge is always a fair answer. */
export const WARNING = { slam: 1.5, throw: 1.8, charge: 1.6 } as const;
const DAMAGE = 20, WALK_SPEED = 2.2, REST_SECONDS = 3.3, HASTE = 1.25;
const SLAM_FROM = 3.2, CLOSE = 5, APPROACH_SECONDS = 3, RECOVER_SECONDS = 0.4;
const ROCK_SPEED = 11, ROCK_SECONDS = 3, CHARGE_SPEED = 10, CHARGE_SECONDS = 1.4, CHARGE_REACH = 2;
const PLAYER_BODY = 0.5, STEAM_MISS_CHANCE = 0.6, MISS_ANGLE = 0.6;

export type Attack = 'slam' | 'throw' | 'charge';
export interface Golem {
  x: number; z: number; angle: number; hp: number; maxHp: number;
  /** The wizard it is after, and the one who hurt it last. */
  target: number; hurtBy: number;
  state: 'walk' | 'warn' | 'attack' | 'rest' | 'held'; attack: Attack | null;
  /** Seconds left in this state. */
  timer: number;
  /** 1 normally, 0.5 while slowed. */
  speedScale: number; slowLeft: number; burnLeft: number; burnPower: number; sinceHit: number;
  /** The attack it is walking up to make. */
  next: Attack | null;
  /** This attack goes wide, because steam hid its target. */
  misses: boolean;
  /** Wizards who have dodged through this charge. */
  passed: number[];
  /** The practice target: it never moves, attacks or falls. */
  dummy: boolean;
}
export interface Rock { id: number; x: number; z: number; dx: number; dz: number; friendly: boolean; left: number; /** Wizards who have dodged through it. */ passed?: number[]; /** Who turned it around. */ by?: number }

export function createGolem(dummy: boolean, wizards = 1): Golem {
  const hp = dummy ? DUMMY_HEALTH : healthFor(wizards);
  return {
    x: 0, z: dummy ? -1 : -8, angle: Math.PI, hp, maxHp: hp, target: 1, hurtBy: 0, state: 'rest', attack: null, timer: 2,
    speedScale: 1, slowLeft: 0, burnLeft: 0, burnPower: 0, sinceHit: 99, next: null, misses: false, passed: [], dummy,
  };
}

export function stepGolem(w: World, dt: number, random: () => number): void {
  const g = w.golem;
  if (!g) return;
  if (!g.dummy && g.state !== 'held') act(w, g, dt, random);
  stepRocks(w, dt);
  if (!w.online) keepApart(w.player, g); // online, each wizard's own computer does this
}

function act(w: World, g: Golem, dt: number, random: () => number) {
  const p = choosing(w, g), haste = g.hp <= g.maxHp / 2 ? HASTE : 1;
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
      g.next = choose(far, random());
      break;
    case 'walk':
      if (g.next === 'slam' && far > SLAM_FROM && g.timer > 0) {
        move(g, WALK_SPEED * haste * g.speedScale * dt);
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

/** The wizard it is after. Between attacks it turns to whoever hurt it last, or else the nearest. */
function choosing(w: World, g: Golem): Player | undefined {
  const there = w.players.filter(standing), find = (id: number) => there.find(p => p.id === id);
  if (g.state === 'warn' || g.state === 'attack') return find(g.target);
  const p = find(g.hurtBy) ?? find(g.target) ?? there.sort((a, b) => distance(a, g) - distance(b, g))[0];
  if (p) g.target = p.id;
  return p;
}

function choose(far: number, r: number): Attack {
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
  if (g.attack === 'slam' && !g.misses) for (const q of w.players) if (distance(g, q) <= SLAM_RADIUS) hitPlayer(w, DAMAGE, g, q);
  if (g.attack === 'throw') {
    const from = ahead(g, g.angle, GOLEM_BODY);
    w.rocks.push({ id: w.nextId++, x: from.x, z: from.z, dx: Math.sin(g.angle), dz: -Math.cos(g.angle), friendly: false, left: ROCK_SECONDS });
  }
}

function charge(w: World, g: Golem, dt: number) {
  const atEdge = move(g, CHARGE_SPEED * g.speedScale * dt);
  for (const p of w.players) {
    if (g.misses || !standing(p) || g.passed.includes(p.id) || distance(g, p) > CHARGE_REACH) continue;
    if (p.dodge.left > 0) g.passed.push(p.id);
    else g.timer = 0;
    hitPlayer(w, DAMAGE, g, p);
  }
  if (atEdge) g.timer = 0;
}

function rest(g: Golem) {
  Object.assign(g, { state: 'rest', attack: null, next: null, misses: false, passed: [], timer: REST_SECONDS });
}

/** Walks the way it faces. Returns true at the arena's edge. */
function move(g: Golem, far: number): boolean {
  Object.assign(g, ahead(g, g.angle, far));
  return keepInside(g, GOLEM_BODY);
}

function stepRocks(w: World, dt: number) {
  w.rocks = w.rocks.filter(rock => {
    rock.x += rock.dx * ROCK_SPEED * dt;
    rock.z += rock.dz * ROCK_SPEED * dt;
    rock.left -= dt;
    if (rock.friendly) {
      if (w.golem && distance(rock, w.golem) <= GOLEM_BODY + 0.5) {
        hurtGolem(w, DAMAGE, 'rock', false, rock.by);
        return false;
      }
    } else for (const p of w.players) {
      if (!standing(p) || rock.passed?.includes(p.id) || distance(rock, p) > PLAYER_BODY + 0.4) continue;
      const dodging = p.dodge.left > 0;
      hitPlayer(w, DAMAGE, { x: rock.x - rock.dx * 3, z: rock.z - rock.dz * 3 }, p); // judged from where it came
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
