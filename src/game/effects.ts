import { SPELLS, mixOf, type SpellId, type SpellKind } from '../spells';
import { PLAYER_BODY, ahead, angleTo, distance, hurtGolem, interrupt, pushGolem, runsGolem, turnBetween } from './combat';
import { GOLEM_BODY, GOLEM_HEALTH } from './golem';
import { DUEL_WARNING, INSTANT, coneHits, dropOnMe, fireOnMe, hitWizard, isDuel, lineHits } from './wizard-hits';
import { ARENA_RADIUS, keepInside, type Owner, type Player, type ReadySpell, type World } from './world';

export interface Effect {
  id: number; kind: SpellKind; x: number; z: number; angle: number; age: number; life: number; power: number; size: number;
  /** How far the effect has got: 1 once fire has exploded or rocks have landed, or the number of hailstones so far. */
  stage: number;
  /** Whose spell this is. */
  owner: Owner;
  /** Set once a delayed hit has been judged. */
  struck: boolean;
  /** A duel fireball that has stopped, waiting to explode. */
  landed?: boolean;
}

/** Seconds each spell lasts at full power. Instant spells stay briefly so they can be seen. */
const LIFE: Record<SpellKind, number> = {
  fire: 2.5, stone: 5, wind: 0.6, frost: 0.7, storm: 0.35,
  steam: 6, lavawall: 6, firewhirl: 5, blast: 0.6, icewall: 6,
  blizzard: 5, hail: 2.4, sandstorm: 0.8, rocks: 2.2, tornado: 4,
};
/** Spells whose length depends on how well they were cast. */
const LASTING: ReadonlySet<SpellKind> = new Set(['stone', 'steam', 'lavawall', 'firewhirl', 'icewall', 'blizzard']);
const AT_A_DISTANCE: ReadonlySet<SpellKind> = new Set(['blizzard', 'hail', 'rocks', 'tornado']);

export const EXPLOSION = 2.5, STEAM_RADIUS = 5, WHIRL_RADIUS = 2, BLIZZARD_RADIUS = 6, HAIL_RADIUS = 4, ROCKS_RADIUS = 3;
export const WALL_WIDTH = 6, WALL_AHEAD = 4, TORNADO_RADIUS = 7, ROCKS_DELAY = 1.5, TORNADO_PULL_SECONDS = 3;
export const BURN_SECONDS = 3, BURN_DAMAGE = 2, SLOW_SECONDS = 4, TORNADO_SPEED = 4, HOLD_SECONDS = 1;
export const CASTING_RANGE = 14, AIM_HELP = Math.PI / 9;
const FIRE_SPEED = 16, EXPLOSION_SECONDS = 0.6, DEFAULT_REACH = 8;
const HAILSTONES = 6, HAIL_SECONDS = 2, WHIRL_SPEED = 4;
const DUMMY_RECOVERS_AFTER = 2;

/** The wizard who cast an effect. */
export const casterOf = (w: World, e: Pick<Effect, 'owner'>): Player => (e.owner === 'other' && w.other ? w.other : w.player);

/** Sends a held spell out along `aim`: the oldest one, unless another is given. */
export function release(w: World, aim: number, spell: ReadySpell | undefined = w.staff[0], owner: Owner = 'me'): Effect | undefined {
  if (!spell) return undefined;
  const { kind, power, size } = spell;
  w.staff = w.staff.filter(s => s !== spell);
  const caster = owner === 'other' && w.other ? w.other : w.player;
  const at = AT_A_DISTANCE.has(kind) ? target(w, aim) : kind.endsWith('wall') ? ahead(caster, aim, WALL_AHEAD) : caster;
  return place(w, kind, power, size, aim, at, owner);
}

/** Two releases this close together can make a combined spell. */
export const COMBINE_SECONDS = 1;
const BASE: ReadonlySet<SpellKind> = new Set(SPELLS.map(s => s.id));

/**
 * In co-op, the host notes every release aimed at the golem. When both players release base spells that form a mix
 * within a second of each other, the mixed spell also happens: at the golem, or as a wall in front of the nearer wizard.
 */
export function combine(w: World, owner: Owner, kind: SpellKind, power: number, aim: number): void {
  const g = w.golem;
  if (w.online?.mode !== 'coop' || !w.online.host || !g || !w.other) return;
  const caster = owner === 'me' ? w.player : w.other;
  const aimed = BASE.has(kind) && distance(caster, g) <= CASTING_RANGE && turnBetween(angleTo(caster, g), aim) <= AIM_HELP;
  w.recent = w.recent.filter(r => w.time - r.at <= COMBINE_SECONDS);
  if (!aimed) return;
  const partner = w.recent.find(r => r.owner !== owner && r.kind !== kind);
  if (!partner) return void w.recent.push({ owner, kind, at: w.time, power });
  w.recent = w.recent.filter(r => r !== partner);
  const mix = mixOf(kind as SpellId, partner.kind as SpellId), strength = Math.min(power, partner.power);
  const nearer = distance(w.player, g) <= distance(w.other, g) ? w.player : w.other;
  const wall = mix === 'lavawall' || mix === 'icewall';
  const at = wall ? ahead(g, angleTo(g, nearer), GOLEM_BODY + 2) : g;
  const e = place(w, mix, strength, strength, angleTo(nearer, g), { x: at.x, z: at.z }, 'me'); // walls face the golem
  w.outbox.push({ t: 'release', id: e.id, kind: mix, power: strength, size: strength, aim: e.angle, x: e.x, z: e.z, combined: true });
  w.outbox.push({ t: 'found', mix });
  if (!w.stats.found.includes(mix)) w.stats.found.push(mix);
  w.events.push({ type: 'combined', mix });
}

/** A spell that goes wrong and goes off where the player stands. */
export function misfire(w: World, kind: SpellKind, power: number): void {
  const e = place(w, kind, power, power, w.player.aim, w.player, 'me');
  if (kind === 'fire') explode(w, e);
}

/** Area spells land on the golem when the player is looking roughly at it, and otherwise a fixed way ahead. */
function target(w: World, aim: number) {
  const g = isDuel(w) ? (hidden(w) ? null : w.other) : w.golem;
  if (g && distance(w.player, g) <= CASTING_RANGE && turnBetween(angleTo(w.player, g), aim) <= AIM_HELP) return { x: g.x, z: g.z };
  const at = ahead(w.player, aim, DEFAULT_REACH);
  keepInside(at, 1);
  return at;
}

/** Starts an effect. `id` is given for a spell from the other computer, which keeps that computer's number for it. */
export function place(w: World, kind: SpellKind, power: number, size: number, angle: number, at: { x: number; z: number }, owner: Owner, id?: number): Effect {
  const effect: Effect = {
    id: id ?? w.nextId++, kind, power, size, angle, x: at.x, z: at.z, owner, struck: false,
    age: 0, stage: 0, life: LIFE[kind] * (LASTING.has(kind) ? power : 1),
  };
  if (isDuel(w) && (INSTANT.has(kind) || kind === 'hail')) effect.life += DUEL_WARNING; // the mark shows first
  if (kind === 'stone') w.effects = w.effects.filter(other => other.kind !== 'stone' || other.owner !== owner);
  w.effects.push(effect);
  switch (kind) {
    case 'storm':
      if (inLine(w, effect, 14 * size, 0.8 * size)) { hurtGolem(w, 10 * power, 'storm', false, effect.owner); interrupt(w); }
      break;
    case 'frost':
      if (inCone(w, effect, 9 * size, 40)) {
        hurtGolem(w, 4 * power, 'frost', false, effect.owner);
        slow(w, SLOW_SECONDS * power);
        if (w.golem!.attack === 'charge') interrupt(w);
      }
      break;
    case 'wind':
      if (inCone(w, effect, 8 * size, 60)) {
        if (w.golem!.attack === 'throw' && w.golem!.state === 'warn') interrupt(w);
        pushGolem(w, effect, 5 * power);
      }
      break;
    case 'sandstorm':
      if (inCone(w, effect, 8 * size, 60)) { interrupt(w); pushGolem(w, effect, 4 * power); }
      break;
    case 'blast':
      if (inCone(w, effect, 4 * size, 180)) hurtGolem(w, 22 * power, 'blast', false, effect.owner);
      break;
  }
  return effect;
}

/** Whether the other wizard is inside its own steam, which aim help can't see into. */
const hidden = (w: World) => !!w.other && w.effects.some(s => s.kind === 'steam' && s.owner === 'other' && distance(s, w.other!) <= STEAM_RADIUS * s.size);

/** Distance from a spot to the golem's surface. */
const toGolem = (w: World, from: { x: number; z: number }) => (w.golem ? Math.max(0, distance(from, w.golem) - GOLEM_BODY) : Infinity);

const inCone = (w: World, e: Effect, range: number, degrees: number) => !!w.golem && coneHits(e, w.golem, GOLEM_BODY, range, degrees);
const inLine = (w: World, e: Effect, range: number, halfWidth: number) => !!w.golem && lineHits(e, w.golem, GOLEM_BODY, range, halfWidth);
/** Whether something this wide touches a wall. */
export function touchesWall(e: Effect, p: { x: number; z: number }, radius: number): boolean {
  const dx = p.x - e.x, dz = p.z - e.z, sin = Math.sin(e.angle), cos = Math.cos(e.angle);
  return Math.abs(dx * cos + dz * sin) <= (WALL_WIDTH * e.size) / 2 + radius && Math.abs(dx * sin - dz * cos) <= 0.5 + radius;
}

function slow(w: World, seconds: number) {
  if (w.golem && runsGolem(w)) w.golem.slowLeft = Math.max(w.golem.slowLeft, seconds);
}

function explode(w: World, e: Effect) {
  e.stage = 1;
  e.age = 0;
  e.life = EXPLOSION_SECONDS;
  w.events.push({ type: 'explode', kind: 'fire', x: e.x, z: e.z });
  fireOnMe(w, e, EXPLOSION * e.size);
  if (toGolem(w, e) > EXPLOSION * e.size) return;
  hurtGolem(w, 14 * e.power, 'fire', false, e.owner);
  if (!runsGolem(w)) return;
  w.golem!.burnLeft = BURN_SECONDS * e.power;
  w.golem!.burnPower = BURN_DAMAGE;
}

export function stepEffects(w: World, dt: number): void {
  for (const e of w.effects) {
    const before = e.age;
    e.age += dt;
    move(w, e, before, dt);
    if (isDuel(w) && e.owner === 'other') hitWizard(w, e, before, dt);
  }
  w.effects = w.effects.filter(e => e.age < e.life);
  if (w.golem) settleGolem(w, dt);
}

function move(w: World, e: Effect, before: number, dt: number) {
  const g = w.golem;
  switch (e.kind) {
    case 'stone': {
      const caster = casterOf(w, e);
      Object.assign(e, { x: caster.x, z: caster.z, angle: caster.aim });
      break;
    }
      break;
    case 'fire':
      if (e.stage) break;
      if (isDuel(w)) { duelFire(w, e, dt); break; }
      Object.assign(e, ahead(e, e.angle, FIRE_SPEED * dt));
      if (toGolem(w, e) <= 0.4 || Math.hypot(e.x, e.z) > ARENA_RADIUS + 1) explode(w, e);
      break;
    case 'wind':
      if (isDuel(w) && e.owner === 'me') deflect(w, e);
      for (const rock of w.rocks) {
        if (rock.friendly || distance(e, rock) > 8 * e.size || turnBetween(angleTo(e, rock), e.angle) > Math.PI / 6) continue;
        const way = angleTo(rock, g ?? ahead(rock, e.angle, 1));
        Object.assign(rock, { friendly: true, dx: Math.sin(way), dz: -Math.cos(way), left: 3 });
        w.events.push({ type: 'deflected' });
      }
      break;
    case 'lavawall':
      if (g && touchesWall(e, g, GOLEM_BODY)) hurtGolem(w, 8 * e.power * dt, 'lavawall', true, e.owner);
      break;
    case 'icewall':
      if (g && touchesWall(e, g, GOLEM_BODY)) slow(w, 0.2);
      w.rocks = w.rocks.filter(rock => {
        if (rock.friendly || !touchesWall(e, rock, 0.5)) return true;
        w.events.push({ type: 'blocked' });
        return false;
      });
      break;
    case 'firewhirl':
      Object.assign(e, ahead(e, e.angle, WHIRL_SPEED * dt));
      keepInside(e, 1);
      if (toGolem(w, e) <= WHIRL_RADIUS * e.size) hurtGolem(w, 6 * e.power * dt, 'firewhirl', true, e.owner);
      break;
    case 'blizzard':
      if (toGolem(w, e) > BLIZZARD_RADIUS * e.size) break;
      hurtGolem(w, 2 * e.power * dt, 'blizzard', true, e.owner);
      slow(w, 0.2);
      break;
    case 'hail':
      while (e.stage < HAILSTONES && e.age >= (isDuel(w) ? DUEL_WARNING : 0) + ((e.stage + 1) * HAIL_SECONDS) / HAILSTONES) {
        e.stage++;
        w.events.push({ type: 'explode', kind: 'hail', x: e.x, z: e.z });
        dropOnMe(w, e, HAIL_RADIUS * e.size, 4 * e.power);
        if (toGolem(w, e) <= HAIL_RADIUS * e.size) hurtGolem(w, 4 * e.power, 'hail', false, e.owner);
      }
      break;
    case 'rocks':
      if (e.stage || e.age < ROCKS_DELAY) break;
      e.stage = 1;
      w.events.push({ type: 'explode', kind: 'rocks', x: e.x, z: e.z });
      dropOnMe(w, e, ROCKS_RADIUS * e.size, 28 * e.power);
      if (toGolem(w, e) <= ROCKS_RADIUS * e.size) hurtGolem(w, 28 * e.power, 'rocks', false, e.owner);
      break;
    case 'tornado': {
      if (!g || toGolem(w, e) > TORNADO_RADIUS * e.size) break;
      const from = distance(e, g);
      if (!runsGolem(w)) break;
      if (e.age < TORNADO_PULL_SECONDS && !g.dummy) {
        interrupt(w);
        Object.assign(g, ahead(g, angleTo(g, e), Math.min(from, TORNADO_SPEED * dt)));
      } else if (before < TORNADO_PULL_SECONDS && e.age >= TORNADO_PULL_SECONDS) {
        hurtGolem(w, 8 * e.power, 'tornado', false, e.owner);
        if (!g.dummy) Object.assign(g, { state: 'held', attack: null, timer: HOLD_SECONDS * e.power });
      }
      break;
    }
  }
}

/** In a duel a fireball stops where it touches a wizard or the edge, and never explodes before the warning has shown. */
function duelFire(w: World, e: Effect, dt: number) {
  const aimedAt = e.owner === 'other' ? w.player : w.other;
  if (!e.landed) {
    Object.assign(e, ahead(e, e.angle, FIRE_SPEED * dt));
    e.landed = (!!aimedAt && distance(e, aimedAt) <= 0.4 + PLAYER_BODY) || Math.hypot(e.x, e.z) > ARENA_RADIUS + 1;
  }
  if (e.landed && e.age >= DUEL_WARNING) explode(w, e);
}

/** My wind turns the other wizard's flying spells back at them. My computer decides, as I'm the one they would hit. */
function deflect(w: World, wind: Effect) {
  if (!w.other) return;
  for (const f of w.effects) {
    const flying = (f.kind === 'fire' && !f.stage) || f.kind === 'firewhirl';
    if (!flying || f.owner !== 'other' || distance(wind, f) > 8 * wind.size || turnBetween(angleTo(wind, f), wind.angle) > Math.PI / 6) continue;
    Object.assign(f, { owner: 'me', angle: angleTo(f, w.other), landed: false });
    w.outbox.push({ t: 'deflect', id: f.id, angle: f.angle });
    w.events.push({ type: 'deflected' });
  }
}

/** Burning, slowing, being held, and the practice dummy's recovery. */
function settleGolem(w: World, dt: number) {
  const g = w.golem!;
  g.sinceHit += dt;
  if (g.burnLeft > 0) {
    hurtGolem(w, g.burnPower * Math.min(dt, g.burnLeft), 'fire', true);
    g.burnLeft -= dt;
  }
  g.speedScale = g.slowLeft > 0 ? 0.5 : 1;
  g.slowLeft = Math.max(0, g.slowLeft - dt);
  if (g.state === 'held' && (g.timer -= dt) <= 0) Object.assign(g, { state: 'rest', timer: 0.5 });
  if (g.dummy && g.sinceHit >= DUMMY_RECOVERS_AFTER) g.hp = GOLEM_HEALTH;
}
