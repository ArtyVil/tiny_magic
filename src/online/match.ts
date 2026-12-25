import { BODY, createTeamWorld, movePlayer, type GameEvent, type Input, type Player, type Stats, type World } from '../game/world';
import { facing, shoved } from '../game/duel';
import { keepApart } from '../game/golem';
import { aside, layLand, placeOf } from '../game/places';
import { nimble, swiftness } from '../game/combat';
import { DASH_SECONDS } from '../game/signatures';
import type { Build } from '../game/loadout';
import { WORN } from '../game/effects';
import type { CastScore } from '../casting/chant';
import type { CastResult } from '../game/world';
import type { BossId } from '../game/elements';
import type { Refusal, State, ToClient, ToServer } from './messages';

/** The part of a WebSocket this uses. */
export interface Socket {
  onopen: ((e: any) => void) | null;
  onmessage: ((e: any) => void) | null;
  onclose: ((e: any) => void) | null;
  send(text: string): void;
  close(): void;
}
export type Trouble = Refusal | 'offline';
export interface Result { phase: 'won' | 'lost'; time: number; stats: Stats; boss?: BossId; /** After a duel, the names of those who won. */ winners?: string[] }

const ANSWER_MS = 10_000, RETRY_MS = 1000, GIVE_UP_MS = 30_000, PING_MS = 2000, SEND_EVERY = 0.05;
/** How far behind the server the others are shown, in seconds, so there is always a next place to glide to. */
const BEHIND = 0.1, TOO_FAR_OFF = 0.5;
/** Events older than this are dropped, for example after the tab was hidden. */
const STALE = 1;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** A game with others, seen from this computer. The server decides everything except where this wizard walks. */
export class Match {
  /** What to draw. It is replaced piece by piece every frame. */
  readonly world: World = createTeamWorld('practice', []);
  code = '';
  ready: number[] = [];
  /** Who the team will fight next. */
  boss: BossId = 'golem';
  /** How they will fight each other instead, or null. */
  duel: number | null = null;
  /** The server found the opponent. */
  quick = false;
  starting: number | null = null;
  /** The connection has dropped, and it is trying to get back. */
  lost = false;
  onCast: (result: CastResult) => void = () => {};
  onOver: (result: Result) => void = () => {};
  /** Somebody else waits for an opponent too, and looking again will find them. */
  onAgain: () => void = () => {};
  /** Everyone has been put at the start of another arena, and this wizard looks this way. */
  onStart: (aim: number) => void = () => {};
  /** The game is over for this computer. */
  onEnd: (why: Trouble) => void = () => {};

  private socket: Socket | null = null;
  /** Takes this wizard's place back after losing the connection. */
  key: string | undefined;
  private states: State[] = [];
  private shownAt = 0;
  private round = 0;
  private own: Player | null = null;
  private sinceSent = 0;
  private lastSent = '';
  private finished = false;
  private lostSince = 0;
  private pings: ReturnType<typeof setInterval> | undefined;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private answer: (trouble: Trouble | null) => void = () => {};

  constructor(private readonly server: string, readonly who: { name: string; code?: string; key?: string; /** Finds an opponent, instead of starting a game for friends. */ find?: boolean; build?: Build; pass?: string }, private readonly connect: (url: string) => Socket = url => new WebSocket(url)) {
    this.key = who.key;
  }

  /** Joins, or starts a new game without a code. Gives back what went wrong, or null. */
  enter(): Promise<Trouble | null> {
    return new Promise(done => {
      const timer = setTimeout(() => this.end('offline'), ANSWER_MS);
      this.answer = trouble => { clearTimeout(timer); this.answer = () => {}; done(trouble); };
      this.open();
    });
  }

  setReady(on: boolean): void { this.send({ t: 'ready', on }); }
  /** `pass` shows that a special character is this player's. */
  setBuild(build: Build, pass?: string): void { Object.assign(this.who, { build, pass }); this.send({ t: 'build', build, pass }); }
  setBoss(boss: BossId): void { this.send({ t: 'boss', boss }); }
  setDuel(format: number): void { this.send({ t: 'duel', format }); }
  cast(score: Extract<CastScore, { kind: 'judged' }>): void { this.send({ t: 'cast', score }); }

  leave(): void {
    this.send({ t: 'leave' });
    this.finish();
  }

  /** Moves on by one frame, and gives back what has happened. */
  frame(dt: number, input: Input): GameEvent[] {
    const latest = this.states.at(-1);
    if (!latest) return [];
    this.shownAt += dt;
    const behind = latest.at - BEHIND - this.shownAt;
    this.shownAt = Math.abs(behind) > TOO_FAR_OFF ? latest.at - BEHIND : this.shownAt + behind * Math.min(1, dt * 3);

    const events: GameEvent[] = [];
    for (const s of this.states) {
      if (s.at > this.shownAt && latest.at - s.at < STALE && s.round === latest.round) continue;
      if (latest.at - s.at < STALE) events.push(...s.events);
      s.events = [];
    }
    while (this.states.length > 2 && this.states[1].at <= this.shownAt) this.states.shift();
    this.show(latest);
    if (this.walk(latest, dt, input)) events.push({ type: 'dodge', who: this.world.me });
    return events;
  }

  private open() {
    const { code, find } = this.who, at = this.code || code;
    let socket: Socket;
    try { socket = this.connect(`${this.server}/play${at ? `?code=${at}` : find ? '?find' : ''}`); } catch { return this.end('offline'); }
    this.socket = socket;
    socket.onopen = () => this.send({ t: 'hello', name: this.who.name, key: this.key, build: this.who.build, pass: this.who.pass });
    socket.onmessage = e => { if (socket === this.socket && typeof e.data === 'string') this.hear(JSON.parse(e.data)); };
    socket.onclose = () => { if (socket === this.socket) this.dropped(); };
  }

  private send(m: ToServer) {
    try { this.socket?.send(JSON.stringify(m)); } catch { /* not open yet, or closing */ }
  }

  private hear(m: ToClient) {
    switch (m.t) {
      case 'you':
        Object.assign(this, { key: m.key, code: m.code, lost: false, lastSent: '' });
        this.world.me = m.id;
        clearInterval(this.pings);
        this.pings = setInterval(() => this.send({ t: 'ping' }), PING_MS);
        break;
      case 'no': this.end(m.why); break;
      case 'put': if (this.own) Object.assign(this.own, { x: m.x, z: m.z }); break;
      case 'cast': this.onCast(m.result); break;
      case 'again': this.onAgain(); break;
      case 'over': this.onOver(m); break;
      case 'state': {
        const first = !this.states.length;
        for (const e of m.events) if (e.type === 'dash' && e.who === this.world.me && this.own) // not a moment later than it has to be
          this.own.dodge = { x: Math.sin(e.aim as number), z: -Math.cos(e.aim as number), left: DASH_SECONDS };
        else if (e.type === 'shoved' && e.who === this.world.me && this.own) shoved(this.own, e.angle as number, e.far as number);
        if (first) this.shownAt = m.at - BEHIND;
        this.states.push(m);
        if (this.states.length > 40) this.states.shift(); // a hidden tab draws nothing, so nothing else clears these
        this.ready = m.ready;
        this.boss = m.boss ?? 'golem';
        this.duel = m.duel ?? null;
        this.quick = m.quick === true;
        this.starting = m.starting;
        if (!first) break;
        this.show(m);
        this.walk(m, 0, null);
        this.answer(null);
        break;
      }
    }
  }

  private dropped() {
    if (this.finished) return;
    clearInterval(this.pings);
    if (!this.states.length) return this.end('offline');
    if (!this.lost) { this.lost = true; this.lostSince = Date.now(); }
    if (Date.now() - this.lostSince >= GIVE_UP_MS) return this.end('offline');
    this.retry = setTimeout(() => this.open(), RETRY_MS);
  }

  private end(why: Trouble) {
    if (this.finished) return;
    const joining = !this.states.length;
    this.finish();
    if (joining) this.answer(why); else this.onEnd(why);
  }

  private finish() {
    this.finished = true;
    clearInterval(this.pings);
    clearTimeout(this.retry);
    const { socket } = this;
    this.socket = null;
    socket?.close();
  }

  /** Fills the world with everything between the two messages either side of now. A round that is over isn’t shown any longer, since your own wizard is already in the next. */
  private show(latest: State) {
    const later = this.states.find(s => s.at > this.shownAt && s.round === latest.round) ?? latest;
    const earlier = this.states[this.states.indexOf(later) - 1], joined = earlier?.round === later.round ? earlier : undefined;
    const t = joined ? Math.max(0, Math.min(1, (this.shownAt - joined.at) / (later.at - joined.at))) : 1;
    const glide = <T extends { id: number; x: number; z: number }>(now: T[], before: T[] = []): T[] => now.map(b => {
      const a = before.find(o => o.id === b.id);
      return a ? { ...b, x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) } : { ...b };
    });
    const ago = joined ? (later.at - joined.at) * (1 - t) : 0;
    const { w } = later, was = joined?.w, g = w.golem, old = was?.golem, duel = w.duel ?? null;
    Object.assign(this.world, {
      phase: duel && w.phase === 'won' && duel.winner !== w.players.find(p => p.id === this.world.me)?.side ? 'lost' : w.phase, time: w.time, duel,
      land: w.land ?? layLand(placeOf(w.phase === 'practice' ? 'practice' : 'fight', g!.boss), w.players.length),
      players: glide(w.players, was?.players).map((p, i) => { const a = was?.players[i]; return a?.id === p.id ? { ...p, aim: turn(a.aim, p.aim, t) } : p; }),
      effects: glide(w.effects, was?.effects).map(e => ({ ...e, age: Math.max(0, e.age - ago) })),
      strikes: glide(w.strikes, was?.strikes).map(s => ({ ...s, age: s.age - ago })),
      rocks: glide(w.rocks, was?.rocks),
      golem: !g ? null : old ? { ...g, x: mix(old.x, g.x, t), z: mix(old.z, g.z, t), angle: turn(old.angle, g.angle, t), timer: old.state === g.state ? mix(old.timer, g.timer, t) : g.timer } : { ...g },
    });
  }

  /** Walks this wizard at once, and takes the rest of them from the newest message. */
  private walk(latest: State, dt: number, input: Input | null): boolean {
    const { world } = this, truth = latest.w.players.find(p => p.id === world.me);
    if (!truth) return false;
    const { own } = this;
    if (!own || latest.round !== this.round || truth.down) {
      this.own = { ...truth, dodge: { ...truth.dodge, left: 0 }, dodgeWait: 0, aim: truth.down ? own?.aim ?? 0 : truth.aim };
      if (latest.round !== this.round) this.onStart(truth.aim);
      this.round = latest.round;
    } else {
      const { x, z, aim, dodge, dodgeWait, shove } = own;
      this.own = { ...truth, x, z, aim, dodge, dodgeWait, shove };
    }
    const me = this.own!;
    let dodge = false;
    if (input && !me.down && !this.lost) {
      dodge = movePlayer(me, dt, input, true, swiftness(world, me), nimble(world, me));
      aside(world.land, me, BODY);
      if (world.golem && !world.duel) keepApart(me, { ...world.golem }); // a copy, because the golem isn't ours to move
      this.tell(me, dt, input, dodge);
    } else if (input) me.aim = input.aim;
    world.players = world.players.some(p => p.id === me.id) ? world.players.map(p => (p.id === me.id ? me : p)) : [...world.players, me];
    for (const p of world.players) if (p.body) p.body = { ...p.body, x: p.x, z: p.z, angle: p.aim };
    facing(world);
    for (const e of world.effects) if (WORN.has(e.kind) && e.by === me.id) Object.assign(e, { x: me.x, z: me.z, angle: me.aim });
    return dodge;
  }

  private tell(me: Player, dt: number, { release, releaseAll, strike }: Input, dodge: boolean) {
    this.sinceSent += dt;
    const acts = dodge || release || releaseAll;
    if (!acts && this.sinceSent < SEND_EVERY) return;
    const round = (v: number) => Math.round(v * 1000) / 1000, at = { x: round(me.x), z: round(me.z), aim: round(me.aim) }, now = JSON.stringify(at);
    if (!acts && !strike && now === this.lastSent) return;
    this.sinceSent = 0;
    this.lastSent = now;
    this.send({ t: 'move', ...at, ...(dodge && { dodge }), ...(release && { release }), ...(releaseAll && { releaseAll }), ...(strike && { strike }) });
  }
}
