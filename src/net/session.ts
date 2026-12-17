import type { Message } from '../game/messages';
import { makeCode } from './code';
import type { Link, OpenLink } from './link';

export type SessionState =
  | { s: 'idle' } | { s: 'hosting'; code: string } | { s: 'joining'; code: string }
  | { s: 'connected'; ms: number; slow: boolean } | { s: 'lost'; left: number }
  | { s: 'failed'; why: 'no-connection' | 'full' | 'service' | 'version'; mine?: string; theirs?: string }
  | { s: 'gone' };

/** How long a friend may take to connect, how long silence means lost, and how long lost may last. */
export const JOIN_LIMIT = 20_000, SILENCE = 2_000, LOST_SECONDS = 15;
const PING_EVERY = 1_000, HELLO_EVERY = 1_000, SLOW_MS = 250, SAMPLES = 5;

/**
 * Everything about the connection to the friend: the code, checking both run the same version, measuring delay,
 * and noticing when the friend goes quiet. Time comes only from `frame`, and replies go out only from `frame`,
 * so a computer whose game has stopped, for example in a hidden tab, goes quiet too.
 */
export class Session {
  state: SessionState = { s: 'idle' };
  mode: 'coop' | 'duel' | null = null;
  host = false;
  onState: (s: SessionState) => void = () => {};
  /**
   * A game is running. Then pings are answered only from frames, so a hidden tab goes quiet and both freeze.
   * In the lobby and on the result screen they are answered at once, so a hidden tab keeps the connection.
   */
  playing = false;
  /** Game messages from the friend. */
  onMessage: (m: Message) => void = () => {};

  private link: Link | null = null;
  private now = 0;
  private joinedAt = 0;
  private lastHeard = 0;
  private lastPing = 0;
  private trips: number[] = [];
  private replies: Message[] = [];
  /** The friend's computer is in the room, and when this one last said hello to it. */
  private peerHere = false;
  /** Something arrived since the last frame. Time stands still between frames, so it counts as heard now. */
  private fresh = false;
  /** Counts connections opened, so one that finishes opening after being left is closed. */
  private opening = 0;
  private lastHello = -Infinity;

  constructor(private readonly open: () => Promise<OpenLink>, private readonly version: string) {}

  /** Opens a room and waits for a friend. Returns the code to share. */
  async hostGame(mode: 'coop' | 'duel', random = Math.random): Promise<string> {
    const code = makeCode(random);
    this.host = true;
    this.mode = mode;
    this.set({ s: 'hosting', code });
    await this.connect(code);
    return code;
  }

  async join(code: string): Promise<void> {
    this.host = false;
    this.mode = null;
    this.joinedAt = NaN; // set by the next frame: the time here may be long past
    this.set({ s: 'joining', code });
    await this.connect(code);
  }

  send(m: Message): void {
    if (this.state.s === 'connected' || this.state.s === 'lost') this.link?.send(m);
  }

  /** Called from the game's frame loop. */
  frame(now: number): void {
    this.now = now;
    if (this.fresh) this.lastHeard = now;
    this.fresh = false;
    if (Number.isNaN(this.joinedAt)) this.joinedAt = now;
    for (const m of this.replies.splice(0)) this.link?.send(m);
    const st = this.state;
    if (st.s === 'joining' && now - this.joinedAt >= JOIN_LIMIT) return this.fail({ s: 'failed', why: 'no-connection' });
    if (st.s === 'joining' && this.peerHere && now - this.lastHello >= HELLO_EVERY) this.hello(); // the first may be lost
    if (st.s !== 'connected' && st.s !== 'lost') return;
    if (now - this.lastPing >= PING_EVERY) {
      this.lastPing = now;
      this.link?.send({ t: 'ping', at: now });
    }
    const quiet = now - this.lastHeard;
    if (quiet < SILENCE) return;
    const left = Math.max(0, LOST_SECONDS - Math.floor((quiet - SILENCE) / 1000));
    if (left === 0) return this.end();
    if (st.s !== 'lost' || st.left !== left) this.set({ s: 'lost', left });
  }

  /** Says goodbye and closes the connection. */
  leave(): void {
    this.opening++;
    this.link?.send({ t: 'bye' });
    this.close();
    this.set({ s: 'idle' });
  }

  private async connect(code: string) {
    this.close();
    const ticket = ++this.opening, link = await (await this.open())(code);
    if (ticket !== this.opening) return link.close(); // left, or another connection began, while this one opened
    this.link = link;
    this.peerHere = false;
    link.onPeer = here => {
      this.peerHere = here;
      if (here && !this.host && this.state.s === 'joining') this.hello();
    };
    link.onProblem = p => this.fail({ s: 'failed', why: p });
    link.onMessage = m => this.hear(m);
  }

  private hello() {
    this.lastHello = this.now;
    this.link?.send({ t: 'hello', version: this.version });
  }

  private hear(m: Message) {
    this.lastHeard = this.now;
    this.fresh = true;
    if (this.state.s === 'lost') this.set(this.connected()); // any word from the friend means they are back
    switch (m.t) {
      case 'hello': return this.greet(m);
      case 'ping': return this.playing ? void this.replies.push({ t: 'pong', at: m.at }) : this.link?.send({ t: 'pong', at: m.at });
      case 'pong': return this.measure(this.now - m.at);
      case 'bye': return this.end();
    }
    if (this.state.s === 'connected') this.onMessage(m);
  }

  private greet(m: Extract<Message, { t: 'hello' }>) {
    if (this.host && (this.state.s === 'hosting' || this.state.s === 'connected')) this.link?.send({ t: 'hello', version: this.version, mode: this.mode! });
    if (m.version !== this.version) return this.fail({ s: 'failed', why: 'version', mine: this.version, theirs: m.version });
    if (!this.host) this.mode = m.mode ?? null;
    if (this.state.s === 'hosting' || this.state.s === 'joining') {
      this.lastPing = this.now;
      this.set(this.connected());
    }
  }

  private measure(trip: number) {
    this.trips = [...this.trips, trip].slice(-SAMPLES);
    if (this.state.s === 'connected') this.set(this.connected());
  }

  private connected(): SessionState {
    const ms = this.trips.length ? Math.round(this.trips.reduce((a, b) => a + b, 0) / this.trips.length) : 0;
    return { s: 'connected', ms, slow: ms > SLOW_MS };
  }

  private end() {
    if (this.state.s === 'gone') return;
    this.link?.send({ t: 'bye' });
    this.close();
    this.set({ s: 'gone' });
  }

  private fail(state: SessionState) {
    this.close();
    this.set(state);
  }

  private close() {
    this.link?.close();
    this.link = null;
  }

  private set(state: SessionState) {
    const same = JSON.stringify(state) === JSON.stringify(this.state);
    this.state = state;
    if (!same) this.onState(state);
  }
}
