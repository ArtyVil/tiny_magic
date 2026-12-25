export interface Followed { x: number; z: number; /** How high they stand. */ up: number; aim: number }

/** How far the camera may trail along the view and across it. Across is next to nothing, because that is where spells go. */
const ALONG = 0.35, ACROSS = 0.12, CATCHES = 11, RISES = 9;
/** Further than this in one frame, and it is another place. */
const JUMP = 3;
const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));

/** Something that is knocked and swings back to where it was. */
class Spring {
  at = 0;
  private speed = 0;
  constructor(private readonly pull: number, private readonly calm: number) {}
  kick(speed: number): void { this.speed += speed; }
  step(dt: number): void {
    // In small steps, so that a slow frame can't make it swing further.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.speed += (-this.pull * this.at - this.calm * this.speed) * h;
      this.at += this.speed * h;
    }
  }
  rest(): void { this.at = this.speed = 0; }
}

/**
 * Where the camera stands behind a wizard. It has some weight: it trails a little, widens on a dodge and tips on a hit.
 * Where it looks is not decided here, because that must follow the mouse at once.
 */
export class Follow {
  x = 0; z = 0; up = 0;
  private started = false;
  private readonly tip = new Spring(120, 9);
  private readonly open = new Spring(90, 12);
  private motion = 1;

  /** How far it is tipped to the side, and how many degrees wider it sees. */
  get roll(): number { return this.tip.at * this.motion; }
  get wide(): number { return this.open.at * this.motion; }

  dash(): void { this.open.kick(105); }
  /** A spell leaves the staff: it leans in, ever so little. */
  cast(): void { this.open.kick(-16); }
  /** `side` is 1 or -1. */
  jolt(hard: number, side: number): void { this.tip.kick(hard * side * 0.75); this.open.kick(-hard * 30); }

  /** `motion` runs from 0, for a camera that only stands behind them, to 1. */
  step({ x, z, up, aim }: Followed, dt: number, motion: number): void {
    this.motion = motion;
    this.tip.step(dt);
    this.open.step(dt);
    if (!this.started || !motion || Math.hypot(x - this.x, z - this.z) > JUMP) {
      if (!motion) { this.tip.rest(); this.open.rest(); }
      Object.assign(this, { x, z, up, started: true });
      return;
    }
    const k = 1 - Math.exp(-CATCHES * dt), dx = (this.x - x) * (1 - k), dz = (this.z - z) * (1 - k);
    const ax = Math.sin(aim), az = -Math.cos(aim), along = clamp(dx * ax + dz * az, ALONG * motion), across = clamp(dz * ax - dx * az, ACROSS * motion);
    this.x = x + ax * along - az * across;
    this.z = z + az * along + ax * across;
    this.up += (up - this.up) * (1 - Math.exp(-RISES * dt));
  }
}
