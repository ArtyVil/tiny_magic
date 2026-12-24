import * as THREE from 'three';
import { ahead } from '../game/combat';
import { BREACH_LOCK, BREACH_RADIUS, type Golem } from '../game/golem';
import { TIDE_RISES, TIDE_SECONDS } from '../game/mechanics';
import { ARENA_RADIUS, type GameEvent } from '../game/world';
import { elementsOf, type SpellKind } from '../spells';
import { flat, mesh } from './models';
import { clamp01, ease, groundMark, type BossFrame } from './tree';

const ARMS = 8, JOINTS = 13, JOINT_LENGTH = 0.4, SIZE = 1.2, SEA = ARENA_RADIUS + 1.45, DEEP = 0.5, UNDER = 7.4, LEAP_SECONDS = 0.75;
const WATER = new THREE.Color(0x1f9ab4), ICE = new THREE.Color(0xe6f8ff), SPARK = new THREE.Color(0xfff6a0);

/** The tide kraken: a tall mantle with great yellow eyes and eight arms that move joint by joint. It brings its own sea. Facing -z. */
export class KrakenView {
  readonly root = new THREE.Group();
  readonly skin = flat(0x6a3fb0);
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly beak: THREE.Mesh[] = [];
  private readonly eyes = flat(0xffd23a, 0.9);
  private readonly spots = flat(0x4ff0e0, 0.9);
  private readonly arms = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.86, 1, 1.35, 7), this.skin, ARMS * JOINTS);
  private readonly suckers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), flat(0xff9a8a, 0.25), ARMS * JOINTS);
  private readonly pool = groundMark(new THREE.CircleGeometry(2.9, 32).rotateX(-Math.PI / 2), 0x0b3a52, 0.8);
  private readonly foam = groundMark(new THREE.RingGeometry(2.75, 3.0, 32).rotateX(-Math.PI / 2), 0xc8fff6, 0.6);
  /** Where it will come up: a ring that follows its prey and turns white when it stops. */
  private readonly ring = new THREE.Group();
  private readonly ringEdge = groundMark(new THREE.RingGeometry(BREACH_RADIUS - 0.25, BREACH_RADIUS, 48).rotateX(-Math.PI / 2), 0x4ff0e0, 0.9);
  private readonly ringFill = groundMark(new THREE.CircleGeometry(BREACH_RADIUS, 40).rotateX(-Math.PI / 2), 0x0b3a52, 0.6);
  private readonly sea: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>;
  private readonly brim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>;
  private readonly pose = { raise: 0, front: 0, flat: 0, tilt: 0.32, open: 0, limp: 0, swell: 1 };
  private readonly place = new THREE.Object3D();
  private readonly along = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  /** How far under it is, and how long ago it burst up. */
  private depth = 0;
  private leap = 9;
  private ice = 0;
  private spark = 0;
  /** How high the water stands, for anything drawn on the ground. */
  level = 0;

  constructor() {
    const dark = flat(0x3b2170), horn = flat(0x2a1c30), pale = flat(0xc9a4f0);
    this.head.position.y = 1.55;
    const profile = [[0.02, 3.5], [0.42, 3.15], [0.92, 2.5], [1.28, 1.7], [1.32, 0.95], [1.08, 0.25], [0.98, -0.3], [1.15, -0.8], [0.6, -1.2]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
    const mantle = new THREE.Group();
    mantle.add(mesh(new THREE.LatheGeometry(profile, 11), this.skin));
    for (const side of [-1, 1]) {
      const fin = mesh(new THREE.ConeGeometry(0.85, 2.1, 4).scale(1, 1, 0.16), dark, side * 1.05, 2.5, 0.25);
      fin.rotation.z = side * -0.85;
      mantle.add(fin);
      const eye = new THREE.Group();
      eye.position.set(side * 0.82, 0.62, -0.92);
      eye.rotation.set(0, side * -0.42, 0);
      eye.add(mesh(new THREE.IcosahedronGeometry(0.44, 2).scale(1, 0.92, 0.7), this.eyes), mesh(new THREE.BoxGeometry(0.5, 0.13, 0.1), horn, 0, 0, -0.29));
      const lid = mesh(new THREE.SphereGeometry(0.54, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 0.9), dark, 0, 0.14, 0.02);
      lid.rotation.z = side * -0.36; // an angry slant
      eye.add(lid);
      mantle.add(eye);
    }
    for (let i = 0; i < 18; i++) { // spots that glow in the deep
      const a = i * 2.4, y = 0.9 + (i / 18) * 2.1, r = y < 1.7 ? 1.33 : 1.33 - (y - 1.7) * 0.62;
      const spot = mesh(new THREE.OctahedronGeometry(0.08 + (i % 3) * 0.04), this.spots, Math.sin(a) * r, y, -Math.cos(a) * r);
      spot.castShadow = false;
      mantle.add(spot);
    }
    for (let i = 0; i < 3; i++) mantle.add(mesh(new THREE.ConeGeometry(0.16, 0.6, 4), pale, 0, 1.55 + i * 0.62, -1.28 + i * 0.27)); // a crest down the brow
    for (const way of [1, -1]) {
      const half = mesh(new THREE.ConeGeometry(0.34, 0.85, 5).rotateX(-Math.PI / 2 + way * 0.22), horn, 0, -0.42 + way * 0.15, -1.22);
      this.beak.push(half);
      mantle.add(half);
    }
    this.head.add(mantle);
    this.body.scale.setScalar(SIZE);
    this.body.add(this.head, this.arms, this.suckers);
    this.arms.castShadow = true;
    this.arms.frustumCulled = this.suckers.frustumCulled = false;
    this.pool.position.y = 0.05;
    this.foam.position.y = 0.06;
    this.ring.add(this.ringFill, this.ringEdge);

    const water = (shape: THREE.BufferGeometry, color: number, opacity: number) =>
      new THREE.Mesh(shape, new THREE.MeshPhongMaterial({ color, specular: 0x9ff0ff, shininess: 45, flatShading: true, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    this.sea = water(new THREE.RingGeometry(0.01, SEA, 52, 18).rotateX(-Math.PI / 2), WATER.getHex(), 0.6);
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
    const warning = g.state === 'warn', striking = g.state === 'attack', diving = g.attack === 'breach' && warning;
    const to = { raise: 0, front: 0, flat: 0, tilt: 0.32, open: 0.1, limp: 0, swell: 1 };
    if (won) Object.assign(to, { flat: 0.8, tilt: 1.15, open: 0.5, limp: 1 });
    else if (g.state === 'held') Object.assign(to, { raise: 0.5 + Math.sin(clock * 16) * 0.2, open: 0.6 });
    else if (g.attack === 'slam') Object.assign(to, warning ? { raise: 1, tilt: 0.45, swell: 1.05 } : { flat: 1, tilt: 0.05, open: 0.6 }); // every arm whipped flat along the ground
    else if (g.attack === 'throw') Object.assign(to, warning ? { front: 0.8, tilt: 0.5, swell: 1 + warned * 0.16 } : { front: -0.1, tilt: 0.1, open: 0.9 });
    else if (g.attack === 'breath') Object.assign(to, warning ? { front: 0.35, tilt: 0.62, swell: 1 + warned * 0.22, open: warned * 0.6 } : { tilt: 0.02, open: 1.1, swell: 0.94 });
    else if (g.attack === 'breach') Object.assign(to, warning ? { raise: 0.9, tilt: 0.1 } : { raise: 0.85, tilt: -0.1, open: 1 });
    const p = this.pose, k = ease(striking ? 20 : won ? 3 : 8, dt);
    for (const key of Object.keys(p) as (keyof typeof p)[]) p[key] += (to[key] - p[key]) * k;

    // It goes under while the ring hunts, then bursts out of the ring and falls back.
    if (g.attack === 'breach' && striking && this.leap > 1) {
      this.leap = 0;
      this.depth = 0;
      if (!paused) spells.scatter(g.x, 0.6, g.z, 130, { colors: [0xc8fff6, 0x4fc8e0], width: 3.6, speed: 9, size: 0.34, life: 0.9, pull: -11, vy: 4 });
    }
    this.leap += dt;
    this.depth += ((diving ? clamp01(warned * 2.4) * UNDER : won ? 0.5 : 0) - this.depth) * ease(9, dt);
    const t = this.leap, jump = t < 0.16 ? -3 + (t / 0.16) * 5.2 : t < LEAP_SECONDS ? 2.2 * (1 - ((t - 0.16) / (LEAP_SECONDS - 0.16)) ** 2) : 0;
    this.body.position.set(g.x, jump - this.depth + Math.sin(clock * 1.7) * 0.06, g.z);
    this.body.rotation.y = -g.angle;
    this.body.visible = this.depth < UNDER - 0.4;
    this.head.rotation.set(p.tilt + flinch * 0.12, Math.sin(clock * 0.8) * 0.06, Math.sin(clock * 1.1) * 0.03);
    this.head.scale.set(p.swell, 1 + (1 - p.swell) * 0.4 + Math.sin(clock * 2.2) * 0.015, p.swell);
    this.beak.forEach((half, i) => { half.rotation.x = (i ? 1 : -1) * -p.open * 0.45; });
    this.bend(clock, g);
    this.eyes.color.setHex(won ? 0x3a3030 : g.enraged ? 0xff5a3a : 0xffd23a);
    this.eyes.emissive.copy(this.eyes.color);
    this.eyes.emissiveIntensity = won ? 0 : 0.7 + warned * 1.2;
    this.spots.emissiveIntensity = won ? 0.1 : 0.6 + Math.sin(clock * 3) * 0.3 + warned * 1.4;

    this.drawSea(g, dt, clock, won);
    const y = this.level > 0.02 ? this.level + 0.06 : 0;
    const wide = 1 + Math.sin(clock * 2.6) * 0.04 - clamp01(this.depth / UNDER) * 0.35;
    this.pool.position.set(g.x, y + 0.05, g.z);
    this.foam.position.set(g.x, y + 0.06, g.z);
    this.pool.scale.setScalar(wide);
    this.foam.scale.setScalar(wide * (1 + Math.sin(clock * 4) * 0.02));
    this.ring.visible = diving && !!g.spot;
    if (g.spot) {
      const locked = g.timer <= BREACH_LOCK;
      this.ring.position.set(g.spot.x, y + 0.08, g.spot.z);
      this.ringEdge.material.color.setHex(locked ? 0xffffff : 0x4ff0e0);
      this.ringFill.scale.setScalar(Math.max(0.1, warned));
      this.ringFill.material.color.setHex(locked ? 0x2fd8e8 : 0x0b3a52);
      if (!paused && this.ring.visible) spells.scatter(g.spot.x, y + 0.2, g.spot.z, (locked ? 160 : 60) * dt, { colors: [0xc8fff6, 0x6fd8f0], width: BREACH_RADIUS * 1.5, speed: 1.6, size: 0.2, life: 0.6, pull: -3 });
    }
    if (!paused && !won && g.attack === 'breath' && striking) {
      const from = ahead(g, g.angle, 1.8);
      spells.flame(from.x, from.z, g.angle, dt, { colors: [0x4fc8ff, 0xe8fcff], y: 1.5, spread: 0.32 });
    }
  }

  /** Lays out every arm from its root to its tip. Each joint turns a little from the one before, and none goes under the ground. */
  private bend(clock: number, g: Golem) {
    const p = this.pose, floor = Math.max(0, this.level * 0.4) + 0.02, busy = g.enraged ? 1.5 : 1;
    for (let i = 0; i < ARMS; i++) {
      const a0 = ((i + 0.5) / ARMS) * Math.PI * 2, ahead = Math.max(0, Math.cos(a0)), raise = Math.max(-0.4, p.raise + p.front * ahead);
      let way = a0, pitch = 0.55 + raise * 0.8 - p.flat * 0.4, x = Math.sin(a0) * 0.7, y = 0.85, z = -Math.cos(a0) * 0.7;
      for (let n = 0; n < JOINTS; n++) {
        const s = n / (JOINTS - 1), r = 0.36 * (1 - s) + 0.055;
        const arch = (-0.36 + raise * 0.31) * (1 - p.flat * 0.7), tip = n > JOINTS - 6 ? (0.36 - raise * 0.5) * (1 - Math.max(p.limp, p.flat)) : 0;
        pitch += n < 5 ? arch : tip;
        pitch += Math.sin(clock * 2 * busy + i * 1.7 - n * 0.55) * 0.075 * (1 - p.limp);
        way += Math.sin(clock * 1.3 * busy + i * 2.1 + n * 0.5) * 0.1 * (1 - p.limp * 0.7);
        if (y + Math.sin(pitch) * JOINT_LENGTH < r + floor && pitch < 0) pitch = Math.max(pitch, Math.asin(Math.max(-1, Math.min(0, (r + floor - y) / JOINT_LENGTH)))); // it lies along the ground
        this.along.set(Math.sin(way) * Math.cos(pitch), Math.sin(pitch), -Math.cos(way) * Math.cos(pitch));
        this.place.position.set(x, y, z).addScaledVector(this.along, JOINT_LENGTH / 2);
        this.place.quaternion.setFromUnitVectors(this.up, this.along);
        this.place.scale.set(r, JOINT_LENGTH, r);
        this.place.updateMatrix();
        this.arms.setMatrixAt(i * JOINTS + n, this.place.matrix);
        // A sucker on the underside, which faces out when the arm is raised.
        this.place.position.x += Math.sin(way) * Math.sin(pitch) * r * 0.85;
        this.place.position.y -= Math.cos(pitch) * r * 0.85;
        this.place.position.z -= Math.cos(way) * Math.sin(pitch) * r * 0.85;
        this.place.scale.setScalar(r * 0.45);
        this.place.updateMatrix();
        this.suckers.setMatrixAt(i * JOINTS + n, this.place.matrix);
        x += this.along.x * JOINT_LENGTH;
        y += this.along.y * JOINT_LENGTH;
        z += this.along.z * JOINT_LENGTH;
      }
    }
    this.arms.instanceMatrix.needsUpdate = this.suckers.instanceMatrix.needsUpdate = true;
  }

  /** The tide: it rises, rolls, and drains away. Frost turns it to ice first. */
  private drawSea(g: Golem, dt: number, clock: number, won: boolean) {
    this.ice = Math.max(0, this.ice - dt * 0.8);
    this.spark = Math.max(0, this.spark - dt * 3);
    const tide = won ? 0 : g.tide ?? 0, high = this.ice > 0.35 ? 1 : tide > TIDE_SECONDS ? (TIDE_SECONDS + TIDE_RISES - tide) / TIDE_RISES : clamp01(tide / 0.7);
    this.level += (high * DEEP - this.level) * ease(6, dt);
    this.sea.visible = this.brim.visible = this.level > 0.015;
    if (!this.sea.visible) return;
    const at = this.sea.geometry.attributes.position, calm = this.ice > 0 ? 0.15 : 1;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), z = at.getZ(i);
      at.setY(i, this.level + (Math.sin(x * 1.1 + clock * 1.9 * calm) + Math.sin(z * 1.3 - clock * 1.5 * calm) + Math.sin((x + z) * 2.3 + clock * 2.6 * calm) * 0.5) * 0.085 * calm);
    }
    at.needsUpdate = true;
    this.brim.position.y = this.level;
    this.sea.material.color.copy(WATER).lerp(ICE, clamp01(this.ice * 2)).lerp(SPARK, this.spark * 0.7);
    this.sea.material.emissive.copy(SPARK);
    this.sea.material.emissiveIntensity = this.spark * 0.5;
    this.sea.material.opacity = 0.6 + clamp01(this.ice * 2) * 0.3;
  }
}
