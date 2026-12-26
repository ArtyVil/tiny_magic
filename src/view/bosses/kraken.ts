import * as THREE from 'three';
import { BREACH_LOCK, BREACH_RADIUS, breathOf, type Golem } from '../../game/golem';
import { TIDE_RISES, TIDE_SECONDS } from '../../game/mechanics';
import { ARENA_RADIUS, type GameEvent } from '../../game/world';
import { elementsOf, type SpellKind } from '../../spells';
import { clamp01, ease, groundMark, settle, type BossFrame, type BossView } from './boss';
import { Clay, Strands, blend, crack, crystal, curve, dice, fin, horn, loop, maze, plain, plate, rock, shaded, topped, tube, woven, type Line, type Paint, type Spot } from './clay';
import { DANGER, inkRing, warning } from '../warnings';

const { sin, cos, PI, max, min, abs, floor, round, asin } = Math;
const HIDE = shaded(0x142a6c, 0x2a6cac, 0x78c8e0, 0.3), PALE = shaded(0x50789c, 0xa4d0bc, 0xecf6d8, 0.25), SHELL = shaded(0x181c48, 0x343e70, 0x7488b4, 0.35), WEB = blend([[0, 0x14408c], [0.55, 0x2c98c0], [1, 0xa4f4e4]]), CORAL = shaded(0x54204c, 0xa84c60, 0xec9878, 0.35), BONE = plain(0xe6efe2);
const VEIN = plain(0x46c8ff, 0.2), EMBER = blend([[0, 0xffa050], [1, 0xff3a1a]], 0);
const ARMS = 7, LINKS = 17, LINK = 0.31, LOCKS = 7, SEA = ARENA_RADIUS + 1.45, DEEP = 0.5, UNDER = 8.6, LEAP_SECONDS = 0.75;
const WATER = new THREE.Color(0x1f9ab4), ICE = new THREE.Color(0xe6f8ff), SPARK = new THREE.Color(0xfff6a0);

/** The glowing signs on its tentacles: square spirals and diamonds, one after the other, and suckers on the back. */
function signs(across: number, t: number, front: boolean): number {
  const v = t * 9, cell = v - floor(v), y = (cell - 0.5) * 2, x = across * 1.15;
  if (!front) return Math.hypot(across * 1.5, y) < 0.62 ? (Math.hypot(across * 1.5, y) < 0.3 ? 0x2c6f8f : 0x9fe8f0) : 0x15476a;
  const diamond = floor(v) % 2 === 0, d = diamond ? abs(x) * 0.8 + abs(y) * 0.8 : max(abs(x), abs(y)), ring = d * 4.2;
  if (d > 0.98) return 0x1a5d86;
  if (!diamond && x > 0 && abs(y) < 0.13 && d > 0.3) return 0x7ff4ff; // joins the rings, which makes a spiral of them
  return ring - floor(ring) < 0.48 ? 0x8ff8ff : 0x14507c;
}

/** The tide kraken: a warrior of the deep in armour of black shell, with webbed fins, ember eyes and a third ringed eye. Tentacles covered in glowing signs grow from its head and its waist, and it carries a trident of coral. It brings its own sea. About 6 units tall, facing -z. */
export class KrakenView implements BossView {
  readonly root = new THREE.Group();
  readonly body: THREE.Group;
  readonly skin: THREE.MeshLambertMaterial;
  private readonly made = sculpt();
  private readonly cloth = woven(signs, 128, 512);
  private readonly hide = new THREE.MeshLambertMaterial({ map: this.cloth, emissiveMap: this.cloth, emissive: 0xffffff, emissiveIntensity: 0.5, vertexColors: true, flatShading: true });
  private readonly arms: Strands;
  private readonly locks: Strands;
  private readonly line = Array.from({ length: LINKS }, () => new THREE.Vector3());
  private readonly pool = groundMark(new THREE.CircleGeometry(2.9, 32).rotateX(-PI / 2), 0x0b3a52, 0.8);
  private readonly foam = groundMark(new THREE.RingGeometry(2.75, 3.0, 32).rotateX(-PI / 2), 0xc8fff6, 0.6);
  /** Where it will come up: a ring that follows its prey and turns white when it stops. */
  private readonly ring = new THREE.Group();
  private readonly ringEdge = warning(inkRing(BREACH_RADIUS), DANGER.kraken, 0.95);
  private readonly ringFill = groundMark(new THREE.CircleGeometry(BREACH_RADIUS, 40).rotateX(-PI / 2), 0x0b3a52, 0.6);
  private readonly sea: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>;
  private readonly brim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>;
  private readonly pose = { raise: 0, front: 0, flat: 0, limp: 0, lean: 0.15, twist: 0, nod: 0.1, jaw: 0.1, left: 0.4, right: 0.5, out: 0.35, bendL: 0.9, bendR: 1.0, dip: 0.1, swell: 1, lift: 0 };
  private readonly v = { spot: new THREE.Vector3(), way: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), mouth: new THREE.Vector3() };
  /** How far under it is, and how long ago it burst up. */
  private depth = 0;
  private leap = 9;
  private ice = 0;
  private spark = 0;
  /** How high the water stands, for anything drawn on the ground. */
  level = 0;

  constructor() {
    this.body = this.made.root;
    this.skin = this.made.skin;
    const dark = new THREE.Color(0x6f8fb0), light = new THREE.Color(0xffffff), paint = (_: number, t: number, __: number, to: THREE.Color) => { to.copy(dark).lerp(light, min(1, t * 1.8)); };
    this.arms = new Strands(ARMS, LINKS, 8, this.hide, paint);
    this.locks = new Strands(LOCKS, LINKS, 6, this.hide, paint);
    this.body.add(this.arms.mesh, this.locks.mesh);
    this.pool.position.y = 0.05;
    this.foam.position.y = 0.06;
    this.ring.add(this.ringFill, this.ringEdge);

    const water = (shape: THREE.BufferGeometry, color: number, opacity: number) =>
      new THREE.Mesh(shape, new THREE.MeshPhongMaterial({ color, specular: 0x9ff0ff, shininess: 45, flatShading: true, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    this.sea = water(new THREE.RingGeometry(0.01, SEA, 52, 18).rotateX(-PI / 2), WATER.getHex(), 0.6);
    this.brim = water(new THREE.CylinderGeometry(SEA, SEA - 0.3, 1.4, 44, 1, true).translate(0, -0.7, 0), 0x8fe6f0, 0.45); // it spills over the edge
    this.sea.renderOrder = this.brim.renderOrder = -1; // under the marks on the ground
    this.root.add(this.body, this.pool, this.foam, this.ring, this.sea, this.brim);
  }

  react(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'tidefrozen') this.ice = 1;
      if (e.type === 'golem-hit' && this.level > 0.2 && e.kind !== 'rock' && elementsOf(e.kind as SpellKind).includes('storm')) this.spark = 1; // lightning runs through the water
    }
  }

  draw({ g, dt, clock, warned, flinch, won, paused, spells }: BossFrame): void {
    const warning = g.state === 'warn', striking = g.state === 'attack', diving = g.attack === 'breach' && warning, breath = sin(clock * 1.6);
    const to = { raise: 0, front: 0, flat: 0, limp: 0, lean: 0.14 + breath * 0.02, twist: sin(clock * 0.6) * 0.05, nod: 0.12, jaw: 0.1, left: 0.35 + breath * 0.05, right: 0.55, out: 0.38, bendL: 0.85, bendR: 1.0, dip: 0.12, swell: 1 + breath * 0.012, lift: 0 };
    if (won) Object.assign(to, { flat: 0.8, limp: 1, lean: 1.15, nod: 0.5, jaw: 0.5, left: 0.7, right: 1.1, out: 0.5, bendL: 0.3, bendR: 0.2, dip: 1.4, lift: -0.35 });
    else if (g.state === 'held') Object.assign(to, { raise: 0.5 + sin(clock * 16) * 0.2, jaw: 0.7, out: 1.0, lean: sin(clock * 12) * 0.12 });
    else if (g.attack === 'slam') Object.assign(to, warning
      ? { raise: 1, lean: -0.2, left: 2.7, right: 2.7, bendL: 0.4, bendR: 0.4, dip: -0.35, jaw: 0.6, lift: 0.35 }
      : { flat: 1, lean: 0.75, left: 1.05, right: 1.05, bendL: 0.1, bendR: 0.15, dip: 1.15, jaw: 0.9, nod: -0.3 }); // every arm whipped flat along the ground
    else if (g.attack === 'throw') Object.assign(to, warning ? { front: 0.8, lean: -0.22, left: 0.3, right: 0.2, twist: 0.35, swell: 1 + warned * 0.12, jaw: 0.3 } : { front: -0.1, lean: 0.4, left: 1.6, bendL: 0.1, twist: -0.4, jaw: 1 });
    else if (g.attack === 'breath') Object.assign(to, warning ? { front: 0.35, lean: -0.3, left: -0.2, right: -0.1, out: 0.95, nod: -0.25, swell: 1 + warned * 0.16, jaw: warned * 0.6 } : { lean: 0.5, left: 0.1, right: 0.1, out: 0.8, jaw: 1.2, nod: 0.0, swell: 0.96 });
    else if (g.attack === 'breach') Object.assign(to, warning ? { raise: 0.9, lean: 0.3, left: 2.6, right: 2.6, out: 0.15 } : { raise: 0.85, lean: -0.15, left: 1.4, right: 2.9, out: 0.6, bendR: 0.1, dip: -0.3, jaw: 1 });
    settle(this.pose, to, ease(striking ? 20 : won ? 3 : 8, dt));
    const p = this.pose, { bone, glow } = this.made;

    // It goes under while the ring hunts, then bursts out of the ring and falls back.
    if (g.attack === 'breach' && striking && this.leap > 1) {
      this.leap = 0;
      this.depth = 0;
      if (!paused) spells.scatter(g.x, 0.6, g.z, 130, { colors: [0xc8fff6, 0x4fc8e0], width: 3.6, speed: 9, size: 0.34, life: 0.9, pull: -11, vy: 4 });
    }
    this.leap += dt;
    this.depth += ((diving ? clamp01(warned * 2.4) * UNDER : won ? 0.5 : 0) - this.depth) * ease(9, dt);
    const t = this.leap, jump = t < 0.16 ? -3 + (t / 0.16) * 5.2 : t < LEAP_SECONDS ? 2.2 * (1 - ((t - 0.16) / (LEAP_SECONDS - 0.16)) ** 2) : 0;
    this.body.position.set(g.x, jump - this.depth + sin(clock * 1.7) * 0.06, g.z);
    this.body.rotation.y = -g.angle;
    this.body.visible = this.depth < UNDER - 0.4;

    bone.waist.position.y = 0.9 + p.lift;
    bone.waist.rotation.set(-p.lean * 0.45 + flinch * 0.05, p.twist * 0.5, 0);
    bone.torso.rotation.set(-p.lean * 0.65 + flinch * 0.08, p.twist * 0.6, sin(clock * 1.1) * 0.02);
    bone.torso.scale.set(p.swell, 1, p.swell);
    bone.head.rotation.set(-p.nod + p.lean * 0.6 + sin(clock * 0.9) * 0.03, sin(clock * 0.7) * 0.12 * (1 - p.limp) - p.twist * 0.6, 0);
    bone.jaw.rotation.x = -p.jaw * 0.5;
    bone.armL.rotation.set(p.left, 0, -p.out);
    bone.armR.rotation.set(p.right, 0, p.out);
    bone.foreL.rotation.set(p.bendL, 0, 0.1);
    bone.foreR.rotation.set(p.bendR, 0, -0.1);
    for (const [n, side] of [['L', -1], ['R', 1]] as const) bone[`ear${n}`].rotation.set(0, side * (0.1 + sin(clock * 2.1 + side) * 0.08 - p.jaw * 0.25), side * (sin(clock * 1.4) * 0.05 - warned * 0.2));
    // The trident stays in its right hand, and points where the pose wants it to.
    this.body.updateMatrixWorld(true);
    this.body.worldToLocal(bone.foreR.localToWorld(this.v.spot.set(0.14, -1.42, -0.16)));
    bone.trident.position.copy(this.v.spot);
    bone.trident.rotation.set(-p.dip, 0, -0.1 - p.out * 0.12);

    this.reach(clock, g);
    this.hair(clock, won);
    glow.color.setScalar(won ? 0.2 : 0.85 + sin(clock * 3) * 0.1 + warned * 0.4);
    if (g.enraged && !won) glow.color.setRGB(1.35, 0.85, 0.85);
    this.hide.emissiveIntensity = won ? 0.05 : 0.45 + sin(clock * 3) * 0.12 + warned * 0.6;

    this.drawSea(g, dt, clock, won);
    const y = this.level > 0.02 ? this.level + 0.06 : 0, wide = 1 + sin(clock * 2.6) * 0.04 - clamp01(this.depth / UNDER) * 0.35;
    this.pool.position.set(g.x, y + 0.05, g.z);
    this.foam.position.set(g.x, y + 0.06, g.z);
    this.pool.scale.setScalar(wide);
    this.foam.scale.setScalar(wide * (1 + sin(clock * 4) * 0.02));
    this.ring.visible = diving && !!g.spot;
    if (g.spot) {
      const locked = g.timer <= BREACH_LOCK;
      this.ring.position.set(g.spot.x, y + 0.08, g.spot.z);
      this.ringEdge.material.color.setHex(locked ? 0xfff0c0 : DANGER.kraken);
      this.ringFill.scale.setScalar(max(0.1, warned));
      this.ringFill.material.color.setHex(locked ? DANGER.kraken : 0x101c58);
      if (!paused && this.ring.visible) spells.scatter(g.spot.x, y + 0.2, g.spot.z, (locked ? 160 : 60) * dt, { colors: [0xc8fff6, 0x6fd8f0], width: BREACH_RADIUS * 1.5, speed: 1.6, size: 0.2, life: 0.6, pull: -3 });
    }
    if (!paused && !won && g.attack === 'breath' && striking) {
      bone.head.localToWorld(this.v.mouth.set(0, -0.15, -1.0));
      spells.flame(this.v.mouth, g.angle, breathOf(g.boss).range, dt, { colors: [0x4fc8ff, 0xe8fcff], spread: 0.32 });
    }
  }

  /** Lays the arms round its waist, each from its root to its tip. Every link turns a little from the one before, and none goes under the ground. */
  private reach(clock: number, g: Golem) {
    const p = this.pose, { line, v } = this, ground = max(0, this.level * 0.4) + 0.02, busy = g.enraged ? 1.5 : 1, thick = (s: number) => 0.4 * (1 - s) ** 0.8 + 0.035;
    for (let i = 0; i < ARMS; i++) {
      const a0 = ((i + 0.5) / ARMS) * PI * 2, raise = max(-0.4, p.raise + p.front * max(0, cos(a0)));
      let way = a0, pitch = 0.5 + raise * 0.8 - p.flat * 0.4, x = sin(a0) * 0.55, y = 0.62, z = -cos(a0) * 0.55;
      for (let n = 0; n < LINKS; n++) {
        line[n].set(x, y, z);
        const s = n / (LINKS - 1), r = thick(s), arch = (-0.27 + raise * 0.23) * (1 - p.flat * 0.7), tip = n > LINKS - 8 ? (0.36 - raise * 0.5) * (1 - max(p.limp, p.flat)) : 0;
        pitch += n < 7 ? arch : tip;
        pitch += sin(clock * 2 * busy + i * 1.7 - n * 0.42) * 0.06 * (1 - p.limp);
        way += sin(clock * 1.3 * busy + i * 2.1 + n * 0.4) * 0.09 * (1 - p.limp * 0.7);
        if (y + sin(pitch) * LINK < r + ground && pitch < 0) pitch = max(pitch, asin(max(-1, min(0, (r + ground - y) / LINK)))); // it lies along the ground
        v.way.set(sin(way) * cos(pitch), sin(pitch), -cos(way) * cos(pitch)).multiplyScalar(LINK);
        x += v.way.x;
        y += v.way.y;
        z += v.way.z;
      }
      this.arms.lay(i, (_, to, n) => { to.copy(line[n]); }, s => { const r = thick(s); return [r, r * 0.8]; }, v.up);
    }
    this.arms.done();
  }

  /** The tentacles on its head rise and curl like hair under water. */
  private hair(clock: number, won: boolean) {
    const { head } = this.made.bone, { line, v } = this, p = this.pose, toBody = v.spot;
    for (let i = 0; i < LOCKS; i++) {
      const a = (i - (LOCKS - 1) / 2) / ((LOCKS - 1) / 2), curl = (i % 2 ? 1 : -1) * (0.17 + abs(a) * 0.05);
      let way = a * 1.05, back = 0.62 - abs(a) * 0.15, x = a * 0.4, y = 0.62 - abs(a) * 0.14, z = 0.12 + (i % 2) * 0.14;
      for (let n = 0; n < LINKS; n++) {
        const s = n / (LINKS - 1);
        toBody.set(x, y, z);
        this.body.worldToLocal(head.localToWorld(toBody));
        if (won) toBody.y = max(0.12, toBody.y - s * s * 3.4);
        line[n].copy(toBody);
        way += (s < 0.35 ? a * -0.02 : curl * (0.6 + s)) + sin(clock * 1.5 + i * 1.9 - n * 0.35) * 0.06;
        back += (s < 0.4 ? -0.03 : -0.07) + sin(clock * 1.2 + i - n * 0.3) * 0.035 + p.jaw * 0.02;
        x += sin(way) * cos(back) * 0.225;
        y += cos(way) * cos(back) * 0.225;
        z += sin(back) * 0.225;
      }
      this.locks.lay(i, (_, to, n) => { to.copy(line[n]); }, s => { const r = 0.21 * (1 - s) ** 0.7 + 0.025; return [r, r * 0.75]; }, v.way.set(0, 0, -1));
    }
    this.locks.done();
  }

  /** The tide: it rises, rolls, and drains away. Frost turns it to ice first. */
  private drawSea(g: Golem, dt: number, clock: number, won: boolean) {
    this.ice = max(0, this.ice - dt * 0.8);
    this.spark = max(0, this.spark - dt * 3);
    const tide = won ? 0 : g.tide ?? 0, high = this.ice > 0.35 ? 1 : tide > TIDE_SECONDS ? (TIDE_SECONDS + TIDE_RISES - tide) / TIDE_RISES : clamp01(tide / 0.7);
    this.level += (high * DEEP - this.level) * ease(6, dt);
    this.sea.visible = this.brim.visible = this.level > 0.015;
    if (!this.sea.visible) return;
    const at = this.sea.geometry.attributes.position, calm = this.ice > 0 ? 0.15 : 1;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), z = at.getZ(i);
      at.setY(i, this.level + (sin(x * 1.1 + clock * 1.9 * calm) + sin(z * 1.3 - clock * 1.5 * calm) + sin((x + z) * 2.3 + clock * 2.6 * calm) * 0.5) * 0.085 * calm);
    }
    at.needsUpdate = true;
    this.brim.position.y = this.level;
    this.sea.material.color.copy(WATER).lerp(ICE, clamp01(this.ice * 2)).lerp(SPARK, this.spark * 0.7);
    this.sea.material.emissive.copy(SPARK);
    this.sea.material.emissiveIntensity = this.spark * 0.5;
    this.sea.material.opacity = 0.6 + clamp01(this.ice * 2) * 0.3;
  }
}

function sculpt() {
  const joints: Record<string, { at: Spot; on?: string }> = {
    waist: { at: [0, 0.9, 0] }, torso: { at: [0, 1.9, 0.02], on: 'waist' }, head: { at: [0, 3.95, -0.3], on: 'torso' }, jaw: { at: [0, 3.92, -0.5], on: 'head' }, trident: { at: [6, 3, 0] },
  };
  for (const [n, x] of [['L', -1], ['R', 1]] as const) Object.assign(joints, { [`arm${n}`]: { at: [x * 1.15, 3.3, 0.02], on: 'torso' }, [`fore${n}`]: { at: [x * 1.5, 2.15, 0.05], on: `arm${n}` }, [`ear${n}`]: { at: [x * 0.42, 4.25, -0.12], on: 'head' } });
  const c = new Clay(joints), roll = dice(97);

  // From the waist down it is like an eel, in rings of black shell.
  c.add('waist', tube(curve([0, -0.8, 0.1], [0, 0.4, 0.04], [0, 1.3, 0], [0, 2.1, 0]), { rings: 9, sides: 10, up: [0, 0, 1], radius: t => 0.9 - t * 0.3 }), HIDE);
  c.add('waist', tube(curve([0, -0.7, 0.1], [0.05, -1.7, 0.2], [-0.1, -2.7, 0.1], [0.1, -3.6, 0.3]), { rings: 9, sides: 10, up: [0, 0, 1], radius: t => 0.9 * (1 - t) ** 0.8 + 0.06 }), HIDE); // its tail, which shows when it leaps
  for (const side of [-1, 1]) c.add('waist', fin([[1.75, 0.8], [2.1, 1.35], [2.5, 1.5], [2.9, 0.9]].map(([a, l]) => [a * side, l] as [number, number]), { sag: 0.7 }), WEB, { at: [0.08, -3.4, 0.28] });
  for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) {
    const a = ((i + (row % 2) * 0.5) / 9) * PI * 2, r = 0.8 - row * 0.05;
    c.add('waist', crystal(0.62 - row * 0.04, 0.2, i + row * 9 + 1, 5, 0.5), i % 3 ? SHELL : HIDE, { at: [sin(a) * r, 1.75 - row * 0.32, -cos(a) * r], to: [sin(a) * 0.62, -0.85, -cos(a) * 0.62], size: [1, 1, 0.55] }, i % 3 ? 'trim' : 'skin');
  }
  // A swimmer's chest and a pale belly in bands of muscle.
  const chest = c.add('torso', rock(1.12, 0.72, 0.68, 5, 26, 2.5), HIDE, { at: [0, 3.0, 0.05] });
  c.add('torso', rock(0.72, 0.62, 0.52, 6, 22, 2.6), HIDE, { at: [0, 2.2, 0.02] });
  for (const side of [-1, 1]) {
    const s = (points: [number, number][]) => points.map(([x, y]) => [x * side, y] as [number, number]);
    c.add('torso', plate(s([[0.03, 0.3], [0.62, 0.34], [0.78, 0.02], [0.42, -0.26], [0.03, -0.2]]), 0.18, 0.2), PALE, { at: [0, 3.04, -0.7], turn: [0.08, side * -0.3, 0] });
    for (let i = 0; i < 3; i++) c.add('torso', plate(s([[0.02, 0.12], [0.34 - i * 0.03, 0.12], [0.3 - i * 0.03, -0.1], [0.02, -0.12]]), 0.1, 0.12), PALE, { at: [0, 2.6 - i * 0.25, -0.57 + i * 0.03], turn: [-0.04, side * -0.3, 0] });
  }
  // Armour of shell over its shoulders, with long thorns and embers in its cracks.
  for (let i = 0; i < 13; i++) {
    const a = ((i - 6) / 6) * 2.2, x = sin(a) * 0.86, z = -cos(a) * 0.62;
    c.add('torso', crystal(0.68 + (i % 2) * 0.28, 0.2, i + 21, 5, 0.45), SHELL, { at: [x * 0.8, 3.72 - abs(x) * 0.05, z * 0.75 + 0.05], to: [x * 1.1, z < 0 ? -0.55 : 0.5, z * 1.0], size: [1, 1, 0.55] }, 'trim'); // a collar
  }
  for (let i = 0; i < 7; i++) c.add('torso', new THREE.OctahedronGeometry(1).scale(0.05, 0.16, 0.03), EMBER, { at: [(roll() - 0.5) * 1.3, 3.5 + roll() * 0.2, -0.66 - roll() * 0.08], turn: [0, 0, roll() * 2 - 1] }, 'glow');
  c.draw('torso', { on: [chest], lines: [...crack(-0.5, 0.1, 2.6, 0.8, 3), ...crack(0.5, 0.1, 0.5, 0.8, 8)], width: 0.035, at: [0, 3.2, -0.4], out: [0, 0.25, -1], lift: 0.02 }, VEIN, 'glow');
  for (let i = 0; i < 5; i++) c.add('torso', fin([[-0.5, 0.45], [-0.1, 0.95 - i * 0.08], [0.35, 1.1 - i * 0.1], [0.8, 0.8 - i * 0.07]], { sag: 0.7 }), WEB, { at: [0, 3.55 - i * 0.42, 0.62], turn: [0, -PI / 2, 0] }); // sails down its back

  for (const side of [-1, 1] as const) arm(c, side);
  head(c);
  trident(c);
  return c.build();
}

function arm(c: Clay, side: -1 | 1) {
  const n = side < 0 ? 'L' : 'R', up = `arm${n}`, on = `fore${n}`, x = (v: number) => side * v;
  const shoulder = c.add(up, rock(0.56, 0.52, 0.54, side + 31, 22), HIDE, { at: [x(1.2), 3.3, 0.03] });
  c.draw(up, { on: [shoulder], lines: [...crack(0, 0.15, side > 0 ? 0.4 : 2.7, 0.7, 11), ...crack(0, -0.05, side > 0 ? -0.6 : 3.7, 0.6, 12)], width: 0.032, at: [x(1.2), 3.3, -0.3], out: [side * 0.4, 0.1, -1], lift: 0.02 }, VEIN, 'glow');
  for (let i = 0; i < 7; i++) { // the shoulder's shell
    const a = -0.5 + (i / 6) * 2.4;
    c.add(up, crystal(0.85 + (i % 2) * 0.4, 0.2, i + 41, 5, 0.42), SHELL, { at: [x(1.08 + sin(a) * 0.22), 3.62 - (i % 2) * 0.12, 0.25 - (i / 6) * 0.5], to: [x(0.75 + (i % 2) * 0.3), 0.75 - (i % 3) * 0.25, 0.5 - (i / 6) * 1.0], size: [1, 1, 0.6] }, 'trim');
  }
  c.add(up, tube(curve([x(1.22), 3.2, 0.03], [x(1.42), 2.7, 0.06], [x(1.5), 2.15, 0.05]), { rings: 6, sides: 8, radius: t => 0.38 - t * 0.12 + sin(t * PI) * 0.06 }), HIDE);
  // Its forearms are covered in the same signs as its tentacles.
  const fore = c.add(on, tube(curve([x(1.5), 2.25, 0.05], [x(1.56), 1.75, 0.02], [x(1.62), 0.95, 0]), { rings: 9, sides: 9, radius: t => 0.26 + sin(min(1, t * 1.5) * PI) * 0.13 - t * 0.06 }), HIDE);
  const sign = (y: number, r: number, turn: number): Line[] => [maze(0, y, r, 2.4, turn)];
  for (const [out, spin] of [[[side * 0.3, 0, -1], 0], [[side * 1, 0, 0.15], PI / 4]] as [Spot, number][])
    c.draw(on, { on: [fore], lines: [...sign(0.36, 0.17, spin), ...sign(-0.02, 0.17, PI / 4 - spin), ...sign(-0.38, 0.14, spin), [[-0.24, 0.17], [0.24, 0.17]], [[-0.22, -0.21], [0.22, -0.21]]], width: 0.034, at: [x(1.56), 1.62, 0.02], out, lift: 0.016 }, VEIN, 'glow');
  c.add(on, fin([[1.9, 0.35], [2.25, 0.85], [2.6, 1.0], [2.95, 0.7]].map(([a, r]) => [a * side, r] as [number, number]), { sag: 0.66 }), WEB, { at: [x(1.62), 2.1, 0.12], turn: [0, side * 0.75, 0] }); // a fin at its elbow
  c.add(on, rock(0.27, 0.24, 0.2, side + 51, 18, 3), HIDE, { at: [x(1.64), 0.78, -0.04] });
  for (let i = 0; i < 4; i++) {
    const thumb = i === 3, fx = thumb ? 1.42 : 1.5 + i * 0.14, spread = thumb ? -0.12 : (i - 1) * 0.07, curlIn = side > 0 ? 0.34 : 0.12;
    c.add(on, tube(curve([x(fx), 0.7, -0.08], [x(fx + spread), 0.46, -0.2], [x(fx + spread * 1.4), 0.3, -0.2 - curlIn * 0.4]), { rings: 4, sides: 5, radius: t => 0.085 - t * 0.02 }), HIDE);
    c.add(on, horn(curve([x(fx + spread * 1.4), 0.32, -0.2 - curlIn * 0.4], [x(fx + spread * 1.6), 0.14, -0.24 - curlIn * 0.6], [x(fx + spread * 1.6), 0.02, -0.34 - curlIn]), 0.07, { rings: 5, sides: 4 }), SHELL, {}, 'trim');
  }
}

/** A great brow over ember eyes, a jaw that juts out with its lower fangs showing, webbed ears and crest, and the ringed eye. */
function head(c: Clay) {
  const on = 'head', brow = topped(HIDE, 0x2f7f96, 0x7fc8c8, 0.35, 0.7);
  c.add('torso', tube(curve([0, 3.45, 0.1], [0, 3.8, -0.1], [0, 4.05, -0.25]), { rings: 4, sides: 8, radius: t => 0.48 - t * 0.12 }), HIDE);
  const skull = c.add(on, rock(0.52, 0.5, 0.6, 3, 26, 2.3), brow, { at: [0, 4.42, -0.3] });
  c.add(on, rock(0.36, 0.2, 0.38, 5, 18, 2.8), HIDE, { at: [0, 4.12, -0.72] }); // the snout
  for (const side of [-1, 1]) {
    const s = (points: [number, number][]) => points.map(([x, y]) => [x * side, y] as [number, number]);
    c.add(on, plate(s([[0.02, -0.02], [0.24, 0.1], [0.62, 0.32], [0.5, 0.06], [0.28, -0.08]]), 0.14, 0.2), SHELL, { at: [side * 0.08, 4.36, -0.86], turn: [-0.35, side * -0.5, 0] }, 'trim');
    c.add(on, new THREE.OctahedronGeometry(0.12).scale(1.5, 0.52, 0.6), EMBER, { at: [side * 0.29, 4.28, -0.8], turn: [0, side * -0.55, side * 0.42] }, 'glow');
    c.draw(on, { on: [skull], lines: [...crack(side * 0.06, 0.1, PI / 2 - side * 0.5, 0.55, side + 15), ...crack(side * 0.26, -0.02, PI / 2 - side * 0.9, 0.4, side + 25, 1)], width: 0.026, at: [0, 4.55, -0.6], out: [0, 0.45, -1], lift: 0.016 }, VEIN, 'glow');
    // Ears like fins, with thorns along them.
    c.add(`ear${side < 0 ? 'L' : 'R'}`, fin([[0.35, 1.0], [0.72, 1.6], [1.08, 1.55], [1.42, 1.3], [1.8, 0.8]].map(([a, r]) => [a * side, r] as [number, number]), { sag: 0.66, curl: -0.1 }), WEB, { at: [side * 0.42, 4.25, -0.12], turn: [0, side * 0.35, 0] });
    for (const [a, r] of [[0.35, 1.06], [0.72, 1.7], [1.08, 1.62], [1.42, 1.36]]) c.add(`ear${side < 0 ? 'L' : 'R'}`, horn(curve([0, 0, 0], [side * sin(a) * r * 0.5, cos(a) * r * 0.5, 0.03], [side * sin(a) * r, cos(a) * r, 0.14]), 0.045, { rings: 5, sides: 4 }), SHELL, { at: [side * 0.42, 4.25, -0.12], turn: [0, side * 0.35, 0] }, 'trim');
    for (let i = 0; i < 2; i++) c.add(on, horn(curve([0, 0, 0], [side * 0.45, -0.12, -0.12], [side * (0.75 + i * 0.12), -0.6 - i * 0.2, 0.0], [side * 0.62, -1.05 - i * 0.2, 0.05]), 0.035, { rings: 9, sides: 4 }), WEB, { at: [side * 0.32, 4.08 - i * 0.06, -0.72 + i * 0.14] }); // whiskers
    for (let i = 0; i < 4; i++) c.add('jaw', crystal(i === 0 ? 0.32 : 0.17, 0.04, i + 61, 4, 0.2), BONE, { at: [side * (0.13 + i * 0.075), 3.95, -1.04 + i * 0.12], to: [side * 0.12, 1, -0.1] }, 'trim');
  }
  c.add('jaw', rock(0.36, 0.15, 0.42, 7, 20, 2.8), PALE, { at: [0, 3.9, -0.74] });
  c.add('jaw', new THREE.IcosahedronGeometry(0.22, 1).scale(1, 0.35, 1.2), plain(0x7ff4ff, 0), { at: [0, 4.0, -0.68] }, 'glow');
  c.add(on, fin([[-1.3, 0.75], [-0.85, 1.15], [-0.35, 1.35], [0.15, 1.2], [0.6, 0.85]], { sag: 0.7 }), WEB, { at: [0, 4.55, -0.05], turn: [0, -PI / 2, 0] }); // the crest
  // The ringed eye on its brow.
  const disc = (r: number, color: number, z: number) => c.add(on, new THREE.CylinderGeometry(r, r, 0.03, 18).rotateX(PI / 2), plain(color, 0), { at: [0, 4.62, -0.86 - z], turn: [0.42, 0, 0] }, 'glow');
  disc(0.2, 0xeafcff, 0);
  disc(0.155, 0x5a2fd0, 0.018);
  disc(0.075, 0xffffff, 0.036);
}

/** Three points of coral on a long branch. It is made round its grip. */
function trident(c: Clay) {
  const on = 'trident', X = 6, Y = 3;
  const add = (line: THREE.Curve<THREE.Vector3>, r: number, paint: Paint = CORAL, rings = 8) => c.add(on, horn(line, r, { rings, sides: 5, ridges: 3, blunt: 0.5 }), paint, { at: [X, Y, 0] }, 'trim');
  c.add(on, tube(curve([0, -2.2, 0], [0.05, -1.0, 0.03], [-0.04, 0.4, 0], [0.03, 1.7, 0.02]), { rings: 14, sides: 6, radius: (t, a) => 0.085 * (1 + 0.16 * sin(a * 2 + t * 26)) }), CORAL, { at: [X, Y, 0] }, 'trim');
  add(curve([0.03, 1.6, 0], [0, 2.2, 0], [0.03, 3.1, 0]), 0.13, SHELL);
  for (const side of [-1, 1]) {
    add(curve([0, 1.65, 0], [side * 0.36, 1.78, 0], [side * 0.44, 2.2, 0], [side * 0.34, 2.75, 0]), 0.12, SHELL, 10);
    add(curve([side * 0.4, 2.15, 0], [side * 0.6, 2.2, 0], [side * 0.72, 2.4, 0]), 0.05);
    add(curve([0, side * 0.35 + 0.95, 0], [side * 0.2, side * 0.35 + 1.1, 0.05], [side * 0.26, side * 0.35 + 1.35, 0.1]), 0.05, CORAL, 5);
    add(curve([0, -0.9 - side * 0.35, 0], [side * 0.16, -1.05 - side * 0.35, -0.04], [side * 0.24, -1.3 - side * 0.35, -0.08]), 0.045, CORAL, 5);
  }
  c.add(on, new THREE.OctahedronGeometry(0.15).scale(1, 1.3, 0.8), plain(0x7ff4ff, 0.2), { at: [X, Y + 1.72, -0.1] }, 'glow');
  for (let i = 0; i < 3; i++) c.add(on, tube(new THREE.CatmullRomCurve3(loop(0, 0, 0.13, 10).slice(0, 10).map(([x, y]) => new THREE.Vector3(x, 0, y)), true), { rings: 10, sides: 3, radius: () => 0.028 }), VEIN, { at: [X, Y + 0.55 + round(i) * 0.14, 0] }, 'glow');
}
