type Spot = { x: number; z: number };
/** Where the lamps of the lantern run hang, all round the Rune Garden. */
export const LAMPS: readonly Spot[] = Array.from({ length: 6 }, (_, i) => { const a = 0.55 + (i / 6) * Math.PI * 2; return { x: Math.sin(a) * 13, z: Math.cos(a) * 13 }; });
const REACH = 1.4, GIVES_UP = 10;

/** A run past six lamps, to practise walking and dodging. It starts at whichever lamp is touched first, and they may be reached in any order. */
export class LanternRun {
  running = false;
  /** How many lamps have been reached, and the seconds the last whole run took. */
  reached = 0;
  took = 0;
  private readonly on = LAMPS.map(() => true);
  private began = 0;
  private lastLamp = 0;
  /** The lamp a run ended at, until it is left: the next run doesn't start there by itself. */
  private rests = -1;

  lit(i: number): boolean { return !this.running || this.on[i]; }
  seconds(time: number): number { return this.running ? time - this.began : 0; }

  /** Moves on, and says what has happened: `over` is a run that was given up. */
  step(p: Spot, time: number): 'started' | 'lamp' | 'done' | 'over' | null {
    const i = LAMPS.findIndex(l => Math.hypot(l.x - p.x, l.z - p.z) <= REACH);
    if (i !== this.rests) this.rests = -1;
    if (!this.running) {
      if (i < 0 || i === this.rests) return null;
      this.on.fill(false);
      Object.assign(this, { running: true, reached: 0, began: time });
      return this.light(i, time, 'started');
    }
    if (i >= 0 && !this.on[i]) {
      if (this.reached < LAMPS.length - 1) return this.light(i, time, 'lamp');
      this.took = time - this.began;
      this.stop();
      this.rests = i;
      return 'done';
    }
    if (time - this.lastLamp <= GIVES_UP) return null;
    this.stop();
    return 'over';
  }

  stop(): void { this.running = false; this.reached = 0; }

  private light(i: number, time: number, what: 'started' | 'lamp') {
    this.on[i] = true;
    this.reached++;
    this.lastLamp = time;
    return what;
  }
}
