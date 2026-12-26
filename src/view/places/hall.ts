import * as THREE from 'three';
import { GONE, thingsOf } from '../../game/places';
import type { GameEvent } from '../../game/world';
import type { RuneId } from '../../spells';
import { dice, plain, rock, shaded, type Paint, type Spot } from '../bosses/clay';
import type { SpellView } from '../spell-view';
import type { Air } from './air';
import { bowl, flatLine, paved, rubble, rune, soil, tree, wall } from './builders';
import { drift, Flames, shaft } from './flow';
import { blossoms, chandelier, DARK, garland, GILT, HALL, lancet, ogive, PALE_TRIM, pier, point, rail, rose } from './gothic';
import { near, Site, things, type Lamp, type PlaceView, type Seen } from './kit';
import type { Greens } from './leaves';
import { cliff, PALE_ROCK } from './rocks';
import { brick, cutout, ground, hills, slab, turned, type Flat } from './shapes';
import { cone, flowers, ivy, SLATE } from './village';

const { PI, sin, cos, hypot, abs, max, min } = Math;
const AIR: Air = {
  top: 0x2458c0, middle: 0x5cb0f0, horizon: 0xd0f2fc, below: 0x88b4e0, sun: 0xfff6dc, sunAt: [0.42, 0.42, -1], sunSize: 0.05,
  cloud: 0xfffdf4, cloudShade: 0x9cbcec, clouds: 0.9, fog: 0x7cb0e8, near: 26, far: 130, light: 0xfff0c0, bright: 2.9, fill: 0xc4d4ff, filling: 1.3, sky: 0x9cb8ff, ground: 0x485890, around: 1.7,
  grade: { shade: 0x24309c, tint: 0.6, rich: 1.06, glow: 0.8, ring: 0xffc860 },
};
const VINE: Greens = [0x1a5c4c, 0x7cb42c, 0xf4f04c], LEAF: Greens = [0x114a54, 0x3c9444, 0xb8dc48], TILE = [0x8c9cd0, 0x7e90c6, 0x98aada, 0x7486bc], GOLD = 0xffcf5c, FIRE = 0xffa040, RED = 0xb0243c, BLOOM = [0x6cc4ff, 0x4a90f0, 0xffffff, 0xb4a0ff], PETALS = [0xffe85a, 0xff5c5c, 0xffffff, 0xffb04a];
const FIRES: { at: Spot; size: number }[] = [{ at: [-7.4, 2.02, -18.4], size: 1.2 }, { at: [7.4, 2.02, -18.4], size: 1.2 }, { at: [0, 2.7, 20.6], size: 1.7 }, { at: [-21.4, 4.35, -11.2], size: 0.8 }, { at: [21.4, 4.35, -11.2], size: 0.8 }, { at: [-21.4, 4.35, 3.8], size: 0.8 }, { at: [21.4, 4.35, 3.8], size: 0.8 }];
const FALLS = 0.62, COLUMN = 5.6, BACK = -25.5, LOW = 2.1;

/**
 * The Buried Hall, for the stone golem: a great hall whose roof has gone, and a garden has come in. The empty shape in the
 * far wall, with chains torn out beside it, is where the golem stood, and daylight falls through it now. Four columns still
 * stand on the open floor, until it runs into them.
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
    this.columns = things(4, clay => {
      clay.add('', brick(1.86, 0.34, 1.86, 0.08), HALL);
      const body = clay.add('', turned([[0.86, 0], [0.88, 0.12], [0.76, 0.3], [0.72, 2], [0.66, 4.1]], 12), HALL, { at: [0, 0.32, 0] });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; clay.add('', turned([[0.15, 0], [0.13, 3.9]], 6), i % 2 ? DARK : PALE_TRIM, { at: [sin(a) * 0.72, 0.5, cos(a) * 0.72] }); }
      for (const y of [0.5, 1.5, 3.55]) clay.add('', turned([[0.86, 0], [0.98, 0.05], [0.98, 0.15], [0.84, 0.2]], 12), GILT, { at: [0, y, 0] });
      clay.add('', turned([[0.7, 0], [0.8, 0.1], [0.78, 0.3], [1.06, 0.7]], 12), PALE_TRIM, { at: [0, 4.4, 0] });
      clay.add('', brick(1.8, 0.42, 1.8, 0.1), HALL, { at: [0, 5.1, 0] });
      clay.add('', rock(0.5, 0.24, 0.46, 4, 12, 4), HALL, { at: [0.2, 5.6, -0.14], turn: [0, 0.4, 0.1] });
      for (let i = 0; i < 3; i++) { const a = i * 2.1, leaf = shaded(0x2c7c3c, 0x8cc43c, 0xe4ec54, 0.2); for (let k = 0; k < 11; k++) { const b = a + 0.2 * sin(k * 1.9), y = 5.3 - k * 0.28; clay.add('', rock(0.2 - k * 0.008, 0.15, 0.1, k + i, 8, 2), leaf, { at: [sin(b) * (k < 2 ? 0.96 : 0.86), y, cos(b) * (k < 2 ? 0.96 : 0.86)], turn: [0, b, 0] }); } }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; clay.draw('', { on: [body], lines: [rune((['circle', 'roll', 'battlement', 'circle'] as RuneId[])[i], 0.56)], width: 0.075, at: [sin(a) * 0.68, 2.55, cos(a) * 0.68], out: [sin(a), 0, cos(a)], lift: 0.012 }, plain(GOLD, 0.1)); }
    });
    thingsOf({ place: 'golem', seats: 1 }).forEach((_, i) => { this.falls[i] = { angle: 0, age: 0 }; this.stand(i, 0, 0, 0); });
    this.root.add(this.columns, this.fires.mesh, shaft([15, 19, -15], [2.5, 0, 3], 1.8, 4.2, 0xfff0b8, 0.3), shaft([-6, 20, -25], [-9, 0, -4], 1.6, 3.4, 0xc4ecff, 0.3), shaft([5, 21, -25], [5.6, 0, -9], 1.2, 2.8, 0xc4ecff, 0.26),
      drift({ kind: 'mote', count: 130, colors: [0xffffff, 0xffe890], high: 11, wide: 40, size: 0.8 }), drift({ kind: 'leaf', count: 80, colors: [0xf4f04c, 0xffe85a, 0xffffff, 0x9cd04c], high: 13, wide: 40 }));
  }

  /** Leans a column over, from upright at 0 to lying down, and lets it sink into the sand. */
  private stand(i: number, angle: number, lean: number, sink: number) {
    const { x, z } = thingsOf({ place: 'golem', seats: 1 })[i], dx = sin(angle), dz = -cos(angle), axis = new THREE.Vector3(dz, 0, -dx);
    this.columns.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, -sink, z), new THREE.Quaternion().setFromAxisAngle(axis, lean).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * PI) / 2)), new THREE.Vector3(1, sink > 1.5 ? 0.0001 : 1, 1)));
    this.columns.instanceMatrix.needsUpdate = true;
  }

  private floor(site: Site, lamps: Lamp[]) {
    const tile = near(paved(TILE, { vary: 0.16, dim: 15 }), lamps), inlay = near(paved([0x5468ac, 0x4c5e9e], { dim: 15 }), lamps), pale = near(paved([0xc4d4f4, 0xb4c6ec], { dim: 15 }), lamps), roll = dice(6), size = 2.1;
    const square = (x: number, z: number, w: number, h = w): Flat[] => [[x - w / 2, z + h / 2], [x + w / 2, z + h / 2], [x + w / 2, z - h / 2], [x - w / 2, z - h / 2]];
    const columns = thingsOf({ place: 'golem', seats: 1 });
    for (let i = -9; i <= 9; i++) for (let k = -10; k <= 9; k++) {
      const x = i * size, z = k * size;
      if (max(abs(x), abs(z)) < size * 2.4) continue; // the pattern in the middle
      const by = columns.some(c => { const f = hypot(x - c.x, z - c.z); return f > 1.4 && f < 2.6; });
      site.add('floor', slab(square(x, z, size), { top: 0.004 - roll() * 0.022, gap: 0.03, cut: 0.05, deep: 0.16 }), by && (i + k) % 2 === 0 ? inlay : tile);
    }
    // Diamonds in squares, as large as the middle of the room.
    const diamond = (r: number): Flat[] => [[0, r], [r, 0], [0, -r], [-r, 0]], w = size * 5;
    const frame = (from: number, to: number, paint: Paint, turned_: boolean) => { for (let i = 0; i < 4; i++) { const a = i * PI / 2 + (turned_ ? 0 : PI / 4), b = a + PI / 2, k = turned_ ? 1 : Math.SQRT2; site.add('floor', slab([[sin(a) * to * k, cos(a) * to * k], [sin(b) * to * k, cos(b) * to * k], [sin(b) * from * k, cos(b) * from * k], [sin(a) * from * k, cos(a) * from * k]], { gap: 0.02, cut: 0.03, deep: 0.16, top: -roll() * 0.008 }), paint); } };
    frame(w / 2 - 0.55, w / 2, inlay, false);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, c = (w / 2 - 0.55), q: Flat = [sin(a) * c * Math.SQRT2, cos(a) * c * Math.SQRT2]; site.add('floor', slab(upward([q, [sin(a) > 0 ? 0 : 0, q[1]], [q[0], 0]]), { gap: 0.03, cut: 0.03, deep: 0.16 }), pale); }
    frame(3.45, w / 2 - 0.56, inlay, true);
    frame(2.75, 3.45, pale, true);
    frame(1.35, 1.94, tile, false);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; site.add('floor', slab(upward([[sin(a) * 2.72, cos(a) * 2.72], [sin(a) * 1.96 + cos(a) * 0.76, cos(a) * 1.96 - sin(a) * 0.76], [sin(a) * 1.96 - cos(a) * 0.76, cos(a) * 1.96 + sin(a) * 0.76]]), { gap: 0.03, cut: 0.03, deep: 0.16 }), near(paved([0x4cb0d8]), lamps)); }
    site.add('floor', slab(diamond(1.86), { gap: 0.04, cut: 0.05, deep: 0.16 }), near(paved([RED]), lamps));
    site.add('floor', slab(diamond(1.2), { gap: 0, cut: 0.03, top: 0.012, deep: 0.1 }), pale);
    site.add('floor', flatLine(rune('circle', 0.95), 0.1), plain(GOLD, 0.1), { at: [0, 0.02, 0] });
    site.add('floor', turned([[26, -0.2], [0, -0.19]], 24), plain(0x34447c, 0.05));
    // A long carpet with a gold edge, from the fire behind you to the pattern, and from there to the stairs.
    const cloth = near(shaded(0x7c1a34, RED, 0xc83848, 0.1), lamps), edge = near(shaded(0xc88430, 0xf4bc4c, 0xffe48c), lamps), roll2 = dice(31);
    const strip = (from: number, to: number) => { const many = Math.round(abs(to - from) / 1.5), step = (to - from) / many; for (let i = 0; i < many; i++) { const a = from + i * step, b = a + step, w = 1.9 + roll2() * 0.06; site.add('floor', slab([[-w, max(a, b)], [w, max(a, b)], [w, min(a, b)], [-w, min(a, b)]], { top: 0.024, gap: 0, cut: 0.02, deep: 0.1 }), edge); site.add('floor', slab([[-w + 0.28, max(a, b)], [w - 0.28, max(a, b)], [w - 0.28, min(a, b)], [0.28 - w, min(a, b)]], { top: 0.034, gap: 0, cut: 0, deep: 0.1 }), i % 4 === 3 ? near(plain(0x7c3c9c, 0.1), lamps) : cloth); } };
    strip(5.4, 17.6); strip(-5.4, -17.2);
    // Moss has come in between the stones. It lies low where people fight, and climbs up the walls.
    const high = (x: number, z: number) => { const r = max(abs(x) * 1.0, abs(z) * 0.95), out = max(0, r - 14.6); return min(r < 14.6 ? 0.03 : 9, hills(x * 1.5, z * 1.5, 2) * 0.16 - 0.15) + out * 0.13 * (1 + 0.6 * hills(x, z, 5)) - (abs(x) < 2.4 ? 0.5 : 0); };
    site.add('floor', ground(3.2, 25.5, high, 14, 64), near(soil(0x2c7c50, 0x94c848, { size: 2, dim: 30 }), lamps));
  }

  private walls(site: Site, lamps: Lamp[]) {
    const stone = near(HALL, lamps), trim = near(PALE_TRIM, lamps), ragged = (seed: number, low: number, top: number) => (t: number) => low + (top - low) * (0.5 + 0.5 * sin(t * 9 + seed) * cos(t * 4.3 + seed * 2));
    // Two rows of piers with pointed arches between them. One pier on each side has broken off, and its arches with it.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const x = s * 18.7, z = -14.6 + i * 7.5, stump = (s < 0 && i === 3) || (s > 0 && i === 1), open = (s < 0 && (i === 2 || i === 3)) || (s > 0 && i < 2);
      pier(site, 'tall', [x, -0.1, z], stump ? 2.6 : 6.4, 0.95, { stump });
      if (stump) rubble(site, 'tall', [x + s * -1.6, 0, z + 1], 1.6, 7, 0.75, stone, i + 3, 0.2);
      if (i < 4 && !open) {
        ogive(site, 'tall', { wide: 5.2, high: 0, thick: 0.85, deep: 1.5, posts: false }, { at: [x, 8.2, z + 3.75], turn: [0, PI / 2, 0] }, stone);
        // The wall over the arch, up to a ledge that the garden has taken.
        for (const e of [-1, 1]) for (const [w, y, off] of [[0.9, 2.1, 3.3], [1.7, 3.5, 2.9], [2.6, 4.9, 2.4]]) site.add('tall', brick(1.4, 1.36, w, 0.06), stone, { at: [x, 8.2 + y, z + 3.75 + e * off] });
        site.add('tall', brick(1.9, 0.5, 7.5, 0.1), trim, { at: [x, 14.5, z + 3.75] });
        garland(site, [x - s * 0.7, 15.1, z + 0.6], [x - s * 0.7, 15.1, z + 6.9], { fat: 0.85, hang: 3.4, out: [-s, 0.4, 0], greens: i % 2 ? VINE : LEAF, seed: i * 7 + (s > 0 ? 40 : 0), leaf: 0.38 });
      } else if (i < 4) ogive(site, 'tall', { wide: 5.2, high: 0, thick: 0.85, deep: 1.5, posts: false, gone: (s < 0 && i === 2) || (s > 0 && i === 0) ? [3, 4, 5, 6, 7, 8, 9] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }, { at: [x, 8.2, z + 3.75], turn: [0, PI / 2, 0] }, stone);
      if (!stump) ivy(site, [{ at: [x - s * 1.1, 3.4 + (i % 3) * 1.6, z], r: 0.75, out: [-s, 0.2, 0], hang: 1.6 }], i % 2 ? LEAF : VINE, i + (s > 0 ? 9 : 0), 0.34);
    }
    site.add('tall', brick(1.6, 1.1, 5.4, 0.12), stone, { at: [16.9, 0.75, -11.4], turn: [0.36, 0.5, 0.1] }); // what came down
    garland(site, [16.2, 1.5, -12.4], [17.8, 2.2, -9.6], { fat: 0.55, hang: 0.8, out: [-1, 0.4, 0.4], greens: VINE, seed: 77 });
    // The side walls, with a tall window in every bay. One of them is broken open to the garden.
    for (const s of [-1, 1]) {
      const gap = (x: number, y: number) => [-15.1, -7.6, -0.1, 7.4, 14.9].some(w => abs(x - s * w) < 2.1 && y > 2.6 && y < 12);
      wall(site, 'far', { long: 50, block: 2.5, high: 1.35, deep: 1.4, courses: s > 0 ? ragged(1, 8, 13) : t => ragged(4, 8, 13)(t) * (abs(t - 0.36) < 0.12 ? 0.1 : abs(t - 0.36) < 0.18 ? 0.45 : 1), gap }, { at: [s * 22.8, -0.4, 0], turn: [0, (-s * PI) / 2, 0] }, stone, s > 0 ? 5 : 6);
      for (const [i, z] of [-15.1, -7.6, -0.1, 7.4, 14.9].entries()) if (!(s < 0 && i === 3)) lancet(site, 'far', 3.5, 5.6, { at: [s * 22.7, 2.8, z], turn: [0, (-s * PI) / 2, 0] }, { bars: 2 });
    }
    wall(site, 'far', { long: 46, block: 2.6, high: 1.35, deep: 1.6, courses: ragged(2, 8, 12), gap: (x, y) => hypot(x, y - 9.4) < 4.2 }, { at: [0, -0.4, 25] }, stone, 7);
    rose(site, 'far', 4.1, { at: [0, 9, 24.6], turn: [0, PI, 0] });
    rubble(site, 'far', [-20.6, 0, 7], 3, 12, 0.95, stone, 9);
    for (const { at: [x, y, z] } of FIRES.slice(3)) { site.add('far', turned([[0.08, -1.1], [0.14, -0.4], [0.34, -0.12], [0.34, 0], [0.2, 0]], 7), GILT, { at: [x, y, z] }); site.add('far', brick(0.9, 0.12, 0.12, 0.02), GILT, { at: [x + Math.sign(x) * 0.4, y - 0.7, z] }); }
    // Stone tubs with flowers, and flowers that grow along the walls.
    for (const [i, [x, z]] of ([[-16.7, -11], [17, 7.6], [-16.8, 12.2], [16.9, 14.2], [5.6, 19.6], [-5.6, 19.6], [-5.9, -17.4], [5.9, -17.4]] as Flat[]).entries()) {
      site.add('tall', turned([[0.62, 0], [0.7, 0.1], [0.55, 0.24], [0.86, 0.8], [0.98, 1.0], [0.86, 1.02], [0.8, 0.9], [0, 0.88]], 10), i % 2 ? stone : trim, { at: [x, 0.1, z] });
      blossoms(site, [x, 1.35, z], 0.95, i % 3 === 2 ? [0xffffff, 0xffe45a, 0xff6a5c] : BLOOM, LEAF, i * 3 + 1);
    }
    const roll = dice(14);
    for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1, end = i % 5 === 0, x = end ? s * (4 + roll() * 11) : s * (15.4 + roll() * 2.2), z = end ? 17.4 + roll() * 3 : -14 + roll() * 31; flowers(site, [[x, 0.1, z]], PETALS, i % 3 ? VINE : LEAF, i, { size: 0.42, high: 0.4, many: 4 }); }
    this.gate(site, lamps, stone, trim);
    // The fire behind you, on its own steps.
    for (const [w, h, d] of [[9, 0.3, 6], [7.6, 0.6, 4.6], [6.2, 0.9, 3.4]]) site.add('tall', brick(w, h, d, 0.07), trim, { at: [0, -0.1, 20.8] });
    site.add('tall', bowl(1.9, 1.35, 10), GILT, { at: [0, 0.8, 20.6] });
    // Two great ribs of the roof still stand, with their lights.
    for (const [z, gone] of [[-9.4, []], [13.4, [0, 1, 2, 3, 4, 5]]] as [number, number[]][]) ogive(site, 'far', { wide: 30, high: 0, thick: 1.3, deep: 1.3, parts: 8, posts: false, gone }, { at: [0, 9.5, z] }, stone);
    chandelier(site, 'far', [0, 9.5 + point(30), -9.4], 20.5, 2.1, 12);
    for (const s of [-1, 1]) chandelier(site, 'far', [s * 11.4, 24, -18.6], 13.2, 1.35, 8);
  }

  /** The far end: broad stairs to the golem's cell, a balcony over arches on both sides, and the great window over it. */
  private gate(site: Site, lamps: Lamp[], stone: Paint, trim: Paint) {
    const z = BACK, metal = shaded(0x2d2a46, 0x575a84, 0x9da4c8), red = near(shaded(0x8c2040, 0xc43444, 0xf0705c, 0.2), lamps), warm = near(shaded(0x8c3c7c, 0xe08444, 0xffc060, 0.2), lamps);
    for (let i = 0; i < 7; i++) {
      const y = i * (LOW / 7), front = -17.9 - i * 0.62;
      site.add('far', brick(10.4, LOW / 7 + 0.4, 5 - i * 0.1, 0.05), i % 2 ? trim : stone, { at: [0, y - 0.4, front - 2.5] });
      for (const [w, paint] of [[2.3, i % 3 === 1 ? warm : red]] as [number, Paint][]) { site.add('far', brick(w * 2, 0.05, 0.64, 0.01), paint, { at: [0, y + LOW / 7, front - 0.3] }); site.add('far', brick(w * 2, LOW / 7, 0.04, 0), red, { at: [0, y, front + 0.02] }); }
    }
    site.add('far', brick(12, LOW + 0.6, 4.4, 0.1), stone, { at: [0, -0.6, z + 1.2] });
    for (const s of [-1, 1]) {
      rail(site, 'far', [s * 5.6, 0, -17.9], [s * 5.6, LOW, -22.4], 1.0);
      garland(site, [s * 5.9, 1.2, -18.4], [s * 5.9, 2.8, -21.8], { fat: 0.5, hang: 1.0, out: [s * 0.4, 0.5, 0.8], greens: VINE, seed: 60 + s });
      site.add('far', bowl(2.1, 1.05), GILT, { at: [s * 7.4, 0, -18.4] });
      // Two arches with a balcony on them, windows behind, and the garden on its rail.
      for (const k of [0, 1]) { ogive(site, 'far', { wide: 5.4, high: 3.6, thick: 0.9, deep: 1.6 }, { at: [s * (9.6 + k * 6.5), -0.2, z + 2.6] }, stone); lancet(site, 'far', 2.6, 3.6, { at: [s * (9.6 + k * 6.5), 0.8, z + 0.1] }, { bars: 2, bright: false }); }
      site.add('far', brick(13.4, 0.6, 3.4, 0.1), trim, { at: [s * 13, 9, z + 1.6] });
      for (const [x, y, w] of [[6.6, 7, 1.4], [6.6, 8, 2.4], [12.85, 7.2, 1.6], [12.85, 8.1, 3.0], [19, 7.4, 1.6], [19, 8.2, 2.6]]) site.add('far', brick(w, 1.05, 1.4, 0.05), stone, { at: [s * x, y, z + 2.6] });
      rail(site, 'far', [s * 6.8, 9.6, z + 3], [s * 19.2, 9.6, z + 3], 1.05);
      garland(site, [s * 6.8, 10.4, z + 3.4], [s * 19.4, 10.4, z + 3.4], { fat: 0.95, hang: 3.0, greens: s > 0 ? VINE : LEAF, seed: 80 + s, leaf: 0.5 });
      wall(site, 'far', { long: 16.5, block: 2.6, high: 1.35, deep: 1.6, courses: ragged2(s) }, { at: [s * 15.6, -0.4, z - 0.6] }, stone, 11 + s);
      lancet(site, 'far', 2.8, 5, { at: [s * 11.4, 11, z + 0.4] }, { bars: 2 });
      for (const [w, h, x] of [[2.4, 24, 7.4], [1.7, 28, 6.9]]) site.add('far', brick(w, h, 2.4, 0.2), stone, { at: [s * x, -0.4, z] });
      cone(site, 'far', [s * 7.1, 27, z], 1.6, 7, SLATE, 5 + s);
      // Chains that held it, torn out of the stone.
      for (let i = 0; i < 7; i++) site.add('far', turned([[0.24, -0.06], [0.32, 0], [0.24, 0.06], [0.18, 0]], 8), metal, { at: [s * (4.6 - i * 0.16 - max(0, i - 3) * 0.3), 7.6 - i * 0.62 + max(0, i - 5) * 0.4, z + 1.7 + i * 0.18], turn: [i % 2 ? PI / 2 : 0.2, 0, i % 2 ? 0.3 : PI / 2] });
    }
    // The cell: a deep arch, and in its back a hole with broad shoulders and a small head, where the day comes in.
    ogive(site, 'far', { wide: 9, high: 4.4, thick: 1.5, deep: 2.6 }, { at: [0, LOW - 0.2, z + 0.4] }, stone);
    ogive(site, 'far', { wide: 7.6, high: 4.4, thick: 0.7, deep: 1.6, trim: null }, { at: [0, LOW - 0.2, z + 0.2] }, DARK);
    site.add('far', cutout([[-4.4, 0], [4.4, 0], [4.4, 5.6], [3.2, 8.4], [0, 11.6], [-3.2, 8.4], [-4.4, 5.6]], 0.5), near(DARK, lamps), { at: [0, LOW, z - 0.8] });
    site.add('glow', cutout([[-1.5, 0], [-1.3, 2.4], [-2.7, 1.6], [-3.1, 4.1], [-2.0, 5.5], [-0.8, 5.7], [-0.7, 6.7], [0.7, 6.7], [0.8, 5.7], [2.0, 5.5], [3.1, 4.1], [2.7, 1.6], [1.3, 2.4], [1.5, 0]], 0.1), plain(0xe4f8ff, 0.04), { at: [0, LOW + 0.1, z - 0.5] });
    rubble(site, 'far', [0, 0, z + 2], 2.6, 9, 0.5, stone, 19, LOW);
    // The wall over it, with three tall windows under one great arch.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) site.add('far', brick(4.6 - i * 1.0, 1.5, 1.6, 0.06), stone, { at: [s * (3.8 + i * 0.44), 14.6 - i * 1.5, z - 0.2] });
    site.add('far', brick(13, 0.7, 2.4, 0.12), trim, { at: [0, 15.2, z + 0.2] });
    garland(site, [-5.6, 16, z + 1.2], [5.6, 16, z + 1.2], { fat: 0.8, hang: 2.4, greens: VINE, seed: 91, leaf: 0.5 });
    lancet(site, 'far', 3.6, 8, { at: [0, 15.9, z] }); for (const s of [-1, 1]) lancet(site, 'far', 3.0, 5.6, { at: [s * 3.9, 15.9, z] }, { bars: 2 });
    ogive(site, 'far', { wide: 12.4, high: 5.4, thick: 1.4, deep: 2 }, { at: [0, 15.9, z] }, stone);
  }

  private beyond(site: Site) {
    const grass = soil(0x3c9444, 0xb4dc50, { size: 6, dim: 999 }), far: Paint = shaded(0x6c98dc, 0x9cc8f4, 0xdcf2ff, 0.1);
    site.add('far', ground(25, 150, (x, z) => -1.6 + hills(x * 0.55, z * 0.55, 1) * 4.2 * min(1, (hypot(x, z) - 25) / 22), 9, 44), grass);
    // Towers of the same house, blue with distance, and cliffs behind them.
    for (const [x, z, high, wide] of [[-30, -58, 46, 4], [-20, -66, 34, 3.4], [26, -62, 42, 4], [40, -50, 30, 3.2], [-58, -20, 34, 4], [56, 6, 36, 4]]) {
      site.add('far', turned([[wide * 1.15, 0], [wide, high * 0.3], [wide * 0.94, high * 0.7], [wide * 1.2, high * 0.74], [wide * 1.2, high * 0.78]], 8), far, { at: [x, -3, z] });
      site.add('far', turned([[wide * 1.3, 0], [wide * 0.5, high * 0.22], [0, high * 0.5]], 8), shaded(0x4c78c8, 0x74a8e8, 0xb4dcfc), { at: [x, high * 0.78 - 3, z] });
      for (const y of [0.35, 0.55]) lancet(site, 'far', wide * 0.5, wide * 0.9, { at: [x, high * y, z + wide * 1.02] }, { bars: 1, frame: far });
    }
    ([[0.5, 116, 26, 30], [-0.7, 110, 24, 38], [-1.4, 84, 20, 30], [1.4, 90, 22, 34], [2.6, 90, 22, 30]] as number[][]).forEach(([a, r, wide, high], i) => cliff(site, 'far', [sin(a) * r, -6, -cos(a) * r], { wide, high, seed: i + 3, stone: { ...PALE_ROCK, side: 0x94b4e4, shade: 0x6c8cd0 }, many: 16, ledge: 8, grows: LEAF }));
    for (const [i, [x, z]] of ([[-29, 5], [-34, -6], [-31, 15], [31, -14], [33, 8], [30, 22], [-12, 33], [14, 34], [16, -38], [-14, -37]] as Flat[]).entries()) tree(site, [x, -0.8, z], { high: 11 + (i % 4) * 2, leaves: i % 2 ? LEAF : VINE, seed: i + 20, layer: 'far', rich: 1.25 });
  }

  react(events: GameEvent[], spells: SpellView): void {
    for (const e of events) {
      if (e.type === 'toppled') {
        this.falls[e.i as number] = { angle: e.angle as number, age: 0 };
        spells.scatter(e.x as number, 1, e.z as number, 60, { colors: [0xd4e4ff, 0x8ca4dc], width: 2, speed: 3, size: 0.5, life: 1.1, pull: -0.6 });
      }
      if (e.type === 'chipped') spells.scatter(e.x as number, 1.2, e.z as number, 22, { colors: [0xd4e4ff, 0x7c94d0], width: 1, speed: 4, size: 0.22, life: 0.7, pull: -5 });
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
        for (let k = 1; k <= 4; k++) spells.scatter(x + sin(fall.angle) * k * (COLUMN / 4), 0.4, z - cos(fall.angle) * k * (COLUMN / 4), 34, { colors: [0xe4f0ff, 0x8ca4dc, 0xb8ccf4], width: 1.6, speed: 3.4, size: 0.55, life: 1.3, pull: -0.4 });
      }
    });
  }
}
/** Turns an outline round if its top would look down. */
const upward = (line: Flat[]): Flat[] => (line.reduce((s, p, i) => { const q = line[(i + 1) % line.length]; return s + p[1] * q[0] - p[0] * q[1]; }, 0) > 0 ? line : [...line].reverse());

/** How many rows of the wall beside the gate are left: high next to it, and broken off outside. */
const ragged2 = (s: number) => (t: number) => { const u = s > 0 ? t : 1 - t; return 15 - u * 6 + sin(u * 14) * 1.2; };
