import * as THREE from 'three';
import { ahead, angleTo, distance, turnBetween } from '../game/combat';
import { BLIZZARD_RADIUS, EXPLOSION, GEYSER_DELAY, GEYSER_RADIUS, GLACIER_DELAY, GLACIER_RADIUS, HAIL_RADIUS, MUD_RADIUS, ROCKS_DELAY, ROCKS_RADIUS, STEAM_RADIUS, STORM_RADIUS, SURF_HALF, SURF_RANGE, SURF_SPEED, TORNADO_RADIUS, WALL_WIDTH, WHIRL_RADIUS, type Effect } from '../game/effects';
import type { Player, World } from '../game/world';
import type { SpellKind } from '../spells';
import { boulder } from './models';
import { Particles } from './particles';
import { colorOf } from './spell-colors';

const UP = 1.1;
type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
/** What is on screen for one spell. `update` moves it, and `t` runs from 0 to 1 over the spell's life. */
interface Look { root: THREE.Group; update(e: Effect, t: number): void }

const glow = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
function part(shape: THREE.BufferGeometry, color: number, opacity = 1, x = 0, y = 0, z = 0): Part {
  const m = new THREE.Mesh(shape, glow(color, opacity));
  m.position.set(x, y, z);
  return m;
}
const solid = (shape: THREE.BufferGeometry, color: number, shine: number) =>
  new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: shine, flatShading: true }));
/** A ring on the ground that shows how far an area spell reaches. */
const circle = (radius: number, color: number) => part(new THREE.RingGeometry(radius - 0.14, radius, 48).rotateX(-Math.PI / 2), color, 0.75, 0, 0.08);
const spread = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Grows quickly at first, then settles. */
const burst = (t: number) => 1 - (1 - Math.min(1, t)) ** 3;
const fadeEnds = (t: number) => Math.min(1, t * 8, (1 - t) * 6);

/** Builds the look of a spell, centred on its position and facing -z. */
function build(kind: SpellKind, e: Effect, w: World): Look {
  const root = new THREE.Group(), color = colorOf(kind);
  const add = <T extends THREE.Object3D>(o: T) => { root.add(o); return o; };
  switch (kind) {
    case 'fire': {
      const core = add(part(new THREE.IcosahedronGeometry(0.28, 1), 0xfff0b8, 1, 0, UP)), shell = add(part(new THREE.IcosahedronGeometry(0.45, 1), color, 0.6, 0, UP));
      return { root, update(f, t) {
        if (!f.stage) return void shell.scale.setScalar(1 + Math.sin(f.age * 40) * 0.15);
        const size = burst(t * 1.6) * EXPLOSION;
        shell.scale.setScalar(size / 0.45);
        core.scale.setScalar((size * 0.6) / 0.28);
        shell.material.opacity = 0.65 * (1 - t);
        core.material.opacity = 1 - t;
      } };
    }
    case 'stone': {
      const shape = new THREE.SphereGeometry(1.7, 10, 6, Math.PI * 1.5 - Math.PI / 3, (Math.PI * 2) / 3, Math.PI * 0.2, Math.PI * 0.45).rotateY(Math.PI);
      const face = add(part(shape, color, 0.4, 0, 0.5));
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(shape, 1), new THREE.LineBasicMaterial({ color, transparent: true }));
      edges.position.y = 0.5;
      root.add(edges);
      face.rotation.y = edges.rotation.y = Math.PI;
      return { root, update(f, t) {
        const left = f.life - f.age, blink = left < 1 ? 0.55 + 0.45 * Math.sin(f.age * 25) : 1; // warns before it ends
        face.material.opacity = 0.36 * fadeEnds(t) * blink;
        edges.material.opacity = 0.9 * fadeEnds(t) * blink;
      } };
    }
    case 'wind': case 'sandstorm': {
      const arcs = spread(5).map(i => add(part(new THREE.TorusGeometry(1, 0.05 + 0.02 * (i % 2), 4, 18, Math.PI * 0.6).rotateX(Math.PI / 2).rotateY(Math.PI * 0.8), color, 0.8, 0, 0.5 + (i % 3) * 0.55)));
      return { root, update(_, t) {
        arcs.forEach((arc, i) => {
          const far = Math.max(0.01, burst(t * 1.3 - i * 0.09) * (8 - i * 0.9));
          arc.scale.set(far * 0.75, 1, far);
          arc.material.opacity = 0.85 * (1 - t);
        });
      } };
    }
    case 'frost': {
      const spikes = spread(13).map(i => {
        const far = 1.6 + i * 0.58, a = ((i * 0.618) % 1 - 0.5) * 0.6, spike = add(solid(new THREE.ConeGeometry(0.2 + far * 0.03, 1 + far * 0.1, 5), color, 0.5));
        spike.position.set(Math.sin(a) * far, 0, -Math.cos(a) * far);
        spike.rotation.set(-0.5, a, 0);
        return { spike, far };
      });
      return { root, update(_, t) {
        for (const { spike, far } of spikes) spike.scale.setScalar(Math.max(0.01, burst(t * 4 - far * 0.2) * Math.min(1, (1 - t) * 4)));
      } };
    }
    case 'storm': {
      const g = w.golem, seen = g && turnBetween(angleTo(e, g), e.angle) < 0.4, far = seen ? Math.min(14, distance(e, g)) : 14;
      const bend = seen ? angleTo(e, g) - e.angle : 0;
      const path = (wild: number, seed: number) => spread(13).map(i => new THREE.Vector3(
        i % 12 ? Math.sin(i * 12.9 + seed) * wild : 0, UP + 0.4 + (i % 12 ? Math.cos(i * 7.7 + seed) * wild : 0), (-far * i) / 12));
      const bolts = [[0.45, 0.07, 1], [0.8, 0.025, 4], [0.7, 0.025, 8]].map(([wild, thick, seed]) => {
        const line = new THREE.CatmullRomCurve3(path(wild, seed), false, 'catmullrom', 0);
        return add(part(new THREE.TubeGeometry(line, 48, thick, 4), thick > 0.05 ? 0xffffff : color));
      });
      bolts.push(add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path(0.45, 1), false, 'catmullrom', 0), 48, 0.2, 5), color, 0.4)));
      root.userData.bend = bend;
      return { root, update(_, t) { for (const b of bolts) b.material.opacity = (b === bolts[3] ? 0.45 : 1) * (1 - t); } };
    }
    case 'steam': {
      const puffs = spread(16).map(i => {
        const a = i * 2.4, far = STEAM_RADIUS * (0.45 + 0.5 * ((i * 0.618) % 1));
        return add(part(new THREE.IcosahedronGeometry(1.2 + (i % 3) * 0.35, 1), color, 0.2, Math.sin(a) * far, 0.7 + (i % 4) * 0.3, Math.cos(a) * far));
      });
      add(circle(STEAM_RADIUS, color));
      return { root, update(f, t) {
        puffs.forEach((p, i) => {
          p.scale.setScalar(burst(t * 6) * (1 + Math.sin(f.age * 1.5 + i) * 0.12));
          p.material.opacity = 0.2 * fadeEnds(t);
        });
      } };
    }
    case 'lavawall': case 'icewall': {
      const lava = kind === 'lavawall';
      const blocks = spread(9).map(i => {
        const tall = 1.7 + ((i * 0.618) % 1) * 1, shape = lava ? boulder(0.55, 0.5, i).scale(0.85, tall, 0.8) : new THREE.ConeGeometry(0.46, tall * 1.6, 5);
        const b = add(solid(shape, lava ? (i % 2 ? 0xff6a2a : 0x7a3340) : color, lava ? 0.75 : 0.4));
        b.position.set(((i - 4) / 8) * (WALL_WIDTH - 0.7), tall * 0.5, (i % 2) * 0.35 - 0.17);
        b.rotation.y = i;
        return b;
      });
      return { root, update(_, t) { root.scale.y = Math.max(0.01, burst(t * 14) * Math.min(1, (1 - t) * 10)); for (const b of blocks) b.visible = t < 1; } };
    }
    case 'firewhirl': case 'tornado': case 'waterspout': {
      const tall = kind === 'tornado' ? 6.5 : kind === 'waterspout' ? 4.6 : 3.8, wide = kind === 'tornado' ? 2.4 : kind === 'waterspout' ? 1.5 : WHIRL_RADIUS * 0.8;
      const rings = spread(10).map(i => {
        const up = i / 9, r = add(part(new THREE.TorusGeometry(0.3 + up ** 1.3 * wide, 0.1 + up * 0.09, 5, 16, Math.PI * 1.55).rotateX(Math.PI / 2), i % 3 ? color : 0xfff1d0, 0.7, 0, 0.15 + up * tall));
        return r;
      });
      if (kind === 'tornado') add(circle(TORNADO_RADIUS, color));
      return { root, update(f, t) {
        rings.forEach((r, i) => {
          r.rotation.y = -f.age * (13 - i * 0.7) + i;
          r.position.x = Math.sin(f.age * 4 + i * 0.5) * i * 0.03;
          r.position.z = Math.cos(f.age * 4 + i * 0.5) * i * 0.03;
          r.material.opacity = 0.7 * fadeEnds(t);
        });
      } };
    }
    case 'blast': {
      const ball = add(part(new THREE.IcosahedronGeometry(1, 2), color, 0.6, 0, 0.9, -2)), core = add(part(new THREE.IcosahedronGeometry(0.7, 1), 0xfff6d8, 1, 0, 0.9, -2));
      const wave = add(part(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), 0xfff1d0, 0.9, 0, 0.1, -1));
      return { root, update(_, t) {
        ball.scale.setScalar(0.1 + burst(t * 1.5) * 2.7);
        core.scale.setScalar(0.1 + burst(t * 2) * 1.8);
        wave.scale.setScalar(0.1 + burst(t) * 5);
        ball.material.opacity = 0.6 * (1 - t);
        core.material.opacity = Math.max(0, 1 - t * 2);
        wave.material.opacity = 0.9 * (1 - t);
      } };
    }
    case 'blizzard': {
      const ground = add(part(new THREE.CircleGeometry(BLIZZARD_RADIUS, 40).rotateX(-Math.PI / 2), color, 0.22, 0, 0.06)), edge = add(circle(BLIZZARD_RADIUS, color));
      return { root, update(_, t) { ground.material.opacity = 0.28 * fadeEnds(t); edge.material.opacity = 0.8 * fadeEnds(t); } };
    }
    case 'hail': {
      add(circle(HAIL_RADIUS, color));
      const stones = spread(6).map(i => {
        const a = i * 2.4, s = add(solid(new THREE.OctahedronGeometry(0.45), color, 0.6));
        s.position.set(Math.sin(a) * (i % 3) * 1.1, 0, Math.cos(a) * (i % 3) * 1.1);
        return s;
      });
      return { root, update(f) {
        stones.forEach((s, i) => {
          const wait = (i + 1) / 3 - f.age; // each lands a third of a second after the last
          s.visible = wait > -0.15 && wait < 0.5;
          s.position.y = Math.max(0.2, wait * 22);
          s.rotation.set(f.age * 9, f.age * 7, 0);
        });
      } };
    }
    case 'water': { // Surf: a curling wall of water that rolls forward
      const crest = add(new THREE.Group());
      const cols = spread(11).map(i => {
        const x = ((i - 5) / 5) * SURF_HALF, edge = 1 - Math.abs(i - 5) / 6;
        const body = part(new THREE.CylinderGeometry(0.55, 0.7, 1, 8, 1, true), color, 0.55, x, 0, 0);
        const foam = part(new THREE.IcosahedronGeometry(0.5, 0), 0xf0fbff, 0.9, x, 0, -0.2);
        crest.add(body, foam);
        return { body, foam, x, edge };
      });
      return { root, update(f, t) {
        const d = Math.min(SURF_RANGE, (SURF_SPEED * f.age) / Math.max(0.45, f.size)); // the whole look is scaled by the spell's size
        crest.position.z = -d;
        cols.forEach(({ body, foam, edge }, i) => {
          const height = (1.3 + edge * 1.5 + Math.sin(f.age * 9 + i) * 0.25) * Math.min(1, f.age * 8);
          body.scale.set(1, Math.max(0.01, height), 1);
          body.position.y = height / 2;
          foam.position.y = height + 0.1;
          foam.scale.setScalar(0.8 + Math.sin(f.age * 12 + i * 2) * 0.2);
          body.material.opacity = 0.55 * Math.min(1, (1 - t) * 3);
          foam.material.opacity = 0.9 * Math.min(1, (1 - t) * 3);
        });
      } };
    }
    case 'geyser': {
      add(circle(GEYSER_RADIUS, color));
      const column = add(part(new THREE.CylinderGeometry(0.9, 1.4, 6, 12, 1, true), color, 0.6, 0, 3));
      const core = add(part(new THREE.CylinderGeometry(0.4, 0.7, 6.5, 8, 1, true), 0xf0fbff, 0.8, 0, 3.2));
      return { root, update(f, t) {
        const up = f.stage ? burst((f.age - GEYSER_DELAY) * 5) : 0.01;
        column.scale.set(1, Math.max(0.01, up), 1);
        core.scale.set(1, Math.max(0.01, up), 1);
        column.position.y = 3 * up;
        core.position.y = 3.2 * up;
        column.material.opacity = f.stage ? 0.6 * (1 - t) : 0;
        core.material.opacity = f.stage ? 0.8 * (1 - t) : 0;
        root.children[0].scale.setScalar(f.stage ? 1 : 0.85 + 0.15 * Math.sin(f.age * 18));
      } };
    }
    case 'glacier': {
      add(circle(GLACIER_RADIUS, color));
      const shards = spread(14).map(i => {
        const a = i * 2.4, far = (i % 4) * 0.9 + (i ? 0.4 : 0), tall = 1.6 + ((i * 0.618) % 1) * 2.2;
        const shard = add(solid(new THREE.ConeGeometry(0.4 + (i % 3) * 0.1, tall, 5), i % 3 ? color : 0xeaffff, 0.5));
        shard.position.set(Math.sin(a) * far, tall / 2, Math.cos(a) * far);
        shard.rotation.set(Math.sin(i) * 0.25, 0, Math.cos(i) * 0.25);
        return shard;
      });
      return { root, update(f, t) {
        const up = f.stage ? burst((f.age - GLACIER_DELAY) * 7) : 0.01;
        shards.forEach((s, i) => s.scale.setScalar(Math.max(0.01, up * Math.min(1, (1 - t) * 4 + (i % 2) * 0.1))));
      } };
    }
    case 'mudpit': {
      const pit = add(part(new THREE.CircleGeometry(MUD_RADIUS, 32).rotateX(-Math.PI / 2), 0x5b4128, 0.8, 0, 0.05));
      const wet = add(part(new THREE.CircleGeometry(MUD_RADIUS * 0.8, 32).rotateX(-Math.PI / 2), color, 0.35, 0, 0.07));
      add(circle(MUD_RADIUS, color));
      return { root, update(f, t) { pit.material.opacity = 0.8 * fadeEnds(t); wet.material.opacity = (0.3 + Math.sin(f.age * 3) * 0.08) * fadeEnds(t); } };
    }
    case 'thunderstorm': {
      add(circle(STORM_RADIUS, color));
      const cloud = add(part(new THREE.SphereGeometry(1, 10, 7).scale(STORM_RADIUS * 0.95, 0.8, STORM_RADIUS * 0.95), 0x3a3f6b, 0.85, 0, 6.5));
      const bolt = add(part(new THREE.CylinderGeometry(0.06, 0.2, 6.2, 5), 0xffffff, 1, 0, 3.2));
      return { root, update(f, t) {
        cloud.material.opacity = 0.85 * fadeEnds(t);
        const since = f.age - f.stage * 0.8; // a flash for a moment after each strike
        bolt.visible = f.stage > 0 && since < 0.18;
        bolt.position.x = Math.sin(f.stage * 4.1) * 1.8;
        bolt.position.z = Math.cos(f.stage * 2.7) * 1.8;
      } };
    }
    case 'rocks': {
      const mark = add(part(new THREE.CircleGeometry(ROCKS_RADIUS, 36).rotateX(-Math.PI / 2), color, 0.3, 0, 0.06));
      add(circle(ROCKS_RADIUS, color));
      const stones = spread(6).map(i => {
        const a = i * 2.4, far = i ? 0.8 + (i % 3) * 0.6 : 0, s = add(solid(boulder(i ? 0.6 : 1, 0.4, i), 0xb09078, 0.15));
        s.position.set(Math.sin(a) * far, 0, Math.cos(a) * far);
        return s;
      });
      return { root, update(f) {
        const wait = ROCKS_DELAY - f.age;
        mark.material.opacity = 0.15 + Math.min(0.4, f.age * 0.25);
        stones.forEach((s, i) => { s.position.y = Math.max(0.3, wait * 26 + i * 0.5 * Math.max(0, wait * 4)); s.visible = wait < 0.7; s.rotation.x = Math.max(0, wait) * 5 + i; });
      } };
    }
  }
}

/** Draws every spell in the world: one look per spell, plus shared particles and one shared light. */
export class SpellView {
  readonly root = new THREE.Group();
  private readonly looks = new Map<number, Look>();
  private readonly dust = new Particles();
  private readonly light = new THREE.PointLight(0xffffff, 0, 16, 1.4);

  constructor() { this.root.add(this.dust.points, this.light); }

  /** How many spells are drawn, and how many particles are alive. */
  get count(): number { return this.looks.size; }
  get particles(): number { return this.dust.alive; }
  set density(v: number) { this.dust.density = v; }

  draw(w: World, dt: number): void {
    let flare = 0;
    for (const e of w.effects) {
      let look = this.looks.get(e.id);
      if (!look) {
        look = build(e.kind, e, w);
        this.looks.set(e.id, look);
        this.root.add(look.root);
      }
      look.root.position.set(e.x, 0, e.z);
      look.root.rotation.y = -e.angle - ((look.root.userData.bend as number) ?? 0);
      look.root.scale.setScalar(Math.max(0.45, e.size));
      look.update(e, Math.min(1, e.age / e.life));
      if (!w.paused) this.shed(e, dt);
      const bright = e.kind === 'stone' || e.kind === 'steam' ? 3 : 13 * Math.max(0.15, 1 - e.age / Math.min(e.life, 1.2));
      if (bright > flare) {
        flare = bright;
        this.light.color.setHex(colorOf(e.kind));
        this.light.position.set(e.x, 2, e.z);
      }
    }
    this.light.intensity = flare;
    const alive = new Set(w.effects.map(e => e.id));
    for (const [id, look] of this.looks) if (!alive.has(id)) this.remove(id, look);
    if (!w.paused) this.dust.step(dt);
  }

  /** A jet of breath along `angle` from a spot, for as long as it is called. Fire by default; other bosses pass their own colours, height and width. */
  flame(x: number, z: number, angle: number, dt: number, look: { colors?: [number, number]; y?: number; spread?: number } = {}): void {
    const [c1, c2] = look.colors ?? [0xff7a1a, 0xffd36a], y = look.y ?? 2.6, spread = look.spread ?? 0.7;
    for (let i = this.dust.howMany(520 * dt); i > 0; i--) {
      const a = angle + (Math.random() - 0.5) * spread, v = 15 * (0.5 + Math.random() * 0.7);
      this.dust.add(x, y + (Math.random() - 0.6) * 1.4, z, i % 3 ? c1 : c2, 0.8, 0.4, 0.75, -1.2, Math.sin(a) * v, 0, -Math.cos(a) * v);
    }
  }

  /** Embers drifting up around somewhere hot. */
  embers(x: number, z: number, dt: number): void {
    for (let i = this.dust.howMany(34 * dt); i > 0; i--)
      this.dust.add(x + (Math.random() - 0.5) * 6, 0.5 + Math.random() * 2, z + (Math.random() - 0.5) * 6, i % 2 ? 0xff8a2a : 0xffc060, 0.5, 0.1, 1.6, 1.6);
  }

  /** Sparks from the staff when a spell becomes ready, or grey smoke when it fizzles. */
  puff(p: Player, kind: SpellKind | null): void {
    const at = ahead(p, p.aim + 0.9, 0.6);
    for (let i = 0; i < 26; i++)
      this.dust.add(at.x, 1.8, at.z, kind ? colorOf(kind) : 0x8d86a0, kind ? 2.6 : 1, kind ? 0.09 : 0.2, kind ? 0.6 : 1, kind ? -2 : 0.8);
  }

  private remove(id: number, { root }: Look) {
    this.looks.delete(id);
    this.root.remove(root);
    root.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
  }

  /** Particles that come off a spell while it lasts. */
  private shed(e: Effect, dt: number) {
    const color = colorOf(e.kind), size = Math.max(0.45, e.size), fresh = e.age <= dt * 1.5;
    const around = (n: number, radius: number, high: number, speed: number, big: number, life: number, pull: number, tint = color) => {
      for (let i = this.dust.howMany(n); i > 0; i--) {
        const a = Math.random() * Math.PI * 2, far = Math.sqrt(Math.random()) * radius * size;
        this.dust.add(e.x + Math.sin(a) * far, Math.random() * high + 0.1, e.z + Math.cos(a) * far, tint, speed, big, life, pull);
      }
    };
    /** A spray inside the cone in front of the spell. */
    const spray = (n: number, speed: number, wide: number, big: number, pull: number) => {
      for (let i = this.dust.howMany(n); i > 0; i--) {
        const a = e.angle + (Math.random() - 0.5) * wide, v = speed * (0.4 + Math.random() * 0.6);
        this.dust.add(e.x + Math.sin(a), UP * Math.random() + 0.4, e.z - Math.cos(a), color, 0.8, big, 0.55, pull, Math.sin(a) * v, Math.random(), -Math.cos(a) * v);
      }
    };
    switch (e.kind) {
      case 'fire':
        if (!e.stage) around(130 * dt, 0.3, 1.4, 0.8, 0.22, 0.4, 1.5);
        else if (e.age <= dt * 1.5) { around(90, 1, 1.6, 8, 0.2, 0.7, -6); around(30, 1, 1.5, 2.5, 0.5, 0.9, 1.5, 0x6b4a5e); }
        break;
      case 'stone': around(14 * dt, 1.5, 1.8, 0.2, 0.07, 0.8, 0.8); break;
      case 'wind': if (fresh) spray(80, 17, 1, 0.1, 0); break;
      case 'sandstorm': if (e.age < 0.4) spray(700 * dt, 15, 1.1, 0.16, -1); break;
      case 'frost': if (fresh) spray(110, 15, 0.75, 0.13, -3); break;
      case 'water': { // spray thrown up along the front of the wave
        const d = Math.min(SURF_RANGE * size, SURF_SPEED * e.age), sin = Math.sin(e.angle), cos = Math.cos(e.angle);
        for (let i = this.dust.howMany(260 * dt); i > 0; i--) {
          const lateral = (Math.random() - 0.5) * 2 * SURF_HALF * size;
          this.dust.add(e.x + sin * d + cos * lateral, 0.6 + Math.random() * 1.8, e.z - cos * d + sin * lateral, i % 3 ? color : 0xf0fbff, 1.4, 0.16, 0.6, -5);
        }
        break;
      }
      case 'geyser':
        if (e.stage) around(220 * dt, GEYSER_RADIUS * 0.4, 6, 3, 0.18, 0.7, -3);
        else around(40 * dt, GEYSER_RADIUS, 0.3, 0.8, 0.1, 0.6, 1);
        break;
      case 'glacier': if (e.stage && e.age - GLACIER_DELAY <= dt * 1.5) around(100, GLACIER_RADIUS, 2, 5, 0.14, 0.9, -2); break;
      case 'mudpit': around(24 * dt, MUD_RADIUS, 0.4, 0.4, 0.14, 0.9, 1.2, 0x7a5a3a); break;
      case 'waterspout': around(160 * dt, 1.1, 3.5, 2, 0.14, 0.6, 3); break;
      case 'thunderstorm': around(120 * dt, STORM_RADIUS, 6, 0.5, 0.07, 0.5, -12); if (e.stage && e.age - e.stage * 0.8 <= dt * 1.5) around(60, 1.2, 4, 7, 0.16, 0.5, -1, 0xfff6a8); break;
      case 'storm': if (fresh) spray(50, 24, 0.12, 0.1, -2); break;
      case 'blast': if (fresh) spray(160, 12, 2.6, 0.22, -7); break;
      case 'steam': around(26 * dt, 4.6, 0.6, 0.3, 0.4, 1.8, 0.8); break;
      case 'firewhirl': around(150 * dt, 1.2, 3, 2, 0.2, 0.6, 4); break;
      case 'tornado': around(110 * dt, 3, 4.5, 2.5, 0.12, 0.9, 3); break;
      case 'blizzard': around(230 * dt, BLIZZARD_RADIUS, 4.5, 1.6, 0.11, 1, -4.5); break;
      case 'hail': around(26 * dt, HAIL_RADIUS, 1, 2.5, 0.09, 0.5, -4); break;
      case 'lavawall': case 'icewall':
        for (let i = this.dust.howMany(60 * dt); i > 0; i--) {
          const along = (Math.random() - 0.5) * WALL_WIDTH * size;
          this.dust.add(e.x + Math.cos(e.angle) * along, Math.random() * 1.6, e.z + Math.sin(e.angle) * along, color, 0.5, 0.15, 0.8, e.kind === 'lavawall' ? 2.5 : -0.6);
        }
        break;
      case 'rocks':
        if (e.stage && e.age - ROCKS_DELAY <= dt * 1.5) around(110, 2.4, 0.6, 6, 0.28, 0.9, -7, 0xc9ab8d);
        else if (!e.stage) around(22 * dt, ROCKS_RADIUS, 0.3, 0.6, 0.09, 0.6, 1);
        break;
    }
  }
}
