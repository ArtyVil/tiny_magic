import * as THREE from 'three';
import { ahead, angleTo, distance } from '../../game/combat';
import { LANE_HALF, LANE_LENGTH, WARNING, breathOf, lanesOf, type Golem } from '../../game/golem';
import { MOST_SAPLINGS, SAPLING_ROOTS } from '../../game/mechanics';
import { boulder, flat, mesh } from '../models';
import type { SpellView } from '../spell-view';
import { clamp01, ease, groundMark, settle, type BossFrame, type BossView } from './boss';
import { Clay, blade, crack, crystal, curve, dice, horn, lerp, lit, loop, plain, rock, shaded, swirl, topped, tube, type Line, type Paint, type Spot } from './clay';
import { DANGER, edged, warning } from '../warnings';

const { sin, cos, PI, max, min, abs } = Math;
const BARK = shaded(0x4a2c44, 0x9a6442, 0xe2b070, 0.3), MOSSY = topped(BARK, 0x3c8a3c, 0xb8dc48, 0.45, 0.6), OLD = shaded(0x605878, 0xb4a898, 0xf4e8cc, 0.3), CLAW = shaded(0x74505c, 0xc89c64, 0xfae0a8), DEEP = plain(0x2c1c38);
/** Painted pale, because the light in it changes its colour. */
const LIGHT = plain(0xffffff, 0.12), SOFT = plain(0xb9d8a8, 0.3), LEAF = shaded(0x6f7a68, 0xc2ccb4, 0xffffff, 0.45);

/** Leaves turn as the tree is hurt: green, then gold at half health, then red. Withered once it has fallen. */
const [GREEN, GOLDEN, RED, WITHERED] = [0x6fbf48, 0xffc22e, 0xe8502c, 0x6b5546].map(c => new THREE.Color(c));
const CALM = new THREE.Color(0xa8ff5e), ANGRY = new THREE.Color(0xff9a3a);
const MOST_LANES = 5, SPIKES = 11, SPIKE_SECONDS = 1, PODS = 7;

/** The ancient tree: a beast of twisted wood with a glowing heart behind its ribs, great curled antlers over a mane of old bark, a small forest on its back, and circles of runes on its arms. Its feet are roots. About 8 units tall, facing -z. */
export class TreeView implements BossView {
  readonly root = new THREE.Group();
  readonly body: THREE.Group;
  readonly skin: THREE.MeshLambertMaterial;
  private readonly made = sculpt();
  private readonly pose = { swing: 0.4, right: 0.4, out: 0.3, bend: 0.9, lean: 0.1, nod: 0.1, jaw: 0.1, grip: 0.2, wither: 0 };
  private readonly lanes: { group: THREE.Group; whole: ReturnType<typeof groundMark>; fill: ReturnType<typeof groundMark> }[] = [];
  /** The roots that burst up along the lanes, and how long ago they did. */
  private readonly spikes = new THREE.InstancedMesh(thorn(), lit(), MOST_LANES * SPIKES);
  private burst = { at: 9, lanes: [] as number[], x: 0, z: 0 };
  private readonly saplings: { group: THREE.Group; plant: THREE.Group; ring: ReturnType<typeof groundMark>; feed: ReturnType<typeof groundMark> }[] = [];
  private readonly place = new THREE.Object3D();
  private readonly mouth = new THREE.Vector3();
  private lastFlinch = 0;

  constructor() {
    this.body = this.made.root;
    this.skin = this.made.skin;
    this.root.add(this.body);

    // Marks for the root lanes: the whole lane at once, and a fill that runs out along it as the roots come.
    for (let i = 0; i < MOST_LANES; i++) {
      const strip = () => edged(new THREE.PlaneGeometry(LANE_HALF * 2, LANE_LENGTH, 8, 40), 8, 40).rotateX(-PI / 2).translate(0, 0, -LANE_LENGTH / 2);
      const group = new THREE.Group(), whole = warning(strip(), 0xffa40a), fill = warning(strip(), DANGER.tree);
      whole.position.y = 0.06;
      fill.position.y = 0.075;
      group.add(whole, fill);
      this.lanes.push({ group, whole, fill });
      this.root.add(group);
    }
    this.spikes.castShadow = true;
    this.spikes.frustumCulled = false;
    this.root.add(this.spikes);
    for (let i = 0; i < MOST_SAPLINGS; i++) this.saplings.push(this.makeSapling(i));
  }

  private makeSapling(seed: number) {
    const group = new THREE.Group(), plant = new THREE.Group();
    plant.add(mesh(new THREE.CylinderGeometry(0.07, 0.13, 1, 5), flat(0x7d5a3f), 0, 0.5));
    plant.add(mesh(boulder(0.46, 0.4, seed + 3), flat(0x9be04e)), mesh(boulder(0.3, 0.4, seed + 9), flat(0x6fc04a), 0.24, 0.92, 0.1), mesh(new THREE.OctahedronGeometry(0.15), flat(0xeaff8a, 1), 0, 1.72));
    plant.children[1].position.y = 1.2;
    for (const side of [-1, 1]) {
      const leaf = mesh(new THREE.ConeGeometry(0.13, 0.6, 4).scale(1, 1, 0.4), flat(0x9be04e), side * 0.26, 0.5);
      leaf.rotation.z = side * -1.1;
      plant.add(leaf);
    }
    const ring = groundMark(new THREE.RingGeometry(1.05, 1.25, 28).rotateX(-PI / 2), 0xd8ff5a, 0.7), feed = groundMark(new THREE.PlaneGeometry(0.22, 1).rotateX(-PI / 2).translate(0, 0, -0.5), 0xb6f04a, 0.5);
    ring.position.y = 0.07;
    group.add(plant, ring);
    group.visible = feed.visible = false;
    this.root.add(group, feed);
    return { group, plant, ring, feed };
  }

  draw({ g, dt, clock, warned, flinch, won, paused, spells }: BossFrame): void {
    const warning = g.state === 'warn', striking = g.state === 'attack', health = clamp01(g.hp / g.maxHp), breath = sin(clock * 1.2);
    const to = { swing: 0.12 + breath * 0.05, right: 0.3 - breath * 0.05, out: 0.36 + sin(clock * 0.9) * 0.04, bend: 0.62, lean: 0.12 + breath * 0.015, nod: 0.12, jaw: 0.12, grip: 0.25 + breath * 0.1, wither: 0 };
    if (won) Object.assign(to, { swing: 0.55, right: 0.75, out: 0.12, bend: 0.15, lean: 0.62, nod: 0.75, jaw: 0.3, grip: 0.1, wither: 1 });
    else if (g.state === 'held') Object.assign(to, { out: 1.1, bend: 0.4, lean: sin(clock * 14) * 0.06, jaw: 0.7, grip: 0.9 });
    else if (g.attack === 'slam') Object.assign(to, warning ? { swing: 2.75 + sin(clock * 30) * 0.02, right: 2.75, out: 0.3, bend: 0.5, lean: -0.2, nod: 0.3, jaw: 0.5, grip: 1 } : { swing: 1.0, right: 1.0, out: 0.05, bend: 0.12, lean: 0.62, nod: -0.3, jaw: 0.9, grip: 1 });
    else if (g.attack === 'throw') Object.assign(to, warning ? { swing: 0.2, right: 2.3, out: 0.4, bend: 1.2, lean: -0.15, jaw: 0.4, grip: 0.9 } : { swing: 0.1, right: 1.1, out: 0.2, bend: 0.1, lean: 0.4, jaw: 0.7, grip: 0 });
    else if (g.attack === 'breath') Object.assign(to, warning ? { swing: 0.3, right: 0.3, out: 1.25, bend: 0.9, lean: -0.22, nod: -0.25, jaw: 0.4 + warned * 0.5, grip: 0 } : { swing: 0.1, right: 0.1, out: 1.05, bend: 0.5, lean: 0.42, nod: 0.02, jaw: 1.2, grip: 0 });
    else if (g.attack === 'roots') Object.assign(to, warning ? { swing: 0.92, right: 0.92, out: 0.22, bend: 0.05, lean: 0.62 + sin(clock * 34) * 0.012, nod: -0.4, jaw: 0.5, grip: 0.6 } : { swing: 1.7, right: 1.7, out: 0.7, bend: 0.7, lean: -0.1, jaw: 1, grip: 0.8 }); // both hands in the ground
    settle(this.pose, to, ease(striking ? 20 : won ? 2.5 : 7, dt));

    const { bone, glow, leaf } = this.made, p = this.pose;
    this.body.position.set(g.x, 0, g.z);
    this.body.rotation.y = -g.angle;
    bone.torso.rotation.set(-p.lean + flinch * 0.08, sin(clock * 0.5) * 0.04, sin(clock * 0.9) * 0.015);
    bone.head.rotation.set(-p.nod + p.lean * 0.55, sin(clock * 0.6) * 0.12 * (1 - p.wither), sin(clock * 0.45) * 0.04);
    bone.jaw.rotation.x = -p.jaw * 0.5;
    for (const [n, side, swing] of [['L', -1, p.swing], ['R', 1, p.right]] as const) {
      bone[`arm${n}`].rotation.set(swing, 0, side * p.out);
      bone[`fore${n}`].rotation.set(p.bend, 0, side * -0.12);
      bone[`hand${n}`].rotation.set(p.grip * 0.7, 0, 0);
      bone[`ring${n}`].rotation.y = side * clock * (0.6 + warned * 2);
    }
    bone.back.scale.setScalar(1 - p.wither * 0.22 + sin(clock * 1.6) * 0.01 + flinch * 0.03);
    bone.heart.scale.setScalar(won ? 0.7 : 1 + max(0, sin(clock * 2.6)) * 0.07 + warned * 0.15);
    const swell = g.attack === 'throw' && warning ? 1 + warned * 1.5 : 1;
    for (let i = 0; i < PODS; i++) { bone[`pod${i}`].scale.setScalar(swell); bone[`pod${i}`].rotation.x = sin(clock * 1.7 + i) * 0.15; }
    if (health > 0.5) leaf.color.copy(GOLDEN).lerp(GREEN, clamp01((health - 0.5) * 2.4));
    else leaf.color.copy(RED).lerp(GOLDEN, health * 2);
    leaf.color.lerp(WITHERED, p.wither);
    glow.color.copy(g.enraged ? ANGRY : CALM).multiplyScalar(won ? 0.16 : 0.85 + sin(clock * 2.6) * 0.08 + warned * 0.4);

    if (!paused) {
      const color = leaf.color.getHex();
      if (flinch > this.lastFlinch) spells.scatter(g.x, 5.6, g.z, 16, { colors: [color, 0xd8f0a0], width: 3.6, speed: 2.4, size: 0.2, life: 1.7, pull: -2.2 }); // a hit shakes leaves loose
      else if (!won) spells.scatter(g.x, 5.2, g.z, 3 * dt, { colors: [color], width: 4.4, speed: 0.7, size: 0.16, life: 3, pull: -0.9 });
      if (g.burnLeft > 0 && !won) spells.scatter(g.x, 5.2, g.z, 90 * dt, { colors: [0xff8a2a, 0xffd36a], width: 3.6, speed: 0.8, size: 0.42, life: 0.8, pull: 3 });
      if (g.attack === 'breath' && striking && !won) {
        bone.head.localToWorld(this.mouth.set(0, -0.6, -1.4));
        spells.flame(this.mouth, g.angle, breathOf(g.boss).range, dt, { colors: [0xf4ee6a, 0xc4ea52], spread: 0.95 });
      }
    }
    this.lastFlinch = flinch;
    this.drawRoots(g, dt, warned, spells, paused);
    this.drawSaplings(g, clock, dt, spells, paused, won);
  }

  private drawRoots(g: Golem, dt: number, warned: number, spells: SpellView, paused: boolean) {
    const ways = lanesOf(g), shown = g.attack === 'roots' && g.state === 'warn';
    this.lanes.forEach(({ group, whole, fill }, i) => {
      group.visible = shown && i < ways.length;
      if (!group.visible) return;
      group.position.set(g.x, 0, g.z);
      group.rotation.y = -ways[i];
      whole.material.opacity = 0.35 + warned * 0.25;
      fill.scale.z = max(0.01, warned);
      fill.material.opacity = 0.65;
    });
    const b = this.burst;
    if (g.attack === 'roots' && g.state === 'attack' && b.at > WARNING.roots / 2) {
      Object.assign(b, { at: 0, lanes: ways, x: g.x, z: g.z });
      if (!paused) for (const way of ways) for (let far = 2; far < LANE_LENGTH; far += 2) {
        const spot = ahead(g, way, far);
        spells.scatter(spot.x, 0.3, spot.z, 5, { colors: [0x6b4a34, 0x9a7a52], width: 0.8, speed: 5, size: 0.22, life: 0.6, pull: -9 });
      }
    }
    b.at += dt;
    this.spikes.visible = b.at < SPIKE_SECONDS;
    if (!this.spikes.visible) return;
    this.spikes.count = b.lanes.length * SPIKES;
    b.lanes.forEach((way, i) => {
      for (let n = 0; n < SPIKES; n++) {
        const far = 1.9 + n * 1.2, wild = sin(i * 7 + n * 13), spot = ahead(b, way, far), up = clamp01((b.at * 60 - far) * 0.5) * clamp01((SPIKE_SECONDS - b.at) / 0.35);
        this.place.position.set(spot.x + wild * 0.35, -0.1, spot.z + cos(i * 5 + n * 11) * 0.35);
        this.place.rotation.set(wild * 0.45, n, cos(n * 9) * 0.45);
        this.place.scale.set(1, max(0.01, up * (1.5 + wild * 0.45)), 1);
        this.place.updateMatrix();
        this.spikes.setMatrixAt(i * SPIKES + n, this.place.matrix);
      }
    });
    this.spikes.instanceMatrix.needsUpdate = true;
  }

  /** Each sapling grows for a while. Once it has rooted, light runs along the ground from it to the tree. */
  private drawSaplings(g: Golem, clock: number, dt: number, spells: SpellView, paused: boolean, won: boolean) {
    this.saplings.forEach(({ group, plant, ring, feed }, i) => {
      const s = won ? undefined : g.saplings?.[i], feeding = !!s && s.age >= SAPLING_ROOTS && g.burnLeft <= 0;
      group.visible = !!s;
      feed.visible = feeding;
      if (!s) return;
      group.position.set(s.x, 0, s.z);
      const grown = clamp01(s.age / SAPLING_ROOTS);
      plant.scale.setScalar(0.25 + grown * 0.85 + (feeding ? sin(clock * 5 + i) * 0.05 : 0));
      plant.rotation.set(sin(clock * 2 + i) * 0.08, i * 1.7, cos(clock * 1.7 + i) * 0.08);
      ring.material.opacity = 0.45 + sin(clock * 5 + i) * 0.25;
      if (!feeding) return;
      const far = distance(s, g) - 1.5, way = angleTo(s, g);
      feed.position.set(s.x, 0.065, s.z);
      feed.rotation.y = -way;
      feed.scale.z = far;
      feed.material.opacity = 0.35 + sin(clock * 6 + i) * 0.2;
      if (!paused) spells.scatter(s.x, 0.7, s.z, 9 * dt, { colors: [0xd8ff5a, 0x9be04e], width: 0.4, speed: 0.4, size: 0.2, life: far / 6, pull: 0, vx: sin(way) * 6, vz: -cos(way) * 6 });
    });
  }
}

/** A root that bursts out of the ground, one unit tall. */
function thorn(): THREE.BufferGeometry {
  const c = new Clay({ all: { at: [0, 0, 0] } });
  c.add('all', horn(curve([0, 0, 0], [0.12, 0.35, 0.04], [-0.04, 0.7, 0], [0.14, 1, 0.05]), 0.24, { rings: 6, sides: 5, ridges: 2 }), BARK);
  c.add('all', horn(curve([0.05, 0, 0], [-0.22, 0.25, 0.08], [-0.26, 0.6, 0.14]), 0.13, { rings: 4, sides: 4 }), OLD);
  return c.cast();
}

const PODS_AT: Spot[] = [[-1.95, 5.75, -0.85], [1.95, 5.75, -0.85], [-1.35, 6.9, -0.7], [1.35, 6.9, -0.7], [-1.75, 4.35, -0.5], [1.75, 4.35, -0.5], [0.65, 6.55, 0.75]];

function sculpt() {
  const joints: Record<string, { at: Spot; on?: string }> = {
    base: { at: [0, 0, 0] }, torso: { at: [0, 2.4, 0.25], on: 'base' }, heart: { at: [0, 3.05, -0.2], on: 'torso' }, back: { at: [0, 4.8, 0.5], on: 'torso' }, head: { at: [0, 4.95, -0.85], on: 'torso' }, jaw: { at: [0, 4.62, -1.25], on: 'head' },
  };
  for (const [n, x] of [['L', -1], ['R', 1]] as const) Object.assign(joints, { [`arm${n}`]: { at: [x * 1.4, 4.65, 0.05], on: 'torso' }, [`fore${n}`]: { at: [x * 1.85, 3.2, 0.05], on: `arm${n}` }, [`ring${n}`]: { at: [x * 1.95, 2.35, 0], on: `fore${n}` }, [`hand${n}`]: { at: [x * 2.0, 1.55, 0], on: `fore${n}` } });
  PODS_AT.forEach((at, i) => { joints[`pod${i}`] = { at, on: i < 4 ? 'head' : i < 6 ? 'torso' : 'back' }; });
  const c = new Clay(joints), roll = dice(41);

  /** Long splinters of bark along a limb, with their points standing off it. */
  const splinters = (on: string, line: THREE.Curve<THREE.Vector3>, r: (t: number) => number, count: number, long: number, paint: Paint = BARK, down = 1) => {
    for (let i = 0; i < count; i++) {
      const t = 0.08 + (i / count) * 0.8, a = i * 2.4 + roll() * 0.5, at = line.getPointAt(t), way = line.getTangentAt(t).multiplyScalar(down), side = new THREE.Vector3(1, 0, 0).cross(way).normalize(), other = way.clone().cross(side), out = side.multiplyScalar(cos(a)).add(other.multiplyScalar(sin(a)));
      const l = long * (0.7 + roll() * 0.7);
      c.add(on, crystal(l, 0.2 + roll() * 0.08, i + 7, 5, 0.75), paint, { at: at.clone().addScaledVector(out, r(t) * 0.86).toArray(), to: way.clone().addScaledVector(out, 0.2 + roll() * 0.22).toArray(), size: [1, 1, 0.7] });
    }
  };

  // Two great legs that end in roots.
  for (const side of [-1, 1] as const) {
    const line = curve([side * 0.45, 2.75, 0.3], [side * 1.05, 1.95, 0.0], [side * 1.35, 1.0, -0.05], [side * 1.5, 0.0, 0.1]), r = (t: number) => 0.52 + sin(t * PI) * 0.16 + max(0, t - 0.8) * 0.9;
    const thigh = c.add('base', tube(line, { rings: 10, sides: 9, radius: (t, a) => r(t) * (1 + 0.1 * sin(a * 4 + t * 5)) }), MOSSY);
    splinters('base', line, r, 13, 1.0, MOSSY, -1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + 0.3, far = 1.15 + roll() * 0.5, wild = (roll() - 0.5) * 0.5;
      c.add('base', horn(curve([0, 0.42, 0], [sin(a) * 0.55, 0.3, -cos(a) * 0.55], [sin(a + wild) * far * 0.8, 0.07, -cos(a + wild) * far * 0.8], [sin(a + wild) * far * 1.25, -0.1, -cos(a + wild) * far * 1.25]), 0.26, { rings: 8, sides: 6, ridges: 3, blunt: 0.8 }), i % 2 ? BARK : MOSSY, { at: [side * 1.5, 0, 0.1] });
    }
    // A circle of runes on one thigh, and light in the cracks of both.
    if (side > 0) c.draw('base', { on: [thigh], lines: rune(0.42), width: 0.05, at: [1.15, 1.6, -0.5], out: [0.25, 0.1, -1], lift: 0.16 }, LIGHT, 'glow');
    else c.draw('base', { on: [thigh], lines: crack(0, 0.5, -1.6, 1.4, 5, 2), width: 0.055, at: [-1.15, 1.6, -0.5], out: [-0.25, 0.1, -1], lift: 0.05 }, LIGHT, 'glow');
  }

  // The trunk is woven from living wood that twists up from its hips, open at the front where its heart is.
  c.add('base', rock(0.95, 0.5, 0.62, 3, 22), BARK, { at: [0, 2.35, 0.3] });
  c.add('torso', tube(curve([0, 2.2, 0.35], [0, 3.1, 0.42], [0, 4.2, 0.3]), { rings: 6, sides: 8, radius: t => 0.42 + t * 0.4 }), DEEP);
  c.add('torso', rock(1.25, 0.72, 0.78, 5, 26, 2.4), MOSSY, { at: [0, 4.45, 0.15] });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2, twist = 0.75 + roll() * 0.3, spot = (y: number, turn: number, r: number): Spot => [sin(a + turn) * r, y, 0.3 - cos(a + turn) * r * 0.92];
    if (abs(((a + twist * 0.5 + PI) % (PI * 2)) - PI) < 0.42) continue; // the heart shows here
    c.add('torso', tube(curve(spot(2.0, 0, 0.72), spot(2.8, twist * 0.45, 0.66), spot(3.5, twist * 0.8, 0.82), spot(4.3, twist, 1.05)), { rings: 8, sides: 5, radius: t => 0.17 + sin(t * PI) * 0.06 }), i % 3 ? BARK : OLD);
  }
  c.add('heart', new THREE.IcosahedronGeometry(0.46, 1).scale(0.95, 1.15, 0.8), LIGHT, { at: [0, 3.02, -0.14] }, 'glow');
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) { // its ribs
    const y = 3.95 - i * 0.36, wide = 0.95 - i * 0.07;
    c.add('torso', horn(curve([side * wide, y + 0.25, 0.25], [side * wide * 1.02, y + 0.12, -0.3], [side * wide * 0.62, y - 0.04, -0.68], [side * 0.1, y - 0.18 + (i % 2) * 0.06, -0.72 + i * 0.03]), 0.14, { rings: 9, sides: 5, ridges: 2, blunt: 0.6 }), i % 2 ? OLD : BARK);
  }
  for (let i = 0; i < 9; i++) c.add('torso', new THREE.OctahedronGeometry(1).scale(0.03, 0.1 + roll() * 0.07, 0.03), LIGHT, { at: [(roll() - 0.5) * 1.5, 3.3 + roll() * 1.3, -0.62], turn: [0, 0, roll() - 0.5] }, 'glow'); // sparks in the bark
  for (const side of [-1, 1]) for (let i = 0; i < 2; i++) c.add('torso', horn(curve([side * 0.7, 2.6 + i * 0.25, 0.1], [side * 1.25, 2.75 + i * 0.3, -0.1], [side * 1.5, 3.2 + i * 0.35, -0.2], [side * 1.32, 3.5 + i * 0.35, -0.3]), 0.12, { rings: 8, sides: 5 }), OLD); // branches at its hips

  for (const side of [-1, 1] as const) {
    const n = side < 0 ? 'L' : 'R', x = (v: number) => side * v;
    const upper = curve([x(1.2), 4.75, 0.08], [x(1.6), 4.1, 0.08], [x(1.85), 3.2, 0.05]), lower = curve([x(1.85), 3.35, 0.06], [x(1.93), 2.6, 0.02], [x(2.0), 1.6, 0]), wide = (t: number) => 0.38 + sin(min(1, t * 1.25) * PI) * 0.22;
    c.add(`arm${n}`, rock(0.62, 0.55, 0.6, side + 9, 20), MOSSY, { at: [x(1.35), 4.7, 0.08] });
    c.add(`arm${n}`, tube(upper, { rings: 7, sides: 8, radius: (t, a) => 0.42 - t * 0.08 + 0.04 * sin(a * 3 + t * 6) }), BARK);
    splinters(`arm${n}`, upper, () => 0.36, 9, 0.8, MOSSY, -1);
    const sleeve = c.add(`fore${n}`, tube(lower, { rings: 9, sides: 9, radius: (t, a) => wide(t) * (1 + 0.08 * sin(a * 4 + t * 4)) }), BARK);
    splinters(`fore${n}`, lower, wide, 15, 0.95, BARK, -1);
    c.draw(`fore${n}`, { on: [sleeve], lines: rune(0.36, side), width: 0.05, at: [x(2.0), 2.55, -0.45], out: [side * 0.35, 0, -1], lift: 0.2 }, LIGHT, 'glow');
    for (let i = 0; i < 2; i++) c.add(`ring${n}`, tube(new THREE.CatmullRomCurve3(Array.from({ length: 22 }, (_, k) => { const a = (k / 21) * PI * 1.45 + i * PI; return new THREE.Vector3(sin(a) * 0.84, sin(a + 0.6) * 0.3 + (i - 0.5) * 0.34, cos(a) * 0.84); })), { rings: 24, sides: 3, radius: t => 0.032 * sin(t * PI) + 0.003 }), LIGHT, { at: [x(1.95), 2.35, 0] }, 'glow'); // light that circles its arm
    // A hand of roots with long hooked claws.
    c.add(`hand${n}`, rock(0.38, 0.34, 0.3, side + 15, 18, 3), BARK, { at: [x(2.02), 1.35, -0.02] });
    for (let i = 0; i < 5; i++) {
      const thumb = i === 4, fx = thumb ? 1.62 : 1.72 + i * 0.2, fz = thumb ? -0.18 : -0.08, reach = thumb ? 0.7 : 1 - abs(i - 1.5) * 0.08, spread = thumb ? -0.22 : (i - 1.5) * 0.1;
      c.add(`hand${n}`, tube(curve([x(fx), 1.25, fz], [x(fx + spread * 0.6), 0.95, fz - 0.16 * reach], [x(fx + spread), 0.72, fz - 0.2 * reach]), { rings: 4, sides: 5, radius: t => 0.12 - t * 0.02 }), i % 2 ? BARK : OLD);
      c.add(`hand${n}`, horn(curve([x(fx + spread), 0.78, fz - 0.2 * reach], [x(fx + spread * 1.2), 0.48, fz - 0.3 * reach], [x(fx + spread * 1.2), 0.18, fz - 0.62 * reach]), 0.115, { rings: 6, sides: 5, blunt: 0.75 }), CLAW, {}, 'trim');
    }
  }
  forest(c);
  head(c);
  PODS_AT.forEach((at, i) => c.add(`pod${i}`, new THREE.OctahedronGeometry(0.16).scale(0.8, 1.4, 0.8), LIGHT, { at: [at[0], at[1] - 0.2, at[2]] }, 'glow'));
  return c.build();
}

/** A circle of runes, with a bent sign in it. */
const rune = (r: number, way = 1): Line[] => [loop(0, 0, r, 26).slice(0, 23), loop(0, 0, r * 0.78, 22).slice(3), [[-r * 0.45, -r * 0.35], [-r * 0.2, r * 0.42], [0, r * 0.02], [r * 0.22, r * 0.42], [r * 0.42, -r * 0.35]].map(([x, y]) => [x * way, y] as [number, number]), swirl(way * r * 0.72, -r * 0.7, r * 0.22, 1.2), [[-r * 0.3 * way, -r * 1.2], [-r * 0.1 * way, -r * 1.5]], [[0, -r * 1.2], [r * 0.2 * way, -r * 1.5]]];

/** What grows on its back: a mantle of leaves, ferns and three small trees. */
function forest(c: Clay) {
  const on = 'back', roll = dice(67);
  c.add(on, rock(1.35, 0.62, 0.8, 3, 24, 2.2), LEAF, { at: [0, 5.0, 0.62] }, 'leaf');
  for (const side of [-1, 1]) c.add(on, rock(0.7, 0.45, 0.62, side + 7, 18), LEAF, { at: [side * 1.15, 5.02, 0.35] }, 'leaf');
  for (let i = 0; i < 62; i++) { // long leaves that hang over its shoulders
    const a = (i / 62) * PI * 2 + roll() * 0.2, high = roll(), front = cos(a) > 0.35;
    if (front && abs(sin(a)) < 0.45) continue; // its head is there
    const r = 1.0 - high * 0.45, long = 0.85 + roll() * 0.6;
    c.add(on, blade(long, 0.3, { bend: -0.35 - roll() * 0.3, parts: 3, widest: 0.45, ridge: 0.25 }), LEAF, { at: [sin(a) * r * 1.45, 4.95 + high * 0.55, 0.5 - cos(a) * r * 0.75], to: [sin(a) * 1.1, 0.25 + high * 0.9, -cos(a) * 1.0] }, 'leaf');
  }
  for (const [x, z, tall, lean] of [[-0.75, 0.65, 1.35, -0.35], [0.65, 0.75, 1.75, 0.2], [0.05, 1.05, 1.1, 0.05]]) {
    const top: Spot = [x + lean, 5.3 + tall, z];
    c.add(on, tube(curve([x, 5.2, z], [x + lean * 0.2 + 0.12, 5.3 + tall * 0.45, z - 0.05], top), { rings: 5, sides: 5, radius: t => 0.09 - t * 0.05 }), BARK);
    for (let i = 0; i < 4; i++) { const a = i * 2.1 + x; c.add(on, rock(0.42 - i * 0.05, 0.24, 0.4 - i * 0.05, i + 21, 14), LEAF, { at: [top[0] + sin(a) * 0.32 * min(1, i), top[1] - 0.08 + i * 0.12, top[2] + cos(a) * 0.32 * min(1, i)] }, 'leaf'); }
  }
  for (let i = 0; i < 10; i++) { const a = PI * 0.55 + (i / 9) * PI * 0.9, x = sin(a - PI / 2 + 0.05) * 1.2; c.add('torso', blade(0.8 + roll() * 0.5, 0.2, { parts: 2, ridge: 0.2 }), LEAF, { at: [x, 4.35 + abs(x) * 0.15, -0.55 + abs(x) * 0.2], to: [x * 0.12, -1, -0.12], turn: [0, PI, 0] }, 'leaf'); } // moss that hangs from its chest
}

/** A narrow head held low, with a mane of splintered silver bark and two antlers that curl at their ends. */
function head(c: Clay) {
  const on = 'head', roll = dice(83);
  c.add('torso', tube(curve([0, 4.6, 0], [0, 4.85, -0.5], [0, 4.95, -0.95]), { rings: 4, sides: 7, radius: t => 0.5 - t * 0.12 }), BARK);
  c.add(on, rock(0.42, 0.38, 0.46, 3, 20), BARK, { at: [0, 5.0, -1.05] });
  c.add(on, tube(curve([0, 5.02, -1.2], [0, 4.82, -1.62], [0, 4.5, -2.02]), { rings: 5, sides: 7, up: [0, 1, 0], radius: t => 0.34 - t * 0.15 }), BARK);
  c.add(on, rock(0.19, 0.15, 0.17, 5, 14, 3), OLD, { at: [0, 4.47, -2.04] });
  for (let i = 0; i < 6; i++) c.add(on, crystal(0.5 - i * 0.045, 0.1, i + 31, 5, 0.4), i % 2 ? OLD : BARK, { at: [(i % 2 ? 1 : -1) * 0.07, 5.3 - i * 0.12, -1.02 - i * 0.16], to: [(i % 2 ? 1 : -1) * 0.25, 1, 0.1 + i * 0.05] }); // thorns down its brow
  for (const side of [-1, 1]) {
    c.add(on, new THREE.OctahedronGeometry(0.17).scale(1.4, 0.5, 0.8), LIGHT, { at: [side * 0.3, 4.96, -1.5], turn: [0.2, side * -0.5, side * 0.42] }, 'glow');
    for (let i = 0; i < 3; i++) c.add(on, tube(curve([side * 0.3, 4.98 - i * 0.05, -1.42 + i * 0.03], [side * 0.4, 5.06 - i * 0.09, -1.25], [side * 0.46, 5.12 - i * 0.16, -1.05]), { rings: 4, sides: 3, radius: t => 0.02 * (1 - t) + 0.004 }), LIGHT, {}, 'glow'); // light that leaks from its eyes
    c.add(on, crystal(0.62, 0.13, side + 41, 5, 0.5), OLD, { at: [side * 0.2, 5.06, -1.58], to: [side * 0.75, 0.55, 0.75], size: [1, 1, 0.6] }); // its brow
    c.add(on, horn(curve([side * 0.16, 4.52, -1.86], [side * 0.42, 4.4, -1.98], [side * 0.5, 4.14, -2.08], [side * 0.36, 3.98, -2.2]), 0.075, { rings: 8, sides: 5 }), CLAW, {}, 'trim'); // tusks
    // The antlers.
    const main = curve([side * 0.28, 5.25, -1.0], [side * 0.95, 5.6, -0.95], [side * 1.75, 6.2, -0.8], [side * 2.0, 7.05, -0.7], [side * 1.6, 7.8, -0.65], [side * 1.02, 7.85, -0.68], [side * 0.92, 7.42, -0.72], [side * 1.18, 7.3, -0.72]);
    c.add(on, tube(main, { rings: 26, sides: 6, radius: (t, a) => (0.25 * (1 - t) ** 0.75 + 0.012) * (1 + 0.12 * sin(a * 3 + t * 14)) }), topped(BARK, 0x9a7a52, 0xc8a878, 0.3, 0.8));
    for (const [t, to, long] of [[0.24, [side * 0.35, 1, -0.35], 0.95], [0.36, [side * 1, 0.55, -0.1], 0.85], [0.5, [side * 1, 0.35, 0.1], 0.6], [0.3, [side * -0.35, 1, 0.1], 0.6], [0.62, [side * 0.8, 1, 0], 0.55]] as [number, Spot, number][]) {
      const at = main.getPointAt(t), end = new THREE.Vector3(...to).normalize().multiplyScalar(long);
      c.add(on, horn(curve([0, 0, 0], [end.x * 0.5, end.y * 0.4, end.z * 0.5], end.toArray()), 0.11, { rings: 6, sides: 5 }), BARK, { at: at.toArray() });
    }
    for (const [from, to] of [[0.04, 0.2], [0.27, 0.42], [0.5, 0.66]]) { // light in their cracks
      const spots = Array.from({ length: 6 }, (_, i) => { const t = lerp(from, to, i / 5); return main.getPointAt(t).add(new THREE.Vector3((roll() - 0.5) * 0.08, (roll() - 0.5) * 0.08, -0.22 * (1 - t) ** 0.75)); });
      c.add(on, tube(new THREE.CatmullRomCurve3(spots), { rings: 8, sides: 3, radius: t => 0.035 * sin(t * PI) + 0.006 }), LIGHT, {}, 'glow');
    }
  }
  for (let i = 0; i < 34; i++) { // the mane
    const row = i % 2, a = ((i + 0.5) / 34 - 0.5) * PI * 1.75, long = (row ? 1.15 : 0.8) + roll() * 0.55, r = row ? 0.5 : 0.38;
    c.add(on, crystal(long, 0.12, i + 51, 4, 0.3), OLD, { at: [sin(a) * r, 4.92 + cos(a) * r * 0.8, -0.78 + row * 0.22], to: [sin(a) * 1.0, cos(a) * 0.95, 0.35 + row * 0.35], size: [1, 1, 0.6] });
  }
  c.add('jaw', rock(0.2, 0.1, 0.42, 9, 16, 3), BARK, { at: [0, 4.42, -1.62], turn: [-0.55, 0, 0] });
  c.add('jaw', new THREE.IcosahedronGeometry(0.17, 1).scale(0.85, 0.35, 1.9), SOFT, { at: [0, 4.52, -1.62], turn: [-0.6, 0, 0] }, 'glow');
  for (let i = 0; i < 6; i++) { const side = i % 2 ? 1 : -1, k = i >> 1; c.add('jaw', crystal(0.17, 0.035, i + 71, 4, 0.2), CLAW, { at: [side * 0.12, 4.42 + k * 0.08, -1.9 + k * 0.17], to: [side * 0.2, 1, 0] }, 'trim'); }
}
