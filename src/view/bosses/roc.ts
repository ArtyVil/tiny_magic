import * as THREE from 'three';
import { breathOf } from '../../game/golem';
import { ease, settle, thread, type BossFrame, type BossView } from './boss';
import { Clay, Strands, between, blade, blend, clamp, crack, curve, dice, horn, lerp, lit, loop, plain, rock, shaded, shining, swirl, tube, type Follow, type Line, type Paint, type Spot } from './clay';

const { sin, cos, PI, max, min, abs } = Math;
/** What it is painted with is pale. Its skin starts nearly black, and this shows as it is hurt. Some streaks are so bright that they show from the start. */
const bright = (paint: Paint, k: (t: number) => number): Paint => (p, to) => { paint(p, to); to.multiplyScalar(k(p.t)); };
const DOWN = shaded(0x9a949e, 0xd6d0cc, 0xfffaf0, 0.35), VANE = bright(shaded(0xa8a2aa, 0xd9d3cf, 0xfffaf0, 0.35), t => 0.7 + 5 * clamp(t - 0.2) ** 1.5), COVERT = bright(DOWN, t => 0.6 + 4.2 * t ** 3);
const GOLD = shaded(0x9a5a12, 0xf0aa34, 0xffe690, 0.45), TIP = blend([[0, 0x8a5a16], [0.35, 0xe8a42e], [1, 0xffe07a]], 0.25), HORN = blend([[0, 0x6b4a2a], [0.6, 0xc79a4e], [1, 0xffe9a8]]), LIGHT = blend([[0, 0xffd95a], [1, 0xfffbe0]], 0), WHITE = plain(0xffffff, 0), BEAK = blend([[0, 0x3a3238], [0.6, 0x1b171d], [1, 0x0e0c10]]);
const TAIL = Array.from({ length: 10 }, (_, i) => `t${i}`), LINK = 0.72, HIP: Spot = [0, 2.42, 0.55], HOVER = 3.5;

/** How wide a plume is along its length. */
const WIDE = Array.from({ length: 18 }, (_, i) => 0.29 * sin(PI * min(1, (i / 17) * 0.93 + 0.1)) ** 0.8 + 0.012);

/** The storm roc: a great black bird with veins of gold, a ring of light behind its crested head, four wings tipped with gold and a long winged tail. It burns from black to white as it is hurt. It hovers, about 6 units tall with wings 10 across, facing -z. */
export class RocView implements BossView {
  readonly root = new THREE.Group();
  readonly body: THREE.Group;
  readonly skin: THREE.MeshLambertMaterial;
  private readonly made = sculpt();
  /** What its plumes are made of. They look like the rest of it. */
  private readonly down = lit();
  private readonly shine = shining();
  private readonly plumes: Strands;
  private readonly veins: Strands;
  private readonly tail = TAIL.map(n => this.made.bone[n]);
  private readonly at = TAIL.map(() => new THREE.Vector3());
  private readonly up = TAIL.map(() => new THREE.Vector3(0, 1, 0));
  private readonly lines = Array.from({ length: 9 }, () => WIDE.map(() => new THREE.Vector3()));
  private readonly pose = { flap: 0.1, hand: 0, sweep: 0, lean: 0.1, lift: 0, nod: 0.2, beak: 0.05, roll: 0, legs: 0.2, limp: 0, trail: 0 };
  private readonly hip = new THREE.Vector3();
  private readonly mouth = new THREE.Vector3();
  private readonly face = new THREE.Vector3(0, 0, -1);

  constructor() {
    this.body = this.made.root;
    this.skin = this.made.skin;
    this.skin.color.setHex(0x48427a);
    const pale = new THREE.Color(0xe8e2dc), gold = new THREE.Color(0xf2ae38), light = new THREE.Color(0xffe690);
    this.plumes = new Strands(9, WIDE.length, 4, this.down, (i, t, round, to) => { to.copy(pale).multiplyScalar((0.55 + 1.7 * t * t) * (i % 2 ? 0.75 : 1) * (round > 0.4 && round < 0.9 ? 0.7 : 1)); });
    this.veins = new Strands(9, WIDE.length, 3, this.shine, (_, t, __, to) => { to.copy(gold).lerp(light, t); });
    this.veins.mesh.castShadow = false;
    this.body.add(this.plumes.mesh, this.veins.mesh);
    this.root.add(this.body);
  }

  draw({ g, dt, clock, warned, flinch, won, paused, spells }: BossFrame): void {
    const striking = g.state === 'attack', warning = g.state === 'warn', beat = clock * 3.4;
    // Strong, slow wingbeats. The hands of its wings follow a little later.
    const to = { flap: 0.12 + sin(beat) * 0.24, hand: sin(beat - 1.0) * 0.28, sweep: 0.1, lean: 0.12, lift: -sin(beat) * 0.14, nod: 0.3, beak: 0.06, roll: sin(clock * 0.8) * 0.03, legs: 0.25, limp: 0, trail: 0 };
    if (won) Object.assign(to, { flap: -0.35, hand: -0.45, sweep: -0.35, lean: 1.1, lift: -2.4, nod: 0.1, beak: 0.5, roll: 0.22, legs: 0.9, limp: 1 });
    else if (g.state === 'held') Object.assign(to, { flap: sin(clock * 20) * 0.7, hand: sin(clock * 20 - 1) * 0.5, lift: 0.2, beak: 0.8, nod: -0.2 });
    else if (g.attack === 'breath') Object.assign(to, warning
      ? { flap: 0.5, hand: 0.35, sweep: -0.3, lean: -0.3, lift: 0.5, nod: -0.1, beak: 0.3 + warned * 0.6 } // chest out, wings high, light gathering in its beak
      : { flap: 0.35, hand: 0.1, sweep: -0.35, lean: 0.5, lift: 0.1, nod: 0.15, beak: 1 });
    else if (g.attack === 'slam') Object.assign(to, warning ? { flap: 0.75 + sin(clock * 24) * 0.06, hand: 0.5, lift: 1.3 * warned, lean: -0.15, legs: -0.3 } : { flap: -0.75, hand: -0.6, sweep: 0.5, lift: -1.1, lean: 0.35, legs: -0.5, beak: 0.7 });
    else if (g.attack === 'throw') Object.assign(to, warning ? { flap: 0.6 + sin(clock * 18) * 0.12, hand: 0.45, sweep: -0.5, lift: 0.4, lean: -0.1, beak: 0.3 } : { flap: 0.05, hand: -0.2, sweep: 0.85, lean: 0.3, beak: 0.7 });
    else if (g.attack === 'charge') Object.assign(to, warning ? { flap: 0.7, hand: 0.2, sweep: -0.6, lift: 1.1, lean: 0.35, legs: 0.6 } : { flap: 0.25, hand: -0.25, sweep: -0.85, lift: -1.0, lean: 1.05, nod: -0.75, beak: 0.6, legs: 1.1, trail: 1 });
    settle(this.pose, to, ease(striking ? 18 : won ? 3 : 8, dt));

    const { bone, glow } = this.made, p = this.pose;
    this.body.position.set(g.x, 0, g.z);
    this.body.rotation.y = -g.angle;
    bone.body.position.y = HOVER + p.lift;
    bone.body.rotation.set(-p.lean + flinch * 0.25, 0, p.roll);
    bone.neck.rotation.x = p.lean * 0.45 - p.nod * 0.3;
    bone.head.rotation.set(p.lean * 0.45 - p.nod * 0.7 + sin(clock * 1.3) * 0.04, sin(clock * 0.7) * 0.12, 0);
    bone.jaw.rotation.x = -p.beak * 0.6;
    for (const [n, side] of [['L', -1], ['R', 1]] as const) {
      bone[`wing${n}`].rotation.set(0, side * p.sweep, side * p.flap);
      bone[`hand${n}`].rotation.set(0, side * p.sweep * 0.55, side * (p.hand + p.flap * 0.25));
      bone[`fan${n}`].rotation.set(0, side * 0.2, side * (sin(beat - 0.6) * 0.16 - 0.05));
      bone[`leg${n}`].rotation.x = -p.legs + sin(clock * 1.7 + side) * 0.05;
    }
    bone.halo.rotation.z = clock * 0.16;
    bone.halo.scale.setScalar(won ? 0.01 : 1 + warned * 0.12);

    bone.body.updateMatrix();
    this.hip.set(HIP[0], HIP[1] - 3, HIP[2] - 0.2).applyMatrix4(bone.body.matrix);
    this.trail(clock);
    glow.color.setScalar(won ? 0.4 : 0.88 + max(0, sin(clock * 13)) * 0.1 + warned * 0.3);
    this.shine.color.copy(glow.color);
    this.down.color.copy(this.skin.color);
    this.down.emissive.copy(this.skin.emissive);
    this.down.emissiveIntensity = this.skin.emissiveIntensity;
    if (g.attack === 'breath' && striking && !paused && !won) {
      bone.head.localToWorld(this.mouth.set(0, 0, -0.8));
      spells.flame(this.mouth, g.angle, breathOf(g.boss).range, dt, { colors: [0xfff27a, 0xffffff], spread: 0.2 });
    }
  }

  /** Lets its winged tail swing out to the side and its plumes hang and curl. */
  private trail(clock: number) {
    const { hip, at, up, pose: { trail, limp } } = this;
    at.forEach((p, i) => {
      const t = i / (at.length - 1), wave = sin(clock * 1.5 - t * 4) * 0.35 * t;
      p.set(lerp(0.1 + sin(t * 2.1) * 4.6 * t ** 0.8, sin(t * 5 - clock * 4) * 0.5 * t, trail), lerp(-sin(t * 3.6) * 1.2 + t * t * 0.4 + wave, 0.35 * t, trail), lerp(0.35 + sin(t * PI) * 1.4 - t * 0.3, 0.4 + t * 6.2, trail)).add(hip);
      p.y = max(0.16, lerp(p.y, 0.2, limp));
      up[i].set(0, 1, -0.25);
    });
    thread(this.tail, at, up);
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) / 4, long = 3.3 - abs(a) * 0.5 + (i % 2) * 0.4, line = this.lines[i];
      line.forEach((p, n) => {
        const t = n / (line.length - 1), down = (t * 1.9 - t * t * (0.95 + abs(a) * 0.45)) * long;
        p.set(a * 2.7 * t * (0.35 + 0.65 * t) + sin(t * 4.4 - clock * 1.7 + i * 1.3) * 0.24 * t, lerp(-down, 0.3 * t, trail), lerp(0.1 + sin(t * 2.7) * 0.7 + (i % 2) * 0.18, 0.2 + t * long * 1.5, trail)).add(hip);
        p.y = max(0.09 + (i % 3) * 0.05, lerp(p.y, 0.1, limp * min(1, t * 2)));
      });
      this.plumes.lay(i, (_, p, n) => { p.copy(line[n]); }, t => [WIDE[Math.round(t * (WIDE.length - 1))], 0.03], this.face);
      this.veins.lay(i, (t, p, n) => { p.copy(line[n]); p.x += sin(t * 9 + i) * 0.09 * (1 - t); p.z -= 0.05; }, t => [WIDE[Math.round(t * (WIDE.length - 1))] * 0.13, 0.012], this.face);
    }
    this.plumes.done();
    this.veins.done();
  }
}

function sculpt() {
  const joints: Record<string, { at: Spot; on?: string }> = {
    body: { at: [0, 3.0, 0.2] }, neck: { at: [0, 3.8, -0.05], on: 'body' }, head: { at: [0, 4.75, -0.42], on: 'neck' }, jaw: { at: [0, 4.68, -0.62], on: 'head' }, halo: { at: [0, 4.95, 0.42], on: 'body' },
  };
  for (const [n, x] of [['L', -1], ['R', 1]] as const) Object.assign(joints, { [`wing${n}`]: { at: [x * 0.5, 3.55, 0.18], on: 'body' }, [`hand${n}`]: { at: [x * 2.3, 4.45, 0.3], on: `wing${n}` }, [`fan${n}`]: { at: [x * 0.35, 2.6, 0.5], on: 'body' }, [`leg${n}`]: { at: [x * 0.32, 2.45, 0.25], on: 'body' } });
  TAIL.forEach((n, i) => { joints[n] = { at: [0, 0, 20 + i * LINK] }; });
  const c = new Clay(joints), roll = dice(71);

  // The trunk goes up from its hips through a proud chest to its neck.
  const rise = curve([0, 2.2, 0.75], [0, 2.75, 0.4], [0, 3.35, 0.0], [0, 3.95, -0.02], [0, 4.45, -0.18], [0, 4.8, -0.4]), stops: [number, number][] = [[0, 0.16], [0.2, 0.46], [0.45, 0.66], [0.68, 0.38], [0.85, 0.27], [1, 0.27]];
  const thick = (t: number) => { let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++; const [a, b] = [stops[i], stops[i + 1]]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]))); };
  const spine: Follow = at => { const k = clamp((at.y - 3.45) / 0.7), h = clamp((at.y - 4.2) / 0.5); return h > 0 ? ['neck', 'head', h] : ['body', 'neck', k]; };
  const trunk = c.add(spine, tube(rise, { rings: 14, sides: 9, up: [0, 0, 1], radius: thick }), DOWN);
  // Shaggy feathers all over its front, each row over the next.
  for (let row = 0; row < 11; row++) for (let i = 0; i < 7; i++) {
    const t = 0.24 + row * 0.066, a = ((i + (row % 2) * 0.5) / 6.5 - 0.5) * 3.3, at = rise.getPointAt(t), r = thick(t) * 1.0, long = 0.5 - row * 0.016 + roll() * 0.12;
    c.add(spine, blade(long, 0.3 - row * 0.008, { bend: -0.05, parts: 2, widest: 0.5, ridge: 0.14 }), COVERT, { at: [at.x + sin(a) * r, at.y + 0.1, at.z - cos(a) * r], to: [sin(a) * 0.42, -1, -cos(a) * 0.42], turn: [0, PI, 0] });
  }
  const veins = (x: number, y: number, seed: number, way: number): Line[] => crack(x, y, way, 0.85, seed, 2);
  c.draw('body', { on: [trunk], lines: [...veins(0.05, -0.35, 3, 1.5), ...veins(-0.3, -0.2, 9, 1.9), ...veins(0.32, -0.25, 14, 1.2)], width: 0.05, at: [0, 3.2, -0.6], out: [0, 0.1, -1], lift: 0.14 }, GOLD, 'glow');

  for (const side of [-1, 1] as const) { wing(c, side); fan(c, side); talon(c, side); }
  head(c);
  halo(c);
  tail(c);
  return c.build();
}

/** A feather with a tip of gold. */
function quill(c: Clay, on: Follow, at: Spot, to: Spot, long: number, wide: number, bend: number, gold = 0.42, turn = 0) {
  c.add(on, blade(long, wide, { bend, parts: 3, widest: 0.55, ridge: 0.1 }), VANE, { at, to, turn: [0, turn, 0] });
  if (!gold) return;
  const n = Math.hypot(...to), from = 1 - gold, start: Spot = [at[0] + (to[0] / n) * long * from, at[1] + (to[1] / n) * long * from, at[2] + (to[2] / n) * long * from - 0.02 - bend * from * from];
  c.add(on, blade(long * gold * 1.04, wide * 0.86, { bend: bend * (1 - from * from), parts: 2, widest: 0.25, ridge: 0.13 }), TIP, { at: start, to, turn: [0, turn, 0] }, 'trim');
}

/** A wing is an arm and a hand. Long feathers fan out from both, with two rows of shorter ones over them. */
function wing(c: Clay, side: -1 | 1) {
  const n = side < 0 ? 'L' : 'R', arm = `wing${n}`, hand = `hand${n}`, x = (v: number) => side * v;
  const shoulder: Spot = [0.45, 3.55, 0.12], wrist: Spot = [2.3, 4.45, 0.2], end: Spot = [3.35, 4.5, 0.26], mix = (a: Spot, b: Spot, k: number): Spot => [x(lerp(a[0], b[0], k)), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  c.add(arm, tube(curve([x(0.3), 3.45, 0.15], [x(1.1), 3.98, 0.1], [x(1.75), 4.3, 0.14], [x(2.4), 4.5, 0.2]), { rings: 8, sides: 7, radius: t => 0.34 - t * 0.17 }), DOWN);
  c.add(hand, tube(curve([x(2.2), 4.42, 0.2], [x(2.8), 4.58, 0.2], [x(3.5), 4.48, 0.28]), { rings: 5, sides: 6, radius: t => 0.19 - t * 0.13 }), DOWN);
  const swell = c.add(arm, rock(0.52, 0.5, 0.36, side + 5, 22), DOWN, { at: [x(0.72), 3.68, 0.06] });
  for (let i = 0; i < 10; i++) { // the hand's long feathers, from its tip to its wrist
    const k = i / 9, a = lerp(1.22, 2.75, k), long = 2.35 + sin(k * PI * 0.8) * 0.75;
    quill(c, hand, [...mix(end, wrist, k * 0.95)].map((v, j) => v + (j === 2 ? 0.1 + (i % 2) * 0.025 : 0)) as Spot, [x(sin(a)), cos(a), 0.1], long, 0.42, -0.25, 0.45);
  }
  for (let i = 0; i < 9; i++) {
    const k = i / 8, a = lerp(2.78, 3.1, k);
    quill(c, arm, [...mix(wrist, shoulder, k * 0.92)].map((v, j) => v + (j === 2 ? 0.12 + (i % 2) * 0.025 : 0)) as Spot, [x(sin(a)), cos(a), 0.14], 2.15 - k * 0.55, 0.42, -0.2, 0.36);
  }
  for (const [row, long, wide, z] of [[0, 1.2, 0.36, 0.02], [1, 0.72, 0.32, -0.1]] as const) {
    for (let i = 0; i < 8; i++) { const k = (i + row * 0.5) / 8, a = lerp(1.45, 2.8, k); c.add(hand, blade(long * (1.1 - k * 0.2), wide, { bend: -0.08, parts: 2, widest: 0.55 }), COVERT, { at: [mix(end, wrist, k)[0], mix(end, wrist, k)[1] + row * 0.05, 0.2 + z], to: [x(sin(a)), cos(a), 0.05] }); }
    for (let i = 0; i < 9; i++) { const k = (i + row * 0.5) / 9, a = lerp(2.78, 3.08, k), m = mix(wrist, shoulder, k); c.add(arm, blade(long * (1 - k * 0.1), wide + 0.04, { bend: -0.08, parts: 2, widest: 0.55 }), COVERT, { at: [m[0], m[1] + row * 0.06, m[2] + z], to: [x(sin(a)), cos(a), 0.02] }); }
  }
  // Gold runs through it, in a spiral on its shoulder and in cracks down its feathers.
  c.draw(arm, { on: [swell], lines: [swirl(0, 0, 0.27, 2.1, side > 0 ? PI : 0, side)], width: 0.055, at: [x(0.74), 3.68, -0.2], out: [side * 0.15, 0.1, -1], lift: 0.03 }, GOLD, 'glow');
  const vein = (on: string, from: Spot, a: number, long: number, seed: number) => {
    const roll = dice(seed), spots: Spot[] = [from]; // a thin crooked line that lies over the feathers
    for (let i = 0; i < 5; i++) { const [px, py, pz] = spots[i], b = a + (roll() - 0.5) * 1.1; spots.push([px + x(sin(b)) * (long / 5), py + cos(b) * (long / 5), pz + 0.012]); }
    c.add(on, tube(new THREE.CatmullRomCurve3(spots.map(s => new THREE.Vector3(...s)), false, 'catmullrom', 0), { rings: 10, sides: 3, radius: t => 0.034 * (1 - t) + 0.008 }), GOLD, {}, 'glow');
  };
  for (let i = 0; i < 5; i++) { const m = mix(wrist, shoulder, 0.1 + i * 0.19); vein(arm, [m[0], m[1] - 0.12, m[2] - 0.17], 2.95, 1.05 + (i % 2) * 0.4, i + 20); }
  for (let i = 0; i < 5; i++) { const m = mix(end, wrist, i * 0.22); vein(hand, [m[0], m[1] - 0.04, 0.05], lerp(1.5, 2.7, i / 4), 1.3 + (i % 2) * 0.45, i + 40); }
}

/** The small wings at its hips. */
function fan(c: Clay, side: -1 | 1) {
  const on = `fan${side < 0 ? 'L' : 'R'}`;
  c.add(on, tube(curve([side * 0.2, 2.6, 0.5], [side * 0.6, 2.78, 0.5], [side * 0.95, 2.72, 0.55]), { rings: 4, sides: 6, radius: t => 0.17 - t * 0.1 }), DOWN);
  for (let i = 0; i < 7; i++) { const k = i / 6, a = lerp(1.5, 2.9, k); quill(c, on, [side * lerp(0.95, 0.35, k), 2.72 - k * 0.05, 0.56 + (i % 2) * 0.02], [side * sin(a), cos(a), 0.15], 1.45 - k * 0.25, 0.3, -0.15, 0.45); }
  for (let i = 0; i < 6; i++) { const k = i / 5, a = lerp(1.6, 2.9, k); c.add(on, blade(0.62, 0.26, { parts: 2, widest: 0.55 }), COVERT, { at: [side * lerp(0.95, 0.35, k), 2.76, 0.45], to: [side * sin(a), cos(a), 0.05] }); }
}

function talon(c: Clay, side: -1 | 1) {
  const on = `leg${side < 0 ? 'L' : 'R'}`, x = side * 0.36;
  c.add(on, rock(0.24, 0.42, 0.28, 3 + side, 16), DOWN, { at: [x, 2.25, 0.2] });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; c.add(on, blade(0.55, 0.22, { parts: 2 }), COVERT, { at: [x + sin(a) * 0.17, 2.2, 0.2 - cos(a) * 0.17], to: [sin(a) * 0.35, -1, -cos(a) * 0.35], turn: [0, PI, 0] }); }
  c.add(on, tube(curve([x, 1.95, 0.2], [x, 1.6, 0.16], [x, 1.3, 0.1]), { rings: 4, sides: 5, radius: () => 0.06 }), HORN, {}, 'trim');
  for (let i = 0; i < 4; i++) { const a = i === 3 ? PI : (i - 1) * 0.6, r = i === 3 ? 0.24 : 0.36; c.add(on, horn(curve([0, 0, 0], [sin(a) * r, 0.02, -cos(a) * r], [sin(a) * r * 1.35, -0.24, -cos(a) * r * 1.35]), 0.065, { rings: 6, sides: 5, blunt: 0.7 }), HORN, { at: [x, 1.3, 0.1] }, 'trim'); }
}

/** An eagle's head with a hooked beak and white eyes, a long crest, small horns and a crown of light. */
function head(c: Clay) {
  const on = 'head', roll = dice(91);
  c.add(on, rock(0.32, 0.31, 0.4, 5, 22), DOWN, { at: [0, 4.88, -0.5] });
  c.add(on, tube(curve([0, 4.9, -0.76], [0, 4.92, -1.0], [0, 4.82, -1.2], [0, 4.58, -1.26]), { rings: 8, sides: 6, up: [0, 1, 0], radius: t => 0.17 * (1 - t) ** 0.7 + 0.008 }), BEAK, {}, 'trim');
  c.add(on, tube(curve([0, 5.06, -0.72], [0, 5.08, -0.98], [0, 4.95, -1.2]), { rings: 5, sides: 4, radius: t => 0.035 * (1 - t) + 0.006 }), GOLD, {}, 'glow'); // gold down its beak
  c.add('jaw', horn(curve([0, 4.72, -0.68], [0, 4.7, -0.92], [0, 4.63, -1.1]), 0.11, { rings: 5, sides: 5 }), BEAK, {}, 'trim');
  c.add('jaw', new THREE.IcosahedronGeometry(0.1, 1).scale(0.8, 0.4, 1.7), LIGHT, { at: [0, 4.78, -0.8] }, 'glow');
  for (const side of [-1, 1]) {
    c.add(on, new THREE.OctahedronGeometry(0.095).scale(1.5, 0.6, 0.8), WHITE, { at: [side * 0.24, 4.94, -0.76], turn: [0, side * -0.75, side * 0.4] }, 'glow');
    c.add(on, blade(0.5, 0.2, { parts: 2, ridge: 0.3 }), DOWN, { at: [side * 0.1, 5.02, -0.86], to: [side * 0.62, 0.42, 0.62] }); // its brow
    c.add(on, horn(curve([0, 0, 0], [side * 0.22, 0.1, -0.06], [side * 0.36, 0.0, -0.22], [side * 0.3, -0.14, -0.3]), 0.085, { rings: 8, sides: 5, ridges: 4 }), HORN, { at: [side * 0.2, 5.08, -0.5] }, 'trim');
    // Two tall horns of light with thorns.
    c.add(on, horn(curve([0, 0, 0], [side * 0.12, 0.5, 0.05], [side * 0.34, 1.15, 0.22]), 0.06, { rings: 7, sides: 4 }), LIGHT, { at: [side * 0.12, 5.12, -0.55] }, 'glow');
    for (let i = 0; i < 3; i++) c.add(on, horn(curve([0, 0, 0], [side * 0.14, 0.05, 0], [side * 0.26, 0.17, 0.02]), 0.028, { rings: 3, sides: 3 }), LIGHT, { at: [side * (0.16 + i * 0.06), 5.4 + i * 0.22, -0.52 + i * 0.05] }, 'glow');
    // A ruff that frames its face.
    for (let i = 0; i < 7; i++) { const a = 0.75 + i * 0.3; quill(c, on, [side * sin(a) * 0.26, 4.88 + cos(a) * 0.24, -0.32], [side * sin(a) * 0.95, cos(a) * 0.9, 0.55], 0.72 + (i % 2) * 0.18, 0.2, -0.08, 0.45); }
  }
  for (let i = 0; i < 9; i++) { // the crest
    const a = (i - 4) * 0.2, long = 1.55 - abs(i - 4) * 0.12 + roll() * 0.25;
    c.add(on, blade(long, 0.19, { bend: -0.25, parts: 3, widest: 0.3, ridge: 0.3 }), VANE, { at: [sin(a) * 0.22, 5.12, -0.38], to: [sin(a) * 1.1, 0.78 - (i % 2) * 0.28, 0.8] });
    if (i % 2) c.add(on, horn(curve([0, 0, 0], [sin(a) * 0.4, 0.34, 0.3], [sin(a) * 0.9, 0.72, 0.78]), 0.03, { rings: 5, sides: 3 }), GOLD, { at: [sin(a) * 0.24, 5.16, -0.42] }, 'glow');
  }
}

/** The ring of light behind its head: carved bands, with rays like the sun's. */
function halo(c: Clay) {
  const on = 'halo', at: Spot = [0, 4.95, 0.42], ring = (r: number, wide: number, paint: Paint, sides = 4) => c.add(on, new THREE.TorusGeometry(r, wide, sides, 56).scale(1, 1, 0.35), paint, { at }, 'glow');
  ring(1.0, 0.018, GOLD, 3);
  ring(1.16, 0.09, shaded(0x7d7f98, 0xb9bcd2, 0xf2f3ff, 0.3));
  ring(1.32, 0.026, GOLD, 3);
  ring(1.62, 0.014, LIGHT, 3);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * PI * 2; c.add(on, tube(new THREE.CatmullRomCurve3(loop(sin(a) * 1.16, cos(a) * 1.16, 0.055, 6, i).map(([x, y]) => new THREE.Vector3(x, y, -0.05))), { rings: 6, sides: 3, radius: () => 0.014 }), shaded(0x3a3c56, 0x4a4d6a, 0x6a6e90), { at }, 'glow'); }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * PI * 2, long = i % 2 ? 0.3 : i % 4 ? 0.62 : 0.95;
    c.add(on, new THREE.OctahedronGeometry(1).scale(0.028, long / 2, 0.02), LIGHT, { at: [sin(a) * (1.72 + long / 2), at[1] + cos(a) * (1.72 + long / 2), at[2]], turn: [0, 0, -a] }, 'glow');
  }
}

/** A long tail with small wings along it and arcs of light round it. */
function tail(c: Clay) {
  const from = 20, long = (TAIL.length - 1) * LINK, on = between(TAIL, p => (p.z - from) / LINK);
  c.add(on, tube(curve([0, 0, from - 0.2], [0, 0, from + long]), { rings: 24, sides: 6, up: [0, 1, 0], radius: t => 0.19 * (1 - t) + 0.035 }), DOWN);
  for (let w = 0; w < 5; w++) {
    const z = from + 2.0 + w * 1.08, size = 0.95 - w * 0.06;
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) { const k = i / 4, a = lerp(0.5, 1.5, k); quill(c, on, [side * 0.08, 0.03 + i * 0.012, z - k * 0.16], [side * cos(a - 0.35), 0.35, sin(a - 0.35) * 1.1], (1.15 - k * 0.4) * size, 0.24, -0.1, 0.5, 0); }
  }
  for (const z of [3.1, 5.2]) {
    c.add(on, new THREE.TorusGeometry(0.42, 0.022, 4, 16, 4.4), LIGHT, { at: [0, 0, from + z] }, 'glow');
    for (let i = 0; i < 6; i++) { const a = i * 0.8; c.add(on, new THREE.OctahedronGeometry(1).scale(0.03, 0.17, 0.02), LIGHT, { at: [cos(a) * 0.52, sin(a) * 0.52, from + z], turn: [0, 0, a - PI / 2] }, 'glow'); }
  }
}
