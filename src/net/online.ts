import type { Message } from '../game/messages';
import { receive, stateOf } from '../game/remote';
import type { World } from '../game/world';
import type { Session } from './session';

/** How often this computer tells the other where its wizard is. */
const REPORT_SECONDS = 0.05;

/**
 * Joins the session to the world each frame: messages that arrived are applied before the world steps,
 * and the world's own messages, plus where the local wizard is, go out after.
 * "start" means "I have pressed Start". The game begins once both have.
 */
export class Online {
  /** The friend has pressed Start. */
  friendReady = false;
  /** The friend chose Play again on the result screen. */
  onAgain: () => void = () => {};
  private inbox: Message[] = [];
  private reportIn = 0;

  constructor(readonly session: Session) {
    session.onMessage = m => {
      if (m.t === 'start') this.friendReady = true;
      if (m.t === 'again') {
        this.friendReady = false;
        this.onAgain();
        return;
      }
      this.inbox.push(m);
    };
  }

  get mode() { return this.session.mode!; }
  get host() { return this.session.host; }

  /** This player pressed Start, with a fresh world. */
  begin(w: World): void {
    this.inbox = [];
    this.session.playing = true;
    this.session.send({ t: 'start' });
    if (this.friendReady) w.started = true;
  }

  /** This player chose Play again. */
  again(): void {
    this.friendReady = false;
    this.session.send({ t: 'again' });
  }

  beforeStep(w: World): void {
    for (const m of this.inbox.splice(0)) receive(w, m);
    w.frozen = this.session.state.s === 'lost';
  }

  afterStep(w: World, dt: number): void {
    if ((this.reportIn -= dt) <= 0) {
      this.reportIn = REPORT_SECONDS;
      this.session.send(stateOf(w));
    }
    for (const m of w.outbox.splice(0)) this.session.send(m);
  }
}
