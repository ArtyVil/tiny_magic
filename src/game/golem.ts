import { PLAYER_BODY, ahead, angleTo, distance, hitPlayer, hurtGolem, runsGolem } from './combat';
import { STEAM_RADIUS } from './effects';
import { ARENA_RADIUS, keepInside, type Owner, type Player, type World } from './world';

export const GOLEM_HEALTH = 300;
/** About 60% more for two wizards, so the fight still lasts 2 to 4 minutes. */
export const COOP_HEALTH = GOLEM_HEALTH * 1.6;
/** How far back the golem remembers who hurt it, when choosing whom to go after. */
const GRUDGE_SECONDS = 4;
/** How often the host tells the guest about the golem. */
const SNAPSHOT_SECONDS = 0.05;
export const GOLEM_BODY = 1.2;
export const SLAM_RADIUS = 4;
/** Seconds of warning before each attack. Never less than 1.5, so a ready spell or a dodge is always a fair answer. */
export const WARNING = { slam: 1.5, throw: 1.8, charge: 1.6 } as const;
const DAMAGE = 20, WALK_SPEED = 2.2, REST_SECONDS = 3.3, HASTE = 1.25;
const SLAM_FROM = 3.2, CLOSE = 5, APPROACH_SECONDS = 3, RECOVER_SECONDS = 0.4;
const ROCK_SPEED = 11, ROCK_SECONDS = 3, CHARGE_SPEED = 10, CHARGE_SECONDS = 1.4, CHARGE_REACH = 2;
const STEAM_MISS_CHANCE = 0.6, MISS_ANGLE = 0.6;

export type Attack = 'slam' | 'throw' | 'charge';
export interface Golem {
  x: number; z: number; angle: number; hp: number;
  state: 'walk' | 'warn' | 'attack' | 'rest' | 'held'; attack: Attack | null;
  /** Seconds left in this state. */
  timer: number;
  /** 1 normally, 0.5 while slowed. */
  speedScale: number; slowLeft: number; burnLeft: number; burnPower: number; sinceHit: number;
  /** The attack it is walking up to make. */
  next: Attack | null;
  /** This attack goes wide, because steam hid the player or the player dodged through it. */
  misses: boolean;
  /** The practice target: it never moves, attacks or falls. */
  dummy: boolean;
  /** Full health. */
  maxHp: number;
  /** Counts attacks, so both computers can name the same one. */
  attackId: number;
  /** The wizard it is going after. */
  target: Owner | null;
  /** Recent damage and who did it. */
  hurt: { at: number; by: Owner; amount: number }[];
  /** Guest only: attacks the guest's own spell stopped, whatever the host says later. */
  cancelled: number[];
  /** Guest only: running a charge it was told about, rather than following the host's reports. */
  charging: boolean;
  /** Guest only: where the host last said it was. */
  reported: { x: number; z: number } | null;
  /** Host only: seconds until the next report to the guest. */
  reportIn: number;
}
export interface Rock { id: number; x: number; z: number; dx: number; dz: number; friendly: boolean; left: number; passed?: boolean }

export function createGolem(dummy: boolean, health = GOLEM_HEALTH): Golem {
  return {
    x: 0, z: dummy ? -1 : -8, angle: Math.PI, hp: health, maxHp: health, state: 'rest', attack: null, timer: 2,
    speedScale: 1, slowLeft: 0, burnLeft: 0, burnPower: 0, sinceHit: 99, next: null, misses: false, dummy,
    attackId: 0, target: null, hurt: [], cancelled: [], charging: false, reported: null, reportIn: 0,
  };
}

/** The wizard the golem goes after: whoever hurt it most lately, otherwise the closer one. Never a downed wizard. */
export function targetOf(w: World): Owner | null {
  const g = w.golem!, can = (['me', 'other'] as Owner[]).filter(o => { const p = wizard(w, o); return p && !p.downed; });
  if (can.length < 2) return can[0] ?? null;
  const recent = g.hurt.filter(h => w.time - h.at <= GRUDGE_SECONDS), by = (o: Owner) => recent.filter(h => h.by === o).reduce((s, h) => s + h.amount, 0);
  if (by('me') !== by('other')) return by('me') > by('other') ? 'me' : 'other';
  return distance(g, w.player) <= distance(g, w.other!) ? 'me' : 'other';
}
const wizard = (w: World, o: Owner): Player | null => (o === 'me' ? w.player : w.other);

export function stepGolem(w: World, dt: number, random: () => number): void {
  const g = w.golem;
  if (!g) return;
  g.hurt = g.hurt.filter(h => w.time - h.at <= GRUDGE_SECONDS);
  if (!runsGolem(w)) follow(w, g, dt);
  else if (!g.dummy && g.state !== 'held' && w.started) act(w, g, dt, random);
  stepRocks(w, dt);
  keepApart(w, g);
  if (w.online && runsGolem(w) && (g.reportIn -= dt) <= 0) {
    g.reportIn = SNAPSHOT_SECONDS;
    w.outbox.push({ t: 'golem', g: snapshot(w, g) });
  }
}

/** What the guest needs to draw and judge the golem. Its target is named as host or guest, which both computers agree on. */
function snapshot(w: World, g: Golem) {
  const target = g.target === null ? null : (g.target === 'me') === w.online!.host ? 'host' as const : 'guest' as const;
  const { x, z, angle, hp, state, attack, timer, speedScale, slowLeft, burnLeft, misses, attackId } = g;
  return { x, z, angle, hp, state, attack, timer, speedScale, slowLeft, burnLeft, misses, attackId, target };
}

/** The guest's golem follows the host's reports, except while running a charge it was told about. */
function follow(w: World, g: Golem, dt: number) {
  if (g.charging) {
    charge(w, g, dt);
    if ((g.timer -= dt * g.speedScale) <= 0) g.charging = false;
    return;
  }
  if (!g.reported) return;
  const k = 1 - Math.exp(-12 * dt);
  g.x += (g.reported.x - g.x) * k;
  g.z += (g.reported.z - g.z) * k;
}

/** The guest's computer runs an attack the host has just made, against the guest's own wizard only. */
export function struck(w: World, m: { attackId: number; attack: Attack; x: number; z: number; angle: number; misses: boolean }): void {
  const g = w.golem;
  if (!g || g.cancelled.includes(m.attackId)) return;
  Object.assign(g, { x: m.x, z: m.z, angle: m.angle, misses: m.misses, attack: m.attack, attackId: m.attackId, state: 'attack' });
  w.events.push({ type: m.attack, x: m.x, z: m.z });
  if (m.attack === 'slam' && !m.misses && distance(g, w.player) <= SLAM_RADIUS) hitPlayer(w, DAMAGE, g);
  if (m.attack === 'throw') throwRock(w, g, false);
  if (m.attack === 'charge') Object.assign(g, { charging: true, timer: CHARGE_SECONDS });
}

function act(w: World, g: Golem, dt: number, random: () => number) {
  const haste = g.hp <= g.maxHp / 2 ? HASTE : 1;
  const p = (g.target && wizard(w, g.target)) || w.player;
  const hurries = g.state === 'rest' || g.state === 'walk';
  g.timer -= dt * g.speedScale * (hurries ? haste : 1);
  if (g.state !== 'attack') g.angle = angleTo(g, p);

  switch (g.state) {
    case 'rest':
      if (g.timer > 0) break;
      g.target = targetOf(w);
      g.state = 'walk';
      g.timer = APPROACH_SECONDS;
      g.next = choose(distance(g, p), random());
      break;
    case 'walk':
      if (g.next === 'slam' && distance(g, p) > SLAM_FROM && g.timer > 0) {
        move(g, WALK_SPEED * haste * g.speedScale * dt);
        break;
      }
      // Too far to slam after all this walking: throw or charge instead.
      g.attack = g.next === 'slam' && distance(g, p) > CLOSE ? (random() < 0.5 ? 'throw' : 'charge') : g.next;
      g.state = 'warn';
      g.timer = WARNING[g.attack!];
      g.attackId++;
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

function choose(far: number, r: number): Attack {
  if (far < CLOSE) return 'slam'; // a rock or a charge from here would leave no time to dodge
  const slam = 0.3;
  return r < slam ? 'slam' : r < slam + (1 - slam) / 2 ? 'throw' : 'charge';
}

function strike(w: World, g: Golem, random: () => number) {
  const p = (g.target && wizard(w, g.target)) || w.player;
  const hidden = w.effects.some(e => e.kind === 'steam' && distance(e, p) <= STEAM_RADIUS * e.size);
  g.misses = hidden && random() < STEAM_MISS_CHANCE;
  if (g.misses) g.angle += MISS_ANGLE;
  g.state = 'attack';
  g.timer = g.attack === 'charge' ? CHARGE_SECONDS : RECOVER_SECONDS;
  w.events.push({ type: g.attack!, x: g.x, z: g.z });
  if (w.online) w.outbox.push({ t: 'strike', attackId: g.attackId, attack: g.attack!, x: g.x, z: g.z, angle: g.angle, misses: g.misses });
  // Each computer judges every attack against its own wizard only.
  if (g.attack === 'slam' && !g.misses && distance(g, w.player) <= SLAM_RADIUS) hitPlayer(w, DAMAGE, g);
  if (g.attack === 'throw') throwRock(w, g, false);
}

function throwRock(w: World, g: Golem, friendly: boolean) {
  const from = ahead(g, g.angle, GOLEM_BODY);
  w.rocks.push({ id: w.nextId++, x: from.x, z: from.z, dx: Math.sin(g.angle), dz: -Math.cos(g.angle), friendly, left: ROCK_SECONDS });
}

function charge(w: World, g: Golem, dt: number) {
  const atEdge = move(g, CHARGE_SPEED * g.speedScale * dt);
  if (!g.misses && distance(g, w.player) <= CHARGE_REACH) {
    if (w.player.dodge.left > 0) g.misses = true;
    hitPlayer(w, DAMAGE, g);
    if (!g.misses) g.timer = 0;
  }
  if (atEdge) g.timer = 0;
}

function rest(g: Golem) {
  Object.assign(g, { state: 'rest', attack: null, next: null, misses: false, timer: REST_SECONDS });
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
        hurtGolem(w, DAMAGE, 'rock');
        return false;
      }
    } else if (!rock.passed && distance(rock, w.player) <= PLAYER_BODY + 0.4) {
      rock.passed = w.player.dodge.left > 0;
      hitPlayer(w, DAMAGE, { x: rock.x - rock.dx * 3, z: rock.z - rock.dz * 3 }); // judged from where it came
      if (!rock.passed) return false;
    }
    return rock.left > 0 && Math.hypot(rock.x, rock.z) < ARENA_RADIUS + 4;
  });
}

/** The player can't walk through the golem. */
function keepApart(w: World, g: Golem) {
  const p = w.player, least = GOLEM_BODY + PLAYER_BODY;
  if (p.dodge.left > 0 || distance(p, g) >= least) return;
  Object.assign(p, ahead(g, angleTo(g, p), least));
  if (keepInside(p, PLAYER_BODY) && !g.dummy && distance(p, g) < least) Object.assign(g, ahead(p, angleTo(p, g), least));
}
