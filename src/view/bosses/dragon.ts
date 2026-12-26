import * as THREE from 'three';
import { breathOf } from '../../game/golem';
import { Pace, ease, limb, thread, type BossFrame, type BossView } from './boss';
import { Clay, Strands, between, blade, blend, clamp, crack, crystal, curve, dice, fin, horn, hue, lerp, lit, plain, plate, rock, shaded, step, tube, type Body, type Paint, type Spot } from './clay';

const { sin, cos, PI, max, min, floor } = Math;
const CRIMSON = shaded(0x5c1040, 0xc02a34, 0xf6603c, 0.3), MAROON = shaded(0x341044, 0x641e50, 0x9c3450), BLACK = shaded(0x20183c, 0x3e3458, 0x786a8c), CREAM = shaded(0xc88474, 0xfcd6a4, 0xfff4d2);
const GOLD = shaded(0x8f4a0e, 0xe89a2c, 0xffe08a, 0.45), HAIR = blend([[0, 0x3a1040], [0.68, 0x8c1e34], [1, 0xff8a28]]), EMBER = blend([[0, 0xffc24a], [1, 0xff4a12]], 0), HORN = blend([[0, 0x54406c], [0.55, 0x2c2448], [1, 0x1c1838]]), IVORY = plain(0xfff0d2);

/** Its spine: this many joints, this far apart. The first is at its head and the last at the tip of its tail. */
const JOINTS = 34, GAP = 0.85, LONG = (JOINTS - 1) * GAP, CHEST = 3.5, HIP = 14.2;
const names = Array.from({ length: JOINTS }, (_, i) => `s${i}`);
/** How thick it is at a place along it. */
const GIRTH: [number, number][] = [[0, 0.4], [1.6, 0.43], [CHEST, 0.82], [5, 0.7], [9, 0.58], [12.5, 0.6], [HIP, 0.68], [16.5, 0.42], [20, 0.26], [24, 0.15], [LONG, 0.09]];
const girth = (s: number) => { let i = 0; while (i < GIRTH.length - 2 && s > GIRTH[i + 1][0]) i++; const [a, b] = [GIRTH[i], GIRTH[i + 1]]; return lerp(a[1], b[1], step(a[0], b[0], s)); };

/** Places its body goes through from head to tail, each with the way its back looks there. */
type Row = [x: number, y: number, z: number, ux: number, uy: number, uz: number];
const COILED: Row[] = [
  [0, 4.35, -1.9, 0, 1, 0], [0, 4.25, -0.9, 0, 1, 0.3], [0, 3.05, -0.2, 0, 0.5, 1], [0, 1.72, 0.25, 0, 0.9, 0.6], // the neck, down to its chest
  [1.5, 1.3, 1.35, 0.3, 0.6, -0.7], [2.9, 2.7, 2.2, 1, -0.1, -0.3], [2.15, 4.95, 2.9, 0.75, 0.6, 0], [-0.5, 5.75, 3.1, -0.1, 1, 0], [-2.75, 4.25, 2.6, -0.85, 0.5, 0], [-3.0, 1.85, 1.9, -1, -0.2, 0], // a ring behind its head
  [-1.5, 0.5, 2.7, -0.3, 1, 0], [1.2, 0.35, 3.1, 0, 1, 0], [3.5, 0.75, 1.7, 0.4, 0.9, 0], [4.35, 2.4, 0.3, 0.9, 0, 0.3], [4.0, 4.1, -0.4, 1, 0, 0], // its tail, round to the side
];
const but = (change: Record<number, Row>, from = COILED) => from.map((row, i) => change[i] ?? row);
const POSES = {
  coiled: COILED,
  reared: but({ 0: [0, 6.5, -1.3, 0, 1, 0], 1: [0, 6.45, -0.35, 0, 1, 0.3], 2: [0, 5.0, 0.35, 0, 0.4, 1], 3: [0, 3.1, 0.35, 0, 0.5, 1], 4: [1.4, 1.7, 1.5, 0.3, 0.6, -0.7] }),
  /** Down on its front legs, while its tail sweeps round in front of it. */
  stamped: but({ 0: [0, 2.5, -2.9, 0, 1, 0], 1: [0, 3.0, -1.95, 0, 1, 0.3], 2: [0, 2.55, -0.8, 0, 1, 0.8], 3: [0, 1.4, 0.2, 0, 1, 0.4], 10: [-1.2, 0.45, 2.6, 0, 1, 0], 11: [2.0, 0.35, 2.4, 0, 1, 0], 12: [3.7, 0.35, 0.1, 0, 1, 0], 13: [2.6, 0.4, -2.9, 0, 1, 0], 14: [-0.6, 0.6, -3.9, 0, 1, 0] }),
  drawn: but({ 0: [0, 5.3, -0.9, 0, 1, 0], 1: [0, 5.05, 0.05, 0, 1, 0.3], 2: [0, 3.5, 0.5, 0, 0.5, 1], 3: [0, 1.8, 0.3, 0, 0.9, 0.6] }),
  thrust: but({ 0: [0, 3.6, -3.2, 0, 1, 0], 1: [0, 3.85, -2.2, 0, 1, 0.3], 2: [0, 3.0, -0.9, 0, 0.9, 0.8], 3: [0, 1.65, 0.1, 0, 0.9, 0.6] }),
  low: but({ 0: [0, 2.35, -2.5, 0, 1, 0], 1: [0, 2.6, -1.5, 0, 1, 0.2], 2: [0, 2.1, -0.5, 0, 1, 0.5], 3: [0, 1.35, 0.4, 0, 1, 0.3] }),
  /** Stretched out behind its head for a rush. */
  straight: [[0, 2.5, -2.6], [0, 2.4, -1.7], [0, 2.0, -0.7], [0, 1.6, 0.3], [0.2, 1.7, 1.9], [0.5, 2.1, 3.9], [0, 2.4, 6.2], [-0.5, 2.1, 8.6], [-0.2, 1.7, 10.9], [0.4, 1.6, 13], [0.4, 1.8, 15.4], [-0.2, 2.0, 18], [-0.3, 2.0, 20.6], [0.2, 2.1, 23], [0.3, 2.3, 26]].map(p => [...p, 0, 1, 0] as Row),
  fallen: [[0.5, 0.78, -2.9], [0.35, 0.65, -1.9], [0.1, 0.62, -0.8], [0, 0.8, 0.3], [1.3, 0.72, 1.3], [2.9, 0.62, 2.3], [2.5, 0.6, 4.2], [0.2, 0.62, 4.7], [-2.2, 0.68, 3.9], [-3.2, 0.5, 2.0], [-2.7, 0.3, -0.2], [-1.6, 0.2, -1.6], [-2.9, 0.15, -3.1], [-4.6, 0.12, -2.2], [-5.2, 0.12, -0.6]].map(p => [...p, 0, 1, 0] as Row),
} satisfies Record<string, Row[]>;

/** The fire dragon: a long crimson serpent with a pale belly, a burning mane and crystals of gold, coiled in a ring behind its horned head. It turns to charcoal as it is hurt, and its cracks of fire stay. About 6 units tall, facing -z. */
export class DragonView implements BossView {
  readonly root = new THREE.Group();
  readonly body: THREE.Group;
  readonly skin: THREE.MeshLambertMaterial;
  private readonly made: Body = sculpt();
  private readonly bones = names.map(n => this.made.bone[n]);
  private readonly whiskers: Strands;
  private readonly rows = COILED.map(r => [...r] as Row);
  private readonly spots = COILED.map(() => new THREE.Vector3());
  private readonly backs = COILED.map(() => new THREE.Vector3());
  private readonly line = new THREE.CatmullRomCurve3(this.spots, false, 'catmullrom', 0.5);
  private readonly back = new THREE.CatmullRomCurve3(this.backs, false, 'catmullrom', 0.5);
  private readonly at = names.map(() => new THREE.Vector3());
  private readonly up = names.map(() => new THREE.Vector3());
  private readonly pose = { jaw: 0.2, nod: 0.1, wave: 0.12, paws: 0 };
  private readonly pace = new Pace();
  private phase = 0;
  private stride = 0;
  private late: number | null = null;
  private readonly v = { way: new THREE.Vector3(), top: new THREE.Vector3(0, 1, 0), from: new THREE.Vector3(), to: new THREE.Vector3(), knee: new THREE.Vector3(), front: new THREE.Vector3() };

  constructor() {
    this.body = this.made.root;
    this.skin = this.made.skin;
    this.line.arcLengthDivisions = 140;
    const gold = new THREE.Color(0xffd57a), dark = new THREE.Color(0xc42a22);
    this.whiskers = new Strands(4, 14, 4, lit(), (_, t, __, to) => { to.copy(dark).lerp(gold, t); });
    this.body.add(this.whiskers.mesh);
    this.root.add(this.body);
  }

  draw({ g, dt, clock, warned, flinch, won, paused, spells }: BossFrame): void {
    const speed = this.pace.of(g, dt), walk = min(1, speed / 2), striking = g.state === 'attack', warning = g.state === 'warn', { pose } = this;
    let to: Row[] = POSES.coiled;
    const small = { jaw: 0.22 + sin(clock * 1.3) * 0.05, nod: 0.3, wave: 0.1 + walk * 0.1, paws: 0 };
    let pulse = 1.3 + walk * 2;
    if (won) { to = POSES.fallen; Object.assign(small, { jaw: 0.35, nod: 0.1, wave: 0 }); }
    else if (g.state === 'held') { Object.assign(small, { jaw: 0.8, wave: 0.4, paws: 0.6 }); pulse = 9; }
    else if (g.attack === 'slam') { to = warning ? POSES.reared : POSES.stamped; Object.assign(small, warning ? { jaw: 0.5, nod: 0.45, paws: 1 } : { jaw: 0.9, nod: 0.2 }); }
    else if (g.attack === 'throw') { to = warning ? POSES.drawn : POSES.thrust; Object.assign(small, warning ? { jaw: 0.2 + warned * 0.5, nod: 0.1 } : { jaw: 0.95, nod: 0.3 }); }
    else if (g.attack === 'breath') { to = warning ? POSES.reared : POSES.thrust; Object.assign(small, warning ? { jaw: 0.3 + warned * 0.5, nod: -0.15, paws: 0.7 } : { jaw: 1, nod: 0.35 }); }
    else if (g.attack === 'charge') { to = warning ? POSES.low : POSES.straight; Object.assign(small, { jaw: warning ? 0.3 : 0.8, nod: 0.1, wave: warning ? 0.2 : 0.38 }); pulse = warning ? 5 : 11; }
    const k = ease(striking ? (g.attack === 'charge' ? 9 : 17) : won ? 3 : 6, dt);
    this.rows.forEach((row, i) => { for (let n = 0; n < 6; n++) row[n] += (to[i][n] - row[n]) * k; this.spots[i].set(row[0], row[1], row[2]); this.backs[i].set(row[3], row[4], row[5]); });
    for (const key in small) pose[key as keyof typeof small] += (small[key as keyof typeof small] - pose[key as keyof typeof small]) * k;
    this.phase += dt * pulse;
    this.stride += dt * (speed > 5 ? 15 : 5);

    // Its tail follows a turn later than its head does.
    if (this.late === null || paused) this.late ??= g.angle;
    const behind = Math.atan2(sin(this.late - g.angle), cos(this.late - g.angle));
    this.late = g.angle + max(-1.1, min(1.1, behind)) * (1 - ease(2.6, dt));
    this.body.position.set(g.x, 0, g.z);
    this.body.rotation.y = -g.angle;
    this.bend(clock, behind, flinch, won);
    this.legs(walk, won);

    const { bone, glow } = this.made, head = bone.head;
    head.position.copy(this.at[0]);
    head.rotation.set(-pose.nod + flinch * 0.25, sin(clock * 0.7) * 0.1 * (won ? 0 : 1), sin(clock * 0.9) * 0.04 + (won ? 0.5 : 0));
    bone.jaw.rotation.x = -pose.jaw * 0.62;
    this.hairs(clock);
    const hurt = 1 - clamp(g.hp / g.maxHp);
    glow.color.setScalar(won ? 0.4 : 0.85 + hurt * 0.25 + sin(clock * 5) * 0.08 + warned * 0.35);

    if (paused || won) return;
    if (g.attack === 'breath' && striking) {
      const mouth = this.v.from.set(0, -0.15, -1.5);
      head.localToWorld(mouth);
      spells.flame(mouth, g.angle, breathOf(g.boss).range, dt);
    }
    spells.embers(g.x, g.z, dt);
  }

  /** Lays its spine along the line of its pose, with a wave that runs through it. */
  private bend(clock: number, behind: number, flinch: number, won: boolean) {
    const { at, up, line, back, pose, v } = this;
    line.updateArcLengths();
    const whole = line.getLength();
    for (let i = 0; i < JOINTS; i++) {
      const s = i * GAP, t = line.getUtoTmapping(min(1, s / whole), 0), p = at[i], u = up[i];
      line.getPoint(t, p);
      back.getPoint(t, u).normalize();
      if (s > whole) p.addScaledVector(v.way.copy(at[i - 1]).sub(at[i - 2]).normalize(), s - whole); // the line is shorter than it is
      const free = clamp((s - 4) / 5), wave = pose.wave * free * (1 + s / LONG);
      p.x += sin(s * 0.75 - this.phase) * wave;
      p.y += cos(s * 0.62 - this.phase * 0.8) * wave * 0.9 + (won ? 0 : sin(clock * 1.5) * 0.07 * (1 - clamp(s / CHEST)));
      p.z += flinch * 0.25 * (1 - clamp(s / CHEST));
      const turn = behind * clamp((s - CHEST) / (LONG - CHEST)), [x, z] = [p.x, p.z];
      p.x = x * cos(turn) + z * sin(turn);
      p.z = z * cos(turn) - x * sin(turn);
      p.y = max(p.y, girth(s) * 0.92);
    }
    thread(this.bones, at, up);
  }

  /** Its front feet stand on the ground unless it rears up, and its hind legs hang from its hips. */
  private legs(walk: number, won: boolean) {
    const { bone } = this.made, { from, to, knee, front, way } = this.v, chest = CHEST / GAP, hips = HIP / GAP, { paws } = this.pose;
    front.set(0, 0, -1);
    for (const side of [-1, 1]) {
      const [a, b] = [floor(chest), floor(chest) + 1], name = side < 0 ? 'L' : 'R', swing = sin(this.stride + (side < 0 ? 0 : PI)) * walk;
      from.copy(this.at[a]).lerp(this.at[b], chest - a);
      const high = from.y;
      from.addScaledVector(way.set(1, 0, 0), side * 0.62).y -= 0.12;
      to.set(side * (won ? 1.7 : 1.05), lerp(0.24 + max(0, swing) * 0.3, high - 0.35, paws), lerp(from.z - 0.55 + swing * -0.55, from.z - 1.35, paws) - (won ? 0.6 : 0));
      const end = limb(bone[`arm${name}`], bone[`fore${name}`], from, to, knee.set(side * 0.35, 0, 1), [0.95, 0.9], front);
      bone[`hand${name}`].position.copy(end);
      bone[`hand${name}`].rotation.set(paws * 0.9, side * -0.15, 0);

      const h = floor(hips), leg = bone[names[h]];
      from.set(side * 0.55, -0.1, 0).applyQuaternion(leg.quaternion).add(this.at[h]);
      to.copy(from).add(way.set(side * 0.35, -1.35, -0.55 + sin(this.phase * 0.9 + side) * 0.12 - swing * 0.5));
      to.y = max(0.24, to.y);
      const heel = limb(bone[`leg${name}`], bone[`shin${name}`], from, to, knee.set(side * 0.3, 0.1, -1), [0.95, 0.9], front);
      bone[`foot${name}`].position.copy(heel);
      bone[`foot${name}`].rotation.set(to.y > 0.4 ? 0.75 : 0, 0, 0);
    }
  }

  /** Two long whiskers and two short ones, trailing from its snout. */
  private hairs(clock: number) {
    const { head } = this.made.bone;
    head.updateMatrix();
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1, long = i < 2 ? 2.7 : 1.5, low = i < 2 ? 0 : -0.35;
      this.whiskers.lay(i, (t, p) => {
        p.set(side * (0.26 + t * long * 0.62 + sin(t * 4) * 0.12), low + sin(t * 5 - clock * 2 + i) * 0.22 * t - t * t * (i < 2 ? 0.5 : 0.8), -1.25 + (i < 2 ? 0 : 0.25) - sin(t * 2.4) * 0.35 + t * t * long * 0.7).applyMatrix4(head.matrix);
      }, t => [0.045 * (1 - t) + 0.008, 0.045 * (1 - t) + 0.008], this.v.top);
    }
    this.whiskers.done();
  }
}

/** The body is made lying straight along z, with the head apart from it. The joints bend it into place. */
function sculpt() {
  const joints: Record<string, { at: Spot; on?: string }> = Object.fromEntries(names.map((n, i) => [n, { at: [0, 0, i * GAP] as Spot }]));
  Object.assign(joints, { head: { at: [0, 6, 0] }, jaw: { at: [0, 5.86, -0.3], on: 'head' } });
  for (const [side, x] of [['L', -4], ['R', 4]] as const) for (const [part, y] of [['arm', 3], ['fore', 2.05], ['hand', 1.15]] as const) joints[part + side] = { at: [x, y, 0] };
  for (const [side, x] of [['L', -8], ['R', 8]] as const) for (const [part, y] of [['leg', 3], ['shin', 2.05], ['foot', 1.15]] as const) joints[part + side] = { at: [x, y, 0] };
  const c = new Clay(joints), roll = dice(31), spine = between(names, p => p.z / GAP);
  const straight = (x: number, y: number, from: number, to: number, out = 1) => curve(...Array.from({ length: 24 }, (_, i): Spot => { const s = lerp(from, to, i / 23), r = girth(s) * out; return [x * r, y * r, s]; }));

  // Dark on its back, crimson on its sides.
  const hide: Paint = (p, to) => { (p.out.y > 0.62 - p.chance * 0.12 ? MAROON : CRIMSON)(p, to); if (p.at.z > 17) to.lerp(hue(0x2a1118), step(17, 25, p.at.z) * 0.6); };
  const body = c.add(spine, tube(curve([0, 0, -0.15], [0, 0, LONG]), { rings: 96, sides: 10, up: [0, 1, 0], radius: t => girth(t * LONG) }), hide);
  c.add(spine, scutes(0.1, LONG - 3), (p, to) => { if (p.t > 0.5) to.copy(hue(0xb06a28)); else CREAM(p, to); });
  for (const side of [-1, 1]) c.add(spine, tube(straight(side * 0.9, -0.52, 0.3, LONG - 2), { rings: 50, sides: 3, radius: t => 0.04 * (1 - t) + 0.014 }), GOLD, {}, 'trim'); // gold where the belly begins
  for (const side of [-1, 1]) for (let i = 0; i < 11; i++) {
    const s = 0.9 + i * 1.5, r = girth(s);
    c.draw(spine, { on: [body], lines: crack(0, 0, side > 0 ? 0.3 : PI - 0.3, 0.95, i * 3 + side + 2, 1), width: 0.05, at: [side * r, r * 0.12, s], out: [side, 0.25, 0], lift: 0.02 }, EMBER, 'glow');
  }

  // Its mane: thick from its head to its shoulders, again at its hips, with jagged fins between.
  const tuft = (s: number, across: number, long: number, wide: number, lift = 0.62) => c.add(spine, blade(long, wide, { bend: long * (0.1 + roll() * 0.22), parts: 2, widest: 0.38, sweep: (roll() - 0.5) * 0.3 }), HAIR, { at: [sin(across) * girth(s) * 0.92, cos(across) * girth(s) * 0.92, s], to: [sin(across) * 0.9, cos(across) * lift + 0.12, 1] });
  for (let s = 0.15; s < 5.6; s += 0.3) for (const a of [-0.75, -0.25, 0.25, 0.75]) tuft(s + roll() * 0.2, a + (roll() - 0.5) * 0.2, 0.95 + roll() * 0.55, 0.34, 0.75);
  for (let s = 5.8; s < 11; s += 0.55) c.add(spine, blade(0.95 + roll() * 0.35, 0.6, { bend: -0.1, parts: 2, widest: 0.25, ridge: 0.12 }), HAIR, { at: [0, girth(s) * 0.9, s], to: [0, 1, 0.75], turn: [0, PI / 2, 0] });
  for (let s = 11; s < 16.2; s += 0.34) for (const a of [-0.55, 0, 0.55]) tuft(s + roll() * 0.2, a, 1.0 + sin(((s - 11) / 5.2) * PI) * 0.7 + roll() * 0.3, 0.36, 0.85);
  for (let s = 16.4; s < 26; s += 0.55) tuft(s, (roll() - 0.5) * 0.5, 0.6 - (s - 16) * 0.025, 0.2);
  // Gold grows along its back, and thickest at its shoulders.
  for (let s = 0.6; s < 24; s += 0.62) c.add(spine, crystal(0.34 + roll() * 0.3, 0.075, floor(s * 9), 4, 0.35), GOLD, { at: [(roll() - 0.5) * girth(s) * 0.5, girth(s) * 0.92, s], to: [(roll() - 0.5) * 0.5, 0.9, 0.9] }, 'glow');
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = 0.95 + (i % 3) * 0.42, s = CHEST - 0.55 + floor(i / 3) * 0.5;
    c.add(spine, crystal(1.35 - floor(i / 3) * 0.25 - (i % 3) * 0.18, 0.12, i + 40, 5, 0.32), GOLD, { at: [side * sin(a) * girth(s) * 0.92, cos(a) * girth(s) * 0.92, s], to: [side * (0.85 + (i % 3) * 0.2), 0.75 - (i % 3) * 0.35, 0.85] }, 'glow');
  }
  // Shards of gold float beside its tail and its neck.
  for (let i = 0; i < 20; i++) {
    const s = i < 6 ? 0.8 + i * 0.6 : 16.5 + (i - 6) * 0.68, a = (i % 2 ? 1 : -1) * (0.8 + roll() * 0.9), far = girth(s) + (i < 6 ? 0.95 : 0.3) + roll() * 0.25;
    c.add(spine, new THREE.OctahedronGeometry(1).scale(0.05, 0.2 + roll() * 0.1, 0.035), GOLD, { at: [sin(a) * far, cos(a) * far, s], to: [sin(a) * 0.4, 0.5, 1] }, 'glow');
  }
  // The trident at the end of its tail.
  const tip = LONG - 0.15, prong = (long: number, wide: number, x: number, z: number, to: Spot, seed: number) => c.add(spine, crystal(long, wide, seed, 4, 0.3), GOLD, { at: [x, 0, z], to, size: [1, 1, 0.55] }, 'glow');
  prong(1.95, 0.2, 0, tip, [0, 0, 1], 61);
  for (const side of [-1, 1]) { prong(1.25, 0.15, side * 0.1, tip + 0.1, [side * 0.75, 0, 1], 62); prong(0.8, 0.12, side * 0.62, tip + 0.62, [side * 0.12, 0, 1], 63); prong(0.62, 0.1, side * 0.1, tip, [side, 0, -0.45], 64); prong(0.4, 0.08, side * 0.06, tip - 0.5, [side, 0, 0.5], 65); }

  head(c);
  for (const side of ['L', 'R'] as const) { leg(c, ['arm', 'fore', 'hand'].map(n => n + side), side === 'L' ? -4 : 4, side === 'L' ? -1 : 1); leg(c, ['leg', 'shin', 'foot'].map(n => n + side), side === 'L' ? -8 : 8, side === 'L' ? -1 : 1); }
  return c.build();
}

/** The plates of its belly. Each one overlaps the next. */
function scutes(from: number, to: number): THREE.BufferGeometry {
  const spots: number[] = [], t: number[] = [], across = 6, half = 1.05;
  const corner = (s: number, i: number, out: number): Spot => { const a = PI + ((i / across) * 2 - 1) * half, r = girth(s) * out + 0.03; return [sin(a) * r, cos(a) * r, s]; };
  for (let s = from; s < to; ) {
    const next = s + 0.2 + girth(s) * 0.42;
    for (let i = 0; i < across; i++) {
      const [a, b, x, y, u, v] = [corner(s, i, 1.05), corner(s, i + 1, 1.05), corner(next, i, 1.17), corner(next, i + 1, 1.17), corner(next, i, 0.98), corner(next, i + 1, 0.98)];
      spots.push(...a, ...x, ...b, ...b, ...x, ...y, ...x, ...u, ...y, ...y, ...u, ...v);
      t.push(0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1);
    }
    s = next;
  }
  // Every face must look away from the middle of the body, or back along it.
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(t, 1));
  return g;
}

/** A broad glaring head: black horns that rise like a lyre, a crown of gold, spikes down its cheeks, and fire behind its teeth. */
function head(c: Clay) {
  const on = 'head', dark = shaded(0x1d0d13, 0x4a1420, 0x8c2430, 0.25), roll = dice(57);
  c.add(on, rock(0.56, 0.42, 0.62, 3, 24), dark, { at: [0, 6.06, -0.1] });
  c.add(on, rock(0.34, 0.22, 0.66, 5, 22, 3), CRIMSON, { at: [0, 5.96, -0.92], turn: [-0.1, 0, 0] }); // the snout
  c.add(on, rock(0.29, 0.17, 0.24, 7, 16, 3), dark, { at: [0, 5.93, -1.46] });
  for (let i = 0; i < 5; i++) c.add(on, plate([[-0.16, 0.12], [0.16, 0.12], [0.11, -0.14], [0, -0.24], [-0.11, -0.14]], 0.1, 0.05), i % 2 ? dark : BLACK, { at: [0, 6.46 - i * 0.085, -0.2 - i * 0.25], turn: [1.18, 0, 0], size: 1.3 - i * 0.12 }); // scales down its brow
  for (const side of [-1, 1]) {
    const s = (points: [number, number][]) => points.map(([x, y]) => [x * side, y] as [number, number]);
    c.add(on, plate(s([[0.02, 0.02], [0.2, 0.16], [0.56, 0.42], [0.5, 0.16], [0.3, -0.03]]), 0.14, 0.2), BLACK, { at: [side * 0.12, 6.16, -0.74], turn: [-0.45, side * -0.55, 0] }); // a heavy brow
    c.add(on, new THREE.OctahedronGeometry(0.15).scale(1.5, 0.55, 0.7), blend([[0, 0xffe98a], [1, 0xffb02a]], 0), { at: [side * 0.36, 6.15, -0.7], turn: [0, side * -0.65, side * 0.42] }, 'glow');
    c.add(on, new THREE.OctahedronGeometry(0.05).scale(1.2, 0.7, 1), EMBER, { at: [side * 0.13, 5.98, -1.67] }, 'glow');
    c.add(on, plate(s([[0, 0.26], [0.4, 0.3], [0.62, 0.02], [0.4, -0.28], [0.1, -0.2]]), 0.12, 0.16), CRIMSON, { at: [side * 0.3, 5.88, -0.45], turn: [0.1, side * -1.0, 0] }); // its cheek
    // Horns, spikes and its crown.
    c.add(on, horn(curve([0, 0, 0], [side * 0.42, 0.28, 0.3], [side * 0.86, 0.95, 0.5], [side * 0.92, 1.75, 0.42], [side * 0.66, 2.5, 0.2]), 0.23, { ridges: 8, rings: 22, sides: 7, blunt: 0.85 }), HORN, { at: [side * 0.32, 6.3, 0.02] }, 'trim');
    for (let i = 0; i < 4; i++) c.add(on, horn(curve([0, 0, 0], [side * 0.42, 0.02, 0.18], [side * (0.95 - i * 0.12), 0.2 - i * 0.04, 0.32 + i * 0.05]), 0.12 - i * 0.015, { rings: 6, sides: 5 }), i % 2 ? HORN : blend([[0, 0x4a1420], [0.6, 0x1d0d13], [1, 0xff7a22]]), { at: [side * 0.46, 6.18 - i * 0.17, -0.02 - i * 0.12] }, 'trim');
    for (let i = 0; i < 4; i++) c.add(on, horn(curve([0, 0, 0], [side * (0.12 + i * 0.07), 0.3, 0.32], [side * (0.2 + i * 0.16), 0.42 + i * 0.06, 0.85], [side * (0.34 + i * 0.2), 0.8 - i * 0.06, 1.35 - i * 0.15]), 0.095 - i * 0.008, { rings: 8, sides: 4, ridges: 3 }), GOLD, { at: [side * (0.08 + i * 0.12), 6.42 - i * 0.03, -0.42 + i * 0.1] }, 'glow');
    c.add(on, tube(curve([side * 0.1, 6.36, -0.75], [side * 0.3, 6.28, -0.6], [side * 0.52, 6.36, -0.25], [side * 0.56, 6.6, 0.1]), { rings: 8, sides: 4, radius: t => 0.045 * (1 - t * 0.5) }), GOLD, {}, 'trim');
    c.add(on, fin([[1.0, 0.85], [1.35, 1.25], [1.72, 1.1], [2.05, 0.95], [2.4, 0.6]].map(([a, r]) => [a * side, r] as [number, number]), { sag: 0.68, curl: -0.12 }), blend([[0, 0x2a0b15], [0.55, 0x8c2018], [1, 0xff7a22]]), { at: [side * 0.42, 5.95, 0.12], turn: [0, side * 0.35, 0] }); // an ember frill
    for (let i = 0; i < 5; i++) c.add(on, crystal(i === 0 ? 0.36 : 0.19, i === 0 ? 0.055 : 0.04, i + 80, 4, 0.2), IVORY, { at: [side * (0.2 + i * 0.03), 5.84, -1.55 + i * 0.21], to: [side * 0.15, -1, -0.05] }, 'trim');
    for (let i = 0; i < 4; i++) c.add('jaw', crystal(i === 0 ? 0.32 : 0.17, 0.042, i + 90, 4, 0.2), IVORY, { at: [side * (0.15 + i * 0.03), 5.75, -1.42 + i * 0.22], to: [side * 0.2, 1, 0] }, 'trim');
    for (let i = 0; i < 3; i++) c.add('jaw', blade(0.75 - i * 0.12, 0.2, { bend: 0.1, parts: 2 }), HAIR, { at: [side * (0.1 + i * 0.09), 5.62, -0.75 + i * 0.22], to: [side * (0.15 + i * 0.25), -1, 0.65] });
  }
  for (let i = 0; i < 22; i++) { // the mane round its head
    const a = ((i + 0.5) / 22 - 0.5) * PI * 1.35, r = 0.42;
    c.add(on, blade(1.15 + roll() * 0.6, 0.38, { bend: -0.25 + roll() * 0.4, parts: 3, sweep: (roll() - 0.5) * 0.4 }), HAIR, { at: [sin(a) * r, 6.05 + cos(a) * r * 0.8, 0.18 + (i % 2) * 0.16], to: [sin(a) * 1.05, cos(a) * 0.85, 0.85 - (i % 2) * 0.2] });
  }
  c.add('jaw', rock(0.27, 0.12, 0.6, 9, 20, 3), dark, { at: [0, 5.68, -0.86] });
  c.add('jaw', rock(0.22, 0.09, 0.5, 11, 16, 3), CREAM, { at: [0, 5.6, -0.8] });
  c.add('jaw', new THREE.IcosahedronGeometry(0.3, 1).scale(0.7, 0.28, 1.5), EMBER, { at: [0, 5.78, -0.72] }, 'glow'); // the fire in its throat
  c.add(on, new THREE.IcosahedronGeometry(0.28, 1).scale(0.8, 0.3, 1.7), blend([[0, 0xffd45a], [1, 0xff6a1a]], 0), { at: [0, 5.83, -0.75] }, 'glow');
}

/** A strong leg: crimson at the top with gold scales, then black, with three claws in front. It is made hanging down. */
function leg(c: Clay, [top, low, paw]: string[], x: number, side: -1 | 1) {
  c.add(top, rock(0.4, 0.56, 0.48, 3 + side, 20), CRIMSON, { at: [x, 2.75, 0.02] });
  c.add(top, tube(curve([x, 2.8, 0.05], [x, 2.4, 0.03], [x, 2.02, 0]), { rings: 5, sides: 7, radius: t => 0.32 - t * 0.1 }), CRIMSON);
  for (let i = 0; i < 4; i++) c.add(top, plate([[-0.17, 0.08], [0.17, 0.08], [0, -0.2]], 0.07, 0.04), GOLD, { at: [x + side * 0.36, 2.98 - i * 0.2, -0.05], turn: [0, side * -PI / 2, 0], size: 1.1 - i * 0.14 }, 'trim');
  c.add(low, tube(curve([x, 2.12, 0], [x, 1.7, -0.02], [x, 1.2, 0]), { rings: 6, sides: 7, radius: t => 0.23 - t * 0.09 + (t < 0.2 ? 0.04 : 0) }), BLACK);
  c.add(low, tube(curve([x + side * 0.1, 2.15, -0.2], [x + side * 0.17, 1.8, -0.13], [x + side * 0.08, 1.35, -0.14]), { rings: 6, sides: 4, radius: t => 0.035 * (1 - t) + 0.008 }), GOLD, {}, 'trim');
  c.add(low, blade(0.55, 0.22, { bend: 0.1, parts: 2 }), HAIR, { at: [x, 1.9, 0.15], to: [0, -0.35, 1] });
  c.add(paw, rock(0.2, 0.12, 0.26, 7 + side, 16, 3), BLACK, { at: [x, 1.05, -0.08] });
  for (let i = 0; i < 4; i++) {
    const back = i === 3, a = back ? PI : (i - 1) * 0.5, dir: Spot = [sin(a) * 0.4, 0, -cos(a) * 0.4];
    if (!back) c.add(paw, rock(0.075, 0.08, 0.2, 11 + i, 12, 3), BLACK, { at: [x + dir[0] * 0.75, 1.02, dir[2] * 0.75 - 0.08], turn: [0, -a, 0] });
    c.add(paw, horn(curve([0, 0, 0], [dir[0] * 0.5, 0.07, dir[2] * 0.5], [dir[0] * 0.95, -0.12, dir[2] * 0.95]), 0.065, { rings: 5, sides: 4 }), shaded(0x3a3438, 0x83777a, 0xd9cfc6), { at: [x + dir[0] * (back ? 0.4 : 1.1), 1.04, dir[2] * (back ? 0.4 : 1.1) - 0.08] }, 'trim');
  }
}
