import type { CastScore } from '../casting/chant';
import { accuracyPower, oddsFor, roll, type Odds, type Outcome } from '../casting/odds';
import { castOf, isSignature, isSpell, mixOf, spellOf, type CastId, type ElementId, type MixId, type SpellKind } from '../spells';
import { QUICK, blessed, bonusFor, chainOn, dodged, noBoons, type Boons } from './boons';
import { OVERCHARGED, merge, misfire, release, stepEffects, type Effect } from './effects';
import { checkLost, distance, end, nimble, standing, stepBlows, swiftness, wearing } from './combat';
import type { BossId } from './elements';
import { createGolem, healthFor, stepGolem, type Golem, type Rock } from './golem';
import { NEUTRAL, loadout } from './loadout';
import { against, aimedAt, alliesOf, facing, takePlaces, type Duel } from './duel';
import { aside, layLand, placeOf, stepLand, type Land } from './places';
import { remember } from './signatures';
import { SPECS, ULTIMATE_WAIT } from './spellbook';
import { follow, stepStrikes, stepWeapon, unused, type Armed, type Strike } from './weapons';

export const ARENA_RADIUS = 14;
/** The health of a wizard without a build. */
export const PLAYER_HEALTH = 100;
export const READY_SECONDS = 12;
/** How many cast spells the staff can hold. */
export const STAFF_SLOTS = 2;
const WALK_SPEED = 5, CHANT_SPEED = 0.6, DRAW_TIME_SCALE = 0.3;
const DODGE_DISTANCE = 4, DODGE_SECONDS = 0.25, DODGE_WAIT = 1.2;
/** Keeps drawing, which slows time, from being far faster than speaking. */
export const BASE_RECHARGE = 2.5;
/** A streak of accurate casts takes this much off each recharge, for up to this many casts. */
const STREAK_SAVES = 0.4, STREAK_ACCURACY = 0.9;
export const LONGEST_STREAK = 3;
export const rechargeFor = (streak: number) => BASE_RECHARGE - STREAK_SAVES * Math.min(streak, LONGEST_STREAK);
/** How wide a wizard is, for walking round things. */
export const BODY = 0.45;
const FIZZLE_PAUSE = 1, GREAT = 1.5, GREAT_DELAY = 1, WEAK = 0.5, MISFIRE = 0.25, MISFIRE_HURT = 5;
const LONGEST_FRAME = 0.1;
/** Bringing a fallen friend back: how close, how long, and the health they get. */
export const HELP_RANGE = 1.8;
const HELP_SECONDS = 3, HELPED_HEALTH = 40;

export type { Effect, Golem, Rock, Strike };
export interface ReadySpell { kind: SpellKind; power: number; size: number; great: boolean; /** Came out weak. */ weak?: boolean; readyIn: number; left: number }
export interface CastResult { score: CastScore; odds: Odds | null; outcome: Outcome | null; kind: SpellKind | null; /** The held spell that made room for this one. */ replaced: SpellKind | null; /** Why it could not be cast at all, which costs nothing. */ refused?: Refused }
/** The spell is still cooling down, there is too little mana, or this wizard doesn't know it. */
export type Refused = 'cooling' | 'mana' | 'unknown';
/** moveZ 1 is forward and moveX 1 is right, seen from the player. `aim` 0 looks along -z and grows clockwise. */
export interface Input { moveX: number; moveZ: number; aim: number; dodge: boolean; /** Releases the spell held longest, or attacks with the weapon if there is none. */ release: boolean; /** Releases every held spell at once. */ releaseAll: boolean; /** Keeps attacking with the weapon, whatever is held. */ strike?: boolean; chanting: boolean; drawing: boolean }
/** What a wizard does with the spells they hold. */
export type Act = Pick<Input, 'aim' | 'release' | 'releaseAll' | 'strike'>;
export interface Stats { casts: number; qualitySum: number; retriesInRow: number; found: MixId[] }
/** Who someone is. `slot` picks their starting place and team colour, and `kit` is the number of their build. */
export interface Who { id: number; slot: number; name: string; kit?: number }
export interface Player extends Who {
  kit: number; maxHp: number; mana: number;
  /** Damage that is taken for them before their health is. */
  ward: number;
  /** When each spell can be cast again, and when each boon ends, on the world's clock. */
  ready: Partial<Record<CastId, number>>; until: Boons;
  /** Their elements released in a row, when that runs out, and when a new one may begin. */
  chain: ElementId[]; chainUntil: number; chainRests: number;
  /** Where they were in the last few seconds, for Rewind. */
  trail: { t: number; x: number; z: number; hp: number }[];
  x: number; z: number; aim: number; hp: number; castPause: number;
  dodge: { x: number; z: number; left: number }; dodgeWait: number;
  /** Spells held on the staff, oldest first. */
  staff: ReadySpell[];
  /** Accurate casts in a row, up to LONGEST_STREAK. Each makes them recharge faster and their weapon hit harder. */
  streak: number;
  weapon: Armed;
  stats: Stats;
  /** Has fallen, and how far a friend has got with helping them up, from 0 to 1. */
  down: boolean; help: number;
  /** Has lost their connection. */
  away: boolean;
  /** Boss effects: seconds of chill left, seconds frozen (no casting), and heat building up from the dragon. */
  chill: number; frozen: number; heat: number;
  /** Only in duels: which side they are on, and what stands in for them when a spell goes for them. */
  side: number; body: Golem | null;
  /** Harm over time they haven't felt yet, when their chant can be thrown off again, and being pushed. */
  sore: number; joltedUntil: number; shove: { x: number; z: number; left: number };
}
/** A hit that is about to land. */
export interface Blow { who: number; amount: number; x: number; z: number; wait: number; element?: ElementId; /** In a duel, whose it is. */ by?: number }
export interface World {
  time: number; phase: 'practice' | 'fight' | 'won' | 'lost'; paused: boolean;
  players: Player[]; /** The id of the wizard on this computer. */ me: number;
  /** Shortcuts to that wizard, what they hold and how they are doing. */
  readonly player: Player; staff: ReadySpell[]; readonly stats: Stats;
  /** Played with friends, so time never slows and the team falls only together. */
  online: boolean; blows: Blow[];
  /** Where it takes place, and how the things there are doing. */
  land: Land;
  /** Set when wizards fight each other instead of a boss. */
  duel: Duel | null;
  golem: Golem | null; effects: Effect[]; /** What weapons have sent out. */ strikes: Strike[]; rocks: Rock[]; nextId: number;
  /** What has happened since the last step. step() hands these over and clears them. */
  events: GameEvent[];
  /** Single-element spells released a moment ago, which another wizard's different element can still join. */
  recent: Recent[];
}
export interface Recent { kind: SpellKind; by: number; x: number; z: number; time: number; power: number; size: number; effect: number }
export type GameEvent = { type: string; [k: string]: unknown };

/** `kit` is the number of the wizard's build. */
export function createWorld(phase: 'practice' | 'fight', boss: BossId = 'golem', kit = NEUTRAL): World {
  return newWorld(phase, [newPlayer({ id: 1, slot: 0, name: 'You', kit })], false, boss);
}

export function createTeamWorld(phase: 'practice' | 'fight', team: Who[], boss: BossId = 'golem'): World {
  return newWorld(phase, team.map(newPlayer), true, boss);
}

/** Wizards against each other. `format` is 0 for everyone alone, or a way to make two pairs. Offline, the second one is played by the game. */
export function createDuel(team: Who[], format: number, online = true): World {
  const w = newWorld('fight', team.map(newPlayer), online);
  w.duel = { format, winner: null };
  w.land = layLand('duel', team.length);
  takePlaces(w.players, format);
  facing(w);
  return w;
}

function newWorld(phase: 'practice' | 'fight', players: Player[], online: boolean, boss: BossId = 'golem'): World {
  if (phase === 'fight') for (const p of players) for (const s of loadout(p.kit)?.spells ?? []) if (SPECS[s.id].kind === 'ultimate') p.ready[s.id] = ULTIMATE_WAIT;
  return {
    time: 0, phase, paused: false, effects: [], strikes: [], rocks: [], nextId: 1, events: [], recent: [], online, blows: [], land: layLand(placeOf(phase, boss), players.length),
    golem: createGolem(phase === 'practice', players.length, boss, armed(players)),
    players, me: 1, duel: null,
    get player() { return this.players.find(p => p.id === this.me)!; },
    get staff() { return this.player.staff; },
    set staff(held) { this.player.staff = held; },
    get stats() { return this.player.stats; },
  };
}

const armed = (players: Player[]) => players.filter(p => loadout(p.kit)).length;

/** A wizard at their own starting place: the first in the middle, and friends to either side. */
export function newPlayer({ id, slot, name, kit = NEUTRAL }: Who): Player {
  const l = loadout(kit), maxHp = l?.maxHp ?? PLAYER_HEALTH;
  return {
    kit: l ? kit : NEUTRAL, maxHp, mana: l?.mana ?? 0, ward: 0, ready: {}, until: noBoons(), chain: [], chainUntil: 0, chainRests: 0, trail: [],
    id, slot, name, x: [0, 2.6, -2.6, 5.2][slot], z: 7, aim: 0, hp: maxHp, castPause: 0, dodge: { x: 0, z: 0, left: 0 }, dodgeWait: 0,
    staff: [], streak: 0, weapon: unused(), stats: { casts: 0, qualitySum: 0, retriesInRow: 0, found: [] }, down: false, help: 0, away: false, chill: 0, frozen: 0, heat: 0,
    side: 0, body: null, sore: 0, joltedUntil: 0, shove: { x: 0, z: 0, left: 0 },
  };
}

/** Gives a wizard another build, as fresh as at the start, where they stand. For practice. */
export function setKit(p: Player, kit: number): void {
  const { x, z, aim, away } = p;
  Object.assign(p, newPlayer({ id: p.id, slot: p.slot, name: p.name, kit }), { x, z, aim, away });
}

/** Takes someone out for good. The golem shrinks to suit the team that is left. */
export function removePlayer(w: World, id: number): void {
  w.players = w.players.filter(p => p.id !== id);
  if (!w.players.length) return;
  const g = w.golem;
  if (g && !g.dummy && !w.duel) {
    const most = healthFor(w.players.length, g.boss, armed(w.players));
    g.hp *= most / g.maxHp;
    g.maxHp = most;
  }
  checkLost(w);
}

/** Decides what a chant or rune does. A judged score with no outcome means casting was still paused. */
export function cast(w: World, score: CastScore, random: () => number, p = w.player): CastResult {
  if (score.kind === 'retry') {
    p.stats.retriesInRow++;
    return { score, odds: null, outcome: null, kind: null, replaced: null };
  }
  if (p.castPause > 0 || p.frozen > 0 || !standing(p)) return { score, odds: null, outcome: null, kind: null, replaced: null };
  const refused = refusal(w, p, score.spell);
  if (refused) return { score, odds: null, outcome: null, kind: null, replaced: null, refused };

  p.stats.casts++;
  p.stats.qualitySum += score.quality;
  p.stats.retriesInRow = 0;
  const odds = oddsFor(score.quality, score.mix !== null), outcome = roll(odds, random());
  const kind = score.mix ?? score.spell;
  let replaced: SpellKind | null = null;
  if (outcome === 'work' || outcome === 'altered') { if (score.quality >= STREAK_ACCURACY) p.streak = Math.min(LONGEST_STREAK, p.streak + 1); }
  else p.streak = 0;
  if (outcome === 'fizzle') p.castPause = FIZZLE_PAUSE;
  else if (outcome === 'misfire') {
    against(w, w.duel && aimedAt(w, p), () => misfire(w, kind, MISFIRE, p));
    p.hp = Math.max(Math.min(1, p.hp), p.hp - MISFIRE_HURT);
  } else {
    const great = score.great ? GREAT : 1, kit = loadout(p.kit);
    if (kit) {
      p.mana -= kit.cost[score.spell]!;
      p.ready[score.spell] = w.time + kit.cooldown[score.spell]!;
    }
    if (p.staff.length === STAFF_SLOTS) replaced = p.staff.shift()!.kind;
    p.staff.push({
      kind, great: score.great, size: great, weak: outcome === 'weak', power: great * accuracyPower(score.quality) * (outcome === 'weak' ? WEAK : 1) * (kit?.power[kind] ?? 1),
      readyIn: score.great ? GREAT_DELAY : 0, left: READY_SECONDS,
    });
    if (outcome === 'altered') discover(p, score.mix!);
  }
  if (w.online || w.duel) w.events.push({ type: 'cast', who: p.id, outcome, kind });
  return { score, odds, outcome, kind, replaced };
}

/** Why a wizard can't cast this spell now, or this many seconds from now, or null if they can. */
export function refusal(w: Pick<World, 'time'>, p: Player, spell: CastId, later = 0): Refused | null {
  const kit = loadout(p.kit);
  if (!kit) return isSignature(spell) ? 'unknown' : null;
  const cost = kit.cost[spell];
  if (cost === undefined || !castOf(spell)) return 'unknown';
  return (p.ready[spell] ?? 0) > w.time + later ? 'cooling' : p.mana + kit.regen * later < cost ? 'mana' : null;
}

function discover(p: Player, mix: MixId) {
  if (!p.stats.found.includes(mix)) p.stats.found.push(mix);
}

/** `others` are what the game does with the wizards it plays itself. */
export function step(w: World, realSeconds: number, input: Input, random: () => number, others?: Map<number, Input>): GameEvent[] {
  if (w.paused || w.phase === 'won' || w.phase === 'lost') return [];
  const dt = Math.min(realSeconds, LONGEST_FRAME) * (input.drawing ? DRAW_TIME_SCALE : 1);
  w.time += dt;
  for (const p of w.players) {
    const theirs = p === w.player ? input : others?.get(p.id);
    if (!theirs || !standing(p)) continue;
    if (movePlayer(p, dt, theirs, false, swiftness(w, p), nimble(w, p))) {
      w.events.push({ type: 'dodge', who: p.id });
      dodged(w, p);
    }
    aside(w.land, p, BODY);
    stepStaff(w, p, dt, theirs);
  }
  const events = stepArena(w, dt, random);
  facing(w);
  if (events.some(e => e.type === 'settled') && w.duel!.winner !== w.player.side) w.phase = 'lost'; // seen from this computer
  return events;
}

/** Moves the fight on for a whole team. Where each wizard stands comes from their own computer. */
export function stepTeam(w: World, seconds: number, acts: Map<number, Act>, random: () => number): GameEvent[] {
  if (w.phase === 'won' || w.phase === 'lost') return [];
  const dt = Math.min(seconds, LONGEST_FRAME);
  w.time += dt;
  for (const p of w.players) stepStaff(w, p, dt, standing(p) ? acts.get(p.id) : undefined);
  stepBlows(w, dt);
  stepHelp(w, dt);
  const events = stepArena(w, dt, random);
  for (const p of w.players) p.dodge.left = Math.max(0, p.dodge.left - dt);
  return events;
}

function stepArena(w: World, dt: number, random: () => number): GameEvent[] {
  stepEffects(w, dt);
  stepStrikes(w, dt);
  stepGolem(w, dt, random);
  stepLand(w, dt);
  const { events } = w;
  w.events = [];
  return events;
}

/** A friend standing close brings a fallen wizard back. */
function stepHelp(w: World, dt: number) {
  for (const p of w.players) {
    if (!p.down) continue;
    const friend = alliesOf(w, p.id).find(q => standing(q) && distance(p, q) <= HELP_RANGE);
    p.help = Math.max(0, p.help + (friend ? dt : -dt) / HELP_SECONDS);
    if (!friend || p.help < 1) continue;
    getUp(w, p, friend.id);
  }
}

/** Puts a fallen wizard back on their feet. */
export function getUp(w: World, p: Player, by: number): void {
  Object.assign(p, { down: false, help: 0, hp: HELPED_HEALTH, castPause: 0 });
  w.events.push({ type: 'revived', who: p.id, by });
}

/** Walks and dodges. Returns true when a dodge begins. With `slowDrawing`, drawing slows the feet, for when it can't slow time. `swift` is more than 1 for fast feet, and `light` feet dodge twice as often. */
export function movePlayer(p: Player, dt: number, input: Input, slowDrawing = false, swift = 1, light = swift > 1): boolean {
  let dodged = false;
  p.aim = input.aim;
  p.dodgeWait = Math.max(0, p.dodgeWait - dt * (light ? 2 : 1));
  const size = Math.hypot(input.moveX, input.moveZ), scale = size > 1 ? 1 / size : 1;
  const sin = Math.sin(input.aim), cos = Math.cos(input.aim);
  const x = (input.moveX * cos + input.moveZ * sin) * scale, z = (input.moveX * sin - input.moveZ * cos) * scale;

  if (input.dodge && p.dodgeWait <= 0) {
    const way = size ? { x: x / Math.hypot(x, z), z: z / Math.hypot(x, z) } : { x: -sin, z: cos }; // standing still: step back
    p.dodge = { ...way, left: DODGE_SECONDS };
    p.dodgeWait = DODGE_WAIT;
    dodged = true;
  }
  const dodging = Math.min(p.dodge.left, dt), walking = dt - dodging;
  const speed = WALK_SPEED * swift * (input.chanting || (slowDrawing && input.drawing) ? CHANT_SPEED : 1);
  p.dodge.left -= dodging;
  const pushed = Math.min(p.shove.left, dt);
  p.shove.left -= pushed;
  p.x += p.shove.x * pushed;
  p.z += p.shove.z * pushed;
  p.x += p.dodge.x * dodging * (DODGE_DISTANCE / DODGE_SECONDS) + x * speed * walking;
  p.z += p.dodge.z * dodging * (DODGE_DISTANCE / DODGE_SECONDS) + z * speed * walking;
  keepInside(p, 0.6);
  return dodged;
}

/** Moves something back inside the edge of the arena. Returns true if it was outside. */
export function keepInside(p: { x: number; z: number }, radius: number): boolean {
  const from = Math.hypot(p.x, p.z), most = ARENA_RADIUS - radius;
  if (from <= most) return false;
  p.x *= most / from;
  p.z *= most / from;
  return true;
}

function stepStaff(w: World, p: Player, dt: number, act?: Act) {
  against(w, w.duel && aimedAt(w, p, act?.aim), () => useStaff(w, p, dt, act));
}
function useStaff(w: World, p: Player, dt: number, act?: Act) {
  const kit = loadout(p.kit);
  if (kit) {
    p.mana = Math.min(kit.mana, p.mana + kit.regen * dt);
    if (kit.mend && standing(p)) p.hp = Math.min(p.maxHp, p.hp + kit.mend * dt);
    if (kit.character.id === 'sable') remember(w, p);
  }
  p.castPause = Math.max(0, p.castPause - dt * (blessed(w, p, 'quick') || blessed(w, p, 'lit') ? QUICK : 1));
  stepWeapon(w, p, act?.aim ?? p.aim, !!act?.release && !p.staff.length, !!act?.strike);
  const waiting = p.frozen > 0 ? [] : p.staff.filter(s => s.readyIn <= 0); // a frozen wizard cannot release
  const going = act?.releaseAll ? waiting : act?.release ? waiting.slice(0, 1) : [];
  const [a, b] = going, kind = b && isSpell(a.kind) && isSpell(b.kind) ? mixOf(a.kind, b.kind) : null;
  /** An Overcharge goes into the next spell that isn't one itself. */
  const charge = (spells: ReadySpell[]) => {
    const extra = wearing(w, p, 'overcharge');
    if (!extra || spells.every(s => s.kind === 'overcharge')) return;
    end(w, extra);
    for (const s of spells) s.power *= OVERCHARGED;
  };
  if (going.length) {
    p.castPause += going.length * rechargeFor(p.streak) * (kit?.recharge ?? 1); // each spell costs its own recharge, however they are released
    if (kit) {
      for (const s of going) s.power *= 1 + bonusFor(w, p, s);
      p.until.momentum = p.until.kindled = 0; // used up
    }
  }
  if (kind) { // two different elements let go together become one mixed spell
    charge(going);
    p.staff = p.staff.filter(s => s !== a && s !== b);
    w.events.push({ type: 'release', kind, who: p.id }, { type: 'merge', kind, who: p.id });
    const clash = kit && isSpell(a.kind) && isSpell(b.kind) ? kit.mergeBonus(spellOf(a.kind).element, spellOf(b.kind).element) : 1;
    merge(w, kind, a, b, act!.aim, p, clash);
    discover(p, kind);
    chainOn(w, p, kind);
    follow(w, p, kind, act!.aim);
  } else for (const spell of going) {
    charge([spell]);
    w.events.push({ type: 'release', kind: spell.kind, who: p.id });
    release(w, act!.aim, spell, p);
    chainOn(w, p, spell.kind);
    follow(w, p, spell.kind, act!.aim);
  }
  for (const spell of p.staff) {
    if (spell.readyIn > 0) spell.readyIn = Math.max(0, spell.readyIn - dt);
    else if ((spell.left -= dt) <= 0) w.events.push({ type: 'expired', kind: spell.kind, who: p.id });
  }
  p.staff = p.staff.filter(s => s.left > 0);
}
