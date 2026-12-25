/** Things that fall, roll, bump and come to rest. Only numbers: it knows nothing of the game or of how anything looks. */
type Three = [number, number, number];
/** What a thing is like to touch: the points that can meet the ground, how round it is about each, and how heavy it is. */
export interface Mould { points: Three[]; round: number; heavy: number; /** How far it reaches from its middle, for bumping into other things. */ reach: number }
export interface Body {
  readonly mould: Mould;
  at: Three; /** The way it is turned, as a quaternion. */ q: [number, number, number, number];
  v: Three; /** How fast it spins about each axis. */ w: Three;
  asleep: boolean; still: number;
  /** Out of the game for now, such as a jar that is broken. */
  gone: boolean;
}
export interface Column { x: number; z: number; r: number }
/** A push outwards from a spot. With an angle it goes only that way, as wide as `half` on each side. Angle 0 is towards -z. */
export interface Blast { x: number; z: number; r: number; power: number; /** How much of it goes up. */ lift: number; angle?: number; half?: number }
/** Something solid that moves, such as a wizard. */
export interface Push { x: number; z: number; r: number; vx: number; vz: number }
/** A wind that turns round a spot, draws in and lifts. */
export interface Swirl { x: number; z: number; r: number; spin: number; pull: number; lift: number }

const STEP = 1 / 60, MOST_STEPS = 3, GRAVITY = 20, FASTEST = 22, SPINNIEST = 26;
/** How much speed is left after hitting something, how rough the ground is, and the least hit worth telling about. */
const BOUNCE = 0.34, ROUGH = 0.62, HEARD = 1.4;
/** Slower than this for so long, and it goes to sleep. */
const SLOW = 0.16, SETTLED = 0.4;

export const box = (wide: number, high: number, deep: number, heavy = 1): Mould => {
  const s = [-1, 1], points = s.flatMap(x => s.flatMap(y => s.map((z): Three => [(x * wide) / 2, (y * high) / 2, (z * deep) / 2])));
  return { points, round: 0, heavy, reach: Math.cbrt(wide * high * deep) * 0.6 };
};
export const ball = (r: number, heavy = 1): Mould => ({ points: [[0, 0, 0]], round: r, heavy, reach: r });
/** Anything round along its length, such as a jar or a log: rings of points at some heights, each as wide as it is there. */
export const barrel = (rings: [wide: number, y: number][], heavy = 1, sides = 7): Mould => ({
  points: rings.flatMap(([r, y]) => Array.from({ length: sides }, (_, i): Three => [Math.sin((i / sides) * Math.PI * 2) * r, y, Math.cos((i / sides) * Math.PI * 2) * r])),
  round: 0, heavy, reach: rings.reduce((most, [r, y]) => Math.max(most, (r + Math.abs(y)) * 0.6, r), 0),
});

const turned = ([x, y, z, w]: Body['q'], [a, b, c]: Three): Three => {
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
};
/** The same angles in the same order as Three.js: about x, then y, then z. */
const quaternion = ([x, y, z]: Three): Body['q'] => {
  const [a, b, c, d, e, f] = [Math.cos(x / 2), Math.cos(y / 2), Math.cos(z / 2), Math.sin(x / 2), Math.sin(y / 2), Math.sin(z / 2)];
  return [d * b * c + a * e * f, a * e * c - d * b * f, a * b * f + d * e * c, a * b * c - d * e * f];
};
const limit = (v: Three, most: number) => { const long = Math.hypot(...v); if (long > most) for (let i = 0; i < 3; i++) v[i] *= most / long; };

export class Tumble {
  readonly bodies: Body[] = [];
  /** What nothing can go through. */
  solids: readonly Column[] = [];
  /** Told when something hits hard: how fast it was. */
  knock: (body: Body, hard: number) => void = () => {};
  private owed = 0;
  private readonly edge: number;
  private readonly gravity: number;
  /** How much the air holds things back. Water does more. */
  private readonly drag: number;

  constructor({ edge = 14.2, gravity = 1, drag = 0.12 }: { edge?: number; /** A share of what is normal. */ gravity?: number; drag?: number } = {}) {
    this.edge = edge;
    this.gravity = GRAVITY * gravity;
    this.drag = drag;
  }

  add(mould: Mould, { x, y, z, turn = [0, 0, 0] }: { x: number; y: number; z: number; turn?: Three }): Body {
    const body: Body = { mould, at: [x, y, z], q: quaternion(turn), v: [0, 0, 0], w: [0, 0, 0], asleep: false, still: 0, gone: false };
    this.bodies.push(body);
    return body;
  }

  /** Whether anything moves at all. */
  get awake(): boolean { return this.bodies.some(b => !b.asleep && !b.gone); }

  /** Moves everything on. A long frame is cut short, so that a slow computer doesn't get even slower. */
  step(dt: number): void {
    this.owed = Math.min(this.owed + dt, STEP * MOST_STEPS + 1e-9);
    for (; this.owed >= STEP - 1e-9; this.owed -= STEP) this.once();
  }

  private once() {
    for (const b of this.bodies) {
      if (b.asleep || b.gone) continue;
      const { at, v, w, q } = b, air = Math.exp(-this.drag * STEP), turn = Math.exp(-(0.5 + this.drag) * STEP);
      v[1] -= this.gravity * STEP;
      limit(v, FASTEST);
      limit(w, SPINNIEST);
      for (let i = 0; i < 3; i++) { v[i] *= air; w[i] *= turn; at[i] += v[i] * STEP; }
      const [x, y, z, s] = q, [a, c, d] = w, h = STEP / 2;
      q[0] += h * (a * s + c * z - d * y); q[1] += h * (c * s + d * x - a * z); q[2] += h * (d * s + a * y - c * x); q[3] += h * (-a * x - c * y - d * z);
      const long = Math.hypot(...q);
      for (let i = 0; i < 4; i++) q[i] /= long;
      this.floor(b);
      this.walls(b);
      b.still = Math.hypot(...v) + Math.hypot(...w) * b.mould.reach * 0.5 < SLOW * 2 ? b.still + STEP : 0;
      if (b.still > SETTLED) { b.asleep = true; b.v = [0, 0, 0]; b.w = [0, 0, 0]; }
    }
    this.bumps();
  }

  /** How hard it is to spin: about as for a ball of the same size. */
  private spinning(b: Body) { return 0.5 * b.mould.heavy * b.mould.reach ** 2; }

  /** Each point below the ground is pushed back by just what stops it, and held by the roughness of the ground. */
  private floor(b: Body) {
    const { points, round, heavy } = b.mould;
    if (b.at[1] > b.mould.reach * 2.2 + round) return;
    const low: Three[] = [];
    let deepest = 0;
    for (const p of points) {
      const arm = turned(b.q, p);
      arm[1] -= round;
      const under = -(b.at[1] + arm[1]);
      if (under > 0) { low.push(arm); deepest = Math.max(deepest, under); }
    }
    if (!low.length) return;
    const inertia = this.spinning(b), hard = -b.v[1], { v, w } = b;
    for (let turn = 0; turn < 4; turn++) for (const [x, y, z] of low) {
      const down = v[1] + w[2] * x - w[0] * z;
      if (down >= 0) continue;
      const push = (-(1 + (turn === 0 && down < -HEARD ? BOUNCE : 0)) * down) / (1 / heavy + (x * x + z * z) / inertia);
      v[1] += push / heavy; w[0] -= (z * push) / inertia; w[2] += (x * push) / inertia;
      const sx = v[0] + w[1] * z - w[2] * y, sz = v[2] + w[0] * y - w[1] * x, slide = Math.hypot(sx, sz);
      if (slide < 1e-6) continue;
      const nx = sx / slide, nz = sz / slide, cx = y * nz, cy = z * nx - x * nz, cz = -y * nx;
      const hold = -Math.min(ROUGH * push, slide / (1 / heavy + (cx * cx + cy * cy + cz * cz) / inertia));
      v[0] += (nx * hold) / heavy; v[2] += (nz * hold) / heavy;
      w[0] += (cx * hold) / inertia; w[1] += (cy * hold) / inertia; w[2] += (cz * hold) / inertia;
    }
    b.at[1] += deepest * 0.8;
    if (round) for (let i = 0; i < 3; i++) w[i] *= 1 - 0.7 * STEP; // the ground is soft enough to stop a ball in the end
    if (hard > HEARD) this.knock(b, hard);
  }

  private walls(b: Body) {
    const { at, v } = b, bounce = (nx: number, nz: number, deep: number) => {
      at[0] += nx * deep; at[2] += nz * deep;
      const into = v[0] * nx + v[2] * nz;
      if (into >= 0) return;
      v[0] -= nx * into * (1 + BOUNCE); v[2] -= nz * into * (1 + BOUNCE);
      if (-into > HEARD) this.knock(b, -into);
    };
    for (const s of this.solids) {
      const dx = at[0] - s.x, dz = at[2] - s.z, far = Math.hypot(dx, dz) || 1e-6, deep = s.r + b.mould.reach - far;
      if (deep > 0) bounce(dx / far, dz / far, deep);
    }
    const out = Math.hypot(at[0], at[2]), over = out + b.mould.reach - this.edge;
    if (over > 0 && out > 0) bounce(-at[0] / out, -at[2] / out, over);
  }

  private bumps() {
    const { bodies } = this;
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if ((a.asleep && b.asleep) || a.gone || b.gone) continue;
      const near = a.mould.reach + b.mould.reach, dx = b.at[0] - a.at[0], dz = b.at[2] - a.at[2];
      if (Math.abs(dx) > near || Math.abs(dz) > near) continue;
      const dy = b.at[1] - a.at[1], far = Math.hypot(dx, dy, dz) || 1e-6;
      if (far >= near) continue;
      const n: Three = [dx / far, dy / far, dz / far], ma = 1 / a.mould.heavy, mb = 1 / b.mould.heavy, share = (near - far) / (ma + mb);
      const into = (b.v[0] - a.v[0]) * n[0] + (b.v[1] - a.v[1]) * n[1] + (b.v[2] - a.v[2]) * n[2], hit = into < 0 ? (-(1 + BOUNCE) * into) / (ma + mb) : 0;
      if (hit * mb > SLOW) this.wake(b);
      if (hit * ma > SLOW) this.wake(a);
      for (let k = 0; k < 3; k++) {
        if (!a.asleep) { a.at[k] -= n[k] * share * ma * 0.6; a.v[k] -= n[k] * hit * ma; }
        if (!b.asleep) { b.at[k] += n[k] * share * mb * 0.6; b.v[k] += n[k] * hit * mb; }
      }
      for (const c of [a, b]) c.at[1] = Math.max(c.at[1], c.mould.round || 0.02);
      if (-into > HEARD) this.knock(a.asleep ? b : a, -into);
    }
  }

  wake(b: Body): void { b.asleep = false; b.still = 0; }

  blast({ x, z, r, power, lift, angle, half = Math.PI }: Blast): void {
    this.bodies.forEach((b, i) => {
      if (b.gone) return;
      const dx = b.at[0] - x, dz = b.at[2] - z, far = Math.hypot(dx, dz);
      if (far >= r || b.at[1] > r) return;
      let nx = far > 0.05 ? dx / far : Math.sin(i * 2.4), nz = far > 0.05 ? dz / far : Math.cos(i * 2.4);
      if (angle !== undefined) {
        const ax = Math.sin(angle), az = -Math.cos(angle);
        if (nx * ax + nz * az < Math.cos(half)) return;
        nx = ax; nz = az;
      }
      const k = (power * (1 - (far / r) * 0.75)) / Math.sqrt(b.mould.heavy), odd = Math.sin(i * 7.3) * 0.5;
      this.wake(b);
      b.v[0] += (nx + nz * odd * 0.3) * k; b.v[1] += lift * k; b.v[2] += (nz - nx * odd * 0.3) * k;
      b.w[0] += (nz * k * 0.7) / b.mould.reach * 0.5; b.w[1] += odd * k * 0.6; b.w[2] -= (nx * k * 0.7) / b.mould.reach * 0.5;
    });
  }

  /** Moves things out of the way of something solid. They leave a little faster than it comes, so that feet don't stick to them. */
  shove({ x, z, r, vx, vz }: Push): void {
    for (const b of this.bodies) {
      if (b.gone || b.at[1] > 1.6 + r) continue;
      const dx = b.at[0] - x, dz = b.at[2] - z, far = Math.hypot(dx, dz) || 1e-6, deep = r + b.mould.reach - far;
      if (deep <= 0) continue;
      const nx = dx / far, nz = dz / far, into = (vx - b.v[0]) * nx + (vz - b.v[2]) * nz;
      this.wake(b);
      b.at[0] += nx * deep * 0.5; b.at[2] += nz * deep * 0.5;
      if (into > 0) { b.v[0] += nx * into * 1.15; b.v[2] += nz * into * 1.15; b.v[1] += into * 0.12; b.w[0] += (nz * into * 0.5) / b.mould.reach; b.w[2] -= (nx * into * 0.5) / b.mould.reach; }
    }
  }

  swirl({ x, z, r, spin, pull, lift }: Swirl, dt: number): void {
    for (const b of this.bodies) {
      const dx = b.at[0] - x, dz = b.at[2] - z, far = Math.hypot(dx, dz);
      if (b.gone || far >= r || far < 1e-3) continue;
      const k = (1 - far / r) ** 0.5 / b.mould.heavy, nx = dx / far, nz = dz / far, want = [-nz * spin - nx * pull, nx * spin - nz * pull];
      this.wake(b);
      b.v[0] += (want[0] - b.v[0]) * Math.min(1, 5 * k * dt); b.v[2] += (want[1] - b.v[2]) * Math.min(1, 5 * k * dt);
      if (b.at[1] < lift * 0.7) b.v[1] += (this.gravity * 0.95 + lift * 2) * Math.min(1, k * 1.4) * dt;
      b.w[1] += spin * k * dt * 2;
    }
  }
}
