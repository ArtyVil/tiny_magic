import { elementsOf, type ElementId } from '../spells';
import type { BossId } from './elements';
import { loadout } from './loadout';
import { ARENA_RADIUS, type Player, type World } from './world';

/**
 * Where a game takes place, and what is there that takes part in it. Every place is the same open circle, so a boss or a
 * spell reaches as far in all of them. What differs is a few things in each:
 * - the golem's columns stop shots, until it charges into one
 * - the dragon's pools keep heat off, and take its breath once
 * - the titan's braziers keep anyone near them from being chilled, until its blows put them out
 * - the roc's rods take a bolt meant for someone beside them
 * - the tree's star wells give mana
 * - the kraken's raised stones stay above the tide
 * - practice has star pools that fill you up, and plates that change what the target does
 * - duels have standing stones to hide behind, and a star worth holding
 * What is spent comes back by itself, or at once when a spell of the right element touches it.
 */
export type PlaceId = BossId | 'training' | 'duel';
/** What the practice target does: stand, move about, or throw rocks. */
export type Drill = 'still' | 'moving' | 'sparring';
export const DRILLS: readonly Drill[] = ['still', 'moving', 'sparring'];
export type Use = 'column' | 'pool' | 'brazier' | 'rod' | 'well' | 'plinth' | 'stone' | 'star' | Drill;

interface Spot { x: number; z: number }
export interface Thing extends Spot {
  use: Use;
  /** How near a wizard must be for it to do something for them. */
  r: number;
  /** How thick it is, if nobody can walk through it. */
  solid?: number;
  /** Low enough for shots to pass over. */
  low?: boolean;
  /** How high it lifts whoever stands on it. */
  up?: number;
}
export interface Solid extends Spot { r: number; low: boolean; /** Which of the place's things it is. */ i: number }
/** The state of a place. It is only numbers and names, because it travels to everyone in a game. */
export interface Land {
  place: PlaceId;
  /** How many wizards it was laid out for. */
  seats: number;
  /** When each of its things is back, on the world's clock. 0 is ready, and GONE never comes back. */
  rests: number[];
  drill: Drill;
  /** How long someone has stood on each plate, in seconds. */
  press: Partial<Record<Drill, number>>;
  /** How far from the middle the ground is safe. Only duels make it smaller. */
  safe: number;
}
export const GONE = 1e9;

/** So many spots at the same distance from the middle. */
const ring = (n: number, far: number, turn = 0): Spot[] => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n) * Math.PI * 2;
  return { x: Math.sin(a) * far, z: Math.cos(a) * far };
});
const all = (spots: Spot[], thing: Omit<Thing, 'x' | 'z'>): Thing[] => spots.map(s => ({ ...s, ...thing }));

export const RODS_REACH = 2.4, HEARTH_REACH = 3.2, STAR_REACH = 2.6;
const THINGS: Record<Exclude<PlaceId, 'duel'>, Thing[]> = {
  golem: all([{ x: -6, z: -3.5 }, { x: 6, z: -3.5 }, { x: -6.5, z: 4 }, { x: 6.5, z: 4 }], { use: 'column', r: 0, solid: 0.9 }),
  dragon: all([{ x: -7.6, z: 1.2 }, { x: 7.6, z: -1.2 }], { use: 'pool', r: 2.3 }),
  titan: all(ring(4, 10, Math.PI / 4), { use: 'brazier', r: HEARTH_REACH, solid: 0.6, low: true }),
  roc: all(ring(4, 9, Math.PI / 4), { use: 'rod', r: RODS_REACH, solid: 0.4, low: true }),
  tree: all(ring(4, 11, Math.PI / 4), { use: 'well', r: 1.6 }),
  kraken: all(ring(3, 7.5, Math.PI / 6), { use: 'plinth', r: 2.1, up: 0.42 }),
  training: [
    { use: 'still', x: -10.4, z: 3.2, r: 1.1 }, { use: 'moving', x: -11, z: 0, r: 1.1 }, { use: 'sparring', x: -10.4, z: -3.2, r: 1.1 },
    { use: 'pool', x: 9, z: 3.6, r: 1.9 }, { use: 'pool', x: 6.4, z: -8.2, r: 1.9 },
  ],
};
const star: Thing = { use: 'star', x: 0, z: 0, r: STAR_REACH };
const DUEL: Record<number, Thing[]> = {
  2: [star, ...all(ring(4, 7, Math.PI / 4), { use: 'stone', r: 0, solid: 0.95 })],
  3: [star, ...all(ring(3, 6.6, Math.PI / 3), { use: 'stone', r: 0, solid: 0.95 })],
};

export const placeOf = (phase: 'practice' | 'fight', boss: BossId): PlaceId => (phase === 'practice' ? 'training' : boss);
export const layLand = (place: PlaceId, seats = 1): Land => {
  const land: Land = { place, seats, rests: [], drill: 'still', press: {}, safe: ARENA_RADIUS };
  land.rests = thingsOf(land).map(() => 0);
  return land;
};
export const thingsOf = ({ place, seats }: Pick<Land, 'place' | 'seats'>): readonly Thing[] => (place === 'duel' ? DUEL[seats === 3 ? 3 : 2] : THINGS[place]);

/** What is solid in each place, by what has fallen there. It is asked for many times in every step. */
const SOLIDS = new Map<string, readonly Solid[]>();
export function solidsOf(land: Land): readonly Solid[] {
  let fallen = 0;
  for (let i = 0; i < land.rests.length; i++) if (land.rests[i] === GONE) fallen |= 1 << i;
  const key = `${land.place}${land.seats === 3}${fallen}`;
  let solids = SOLIDS.get(key);
  if (!solids) SOLIDS.set(key, solids = thingsOf(land).flatMap(({ x, z, solid, low = false }, i) => (solid && !(fallen & (1 << i)) ? [{ x, z, r: solid, low, i }] : [])));
  return solids;
}

/** Moves something this wide out of whatever solid thing it is in. Returns true if it was. */
export function aside(land: Land, p: Spot, body: number): boolean {
  let moved = false;
  for (const s of solidsOf(land)) {
    const least = s.r + body, dx = p.x - s.x, dz = p.z - s.z, far = Math.hypot(dx, dz);
    if (far >= least) continue;
    p.x = far ? s.x + (dx / far) * least : s.x;
    p.z = far ? s.z + (dz / far) * least : s.z + least;
    moved = true;
  }
  return moved;
}

/** The tall thing at a spot, which would stop a shot there. */
export const solidAt = (land: Land, p: Spot): Solid | undefined => solidsOf(land).find(s => !s.low && Math.hypot(p.x - s.x, p.z - s.z) <= s.r);

/** Whether a tall thing stands between two spots. */
export function covered(land: Land, from: Spot, to: Spot): boolean {
  const dx = to.x - from.x, dz = to.z - from.z, long = dx * dx + dz * dz || 1e-9;
  return solidsOf(land).some(s => {
    if (s.low) return false;
    const t = Math.max(0, Math.min(1, ((s.x - from.x) * dx + (s.z - from.z) * dz) / long));
    return Math.hypot(from.x + dx * t - s.x, from.z + dz * t - s.z) < s.r;
  });
}

/** How high the ground is. */
export const heightAt = (land: Land, p: Spot): number => thingsOf(land).reduce((up, s) => (s.up && Math.hypot(p.x - s.x, p.z - s.z) <= s.r ? Math.max(up, s.up) : up), 0);

export const isReady = (w: Pick<World, 'land' | 'time'>, i: number): boolean => w.land.rests[i] <= w.time;
/** The ready thing of this kind that a wizard is near enough to use, or -1. */
export const beside = (w: Pick<World, 'land' | 'time'>, p: Spot, use: Use): number =>
  thingsOf(w.land).findIndex((s, i) => s.use === use && isReady(w, i) && Math.hypot(p.x - s.x, p.z - s.z) <= s.r);

/** Seconds until something that was used up is back by itself. */
export const RESTS: Partial<Record<Use, number>> = { pool: 16, brazier: 16, rod: 12, well: 22 };
/** Which element brings back what is used up in each place. */
export const WAKES: Partial<Record<PlaceId, ElementId>> = { dragon: 'water', titan: 'fire', roc: 'storm', tree: 'nature' };
/** How near a spell must come for that. */
const WAKE_REACH = 2.6;

/** Uses something up, and says so. */
function spend(w: World, i: number, type: string, who?: number): void {
  const { x, z, use } = thingsOf(w.land)[i];
  w.land.rests[i] = w.time + RESTS[use]!;
  w.events.push({ type, x, z, i, ...(who !== undefined && { by: who }) });
}

/** A pool takes the dragon's breath for whoever stands in it. */
export function sheltered(w: World, p: Player): boolean {
  const i = w.land.place === 'dragon' ? beside(w, p, 'pool') : -1;
  if (i >= 0) spend(w, i, 'boiled', p.id);
  return i >= 0;
}
/** A rod takes the roc's bolt for a wizard beside it, and gives them its spark. */
export function grounded(w: World, p: Player): boolean {
  const i = beside(w, p, 'rod');
  if (i < 0) return false;
  spend(w, i, 'grounded', p.id);
  p.castPause = 0;
  return true;
}
export const warmed = (w: World, p: Player): boolean => beside(w, p, 'brazier') >= 0;
/** Puts out every brazier that a blow reaches. */
export function douse(w: World, reaches: (s: Spot) => boolean): void {
  if (w.land.place === 'titan') thingsOf(w.land).forEach((s, i) => { if (isReady(w, i) && reaches(s)) spend(w, i, 'doused'); });
}
/** A column falls on the golem that ran into it. */
export function topple(w: World, i: number, angle: number): void {
  const { x, z } = thingsOf(w.land)[i];
  w.land.rests[i] = GONE;
  w.events.push({ type: 'toppled', x, z, i, angle });
}

const WELL_MANA = 26, WELL_ROOM = 12;
/** Seconds to stand on a plate before it counts, so that nobody sets it off by running across. */
export const PLATE_SECONDS = 0.5;
export const PRACTICE_MENDS = 3;

/** Moves a place on: what is spent comes back, and what gives something gives it. */
export function stepLand(w: World, dt: number): void {
  const { land } = w, things = thingsOf(land), wakes = WAKES[land.place];
  things.forEach((s, i) => {
    const back = land.rests[i];
    if (!back || back === GONE) return;
    const spent = back - (RESTS[s.use] ?? 0); // only a spell that began after that wakes it
    if (back > w.time && !(wakes && w.effects.some(e => w.time - e.age >= spent - 0.001 && elementsOf(e.kind).includes(wakes) && Math.hypot(e.x - s.x, e.z - s.z) <= WAKE_REACH + e.size * 0.6))) return;
    land.rests[i] = 0;
    w.events.push({ type: 'woken', x: s.x, z: s.z, i });
  });
  if (land.place === 'titan') for (const p of w.players) if ((p.chill > 0 || p.frozen > 0) && warmed(w, p)) p.chill = p.frozen = 0;
  if (land.place === 'tree') for (const p of w.players) drink(w, p);
  if (land.place === 'training') practise(w, dt);
}

function drink(w: World, p: Player): void {
  const kit = loadout(p.kit);
  if (p.down || p.away || (kit ? p.mana > kit.mana - WELL_ROOM : p.castPause < 1)) return;
  const i = beside(w, p, 'well');
  if (i < 0) return;
  if (kit) p.mana = Math.min(kit.mana, p.mana + WELL_MANA);
  p.castPause = 0;
  spend(w, i, 'drank', p.id);
}

/** Star pools leave nobody waiting, plates change the drill, and everyone gets well by themselves. */
function practise(w: World, dt: number): void {
  const { land } = w;
  for (const p of w.players) {
    if (p.away) continue;
    p.hp = Math.min(p.maxHp, p.hp + PRACTICE_MENDS * dt);
    if (beside(w, p, 'pool') >= 0) {
      const kit = loadout(p.kit);
      if (kit && (p.mana < kit.mana - 1 || p.castPause > 0.5 || Object.keys(p.ready).length)) w.events.push({ type: 'filled', who: p.id });
      Object.assign(p, { castPause: 0, ready: {}, ...(kit && { mana: kit.mana }) });
    }
  }
  thingsOf(land).forEach(({ use }, i) => {
    if (!isDrill(use)) return;
    const on = w.players.some(p => !p.away && beside(w, p, use) === i);
    land.press[use] = on ? Math.min(PLATE_SECONDS, (land.press[use] ?? 0) + dt) : 0;
    if (land.drill === use || land.press[use]! < PLATE_SECONDS) return;
    land.drill = use;
    w.events.push({ type: 'drill', drill: use });
  });
}
const isDrill = (use: Use): use is Drill => (DRILLS as readonly Use[]).includes(use);
