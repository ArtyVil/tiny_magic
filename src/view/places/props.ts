import * as THREE from 'three';
import { solidsOf, thingsOf, type Land, type PlaceId } from '../../game/places';
import { crystal, curve, dice, plain, rock, shaded, topped, tube, type Clay } from '../bosses/clay';
import type { Felt } from '../forces';
import { ball, barrel, box, Tumble, type Body, type Mould } from '../tumble';
import { banded, picked, things } from './kit';
import type { Lying } from './litter';
import { brick as onBase, turned } from './shapes';

/** A block round its own middle, as everything that tumbles is. */
const brick = (wide: number, high: number, deep: number, cut?: number) => onBase(wide, high, deep, cut).translate(0, -high / 2, 0);
/** What a thing sounds like when it hits something. */
export type Knock = 'clay' | 'wood' | 'pebble' | 'ice' | 'soft';
interface Loose { count: number; mould: Mould; make(clay: Clay): void; knock: Knock; /** It breaks into pieces of these colours when hit this hard. */ breaks?: { hard: number; colors: number[] }; /** Its size can differ this much from one to the next. */ vary?: number; lies?: boolean }

const jar = (wide: number, high: number): [number, number][] => [[wide * 0.42, -high / 2], [wide * 0.88, -high * 0.24], [wide, 0.02 * high], [wide * 0.72, high * 0.27], [wide * 0.42, high * 0.36], [wide * 0.55, high / 2], [wide * 0.36, high * 0.48], [0, high * 0.3]];
const pot = (count: number, wide: number, high: number, bands: [number, number][], colors: number[]): Loose => ({
  count, mould: barrel([[wide * 0.42, -high / 2], [wide, 0], [wide * 0.5, high / 2]], 0.7), knock: 'clay', breaks: { hard: 5.2, colors }, vary: 0.2,
  make: clay => { clay.add('', turned(jar(wide, high), 9), banded(bands)); },
});
const stones = (count: number, size: number, dark: number, middle: number, light: number, knock: Knock = 'pebble'): Loose => ({
  count, mould: box(size * 1.7, size * 1.2, size * 1.5, 1.7), knock, vary: 0.5, make: clay => { clay.add('', rock(size, size * 0.72, size * 0.88, 5, 14, 3.4), shaded(dark, middle, light)); },
});
const log = (count: number, r: number, long: number, bark: [number, number, number], end: number): Loose => ({
  count, mould: barrel([[r, -long / 2], [r, 0], [r, long / 2]], 1.2), knock: 'wood', vary: 0.25, lies: true,
  make: clay => { clay.add('', turned([[r * 0.94, -long / 2], [r, -long / 2 + 0.03], [r * 1.02, 0], [r, long / 2 - 0.03], [r * 0.94, long / 2]], 8), shaded(...bark)); for (const s of [1, -1]) clay.add('', turned([[r * 0.94, 0], [r * 0.55, 0.004], [r * 0.5, 0.004], [0, 0.004]], 8), banded([[0.3, end], [0.5, bark[1]], [1, end]]), { at: [0, (s * long) / 2, 0], turn: [s > 0 ? 0 : Math.PI, 0, 0] }); },
});
const pumpkin: Loose = {
  count: 5, mould: ball(0.27, 0.9), knock: 'soft', vary: 0.3, breaks: { hard: 7.5, colors: [0xe8822c, 0xf6b04a, 0xc4601e] },
  make: clay => {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; clay.add('', rock(0.12, 0.22, 0.15, i, 14, 2.3), shaded(0xa8481a, 0xe47c26, 0xffb04e, 0.12), { at: [Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15], turn: [0, a, 0] }); }
    clay.add('', tube(curve([0, 0.16, 0], [0.02, 0.27, 0.01], [0.07, 0.34, 0.03]), { radius: t => 0.045 - t * 0.02, sides: 5, rings: 3 }), plain(0x5f7a34));
  },
};
const crate = (count: number, size: number): Loose => ({
  count, mould: box(size, size, size, 1.1), knock: 'wood', breaks: { hard: 9, colors: [0xa87850, 0x7c573e] },
  make: clay => {
    const wood = shaded(0x6a4630, 0xa3744a, 0xd0a068), dark = shaded(0x46302a, 0x74503a, 0x9a7048), k = size / 2;
    clay.add('', brick(size * 0.92, size * 0.92, size * 0.92, 0.01), wood);
    for (const x of [-1, 1]) for (const z of [-1, 1]) clay.add('', brick(size * 0.15, size, size * 0.15, 0.012), dark, { at: [x * k * 0.88, 0, z * k * 0.88] });
    for (const y of [-1, 1]) for (const s of [-1, 1]) { clay.add('', brick(size, size * 0.13, size * 0.13, 0.012), dark, { at: [0, y * k * 0.88, s * k * 0.9] }); clay.add('', brick(size * 0.13, size * 0.13, size, 0.012), dark, { at: [s * k * 0.9, y * k * 0.88, 0] }); }
  },
});
const skull: Loose = {
  count: 3, mould: barrel([[0.16, -0.16], [0.24, 0], [0.17, 0.2]], 0.8), knock: 'wood', vary: 0.3,
  make: clay => {
    const bone = shaded(0x9a8274, 0xdcc8ac, 0xfff2d8), dark = plain(0x2c1c24);
    clay.add('', rock(0.22, 0.2, 0.25, 3, 18, 2.4), bone, { at: [0, 0.03, 0] });
    clay.add('', rock(0.13, 0.1, 0.13, 6, 12, 3.2), bone, { at: [0, -0.12, 0.17] });
    for (const s of [-1, 1]) { clay.add('', rock(0.06, 0.065, 0.05, 4, 10, 2.4), dark, { at: [s * 0.095, 0.02, 0.215] }); clay.add('', tube(curve([s * 0.17, 0.14, 0.02], [s * 0.3, 0.24, -0.02], [s * 0.33, 0.38, 0.04]), { radius: t => 0.05 * (1 - t * 0.85), sides: 5, rings: 4 }), shaded(0x4a3436, 0x7c5c52, 0xb08c70)); }
  },
};
const bone: Loose = {
  count: 6, mould: barrel([[0.1, -0.36], [0.05, 0], [0.1, 0.36]], 0.5, 5), knock: 'wood', vary: 0.5, lies: true,
  make: clay => { const paint = shaded(0x9a8274, 0xdcc8ac, 0xfff2d8); clay.add('', turned([[0.055, -0.33], [0.042, 0], [0.055, 0.33]], 6), paint); for (const y of [-1, 1]) for (const s of [-1, 1]) clay.add('', rock(0.07, 0.075, 0.06, y + s + 3, 10, 2.3), paint, { at: [s * 0.05, y * 0.35, 0] }); },
};
const pearl = (count: number, r: number, dark: number, middle: number, light: number, knock: Knock): Loose => ({ count, mould: ball(r, 0.8), knock, vary: 0.35, make: clay => { clay.add('', new THREE.IcosahedronGeometry(r, 1), shaded(dark, middle, light, 0.12)); } });
const acorn: Loose = {
  count: 6, mould: barrel([[0.05, -0.2], [0.17, -0.02], [0.18, 0.1], [0.06, 0.2]], 0.7), knock: 'wood', vary: 0.4,
  make: clay => { clay.add('', turned([[0, -0.22], [0.04, -0.18], [0.14, -0.06], [0.16, 0.06]], 8), shaded(0x7a4a26, 0xb87a3c, 0xe8b468)); clay.add('', turned([[0.16, 0.03], [0.2, 0.06], [0.17, 0.15], [0.06, 0.2], [0.03, 0.27], [0, 0.27]], 8), shaded(0x46352a, 0x74563e, 0xa07c56)); },
};
const mushroom: Loose = {
  count: 4, mould: barrel([[0.08, -0.2], [0.24, 0.05], [0.1, 0.18]], 0.6), knock: 'soft', vary: 0.4,
  make: clay => { clay.add('', turned([[0.09, -0.2], [0.065, 0], [0.07, 0.06]], 7), plain(0xe6dcc0)); clay.add('', turned([[0.06, 0.03], [0.25, 0.02], [0.23, 0.12], [0.13, 0.2], [0, 0.22]], 10), topped(shaded(0x8a2f26, 0xc84a32, 0xf08a58), 0xffe8c8, 0xffffff, 0.3, 0.16)); },
};
const shell: Loose = {
  count: 5, mould: barrel([[0.05, -0.2], [0.2, -0.05], [0.12, 0.12], [0.04, 0.24]], 0.7), knock: 'clay', vary: 0.4, lies: true,
  make: clay => { for (let i = 0; i < 6; i++) { const t = i / 6; clay.add('', turned([[0.21 * (1 - t) + 0.02, 0], [0.17 * (1 - t) + 0.02, 0.055], [0.12 * (1 - t), 0.08]], 8, i * 0.5), picked(i % 2 ? [0xf0b8a0, 0xe89a88] : [0xfff0dc, 0xf6dcc0]), { at: [0.02 * i, -0.16 + i * 0.07, 0] }); } clay.add('', turned([[0, -0.03], [0.12, -0.02], [0.21, 0]], 8), plain(0xf8c8b0), { at: [0, -0.16, 0] }); },
};
const prism: Loose = { count: 6, mould: barrel([[0.24, -0.26], [0.24, 0.26]], 2, 6), knock: 'pebble', vary: 0.35, make: clay => { clay.add('', turned([[0.22, -0.26], [0.25, -0.22], [0.25, 0.22], [0.21, 0.26], [0, 0.26]], 6), shaded(0x5c5498, 0xbc9cac, 0xf4dcb8)); clay.add('', turned([[0, -0.26], [0.22, -0.26]], 6), plain(0x5c5498)); } };
const ice: Loose = { count: 5, mould: box(0.5, 0.44, 0.46, 1), knock: 'ice', vary: 0.4, breaks: { hard: 7, colors: [0xbfeaff, 0x8fd0f4, 0xeafaff] }, make: clay => { clay.add('', brick(0.5, 0.44, 0.46, 0.05), shaded(0x4a90c8, 0x8fd0f4, 0xeafaff)); } };
const gem: Loose = { count: 4, mould: barrel([[0.05, -0.24], [0.13, -0.05], [0.12, 0.08], [0.03, 0.28]], 0.8, 6), knock: 'ice', vary: 0.5, lies: true, make: clay => { clay.add('', crystal(0.52, 0.13, 4), shaded(0x8c2c4c, 0xe0483c, 0xffb060), { at: [0, -0.24, 0] }); clay.add('', turned([[0, -0.26], [0.13, -0.22]], 6), plain(0x8c2c4c)); } };

const CLAY = [0xc4683c, 0xe08a54, 0x9a4a2c];
/** The loose things of each place. All are knee-high at most, so that they never hide a wizard, a spell or a warning. */
const LOOSE: Record<PlaceId, Loose[]> = {
  training: [pumpkin, crate(4, 0.5), pot(4, 0.2, 0.44, [[0.2, 0x8f4a2e], [0.5, 0xc4683c], [0.62, 0xf0d8a8], [1, 0xc4683c]], CLAY)],
  duel: [stones(7, 0.26, 0x5c70b0, 0x9aacd4, 0xe4ecf8), pot(5, 0.19, 0.46, [[0.3, 0x3f64c4], [0.45, 0xffc85a], [0.6, 0xf4f0e4], [1, 0x3f64c4]], [0x3f64c4, 0xffc85a, 0xf4f0e4])],
  golem: [pot(6, 0.22, 0.54, [[0.25, 0x3c58b8], [0.42, 0xf4f0e4], [0.6, 0xffc85a], [1, 0x3c58b8]], [0x3c58b8, 0xf4f0e4, 0xffc85a]), pot(4, 0.26, 0.36, [[0.4, 0xb03c4c], [0.6, 0xffd880], [1, 0xb03c4c]], [0xb03c4c, 0xffd880]), stones(4, 0.24, 0x3a4c8e, 0x7c98d0, 0xd4e6ff)],
  dragon: [skull, bone, gem],
  titan: [log(6, 0.13, 0.7, [0x4a3048, 0x94604c, 0xe4ecf8], 0xf0c890), ice, pearl(4, 0.22, 0x8ab4e0, 0xdceaf8, 0xffffff, 'soft')],
  roc: [prism, pearl(3, 0.2, 0xb87a24, 0xf0b840, 0xfff0a8, 'ice'), log(4, 0.06, 0.8, [0x5a3440, 0xa87054, 0xe8b880], 0xf0d0a0)],
  tree: [acorn, mushroom, log(4, 0.14, 0.7, [0x5c3c5c, 0xb07c5c, 0x9ccc4c], 0xf0c888)],
  kraken: [pot(5, 0.2, 0.6, [[0.3, 0xe0805c], [0.45, 0x3458b0], [0.62, 0xffd05c], [1, 0xe0805c]], [0xe0805c, 0xffd05c, 0x3458b0]), shell, pearl(4, 0.16, 0x9ab8d0, 0xe0f4f4, 0xffffff, 'ice')],
};
/** What lies on the ground of each place. */
export const LYING: Record<PlaceId, Lying> = {
  training: { count: 260, colors: [0xffffff, 0xffc0d8, 0xf4ec54, 0x9cd84c, 0xffe89a], size: 0.2, near: 3.4, far: 15 },
  duel: { count: 150, colors: [0xf4f04c, 0x9cd84c, 0xffffff, 0x6cb83c], size: 0.12, near: 2.6, far: 14.4, sinks: 0.7, light: 1.2 },
  golem: { count: 170, colors: [0xf4f04c, 0xffd85a, 0x9cd04c, 0xffffff], size: 0.2, long: 2.6, near: 4, far: 15, sinks: 1 },
  dragon: { count: 220, colors: [0x9cd84c, 0xf4ec54, 0xe8d0b0, 0xffa050], size: 0.12, near: 2, far: 15, sinks: 0.6, light: 1.3 },
  titan: { count: 240, colors: [0xffffff, 0xdcecfa, 0xc4def4], size: 0.11, long: 0.9, near: 3, far: 15, sinks: 0.8, light: 1.2 },
  roc: { count: 170, colors: [0xffffff, 0xffcf5c, 0x8c7ce0, 0x9cd84c], size: 0.22, long: 3.2, near: 3, far: 14.6, sinks: 0.6, light: 1.3 },
  tree: { count: 220, colors: [0xffffff, 0xf4ec54, 0xffb4d0, 0x9cd84c, 0xc8e054], size: 0.2, near: 3, far: 15 },
  kraken: { count: 150, colors: [0x2f8a78, 0x5cb88a, 0xf4907a, 0xd8f0d8], size: 0.15, long: 2, near: 3, far: 15, sinks: 0.25, light: 0.7 },
};

/** Pieces of what breaks, for all things together, and how many each breaks into. */
const SHARDS = 24, PIECES = 6, PIECES_LAST = 3.2, BACK_AFTER = 16;
interface One { body: Body; kind: Loose; mesh: THREE.InstancedMesh; i: number; size: number; home: [number, number]; back: number; grown: number }

/** The loose things of one place. They only please the eye: nothing in the game knows of them, and each player sees their own. */
export class Props {
  readonly root = new THREE.Group();
  /** Told when something is heard: what, where, and how hard from 0 to 1. */
  heard: (what: Knock | 'smash', x: number, z: number, hard: number) => void = () => {};
  /** Told when something breaks, for the dust. */
  broke: (x: number, y: number, z: number, colors: number[]) => void = () => {};
  readonly world: Tumble;
  private readonly all: One[] = [];
  private readonly shards: THREE.InstancedMesh;
  private readonly pieces: { body: Body; left: number; i: number }[] = [];
  private readonly holder = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private nextPiece = 0;
  private quiet = true;

  constructor(land: Land) {
    const sea = land.place === 'kraken', roll = dice(land.place.length * 31 + land.place.charCodeAt(1)), taken: [number, number][] = [[0, 12.4], [0, 11], [0, 7], [0, -7], [0, -4], [0, 0], [2.6, 7], [-2.6, 7], [5.2, 7]];
    this.world = new Tumble(sea ? { gravity: 0.32, drag: 1.1 } : {});
    this.world.solids = this.solid(land);
    for (const kind of LOOSE[land.place]) {
      const mesh = things(kind.count, kind.make);
      this.root.add(mesh);
      for (let i = 0; i < kind.count; i++) {
        let x = 0, z = 0;
        for (let tries = 0; tries < 60; tries++) {
          const a = roll() * Math.PI * 2, r = 5 + 8.4 * Math.sqrt(roll());
          x = Math.sin(a) * r; z = Math.cos(a) * r;
          if (taken.every(([tx, tz]) => Math.hypot(tx - x, tz - z) > 1.1) && thingsOf(land).every(t => Math.hypot(t.x - x, t.z - z) > Math.max(t.solid ?? 0, t.use === 'star' ? 0 : t.r) + 0.5)) break;
        }
        taken.push([x, z]);
        const size = 1 + (roll() - 0.5) * (kind.vary ?? 0), { points, round, heavy, reach } = kind.mould;
        const body = this.world.add({ points: points.map(([a, b, c]) => [a * size, b * size, c * size]), round: round * size, heavy: heavy * size ** 3, reach: reach * size }, { x, y: 0.45, z, turn: [kind.lies ? Math.PI / 2 : 0, roll() * 6, 0] });
        this.all.push({ body, kind, mesh, i, size, home: [x, z], back: 0, grown: 1 });
      }
    }
    this.shards = things(SHARDS, clay => { clay.add('', rock(0.09, 0.035, 0.075, 3, 9, 3), (p, to) => { to.setScalar(0.75 + p.chance * 0.35); }); });
    this.root.add(this.shards);
    for (let i = 0; i < SHARDS; i++) {
      const body = this.world.add(box(0.15, 0.06, 0.13, 0.15), { x: 0, y: 0, z: 0 });
      body.gone = true;
      this.pieces.push({ body, left: 0, i });
      this.shards.setColorAt(i, this.tint.setScalar(1));
    }
    this.world.knock = (body, hard) => this.hit(body, hard);
    for (let i = 0; i < 90; i++) this.world.step(1 / 60); // everything has come to rest before anyone sees it
    this.quiet = false;
    this.lay(true);
  }

  /** What nobody can walk through, and the raised stones, which are too high for a jar to roll onto. */
  private solid(land: Land) { const solids = solidsOf(land), raised = thingsOf(land).filter(t => t.up); return raised.length ? [...solids, ...raised] : solids; }

  private hit(body: Body, hard: number) {
    if (this.quiet) return;
    const one = this.all.find(o => o.body === body);
    if (!one || one.grown < 1) return;
    const { kind } = one, [x, , z] = body.at;
    if (kind.breaks && hard > kind.breaks.hard) return this.smash(one, hard);
    this.heard(kind.knock, x, z, Math.min(1, hard / 9));
  }

  private smash(one: One, hard: number) {
    const { body, kind, size } = one, [x, y, z] = body.at, { colors } = kind.breaks!;
    Object.assign(body, { gone: true, asleep: false });
    one.back = BACK_AFTER;
    for (let k = 0; k < PIECES; k++) {
      const piece = this.pieces[this.nextPiece++ % SHARDS], a = (k / PIECES) * Math.PI * 2 + x, out = 1.4 + (k % 3) * 0.7 + hard * 0.12;
      Object.assign(piece.body, { gone: false, asleep: false, still: 0, at: [x + Math.sin(a) * 0.12 * size, Math.max(0.12, y + (k % 3) * 0.1), z + Math.cos(a) * 0.12 * size], v: [body.v[0] * 0.5 + Math.sin(a) * out, 2 + (k % 2) * 1.4, body.v[2] * 0.5 + Math.cos(a) * out], w: [Math.sin(k * 3) * 12, Math.cos(k * 5) * 12, Math.sin(k * 7) * 12] });
      piece.left = PIECES_LAST + (k % 3) * 0.3;
      this.shards.setColorAt(piece.i, this.tint.setHex(colors[k % colors.length]));
    }
    this.shards.instanceColor!.needsUpdate = true;
    this.heard('smash', x, z, Math.min(1, hard / 12));
    this.broke(x, y, z, colors);
  }

  draw({ pushes, blasts, swirls }: Felt, land: Land, dt: number): void {
    if (!dt) return;
    const { world } = this;
    world.solids = this.solid(land);
    for (const p of pushes) world.shove(p);
    for (const b of blasts) world.blast(b);
    for (const s of swirls) world.swirl(s, dt);
    // Dry things break where they are when a blast is right on top of them.
    for (const b of blasts) if (b.power >= 7) for (const one of this.all) if (one.kind.breaks && !one.body.gone && b.angle === undefined && Math.hypot(one.body.at[0] - b.x, one.body.at[2] - b.z) < b.r * 0.42) this.smash(one, b.power);
    world.step(dt);
    for (const one of this.all) if (one.body.gone && (one.back -= dt) <= 0) this.mend(one);
    this.lay(false, dt);
  }

  /** What is broken comes back where it stood, if nobody is there. */
  private mend(one: One) {
    const { body, home: [x, z], kind } = one;
    Object.assign(body, { gone: false, asleep: false, still: 0, at: [x, kind.mould.reach * one.size, z], v: [0, 0, 0], w: [0, 0, 0], q: kind.lies ? [Math.SQRT1_2, 0, 0, Math.SQRT1_2] : [0, 0, 0, 1] });
    one.grown = 0;
  }

  private lay(all: boolean, dt = 0) {
    const { holder } = this;
    const put = (mesh: THREE.InstancedMesh, i: number, { at, q }: Body, size: number) => {
      holder.position.set(at[0], at[1], at[2]);
      holder.quaternion.set(q[0], q[1], q[2], q[3]);
      holder.scale.setScalar(Math.max(1e-4, size));
      holder.updateMatrix();
      mesh.setMatrixAt(i, holder.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    };
    for (const one of this.all) {
      const { body, mesh, i, size } = one;
      if (!all && body.asleep && one.grown >= 1) continue;
      one.grown = Math.min(1, one.grown + dt * 1.6);
      put(mesh, i, body, body.gone ? 0 : size * one.grown * (2 - one.grown));
    }
    for (const p of this.pieces) {
      if (!all && p.left <= 0) continue;
      p.left -= dt;
      if (p.left <= 0) p.body.gone = true;
      put(this.shards, p.i, p.body, p.left <= 0 ? 0 : Math.min(1, p.left * 2.5));
    }
  }

}
