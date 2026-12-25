import { dodged } from '../game/boons';
import { nimble, standing, swiftness } from '../game/combat';
import type { BossId } from '../game/elements';
import { createGolem } from '../game/golem';
import { BODY, cast, createDuel, createTeamWorld, keepInside, newPlayer, removePlayer, setKit, stepTeam, type Act, type GameEvent, type World } from '../game/world';
import { aside } from '../game/places';
import { SPECIAL, type Tuning } from '../game/specials';
import { NEUTRAL, readBuild, tune } from '../game/loadout';
import { kitOrNeutral, readBoss, readFormat, readKit, readName, readScore, type Refusal, type State, type ToClient } from './messages';

/** Asks the accounts server who may play what with a pass. Gives the character and how it is tuned, or null for a pass that is no good. */
export type CheckPass = (pass: string) => Promise<{ character: string; tuning: Tuning } | null>;
/** One player's connection. */
export interface Line { send(text: string): void; close(): void }
interface Seat {
  id: number; slot: number; name: string; kit: number; key: string; line: Line | null;
  /** Seconds since they last said anything, or since the connection was lost. */
  quiet: number;
  ready: boolean; act: Act;
  /** How far they may still move. It fills up as time passes. */
  reach: number; dodgeWait: number;
}

const SEATS = 4, COUNTDOWN = 3, HOLD_PLACE = 30, SILENT = 12, SHOW_END = 4;
/** Two who were found for each other: how long one may keep the other waiting. */
const PAIR = 2, PATIENCE = 45;
const FASTEST = 6, MOST_REACH = 8, DODGE_REACH = 4.5, DASH_REACH = 7, DODGE_SECONDS = 0.25, DODGE_WAIT = 1;
const LONGEST_MESSAGE = 2000;
/** Short steps, so nothing fast can pass through anything. */
const STEP = 0.025;

/** One game: who is here, the practice arena and the fight. Knows nothing about the network. */
export class Room {
  world: World;
  private seats: Seat[] = [];
  private strangers = new Map<Line, number>();
  private clock = 0;
  private round = 1;
  private nextId = 1;
  private starting: number | null = null;
  /** Who the team fights next. */
  private boss: BossId = 'golem';
  /** How they fight each other instead, or null. */
  private duel: number | null = null;
  /** Seconds since the fight ended. */
  private ended = 0;
  private events: GameEvent[] = [];
  /** Seconds that one of two has been ready and the other hasn't. */
  private kept = 0;

  /** A `quick` one is a duel for two who were found for each other. */
  constructor(readonly code: string, private readonly random: () => number = Math.random, private readonly check: CheckPass = async () => null, readonly quick = false) {
    this.world = createTeamWorld('practice', []);
    if (quick) this.duel = 0;
  }

  get empty(): boolean { return !this.seats.length && !this.strangers.size; }

  /** Whether someone is alone here and waits for an opponent. */
  get wants(): boolean { return this.quick && this.world.phase === 'practice' && this.seats.length === 1 && !!this.seats[0].line && !this.strangers.size; }

  /** Tells whoever waits here that somebody waits elsewhere too. */
  again(): void { if (this.wants) this.tell(this.seats[0].line!, { t: 'again' }); }

  open(line: Line): void { this.strangers.set(line, 0); }

  closed(line: Line): void {
    this.strangers.delete(line);
    const seat = this.seats.find(s => s.line === line);
    if (seat) this.lose(seat);
  }

  receive(line: Line, text: string): void {
    if (text.length > LONGEST_MESSAGE) return;
    let m: Record<string, unknown>;
    try { m = JSON.parse(text); } catch { return; }
    if (typeof m !== 'object' || m === null) return;
    const seat = this.seats.find(s => s.line === line);
    if (!seat) {
      if (m.t !== 'hello' || !this.strangers.has(line)) return;
      const key = typeof m.key === 'string' ? m.key : null, name = readName(m.name);
      if (this.seats.some(s => s.key === key)) this.welcome(line, name, key, NEUTRAL); // their place keeps the character they had
      else this.unlock(m, ok => { if (this.strangers.has(line)) { if (ok) this.welcome(line, name, key, kitOrNeutral(m.build)); else this.refuse(line, 'locked'); } });
      return;
    }
    seat.quiet = 0;
    switch (m.t) {
      case 'move': this.move(seat, m); break;
      case 'ready': seat.ready = m.on === true; break;
      case 'boss': this.pickBoss(readBoss(m.boss)); break;
      case 'duel': this.pickDuel(readFormat(m.format)); break;
      case 'build': this.unlock(m, ok => { if (ok && this.seats.includes(seat)) this.rebuild(seat, readKit(m.build)); }); break;
      case 'leave': this.remove(seat); break;
      case 'cast': {
        const score = readScore(m.score), p = this.player(seat);
        if (score && p) this.tell(line, { t: 'cast', result: cast(this.world, score, this.random, p) });
        break;
      }
    }
  }

  tick(seconds: number): void {
    this.clock += seconds;
    for (const [line, waited] of this.strangers) {
      if (waited + seconds < SILENT) this.strangers.set(line, waited + seconds);
      else { this.strangers.delete(line); line.close(); }
    }
    for (const seat of [...this.seats]) {
      seat.quiet += seconds;
      const p = this.player(seat), swift = p ? Math.max(1, swiftness(this.world, p)) : 1; // wading is left to their own computer
      seat.reach = Math.min(MOST_REACH, seat.reach + FASTEST * swift * seconds);
      seat.dodgeWait -= seconds * (p && nimble(this.world, p) ? 2 : 1);
      if (seat.line && seat.quiet >= SILENT) { const { line } = seat; this.lose(seat); line.close(); }
      else if (!seat.line && seat.quiet >= HOLD_PLACE) this.remove(seat);
    }
    const here = this.seats.filter(s => s.line);
    if (!here.length) return; // the fight waits for someone to come back
    if (this.quick) this.hurry(seconds);
    if (this.world.phase === 'practice') this.countDown(here, seconds);
    this.play(seconds);
    if (this.world.phase === 'won' || this.world.phase === 'lost') this.finish(seconds);
    const state = this.state();
    for (const { line } of here) line!.send(state);
    this.events = [];
  }

  /** Changes who the practice target stands in for. Everyone has to agree to the new choice again. */
  private pickBoss(boss: BossId | null) {
    if (this.quick || !boss || (boss === this.boss && this.duel === null) || this.world.phase !== 'practice') return;
    this.duel = null;
    this.agree();
    if (boss === this.boss) return;
    this.boss = boss;
    this.world.golem = createGolem(true, this.seats.length, boss);
    this.world.effects = [];
    this.world.strikes = [];
    this.world.rocks = [];
  }

  /** They will fight each other next. */
  private pickDuel(format: number | null) {
    if (this.quick || format === null || format === this.duel || this.world.phase !== 'practice') return;
    this.duel = format;
    this.agree();
  }

  /** What comes next has changed, so everyone has to say again that they are ready. */
  private agree() {
    this.starting = null;
    for (const seat of this.seats) seat.ready = false;
  }

  /** Changes someone's character or elements. They have to say they are ready again. */
  private rebuild(seat: Seat, kit: number | null) {
    const p = this.player(seat);
    if (kit === null || kit === seat.kit || !p || this.world.phase !== 'practice') return;
    Object.assign(seat, { kit, ready: false });
    setKit(p, kit);
    this.world.effects = this.world.effects.filter(e => e.by !== seat.id);
    this.world.strikes = this.world.strikes.filter(s => s.by !== seat.id);
  }

  private player(seat: Seat) { return this.world.players.find(p => p.id === seat.id); }
  private tell(line: Line, m: ToClient) { line.send(JSON.stringify(m)); }

  /** Goes on at once with a character for everyone, and with a special one after its pass has been checked. */
  private unlock({ build, pass }: Record<string, unknown>, then: (ok: boolean) => void) {
    const character = readBuild(build)?.character;
    if (!character || !SPECIAL.has(character)) return then(true);
    if (typeof pass !== 'string') return then(false);
    void this.check(pass).catch(() => null).then(may => {
      const ok = may?.character === character;
      if (ok) tune(character, may!.tuning);
      then(ok);
    });
  }

  private refuse(line: Line, why: Refusal) {
    this.strangers.delete(line);
    this.tell(line, { t: 'no', why });
    line.close();
  }

  private welcome(line: Line, name: string, key: string | null, kit: number) {
    let seat = key === null ? undefined : this.seats.find(s => s.key === key);
    if (seat) {
      const old = seat.line;
      seat.line = line;
      if (old) { this.tell(old, { t: 'no', why: 'moved' }); old.close(); }
    } else {
      if (this.world.phase !== 'practice') return this.refuse(line, key === null ? 'started' : 'gone');
      if (this.seats.length >= (this.quick ? PAIR : SEATS)) return this.refuse(line, 'full');
      const slot = [0, 1, 2, 3].find(n => this.seats.every(s => s.slot !== n))!;
      seat = { id: this.nextId++, slot, name, kit, key: crypto.randomUUID(), line, quiet: 0, ready: false, act: { aim: 0, release: false, releaseAll: false }, reach: 0, dodgeWait: 0 };
      this.seats.push(seat);
      this.world.players.push(newPlayer(seat));
    }
    this.strangers.delete(line);
    seat.quiet = 0;
    const p = this.player(seat);
    if (p) p.away = false;
    this.tell(line, { t: 'you', id: seat.id, key: seat.key, code: this.code });
  }

  /** Keeps someone's place while they are gone. */
  private lose(seat: Seat) {
    Object.assign(seat, { line: null, quiet: 0, ready: false });
    const p = this.player(seat);
    if (p) p.away = true;
  }

  private remove(seat: Seat) {
    this.seats = this.seats.filter(s => s !== seat);
    removePlayer(this.world, seat.id);
    seat.line?.close();
  }

  private move(seat: Seat, m: Record<string, unknown>) {
    const p = this.player(seat), to = { x: m.x as number, z: m.z as number };
    if (!p || !standing(p) || ![m.x, m.z, m.aim].every(Number.isFinite)) return;
    if (m.dodge === true && seat.dodgeWait <= 0) {
      seat.dodgeWait = DODGE_WAIT;
      seat.reach += DODGE_REACH;
      p.dodge.left = DODGE_SECONDS;
      dodged(this.world, p);
    }
    keepInside(to, 0.6);
    aside(this.world.land, to, BODY);
    const far = Math.hypot(to.x - p.x, to.z - p.z), share = far > seat.reach ? seat.reach / far : 1;
    Object.assign(p, { x: p.x + (to.x - p.x) * share, z: p.z + (to.z - p.z) * share, aim: m.aim });
    seat.reach -= far * share;
    if (share < 1) this.tell(seat.line!, { t: 'put', x: p.x, z: p.z });
    seat.act.aim = p.aim;
    seat.act.release ||= m.release === true;
    seat.act.releaseAll ||= m.releaseAll === true;
    seat.act.strike ||= m.strike === true;
  }

  /** Nobody waits for a stranger forever. Whoever isn't ready in time makes room for another. */
  private hurry(seconds: number) {
    const slow = this.seats.filter(s => !s.ready);
    this.kept = this.world.phase === 'practice' && this.seats.length === PAIR && slow.length === 1 ? this.kept + seconds : 0;
    if (this.kept < PATIENCE) return;
    this.kept = 0;
    if (slow[0].line) this.tell(slow[0].line, { t: 'no', why: 'slow' });
    this.remove(slow[0]);
  }

  private countDown(here: Seat[], seconds: number) {
    if (here.length < 2 || !here.every(s => s.ready)) { this.starting = null; return; }
    this.starting = (this.starting ?? COUNTDOWN) - seconds;
    if (this.starting <= 0) this.enter('fight');
  }

  private enter(phase: 'practice' | 'fight') {
    this.world = phase === 'fight' && this.duel !== null ? createDuel(this.seats, this.duel) : createTeamWorld(phase, this.seats, this.boss);
    this.round++;
    this.ended = 0;
    this.starting = null;
    for (const seat of this.seats) {
      if (phase === 'fight') seat.ready = false;
      seat.act.release = seat.act.releaseAll = seat.act.strike = false;
      this.player(seat)!.away = !seat.line;
    }
  }

  private play(seconds: number) {
    const acts = new Map(this.seats.map(s => [s.id, s.act]));
    for (let left = seconds; left > 1e-6; left -= STEP) {
      const events = stepTeam(this.world, Math.min(left, STEP), acts, this.random);
      for (const e of events) if (e.type === 'dash' || e.type === 'rewind' || e.type === 'shoved') this.carried(e);
      this.events.push(...events);
      for (const { act } of this.seats) act.release = act.releaseAll = act.strike = false; // a click counts once
    }
  }

  /** A spell has moved someone. A Blade dash and a push are run on their own computer, and Rewind is decided here. */
  private carried({ type, who, x, z, far }: GameEvent) {
    const seat = this.seats.find(s => s.id === who);
    if (!seat) return;
    if (type === 'shoved') { seat.reach += far as number; return; }
    seat.reach = type === 'dash' ? seat.reach + DASH_REACH : 0; // moves sent before the news of a Rewind get nowhere
    if (type === 'rewind' && seat.line) this.tell(seat.line, { t: 'put', x: x as number, z: z as number });
  }

  /** Tells everyone how they did, shows the end for a moment, and opens the practice arena again. */
  private finish(seconds: number) {
    const { phase, time, duel, players } = this.world, winners = duel ? players.filter(p => p.side === duel.winner) : [];
    this.events.push(...this.world.events); // someone leaving can end a fight between steps
    this.world.events = [];
    if (!this.ended) for (const seat of this.seats)
      if (seat.line) this.tell(seat.line, {
        t: 'over', phase: duel ? (winners.some(p => p.id === seat.id) ? 'won' : 'lost') : (phase as 'won' | 'lost'), time, stats: this.player(seat)!.stats, boss: this.boss,
        ...(duel && { winners: winners.map(p => p.name) }),
      });
    this.ended += seconds;
    if (this.ended >= SHOW_END) this.enter('practice');
  }

  private state(): string {
    const { time, phase, players, golem, effects, strikes, rocks, land, duel } = this.world;
    const state: State = {
      t: 'state', at: this.clock, round: this.round, boss: this.boss, duel: this.duel, ...(this.quick && { quick: true }), ready: this.seats.filter(s => s.ready).map(s => s.id), starting: this.starting,
      w: { time, phase, players, golem: duel ? null : golem, effects, strikes, rocks, land, duel }, events: this.events, // in a duel each computer works out who it looks at
    };
    return JSON.stringify(state, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : k === 'trail' ? undefined : v));
  }
}
