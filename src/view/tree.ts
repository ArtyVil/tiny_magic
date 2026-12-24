import * as THREE from 'three';
import { ahead, angleTo, distance } from '../game/combat';
import { LANE_HALF, LANE_LENGTH, WARNING, lanesOf, type Golem } from '../game/golem';
import { MOST_SAPLINGS, SAPLING_ROOTS } from '../game/mechanics';
import { boulder, flat, mesh } from './models';
import type { SpellView } from './spell-view';

/** What a boss with its own view needs to draw one frame. `level` is how high water stands on the ground. */
export interface BossFrame { g: Golem; dt: number; clock: number; warned: number; flinch: number; won: boolean; paused: boolean; spells: SpellView }
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** A see-through shape for marks on the ground. */
export const groundMark = (shape: THREE.BufferGeometry, color: number, opacity = 0) =>
  new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));

/** Leaves turn as the tree is hurt: green, then gold at half health, then red. Withered once it has fallen. */
const LEAVES = [[0x98dc56, 0xffe04a, 0xff6a2e], [0x6cb84a, 0xffc22e, 0xe0482a], [0x4a9446, 0xe89a1e, 0xb03426]].map(turn => turn.map(c => new THREE.Color(c)));
const WITHERED = new THREE.Color(0x6b5546);
const MOST_LANES = 5, SPIKES = 11, SPIKE_SECONDS = 1;

/** The ancient tree: a gnarled trunk with a carved, glowing face, two branch arms, and a crown of leaves. About 8 units tall, facing -z. */
export class TreeView {
  readonly root = new THREE.Group();
  readonly skin = flat(0x7d5a3f);
  private readonly body = new THREE.Group();
  /** Everything above the roots, which leans and twists. */
  private readonly trunk = new THREE.Group();
  private readonly crown = new THREE.Group();
  private readonly arms: { shoulder: THREE.Group; elbow: THREE.Group; side: number }[] = [];
  private readonly mouth = new THREE.Group();
  private readonly eyes = flat(0xd8ff5a, 1);
  private readonly pods: THREE.Mesh[] = [];
  private readonly leaves = LEAVES.map(([green]) => flat(green.getHex()));
  private readonly pose = { swing: -0.15, out: 1.1, bend: 0.75, lean: 0, mouth: 0.15, wither: 0 };
  private readonly lanes: { group: THREE.Group; whole: ReturnType<typeof groundMark>; fill: ReturnType<typeof groundMark> }[] = [];
  /** The roots that burst up along the lanes, and how long ago they did. */
  private readonly spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 1, 5).translate(0, 0.5, 0), flat(0x8a6545), MOST_LANES * SPIKES);
  private burst = { at: 9, lanes: [] as number[], x: 0, z: 0 };
  private readonly saplings: { group: THREE.Group; plant: THREE.Group; ring: ReturnType<typeof groundMark>; feed: ReturnType<typeof groundMark> }[] = [];
  private readonly place = new THREE.Object3D();
  private lastFlinch = 0;

  constructor() {
    const dark = flat(0x52382a), pale = flat(0xd9c39a), moss = flat(0x7fa84a), hollow = new THREE.MeshBasicMaterial({ color: 0x1c100c });

    // The trunk: twisted, ridged and flared at the foot.
    const wood = new THREE.CylinderGeometry(1.15, 1.35, 4.8, 13, 9).translate(0, 2.4, 0), at = wood.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i), z = at.getZ(i), a = Math.atan2(x, z);
      const k = 1 + 0.1 * Math.sin(a * 5 + y * 1.1) + Math.max(0, 1.1 - y) * 0.42 + Math.max(0, y - 3.9) * 0.3;
      at.setXYZ(i, x * k + Math.sin(y * 0.8) * 0.12, y, z * k);
    }
    wood.computeVertexNormals();
    this.trunk.add(mesh(wood, this.skin));
    for (let i = 0; i < 9; i++) { // ridges of bark, up the back and sides
      const a = 0.75 + (i / 8) * (Math.PI * 2 - 1.5), ridge = mesh(new THREE.ConeGeometry(0.2, 3 + (i % 3) * 0.5, 4), i % 2 ? dark : this.skin, Math.sin(a) * 1.24, 1.7 + (i % 2) * 0.4, -Math.cos(a) * 1.24);
      ridge.rotation.set(Math.cos(a) * 0.1, a, Math.sin(a) * 0.1);
      this.trunk.add(ridge);
    }

    // The face: hollows in the wood with light inside, under a heavy brow.
    for (const side of [-1, 1]) {
      const socket = mesh(new THREE.OctahedronGeometry(0.5, 1).scale(0.95, 0.68, 0.45), hollow, side * 0.52, 3.1, -1.08);
      const eye = mesh(new THREE.OctahedronGeometry(0.26, 1).scale(1.15, 0.62, 0.5), this.eyes, side * 0.5, 3.06, -1.27);
      const brow = mesh(new THREE.ConeGeometry(0.24, 1.35, 5).rotateZ(side * Math.PI / 2).scale(1, 0.85, 1.5), dark, side * 0.62, 3.5, -1.16);
      socket.rotation.z = eye.rotation.z = side * -0.32;
      brow.rotation.z = side * -0.38;
      this.trunk.add(socket, eye, brow);
    }
    const nose = mesh(new THREE.ConeGeometry(0.22, 0.95, 5).rotateX(-1.25), this.skin, 0, 2.72, -1.42);
    this.mouth.position.set(0, 2.0, -1.2);
    const jaws = mesh(new THREE.IcosahedronGeometry(0.62, 1).scale(1.15, 0.8, 0.45), hollow), throat = mesh(new THREE.IcosahedronGeometry(0.42, 1).scale(1.15, 0.62, 0.4), this.eyes, 0, 0, -0.08);
    this.mouth.add(jaws, throat);
    for (let i = 0; i < 7; i++) { // splinters for teeth
      const up = i % 2 === 0, tooth = mesh(new THREE.ConeGeometry(0.09, 0.36, 4), pale, (i - 3) * 0.17, up ? -0.36 + Math.abs(i - 3) * 0.05 : 0.36 - Math.abs(i - 3) * 0.05, -0.27 + Math.abs(i - 3) * 0.03);
      if (!up) tooth.rotation.x = Math.PI;
      this.mouth.add(tooth);
    }
    this.trunk.add(nose, this.mouth);
    for (let i = 0; i < 9; i++) { // a beard of moss
      const x = (i - 4) * 0.21, long = 1.35 - Math.abs(i - 4) * 0.18;
      this.trunk.add(mesh(new THREE.ConeGeometry(0.17, long, 4).rotateX(Math.PI), moss, x, 1.58 - long / 2 + Math.abs(i - 4) * 0.07, -1.42 + Math.abs(i - 4) * 0.05));
    }

    // Two arms of branches, bent at the elbow, with twigs for fingers.
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group(), elbow = new THREE.Group();
      shoulder.position.set(side * 1.05, 3.75, -0.1);
      shoulder.add(mesh(new THREE.CylinderGeometry(0.24, 0.42, 2, 6).translate(0, 1, 0), this.skin));
      elbow.position.y = 1.9;
      elbow.add(mesh(boulder(0.36, 0.3, side + 5), dark), mesh(new THREE.CylinderGeometry(0.17, 0.27, 1.9, 6).translate(0, 0.95, 0), this.skin));
      for (let i = 0; i < 5; i++) {
        const finger = mesh(new THREE.ConeGeometry(0.1, 1.15, 5).translate(0, 0.5, 0), i % 2 ? dark : this.skin, 0, 1.75, 0);
        finger.rotation.set(Math.sin(i * 1.26) * 0.62, 0, Math.cos(i * 1.26) * 0.62);
        elbow.add(finger);
      }
      elbow.add(mesh(boulder(0.55, 0.45, side + 8), this.leaves[1], side * 0.35, 0.75, 0.2), mesh(boulder(0.4, 0.45, side + 3), this.leaves[0], side * -0.1, 1.2, 0.3));
      shoulder.add(elbow);
      this.trunk.add(shoulder);
      this.arms.push({ shoulder, elbow, side });
    }

    // The crown: clumps of leaves in three shades, bare branches poking through, and glowing pods hanging from it.
    this.crown.position.y = 4.9;
    const clump = (r: number, x: number, y: number, z: number, shade: number, seed: number) =>
      this.crown.add(mesh(boulder(r, 0.4, seed, new THREE.IcosahedronGeometry(r, 1)).scale(1.1, 0.82, 1.1), this.leaves[shade], x, y, z));
    clump(1.9, 0, 1.35, 0.3, 1, 2);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.45;
      clump(1.2 + (i % 3) * 0.14, Math.sin(a) * 2.05, 0.55 + (i % 2) * 0.35, 0.25 - Math.cos(a) * 1.8, i % 2 ? 2 : 1, i + 11);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.2;
      clump(1.05, Math.sin(a) * 1.15, 2.25 + (i % 2) * 0.35, 0.2 - Math.cos(a) * 1.05, i % 2 ? 1 : 0, i + 31);
    }
    clump(0.85, 0.15, 3.05, 0.2, 0, 40);
    for (const [x, z, lean] of [[-1.5, -0.4, 0.55], [1.7, 0.2, -0.6], [0.5, 0.9, -0.1]]) {
      const bare = mesh(new THREE.ConeGeometry(0.13, 2.9, 5).translate(0, 1.45, 0), dark, x, 1.3, z);
      bare.rotation.z = lean;
      this.crown.add(bare);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, pod = mesh(new THREE.OctahedronGeometry(0.17).scale(0.8, 1.35, 0.8), this.eyes, Math.sin(a) * 2.1, -0.55 - (i % 3) * 0.22, 0.2 - Math.cos(a) * 1.9);
      pod.castShadow = false;
      this.pods.push(pod);
      this.crown.add(pod);
    }
    this.trunk.add(this.crown);

    // Roots that grip the ground.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, root = new THREE.Group();
      root.rotation.y = -a;
      const near = mesh(new THREE.CylinderGeometry(0.17, 0.42, 1.3, 6).rotateX(-1.25), i % 2 ? dark : this.skin, 0, 0.32, -1.75);
      root.add(near, mesh(new THREE.ConeGeometry(0.17, 1, 5).rotateX(-1.72), i % 2 ? dark : this.skin, (i % 2 - 0.5) * 0.12, 0.1, -2.75));
      this.body.add(root);
    }
    this.body.add(this.trunk);
    this.root.add(this.body);

    // Marks for the root lanes: the whole lane at once, and a fill that runs out along it as the roots come.
    for (let i = 0; i < MOST_LANES; i++) {
      const strip = () => new THREE.PlaneGeometry(LANE_HALF * 2, LANE_LENGTH).rotateX(-Math.PI / 2).translate(0, 0, -LANE_LENGTH / 2);
      const group = new THREE.Group(), whole = groundMark(strip(), 0xd8ff5a), fill = groundMark(strip(), 0xffd23a);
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
    plant.add(mesh(new THREE.CylinderGeometry(0.07, 0.13, 1, 5), this.skin, 0, 0.5));
    plant.add(mesh(boulder(0.46, 0.4, seed + 3), flat(0x9be04e)), mesh(boulder(0.3, 0.4, seed + 9), flat(0x6fc04a), 0.24, 0.92, 0.1), mesh(new THREE.OctahedronGeometry(0.15), flat(0xeaff8a, 1), 0, 1.72));
    plant.children[1].position.y = 1.2;
    for (const side of [-1, 1]) {
      const leaf = mesh(new THREE.ConeGeometry(0.13, 0.6, 4).scale(1, 1, 0.4), flat(0x9be04e), side * 0.26, 0.5);
      leaf.rotation.z = side * -1.1;
      plant.add(leaf);
    }
    const ring = groundMark(new THREE.RingGeometry(1.05, 1.25, 28).rotateX(-Math.PI / 2), 0xd8ff5a, 0.7), feed = groundMark(new THREE.PlaneGeometry(0.22, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), 0xb6f04a, 0.5);
    ring.position.y = 0.07;
    group.add(plant, ring);
    group.visible = feed.visible = false;
    this.root.add(group, feed);
    return { group, plant, ring, feed };
  }

  draw({ g, dt, clock, warned, flinch, won, paused, spells }: BossFrame): void {
    const warning = g.state === 'warn', striking = g.state === 'attack', health = clamp01(g.hp / g.maxHp);
    const to = { swing: -0.15 + Math.sin(clock * 1.2) * 0.1, out: 1.1 + Math.sin(clock * 0.9) * 0.06, bend: 0.75, lean: Math.sin(clock * 0.7) * 0.02, mouth: 0.15, wither: 0 };
    if (won) Object.assign(to, { swing: -0.4, out: 2.5, bend: 0.2, lean: -0.3, mouth: 0.3, wither: 1 });
    else if (g.state === 'held') Object.assign(to, { out: 1.5, bend: 0.2, lean: Math.sin(clock * 14) * 0.06, mouth: 0.6 });
    else if (g.attack === 'slam') Object.assign(to, warning ? { swing: 0.2, out: 0.25 + Math.sin(clock * 30) * 0.02, bend: 0.1, lean: 0.12, mouth: 0.4 } : { swing: -2.1, out: 0.4, bend: 0, lean: -0.24, mouth: 0.8 });
    else if (g.attack === 'throw') Object.assign(to, warning ? { swing: 0.75, out: 0.9, bend: 1.2, lean: 0.17, mouth: 0.3 } : { swing: -1.6, out: 0.7, bend: 0.1, lean: -0.14, mouth: 0.6 });
    else if (g.attack === 'breath') Object.assign(to, warning ? { swing: 0.35, out: 1.65, bend: 0.3, lean: 0.2, mouth: 0.4 + warned * 0.4 } : { swing: 0.2, out: 1.7, bend: 0.1, lean: -0.16, mouth: 1.2 });
    else if (g.attack === 'roots') Object.assign(to, warning ? { swing: -2.45, out: 0.55, bend: -0.1, lean: -0.3 + Math.sin(clock * 34) * 0.015, mouth: 0.5 } : { swing: -0.9, out: 0.9, bend: 0.4, lean: 0.1, mouth: 1 }); // both hands in the ground
    const p = this.pose, k = ease(striking ? 20 : won ? 2.5 : 7, dt);
    for (const key of Object.keys(p) as (keyof typeof p)[]) p[key] += (to[key] - p[key]) * k;

    this.body.position.set(g.x, 0, g.z);
    this.body.rotation.y = -g.angle;
    this.trunk.rotation.x = p.lean + flinch * 0.05;
    this.trunk.rotation.z = Math.sin(clock * 0.9) * 0.015;
    this.mouth.scale.set(1, 0.25 + p.mouth, 1);
    for (const { shoulder, elbow, side } of this.arms) {
      shoulder.rotation.set(p.swing, 0, -side * p.out);
      elbow.rotation.z = side * p.bend;
    }
    this.crown.scale.setScalar(1 - p.wither * 0.3 + Math.sin(clock * 1.6) * 0.012 + flinch * 0.03);
    this.crown.rotation.set(Math.sin(clock * 1.1) * 0.02, Math.sin(clock * 0.6) * 0.04, 0);
    const swell = g.attack === 'throw' && warning ? 1 + warned * 1.1 : 1;
    for (const pod of this.pods) pod.scale.setScalar(swell);
    this.leaves.forEach((leaf, i) => {
      const [green, gold, red] = LEAVES[i];
      if (health > 0.5) leaf.color.copy(gold).lerp(green, clamp01((health - 0.5) * 2.4));
      else leaf.color.copy(red).lerp(gold, health * 2);
      leaf.color.lerp(WITHERED, p.wither);
    });
    this.eyes.color.setHex(g.enraged ? 0xff8a2a : 0xd8ff5a);
    this.eyes.emissive.copy(this.eyes.color);
    this.eyes.emissiveIntensity = won ? 0 : 0.9 + warned * 1.4;
    if (won) this.eyes.color.setHex(0x2a1c14);

    if (!paused) {
      const leaf = this.leaves[0].color.getHex();
      if (flinch > this.lastFlinch) spells.scatter(g.x, 6.2, g.z, 16, { colors: [leaf, this.leaves[1].color.getHex()], width: 4.4, speed: 2.4, size: 0.2, life: 1.7, pull: -2.2 }); // a hit shakes leaves loose
      else if (!won) spells.scatter(g.x, 5.4, g.z, 3 * dt, { colors: [leaf], width: 5, speed: 0.7, size: 0.16, life: 3, pull: -0.9 });
      if (g.burnLeft > 0 && !won) spells.scatter(g.x, 5.4, g.z, 90 * dt, { colors: [0xff8a2a, 0xffd36a], width: 4.4, speed: 0.8, size: 0.42, life: 0.8, pull: 3 });
      if (g.attack === 'breath' && striking && !won) {
        const from = ahead(g, g.angle, 1.8);
        spells.flame(from.x, from.z, g.angle, dt, { colors: [0xf4ee6a, 0xc4ea52], y: 2.2, spread: 0.95 });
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
      whole.material.opacity = 0.2 + warned * 0.2;
      fill.scale.z = Math.max(0.01, warned);
      fill.material.opacity = 0.35;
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
        const far = 1.9 + n * 1.2, wild = Math.sin(i * 7 + n * 13), spot = ahead(b, way, far), up = clamp01((b.at * 60 - far) * 0.5) * clamp01((SPIKE_SECONDS - b.at) / 0.35);
        this.place.position.set(spot.x + wild * 0.35, -0.1, spot.z + Math.cos(i * 5 + n * 11) * 0.35);
        this.place.rotation.set(wild * 0.45, n, Math.cos(n * 9) * 0.45);
        this.place.scale.set(1, Math.max(0.01, up * (1.5 + wild * 0.45)), 1);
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
      plant.scale.setScalar(0.25 + grown * 0.85 + (feeding ? Math.sin(clock * 5 + i) * 0.05 : 0));
      plant.rotation.set(Math.sin(clock * 2 + i) * 0.08, i * 1.7, Math.cos(clock * 1.7 + i) * 0.08);
      ring.material.opacity = 0.45 + Math.sin(clock * 5 + i) * 0.25;
      if (!feeding) return;
      const far = distance(s, g) - 1.5, way = angleTo(s, g);
      feed.position.set(s.x, 0.065, s.z);
      feed.rotation.y = -way;
      feed.scale.z = far;
      feed.material.opacity = 0.35 + Math.sin(clock * 6 + i) * 0.2;
      if (!paused) spells.scatter(s.x, 0.7, s.z, 9 * dt, { colors: [0xd8ff5a, 0x9be04e], width: 0.4, speed: 0.4, size: 0.2, life: far / 6, pull: 0, vx: Math.sin(way) * 6, vz: -Math.cos(way) * 6 });
    });
  }
}
