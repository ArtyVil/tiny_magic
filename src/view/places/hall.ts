import * as THREE from 'three';
import { GONE, thingsOf } from '../../game/places';
import type { GameEvent } from '../../game/world';
import type { RuneId } from '../../spells';
import { dice, plain, rock, shaded, topped, tube, curve, type Paint, type Spot } from '../bosses/clay';
import type { SpellView } from '../spell-view';
import type { Air } from './air';
import { bowl, clump, flatLine, jar, mesa, paved, pillar, rubble, rune, soil, stairs, tuft, wall } from './builders';
import { drift, Flames, shaft } from './flow';
import { near, rising, Site, things, type Lamp, type PlaceView, type Seen } from './kit';
import { brick, cutout, ground, hills, slab, turned, wedge, type Flat } from './shapes';

const { PI, sin, cos, hypot, abs, max, min } = Math;
const AIR: Air = {
  top: 0x4a3f8c, middle: 0xa483c8, horizon: 0xffd29a, below: 0xb9825c, sun: 0xfff0c8, sunAt: [0.42, 0.3, -1], sunSize: 0.12,
  cloud: 0xffdcb0, clouds: 0.52, cloudSize: 1.2, fog: 0xd3a184, near: 30, far: 190, light: 0xffd498, bright: 2.7, fill: 0xd6c4ff, filling: 1.0, sky: 0xbfa9e4, ground: 0x9a7350, around: 1.75,
  grade: { shade: 0x5a3aa8, tint: 0.55, rich: 1.1, glow: 0.7, ring: 0xffb050 },
};
const SAND = [0xb87f45, 0xf0c27c], TILE = [0xc79a68, 0xbb8d5c, 0xd0a674, 0xb38655], TINTS = [0x7f9a7c, 0x7d90a8, 0xa9705a, 0xa4a068], GOLD = 0xffc85a, FIRE = 0xff8a30, TEAL = 0x3f9c94, RUST = 0xb04e34, CREAM = 0xe9cf9c;
const FIRES: { at: Spot; size: number }[] = [{ at: [-6.4, 2.02, -20.4], size: 1.35 }, { at: [6.4, 2.02, -20.4], size: 1.35 }, { at: [0, 2.7, 20.6], size: 1.7 }, { at: [-21.4, 4.35, -11.2], size: 0.8 }, { at: [21.4, 4.35, -11.2], size: 0.8 }, { at: [-21.4, 4.35, 3.8], size: 0.8 }, { at: [21.4, 4.35, 3.8], size: 0.8 }];
/** How the columns are painted, from the foot up. */
const BANDS: [number, number][] = [[0.08, 0x9c7048], [0.13, CREAM], [0.23, TEAL], [0.26, GOLD], [0.36, RUST], [0.39, CREAM], [0.76, 0xd6aa74], [0.79, CREAM], [0.88, TEAL], [0.91, GOLD], [1, RUST]], HEAD: [number, number][] = [[0.34, TEAL], [0.5, GOLD], [0.84, RUST], [1, CREAM]];
const FALLS = 0.62, COLUMN = 5.6;

/**
 * The Buried Hall, for the stone golem: a temple that was built round a cell. The empty shape in the far wall, with chains
 * torn out beside it, is where the golem stood. Four painted columns still stand on the open floor, until it runs into them.
 */
export class Hall implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly columns: THREE.InstancedMesh;
  private readonly fires = new Flames(FIRES);
  /** Which way each column falls, and for how long it has. */
  private readonly falls: { angle: number; age: number }[] = [];

  constructor() {
    const site = new Site(), lamps: Lamp[] = FIRES.map(({ at, size }) => ({ at: [at[0], at[1] + 0.4, at[2]], color: FIRE, reach: size * 7, power: 0.55 }));
    this.floor(site, lamps);
    this.walls(site, lamps);
    this.beyond(site);
    this.root = site.build();
    const stone = shaded(0x7c5638, 0xc79a68, 0xefcf9e, 0.18);
    this.columns = things(4, clay => {
      clay.add('', brick(1.86, 0.34, 1.86, 0.08), stone);
      const body = pillar(4.1, t => (t < 0.05 ? 0.86 : 0.76 - t * 0.14), BANDS), drum = clay.add('', body.shape, body.paint, { at: [0, 0.32, 0] }), top = pillar(0.72, t => 0.62 + 0.4 * t ** 1.6, HEAD);
      clay.add('', top.shape, top.paint, { at: [0, 4.4, 0] });
      clay.add('', brick(1.7, 0.42, 1.7, 0.1), stone, { at: [0, 5.1, 0] });
      clay.add('', rock(0.5, 0.24, 0.46, 4, 12, 4), stone, { at: [0.2, 5.6, -0.14], turn: [0, 0.4, 0.1] });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; clay.draw('', { on: [drum], lines: [rune((['circle', 'roll', 'battlement', 'circle'] as RuneId[])[i], 0.62)], width: 0.075, at: [sin(a) * 0.68, 2.55, cos(a) * 0.68], out: [sin(a), 0, cos(a)], lift: 0.012 }, plain(0x5e4634, 0.1)); }
    });
    thingsOf({ place: 'golem', seats: 1 }).forEach((_, i) => { this.falls[i] = { angle: 0, age: 0 }; this.stand(i, 0, 0, 0); });
    this.root.add(this.columns, this.fires.mesh, shaft([-15, 17, -13], [-3.5, 0, 1.5], 1.6, 3.8, 0xffd698, 0.3), shaft([14, 19, -15], [8.6, 0, -6.4], 1.0, 2.3, 0xffd698, 0.24),
      drift({ kind: 'mote', count: 130, colors: [0xffe2b0, 0xffc987], high: 9, wide: 38, size: 0.6 }), drift({ kind: 'ember', count: 36, colors: [0xffb050, 0xff8030], high: 8, wide: 44, speed: 0.6 }));
  }

  /** Leans a column over, from upright at 0 to lying down, and lets it sink into the sand. */
  private stand(i: number, angle: number, lean: number, sink: number) {
    const { x, z } = thingsOf({ place: 'golem', seats: 1 })[i], dx = sin(angle), dz = -cos(angle), axis = new THREE.Vector3(dz, 0, -dx);
    this.columns.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, -sink, z), new THREE.Quaternion().setFromAxisAngle(axis, lean).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * PI) / 2)), new THREE.Vector3(1, sink > 1.5 ? 0.0001 : 1, 1)));
    this.columns.instanceMatrix.needsUpdate = true;
  }

  private floor(site: Site, lamps: Lamp[]) {
    const tile = near(paved(TILE, { vary: 0.16, dim: 15 }), lamps), inlay = near(paved([0x8a5f3d, 0x946745], { dim: 15 }), lamps), pale = near(paved([0xe0bd8a, 0xd6b17d], { dim: 15 }), lamps), roll = dice(6), size = 2.1;
    const square = (x: number, z: number, w: number, h = w): Flat[] => [[x - w / 2, z + h / 2], [x + w / 2, z + h / 2], [x + w / 2, z - h / 2], [x - w / 2, z - h / 2]];
    const columns = thingsOf({ place: 'golem', seats: 1 });
    for (let i = -9; i <= 9; i++) for (let k = -10; k <= 9; k++) {
      const x = i * size, z = k * size;
      if (max(abs(x), abs(z)) < size * 2.4) continue; // the pattern in the middle
      const by = columns.some(c => { const f = hypot(x - c.x, z - c.z); return f > 1.4 && f < 2.6; });
      site.add('floor', slab(square(x, z, size), { top: 0.004 - roll() * 0.022, gap: 0.03, cut: 0.05, deep: 0.16 }), by && (i + k) % 2 === 0 ? near(paved([TINTS[(i * 3 + k + 40) % 4]], { dim: 15 }), lamps) : tile);
    }
    // Diamonds in squares, as large as the middle of the room.
    const diamond = (r: number): Flat[] => [[0, r], [r, 0], [0, -r], [-r, 0]], w = size * 5;
    const frame = (from: number, to: number, paint: Paint, turned_: boolean) => { for (let i = 0; i < 4; i++) { const a = i * PI / 2 + (turned_ ? 0 : PI / 4), b = a + PI / 2, k = turned_ ? 1 : Math.SQRT2; site.add('floor', slab([[sin(a) * to * k, cos(a) * to * k], [sin(b) * to * k, cos(b) * to * k], [sin(b) * from * k, cos(b) * from * k], [sin(a) * from * k, cos(a) * from * k]], { gap: 0.02, cut: 0.03, deep: 0.16, top: -roll() * 0.008 }), paint); } };
    frame(w / 2 - 0.55, w / 2, inlay, false);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, c = (w / 2 - 0.55), q: Flat = [sin(a) * c * Math.SQRT2, cos(a) * c * Math.SQRT2]; site.add('floor', slab(upward([q, [sin(a) > 0 ? 0 : 0, q[1]], [q[0], 0]]), { gap: 0.03, cut: 0.03, deep: 0.16 }), pale); }
    frame(3.45, w / 2 - 0.56, inlay, true);
    frame(2.75, 3.45, pale, true);
    frame(1.35, 1.94, tile, false);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; site.add('floor', slab(upward([[sin(a) * 2.72, cos(a) * 2.72], [sin(a) * 1.96 + cos(a) * 0.76, cos(a) * 1.96 - sin(a) * 0.76], [sin(a) * 1.96 - cos(a) * 0.76, cos(a) * 1.96 + sin(a) * 0.76]]), { gap: 0.03, cut: 0.03, deep: 0.16 }), near(paved([TEAL]), lamps)); }
    site.add('floor', slab(diamond(1.86), { gap: 0.04, cut: 0.05, deep: 0.16 }), near(paved([RUST]), lamps));
    site.add('floor', slab(diamond(1.2), { gap: 0, cut: 0.03, top: 0.012, deep: 0.1 }), pale);
    site.add('floor', flatLine(rune('circle', 0.95), 0.1), plain(GOLD, 0.1), { at: [0, 0.02, 0] });
    site.add('floor', turned([[25, -0.2], [0, -0.19]], 24), plain(0x7a5236, 0.05));
    // Sand has blown in. It lies low where people fight, and climbs up the walls.
    const high = (x: number, z: number) => {
      const r = hypot(x, z), out = max(0, r - 13.6), drifted = hills(x * 1.5, z * 1.5, 2) * 0.16 - 0.1;
      return min(r < 13.8 ? 0.045 : 9, drifted) + out * 0.1 * (1 + 0.6 * hills(x, z, 5)) + max(0, 4.4 - hypot(x * 0.8, z + 19)) * 0.42;
    };
    site.add('floor', ground(3.2, 25.5, high, 14, 64), near(soil(SAND[0], SAND[1], { size: 2, dim: 17 }), lamps));
  }

  private walls(site: Site, lamps: Lamp[]) {
    const stone = near(rising(shaded(0x7c5638, 0xbf9060, 0xeccb98, 0.24), -0.4, 3.4, 0.62), lamps), trim: Paint = near(shaded(0x8a5f3d, 0xd6aa74, 0xf6daa8, 0.14), lamps), gold = shaded(0x9a6420, 0xf0b848, 0xfff0a8, 0.24);
    const ragged = (seed: number, low: number, top: number) => (t: number) => low + (top - low) * (0.5 + 0.5 * sin(t * 9 + seed) * cos(t * 4.3 + seed * 2));
    // Two rows of painted columns carry what is left of the roof.
    const body = pillar(7.1, t => (t < 0.06 ? 1.26 : 1.12 - t * 0.18), BANDS), low = pillar(2.6, t => (t < 0.14 ? 1.26 : 1.12 - t * 0.1), BANDS.map(([t, c]) => [min(1, t * 2.7), c])), head = pillar(1.2, t => 0.94 + 0.58 * t ** 1.5, HEAD);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const x = s * 18.7, z = -14.6 + i * 7.5, stump = (s < 0 && i === 3) || (s > 0 && i === 1), top = stump ? 3.4 : 9;
      site.group({ at: [x, -0.1, z] }, () => {
        site.add('tall', brick(3, 0.6, 3, 0.12), stone);
        const { shape, paint } = stump ? low : body;
        site.add('tall', shape, near(rising(paint, 0, 2.4, 0.72), lamps), { at: [0, 0.55, 0] });
        if (stump) {
          site.add('tall', rock(0.98, 0.45, 0.94, i, 14, 4), stone, { at: [0, 3.1, 0] });
          rubble(site, 'tall', [s * -1.6, 0, 1], 1.6, 7, 0.75, stone, i + 3, 0.2);
        } else {
          site.add('tall', head.shape, near(head.paint, lamps), { at: [0, 7.62, 0] });
          site.add('tall', brick(2.6, 0.6, 2.6, 0.12), stone, { at: [0, 8.8, 0] });
        }
      });
      if (i < 4 && !(s < 0 && i >= 2 && i < 4) && !(s > 0 && i < 2)) site.add('tall', brick(1.9, 1.15, 7.4, 0.12), trim, { at: [x, top + 0.3, z + 3.75] });
    }
    site.add('tall', brick(1.9, 1.1, 6.2, 0.12), trim, { at: [16.9, 0.75, -11.4], turn: [0.36, 0.5, 0.1] }); // a beam that came down
    // The side walls, one of them broken open to the dunes.
    wall(site, 'far', { long: 50, block: 2.6, high: 1.35, deep: 1.6, courses: ragged(1, 4.5, 8.5) }, { at: [22.8, -0.4, 0], turn: [0, -PI / 2, 0] }, stone, 5);
    wall(site, 'far', { long: 50, block: 2.6, high: 1.35, deep: 1.6, courses: t => ragged(4, 5, 8.5)(t) * (abs(t - 0.36) < 0.12 ? 0.16 : abs(t - 0.36) < 0.18 ? 0.6 : 1) }, { at: [-22.8, -0.4, 0], turn: [0, PI / 2, 0] }, stone, 6);
    wall(site, 'far', { long: 46, block: 2.6, high: 1.35, deep: 1.6, courses: ragged(2, 5, 8) }, { at: [0, -0.4, 25] }, stone, 7);
    rubble(site, 'far', [-20.6, 0, 7], 3, 12, 0.95, stone, 9);
    // Torches on brackets, and jars and bones that were left in the aisles.
    for (const { at: [x, y, z] } of FIRES.slice(3)) { site.add('far', turned([[0.08, -1.1], [0.14, -0.4], [0.34, -0.12], [0.34, 0], [0.2, 0]], 7), shaded(0x33262c, 0x5c4a48, 0x8a7568), { at: [x, y, z] }); site.add('far', brick(0.9, 0.12, 0.12, 0.02), shaded(0x33262c, 0x5c4a48, 0x8a7568), { at: [x + Math.sign(x) * 0.4, y - 0.7, z] }); }
    const clay = near(shaded(0x6f3f2a, 0xb06a44, 0xdc9c6c, 0.16), lamps), bone = plain(0xe8dcc0, 0.16), roll = dice(14);
    for (const [i, [x, z]] of ([[-17.2, -10.6], [-16.6, -11.6], [-17.9, -11.8], [17.6, 7.2], [16.8, 8.3], [-17, 12.6], [17.4, 13.8], [16.6, 14.6], [5.6, 19.4], [-5.4, 19.8], [-6.4, 19]] as Flat[]).entries()) site.add('tall', jar(1.1 + (i % 3) * 0.32, 0.42 + (i % 2) * 0.12), clay, { at: [x, 0.25, z], turn: i % 4 === 3 ? [1.4, i, 0] : [0, i, 0.04] });
    for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1; site.add('tall', tube(curve([0, 0, 0], [0.24, 0.05, 0.1], [0.5, 0, 0.06]), { radius: t => 0.035 + 0.035 * abs(t - 0.5) * 2, sides: 5, rings: 4 }), bone, { at: [s * (15.6 + roll() * 2.4), 0.5, -3 + roll() * 9], turn: [0, roll() * 6, 0] }); }
    // The far wall with the golem's cell: a deep frame, steps, a gold diamond above, and the shape of what stood in it.
    const z = -24.4, dark = near(shaded(0x3a2a34, 0x5c4348, 0x7a5a54, 0.2), lamps);
    for (const s of [-1, 1]) {
      wall(site, 'far', { long: 15.5, block: 2.6, high: 1.35, deep: 1.8, courses: ragged(s + 3, 6, 9) }, { at: [s * 16.4, -0.4, z] }, stone, 11 + s);
      for (const [w, h, d, x, front] of [[4.4, 10.5, 3.6, 7.6, 0], [3.2, 12.6, 3, 7.4, 0], [1.3, 8.6, 1, 5.1, 1.6]]) site.add('far', brick(w, h, d, 0.2), front ? trim : stone, { at: [s * x, -0.4, z + front] });
      for (let i = 0; i < 5; i++) site.add('far', brick(4.7, 0.34, 3.9, 0.08), i % 2 ? near(plain(TEAL, 0.16), lamps) : trim, { at: [s * 7.6, 1.6 + i * 1.9, z] });
      const slate = site.add('far', brick(2.4, 5, 0.5, 0.1), trim, { at: [s * 7.6, 2.3, z + 1.95] });
      site.carve('far', { on: [slate], lines: [rune('circle', 1.3).map(([x, y]) => [x, y + 1.5]), rune('battlement', 1.3), rune('roll', 1.3).map(([x, y]) => [x, y - 1.5])], width: 0.16, at: [s * 7.6, 4.8, z + 2.2], out: [0, 0, 1], lift: 0.02 }, near(plain(RUST), lamps));
      // Chains that held it, torn out of the stone.
      for (let i = 0; i < 7; i++) site.add('far', turned([[0.24, -0.06], [0.32, 0], [0.24, 0.06], [0.18, 0]], 8), shaded(0x2d2a36, 0x575264, 0x8d8798), { at: [s * (3.9 - i * 0.16 - max(0, i - 3) * 0.3), 5.6 - i * 0.62 + max(0, i - 5) * 0.4, z + 1.7 + i * 0.22], turn: [i % 2 ? PI / 2 : 0.2, 0, i % 2 ? 0.3 : PI / 2] });
      site.add('far', bowl(2.1, 1.05), shaded(0x4a3528, 0x9c7040, 0xe0ac60, 0.2), { at: [s * 6.4, 0, -20.4] });
    }
    site.add('far', brick(14, 9, 1, 0), dark, { at: [0, -0.4, z - 1.6] });
    // A shape with broad shoulders and a small head, cut deep into the back of the cell.
    site.add('far', cutout([[-1.5, 0], [-1.3, 2.4], [-2.7, 1.6], [-3.1, 4.1], [-2.0, 5.5], [-0.8, 5.7], [-0.7, 6.7], [0.7, 6.7], [0.8, 5.7], [2.0, 5.5], [3.1, 4.1], [2.7, 1.6], [1.3, 2.4], [1.5, 0]], 0.3, 0.12), plain(0x17111d, 0.3), { at: [0, 0.6, z - 1.0] });
    site.carve('glow', { on: [site.add('far', brick(1.6, 1.6, 0.2, 0.05), trim, { at: [0, 7.4, z - 0.95] })], lines: [rune('circle', 1)], width: 0.13, at: [0, 8.2, z - 0.85], out: [0, 0, 1], lift: 0.02 }, plain(FIRE));
    for (const [w, h, d, y] of [[12.4, 1.3, 2.6, 8.6], [13.6, 0.7, 3.2, 9.9], [11, 1.2, 2.4, 10.6]]) site.add('far', brick(w, h, d, 0.14), trim, { at: [0, y, z + 0.6] });
    site.group({ at: [0, 15.4, z + 0.8], turn: [0, 0, PI / 4] }, () => {
      const edge = (r: number, w: number, d: number, paint: Paint) => { for (let i = 0; i < 4; i++) site.group({ turn: [0, 0, (i * PI) / 2] }, () => site.add('far', cutout([[-r, r], [r, r], [r - w, r - w], [w - r, r - w]], d, 0.08), paint)); };
      edge(4.3, 1.0, 1.5, stone);
      edge(3.3, 0.55, 1.9, gold);
      edge(1.7, 0.4, 1.6, gold);
      for (let i = 0; i < 4; i++) site.group({ turn: [0, 0, (i * PI) / 2] }, () => { site.add('far', brick(0.36, 1.4, 1.1, 0.06), gold, { at: [0, 1.6, 0] }); site.add('glow', cutout([[0.5, 1.9], [1.35, 1.9], [1.9, 1.35], [1.9, 0.5]], 0.5, 0.04), plain(0xffd87a, 0.2)); });
      site.add('glow', cutout([[-0.7, 0.7], [0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]], 1.2, 0.1), plain(0xfff0b0));
    });
    stairs(site, 'far', { wide: 9, steps: 4, rise: 0.22, run: 0.55 }, { at: [0, -0.3, -20.6] }, stone);
    // The fire behind you, on its own steps.
    for (const [w, h, d] of [[9, 0.3, 6], [7.6, 0.6, 4.6], [6.2, 0.9, 3.4]]) site.add('tall', brick(w, h, d, 0.07), trim, { at: [0, -0.1, 20.8] });
    site.add('tall', bowl(1.9, 1.35, 10), shaded(0x4a3528, 0x9c7040, 0xe0ac60, 0.2), { at: [0, 0.8, 20.6] });
  }

  private beyond(site: Site) {
    const sand = soil(0xb8804a, 0xf2c888, { size: 7, dim: 999 }), cliff = topped(shaded(0x6a4a5c, 0xa8765e, 0xe0b088, 0.24), 0xe2b48c, 0xf6d4a6, 0.8);
    site.add('far', ground(25, 170, (x, z) => -1.6 + hills(x * 0.55, z * 0.55, 1) * 4.2 * min(1, (hypot(x, z) - 25) / 22), 9, 44), sand);
    ([[0.55, 74, 13, 34], [-0.62, 88, 17, 44], [-1.35, 62, 11, 26], [1.4, 80, 15, 32], [0.18, 118, 20, 40], [-2.2, 76, 14, 28], [2.4, 84, 15, 36]] as [number, number, number, number][]).forEach(([a, far, wide, high], i) => {
      const x = sin(a) * far, z = -cos(a) * far, roll = dice(i + 3);
      for (let k = 0; k < 3; k++) site.add('far', mesa(wide * (0.9 - k * 0.24), high * (0.5 + k * 0.25), i * 5 + k, { sides: 11, steep: 0.62 }), cliff, { at: [x + (roll() - 0.5) * wide, -4, z + (roll() - 0.5) * wide] });
    });
    // A smaller temple in the haze, and what is left of an arch in the sand.
    for (const [w, h, y] of [[22, 4, 0], [18, 4, 4], [13, 3.6, 8]]) site.add('far', brick(w, h, w * 0.6, 0.5), cliff, { at: [-44, y - 2, -58], turn: [0, 0.4, 0] });
    for (let i = 0; i < 4; i++) site.add('far', turned([[1.1, 0], [0.9, 9], [1.4, 10]], 7), cliff, { at: [-50 + i * 4, 9.4, -55 + i * -1.6] });
    for (let i = 0; i < 7; i++) if (i !== 5) site.add('far', wedge(5.2, 7.2, -PI / 2 + (i / 7) * PI, -PI / 2 + ((i + 1) / 7) * PI, 2.2), cliff, { at: [-36, -1.6, 1], turn: [0, 1.2, 0] });
    for (const [i, [x, z]] of ([[-28, 4], [-31, 10], [-27, -3], [-34, -4]] as Flat[]).entries()) { tuft(site, [x, -0.6, z], 1.3, 9, [0x7c7a3c, 0xa89a50], i + 2); clump(site, [x + 1.4, -0.4, z + 1], 0.7, [0x5a5a2c, 0x8c8840, 0xb8ac5c], i + 9, { leaves: 10 }); }
  }

  react(events: GameEvent[], spells: SpellView): void {
    for (const e of events) {
      if (e.type === 'toppled') {
        this.falls[e.i as number] = { angle: e.angle as number, age: 0 };
        spells.scatter(e.x as number, 1, e.z as number, 60, { colors: [0xe8c890, 0xc79a68], width: 2, speed: 3, size: 0.5, life: 1.1, pull: -0.6 });
      }
      if (e.type === 'chipped') spells.scatter(e.x as number, 1.2, e.z as number, 22, { colors: [0xe8c890, 0xa87c50], width: 1, speed: 4, size: 0.22, life: 0.7, pull: -5 });
    }
  }

  draw({ land, dt, spells }: Seen): void {
    this.fires.draw(() => true, dt);
    land.rests.forEach((rest, i) => {
      const fall = this.falls[i];
      if (rest !== GONE) { if (fall.age) { fall.age = 0; this.stand(i, 0, 0, 0); } return; }
      const was = fall.age;
      fall.age += dt;
      if (was > 6 || !dt && was) return;
      const t = min(1, fall.age / FALLS), bounce = fall.age > FALLS ? 0.07 * abs(sin((fall.age - FALLS) * 9)) * max(0, 1 - (fall.age - FALLS) * 2) : 0;
      this.stand(i, fall.angle, (PI / 2 + 0.02) * t * t - bounce, max(0, fall.age - 1.4) * 0.8);
      if (was < FALLS && fall.age >= FALLS) { // it lands
        const { x, z } = thingsOf(land)[i];
        for (let k = 1; k <= 4; k++) spells.scatter(x + sin(fall.angle) * k * (COLUMN / 4), 0.4, z - cos(fall.angle) * k * (COLUMN / 4), 34, { colors: [0xf0d8a8, 0xc79a68, 0xe8c890], width: 1.6, speed: 3.4, size: 0.55, life: 1.3, pull: -0.4 });
      }
    });
  }
}
/** Turns an outline round if its top would look down. */
const upward = (line: Flat[]): Flat[] => (line.reduce((s, p, i) => { const q = line[(i + 1) % line.length]; return s + p[1] * q[0] - p[0] * q[1]; }, 0) > 0 ? line : [...line].reverse());
