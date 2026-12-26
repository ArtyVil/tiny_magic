import * as THREE from 'three';
import { isReady, thingsOf } from '../../game/places';
import type { GameEvent } from '../../game/world';
import { curve, dice, horn, plain, rock, shaded, topped, tube, type Paint, type Spot } from '../bosses/clay';
import type { SpellView } from '../spell-view';
import type { Air } from './air';
import { clump, fir, fronds, paved, rubble, soil, tree, tuft } from './builders';
import { drift, falls, flowing, Pools, under } from './flow';
import type { Greens } from './leaves';
import { block, blob, boulders, cliff, stony, TAN, type Stone } from './rocks';
import { near, rising, Site, type Lamp, type PlaceView, type Seen } from './kit';
import { cells, disc, ground, hills, scatter, slab, trim, turned, type Flat } from './shapes';
import { bush, flowers, ivy, PLANKS } from './village';

const { PI, sin, cos, hypot, abs, min, max } = Math;
const AIR: Air = {
  top: 0x2464c0, middle: 0x6cbce4, horizon: 0xffecc0, below: 0x9cb0b4, sun: 0xfff0c0, sunAt: [-0.46, 0.34, -1], sunSize: 0.06,
  cloud: 0xfff6e4, cloudShade: 0xa8a0d0, clouds: 0.95, fog: 0xa8d0dc, near: 34, far: 180, light: 0xffe0a0, bright: 3.0, fill: 0xccc8ff, filling: 1.25, sky: 0xb4c0f4, ground: 0x8c7888, around: 1.7,
  grade: { shade: 0x3c2c9c, tint: 0.55, rich: 1.06, glow: 0.8, ring: 0xff6a2a },
};
const LAVA = 0xff5a1c, POOLS = thingsOf({ place: 'dragon', seats: 1 }).map(({ x, z, r }) => ({ x, z, r: r * 0.96 }));
const BONE: [number, number, number] = [0xa494b4, 0xf0e2c8, 0xfffcf0], ROCK: Stone = { ...TAN, capped: 0.4 };
const LUSH: Greens = [0x0f5a50, 0x4aa03c, 0xd8ea4c], DEEP: Greens = [0x0d4a50, 0x2f8c48, 0xa0d44a], VINE: Greens = [0x24664a, 0x7ab438, 0xf0ea5c], PINE: Greens = [0x0f4a4c, 0x2f8448, 0x8cc848];
/** Where water comes down, as [x, height, z, how wide, how high, turn]. */
const FALLS: [number, number, number, number, number, number][] = [[-18.6, 13.6, -33.6, 3.2, 7.2, 0.5], [-16.6, 6.6, -29.6, 3.8, 6.8, 0.5], [21.4, 9.4, -30.4, 3.0, 9.2, -0.6]];

/**
 * The Elder's Bones, for the dragon: what is left of one that was many times its size, curled round the place where it lay
 * down. Its skull lies straight ahead and its ribs close round both sides. Two springs still rise there, and grass
 * and trees have come back over the ledges, though the ground between them is still cracked by lava.
 */
export class Bones implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly pools: Pools;

  constructor() {
    const site = new Site();
    this.floor(site);
    this.skeleton(site);
    this.beyond(site);
    this.root = site.build();
    this.pools = new Pools(POOLS, flowing('water', 0x0b46a8, 0x24a4e8, 0xffffff, 0x7a5a50), 0.02);
    this.root.add(under('lava', [0x5a100c, 0xd8420f, 0xffb84a], -0.17, 24), this.pools.mesh, drift({ kind: 'ember', count: 150, colors: [0xff8a30, 0xffc060, 0xff5a1c], high: 9, wide: 46, speed: 0.8 }), falls(FALLS.map(([x, y, z, wide, high, turn]) => ({ at: [x, y, z], wide, high, turn }))), drift({ kind: 'leaf', count: 70, colors: [0x9cd84c, 0xf4ec54, 0xffffff], high: 13, wide: 46 }));
  }

  private floor(site: Site) {
    const dry = paved([0xb49c94, 0xc0a89a, 0xa49098, 0xccb4a0], { vary: 0.14, glow: LAVA, edge: 1.18, dim: 17 }), wet = paved([0x94b060, 0xa4bc64, 0x84a45c], { vary: 0.12, edge: 1.15 });
    const seeds = scatter(148, 21.4, 11, 0.62), roll = dice(3);
    for (const c of cells(seeds, disc(21.6, 26))) {
      const x = c.reduce((s, p) => s + p[0], 0) / c.length, z = c.reduce((s, p) => s + p[1], 0) / c.length, r = hypot(x, z);
      // The springs lie in the floor, so stones are cut back round them.
      let line: Flat[] = c, green = false;
      for (const p of POOLS) { const dx = p.x - x, dz = p.z - z, d = hypot(dx, dz) || 1; if (d < p.r + 1.9) green = true; if (d < p.r * 0.55) line = []; else if (d < p.r + 2) line = trim(line, [p.x - (dx / d) * p.r * 0.96, p.z - (dz / d) * p.r * 0.96], dx / d, dz / d); }
      if (line.length < 3) continue;
      const crack = 0.05 + (r > 5 && roll() < 0.3 ? 0.07 : 0) + max(0, r - 15) * 0.02;
      site.add('floor', slab(line, { top: -roll() * 0.03 + (r > 15.5 ? (roll() - 0.3) * 0.5 : 0), gap: crack, cut: 0.07, deep: 0.6 }), green ? wet : dry);
    }
    // Green round the springs, the only green there is.
    const moss = topped(shaded(0x6c6480, 0xb0a08c, 0xecd8b0, 0.2), 0x5ca838, 0xc0e04c, 0.3, 0.7);
    POOLS.forEach(({ x, z, r }, n) => {
      site.add('floor', turned([[r * 1.12, -0.12], [r * 1.09, 0.035], [r * 0.99, 0.035], [r * 0.95, -0.12]], 20), moss, { at: [x, 0, z] });
      for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2 + n, k = 0.16 + roll() * 0.18; site.add('tall', rock(k * 1.3, k * 0.6, k, i + n * 20, 10, 3), moss, { at: [x + sin(a) * r * 1.09, 0.02, z + cos(a) * r * 1.09], turn: [0, i, 0] }); }
      for (let i = 0; i < 9; i++) { const a = i * 0.71 + n * 2, far = r * (1.18 + roll() * 0.16); tuft(site, [x + sin(a) * far, 0, z + cos(a) * far], 0.55 + roll() * 0.3, 7, [0x4a9c3c, 0x8ccc44, 0xc4e054], i + n * 9); }
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + n + 0.6, far = r * 1.25; fronds(site, 'leaf', [x + sin(a) * far, 0.06, z + cos(a) * far], 0.75, 7, shaded(0x2c8440, 0x7cbc3c, 0xd4e854), i + n * 5, { up: 0.9, droop: 0.75 }); }
    });
    // Where the floor ends, grass rises towards the bones.
    const ash = soil(0x4ca040, 0xc0dc50, { size: 2.4, dim: 999, steep: 0xc4a07c });
    site.add('floor', ground(15, 34, (x, z) => { const r = hypot(x, z); return (r - 17.2) * 0.16 + hills(x * 2.2, z * 2.2, 6) * 0.55 - 0.24; }, 8, 56), ash);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * PI * 2, k = 0.5 + roll() * 0.7; site.add('tall', rock(k, k * 0.8, k * 0.9, i + 50, 12, 3.4), stony(ROCK, 0.2), { at: [sin(a) * (15.1 + roll() * 0.8), 0.05, cos(a) * (15.1 + roll() * 0.8)], turn: [roll(), i, 0] }); }
  }

  private skeleton(site: Site) {
    const lamps: Lamp[] = [{ at: [-9, -1, -21], color: LAVA, reach: 11, power: 0.5 }, { at: [9, -1, -21], color: LAVA, reach: 11, power: 0.5 }];
    const old: Paint = near(rising(topped(shaded(...BONE, 0.18), 0x6cb03c, 0xc4e04c, 0.86, 0.3), -1, 2, 0.8), lamps), dark = plain(0x3a2c58, 0.3), roll = dice(8);
    // The spine lies in a great curve, from behind the skull round the right to the tail on the left. Under it, the ribs still stand on both sides.
    const spine = curve([-1, 8.2, -38], [9, 9.4, -36], [20, 10.2, -29], [28, 10.4, -17], [30.5, 9.8, -3], [29, 8.2, 10], [22, 5.4, 22], [10, 2.8, 30], [-5, 1.3, 33], [-19, 0.5, 28], [-28, 0.2, 17], [-31, 0.4, 5], [-29.5, 0.9, -7]);
    const bones = 62, thick = (t: number) => (t < 0.3 ? 0.9 + t * 1.2 : 1.26 - (t - 0.3) * 1.5);
    site.add('far', tube(spine, { radius: t => thick(t) * 0.78, sides: 7, rings: 70 }), old);
    for (let i = 0; i < bones; i++) {
      const t = (i + 0.5) / bones, at = spine.getPointAt(t), way = spine.getTangentAt(t), size = thick(t);
      site.group({ at: at.toArray() as Spot, turn: [0, Math.atan2(way.x, way.z), 0] }, () => {
        site.add('far', turned([[0.8 * size, -0.95 * size], [1.24 * size, -0.55 * size], [0.86 * size, 0], [1.24 * size, 0.55 * size], [0.8 * size, 0.95 * size]], 8), old, { turn: [PI / 2, 0, 0] });
        site.add('far', horn(curve([0, 0.6 * size, 0], [0, 2.3 * size, -0.3 * size], [0, 3.5 * size, -1.2 * size]), 0.5 * size, { sides: 4, rings: 4, flat: 0.5 }), old);
        for (const s of [-1, 1]) {
          const chest = t > 0.16 && t < 0.52 && i % 2 === 0, big = 1 - abs(t - 0.32) * 1.7, high = at.y;
          if (!chest) site.add('far', horn(curve([s * 0.7 * size, 0.1 * size, 0], [s * 1.9 * size, 0.2 * size, -0.3 * size]), 0.34 * size, { sides: 4, rings: 2 }), old);
          else if (!(s < 0 && i === 18)) site.add('far', horn(curve([s * 0.6, 0.1, 0], [s * 3.4 * big, 0.7, -0.3], [s * 6.3 * big, -high * 0.3, -0.5], [s * 6.7 * big, -high * 0.68, 0.1], [s * 5.0 * big, -high * 0.98, 1.0]), 0.62, { sides: 6, rings: 12, blunt: 0.55 }), old);
        }
      });
    }
    for (let i = 0; i < 5; i++) { // on the left they have broken off and stand in the ash
      const z = -13 + i * 5.6, x = -24.5 - (i % 2) * 1.4, high = [8.6, 10.4, 5.2, 9.4, 6.8][i];
      site.add('far', horn(curve([x - 1.5, -1.2, z], [x - 1.6, high * 0.45, z + 0.4], [x + 0.6, high * 0.86, z + 0.9], [x + 4.6, high, z + 1.2]), 0.86, { sides: 6, rings: 9, blunt: 0.7 }), old);
      if (i === 2) site.add('far', horn(curve([x + 5, 0.7, z - 1.5], [x + 1, 1.0, z + 0.4], [x - 3.2, 2.2, z + 2]), 0.7, { sides: 6, rings: 6 }), old);
    }
    // The skull, with its jaw on the ground, looking at whoever comes.
    site.group({ at: [-1.4, 0.4, -29.5], turn: [0.1, 0.1, 0.04], size: 2.15 }, () => {
      site.add('far', rock(2.5, 1.9, 2.9, 5, 30, 2.8), old, { at: [0, 3.9, -2.4] });
      site.add('far', rock(1.75, 1.25, 3.1, 6, 26, 3), old, { at: [0, 3.0, 1.4], turn: [0.16, 0, 0] });
      site.add('far', rock(1.35, 0.8, 1.1, 7, 18, 2.6), old, { at: [0, 2.9, 3.9] });
      for (const s of [-1, 1]) {
        site.add('far', rock(0.86, 0.72, 0.7, 8, 16, 2.4), dark, { at: [s * 1.62, 4.0, -0.35], turn: [0, s * 0.5, s * 0.3] });
        site.add('glow', rock(0.2, 0.2, 0.16, 9, 10, 2), plain(0xff7a2a), { at: [s * 1.98, 3.98, 0.32] }); // something still burns in there
        site.add('far', rock(1.05, 0.36, 0.9, 10, 14, 3), old, { at: [s * 1.7, 4.85, -0.2], turn: [0.1, s * 0.4, s * -0.36] });
        site.add('far', rock(0.34, 0.26, 0.42, 11, 10, 2), dark, { at: [s * 0.52, 3.4, 4.5] });
        site.add('far', horn(curve([s * 1.9, 5.0, -3.4], [s * 3.4, 6.5, -4.6], [s * 4.4, 8.6, -4.4], [s * 4.3, 10.6, -2.8]), 0.86, { sides: 7, rings: 12, ridges: 7 }), shaded(0x5c4c78, 0xa08894, 0xf0d8b8));
        site.add('far', horn(curve([s * 2.3, 3.6, -3.2], [s * 3.9, 4.2, -4.4], [s * 5.2, 5.6, -4.6]), 0.55, { sides: 6, rings: 7, ridges: 4 }), shaded(0x5c4c78, 0xa08894, 0xf0d8b8));
        for (let i = 0; i < 7; i++) site.add('far', horn(curve([s * (1.42 - i * 0.11), 2.35 - i * 0.02, 0.2 + i * 0.68], [s * (1.5 - i * 0.12), 1.55 - (i % 2) * 0.25, 0.32 + i * 0.68], [s * (1.36 - i * 0.12), 0.95 - (i % 2) * 0.4 + (i > 4 ? -0.2 : 0), 0.16 + i * 0.68]), 0.25, { sides: 5, rings: 4 }), old);
        site.add('far', tube(curve([s * 2.2, 2.2, -3], [s * 2.1, 0.4, -1.2], [s * 1.5, -0.1, 2], [s * 0.4, 0, 4.4]), { radius: t => 0.62 - t * 0.2, sides: 6, rings: 9, flat: 1.4 }), old);
        for (let i = 0; i < 5; i++) site.add('far', horn(curve([s * (1.75 - i * 0.2), 0.2, 0.4 + i * 0.8], [s * (1.8 - i * 0.2), 1.0, 0.5 + i * 0.8]), 0.2, { sides: 5, rings: 3 }), old);
      }
      for (let i = 0; i < 6; i++) site.add('far', horn(curve([(i - 2.5) * 0.36, 5.2 - abs(i - 2.5) * 0.12, -1.4 - (i % 2) * 0.5], [(i - 2.5) * 0.55, 6.5 - abs(i - 2.5) * 0.24, -2.8]), 0.26, { sides: 4, rings: 3 }), old);
    });
    // A huge hand, half in the ash.
    site.group({ at: [17.4, 0.3, -15.5], turn: [0, -0.7, 0] }, () => {
      for (let i = 0; i < 4; i++) { const a = -0.55 + i * 0.36; site.add('far', tube(curve([0, 0.6, 0], [sin(a) * 1.9, 1.35, cos(a) * 1.9], [sin(a) * 3.1, 0.5, cos(a) * 3.1]), { radius: t => 0.36 - t * 0.08 + 0.09 * cos(t * PI * 4), sides: 6, rings: 8 }), old); site.add('far', horn(curve([sin(a) * 3.0, 0.55, cos(a) * 3.0], [sin(a) * 3.9, 0.7, cos(a) * 3.9], [sin(a) * 4.5, -0.3, cos(a) * 4.5]), 0.3, { sides: 5, rings: 4 }), shaded(0x4c4068, 0x8c7488, 0xd8bca8)); }
      site.add('far', tube(curve([0, 0.5, 0.2], [0.8, 1.6, -3], [3, 3.4, -6.6]), { radius: t => 0.55 + 0.28 * abs(t - 0.5) * 2, sides: 7, rings: 7 }), old);
    });
    for (let i = 0; i < 9; i++) { const a = roll() * 6, r = 15.6 + roll() * 2; site.add('tall', rock(0.3 + roll() * 0.3, 0.2, 0.5, i, 10, 3), old, { at: [sin(a) * r, 0.1, cos(a) * r], turn: [0, a * 3, 0] }); }
  }

  private beyond(site: Site) {
    const grass = soil(0x4ca040, 0xb8dc4c, { size: 8, dim: 999, steep: 0xc4a07c }), far = { top: 0xb4ece4, side: 0x64b0c4, shade: 0x4484b4 }, roll = dice(17);
    site.add('far', ground(33, 170, (x, z) => 0.6 + hills(x * 0.5, z * 0.5, 3) * 4.4 * min(1, (hypot(x, z) - 32) / 20), 8, 44), grass);
    // Cliffs in ledges, with firs and shrubs on them, and two that water comes down.
    ([[-0.5, 48, 15, 22], [0.62, 46, 14, 17], [1.12, 54, 15, 26], [-1.2, 58, 16, 24], [1.75, 56, 16, 18], [-1.9, 60, 18, 22], [2.5, 58, 17, 20], [-2.6, 62, 18, 24], [0.06, 74, 22, 40]] as number[][]).forEach(([a, r, wide, high], i) => {
      const x = sin(a) * r, z = -cos(a) * r;
      cliff(site, 'far', [x, -1, z], { wide, high, seed: i + 41, stone: ROCK, many: 24, ledge: 4.2, steep: 1.2, grows: i % 2 ? LUSH : DEEP });
      for (let k = 0; k < 5; k++) { const b = k * 1.3 + i, q = wide * 1.12; fir(site, 'far', [x + sin(b) * q, 0.8, z + cos(b) * q], 6 + roll() * 4, PINE, i * 7 + k); }
    });
    // Far ones, green-blue in the haze, and one that still smokes.
    ([[-0.62, 112, 28, 46], [0.42, 124, 34, 56], [1.4, 118, 28, 44], [-1.6, 116, 30, 42], [2.7, 118, 32, 44]] as number[][]).forEach(([a, r, wide, high], i) => cliff(site, 'far', [sin(a) * r, -4, -cos(a) * r], { wide, high, seed: i + 71, stone: far, many: 15, ledge: 11, steep: 1.1 }));
    // Blocks that carry the falls, and boulders in the foam below them.
    for (const [i, [x, y, z, wide, , turn]] of FALLS.entries()) {
      for (const s of [-1, 1]) site.add('far', block(blob(1.9, i * 5 + s, 8, 0.24, 0.9), y + 0.5 + roll(), -1, { cut: 0.2, tip: 1.12 }), stony(ROCK), { at: [x + s * cos(turn) * (wide * 0.5 + 1.5), 0, z - s * sin(turn) * (wide * 0.5 + 1.5)] });
      site.add('far', block(blob(wide * 0.8, i + 9, 9, 0.2, 0.6), y - 0.08, -1, { cut: 0.12 }), stony(ROCK), { at: [x - sin(turn) * 1.5, 0, z - cos(turn) * 1.5], turn: [0, turn, 0] });
      boulders(site, 'far', Array.from({ length: 6 }, (_, k): Spot => [x + sin(turn) * 1.6 + (k - 2.5) * 0.9, y - FALLS[i][4], z + cos(turn) * 1.6 + (k % 2) * 0.8]), 0.8, ROCK, i + 50);
    }
    // Blocks of stone stand between the bones, with grass on them.
    ([[0.95, 21.6, 3.4], [-0.66, 22.4, 4.2], [-1.42, 20.4, 2.8], [2.15, 21, 3.6], [-2.35, 20.8, 4], [3.05, 21.4, 3]] as number[][]).forEach(([a, r, high], i) => cliff(site, 'far', [sin(a) * r, -0.4, -cos(a) * r], { wide: 3.4, high, seed: i + 20, stone: ROCK, many: 9, ledge: 1.3, steep: 1.3, grows: i % 2 ? VINE : LUSH }));
    for (const [i, [a, r]] of ([[0.32, 20], [-0.28, 20.5], [1.3, 19.8], [-1.9, 19.6], [2.6, 20]] as Flat[]).entries()) { rubble(site, 'far', [sin(a) * r, 0, -cos(a) * r], 2.4, 5, 0.8, stony(ROCK), i + 33, 0.2); bush(site, [sin(a + 0.16) * r, 0.7, -cos(a + 0.16) * r], 1.1 + (i % 3) * 0.2, [LUSH, DEEP, VINE][i % 3], i + 12); }
    // Trees and firs round the edge, and ivy on the bones.
    ([[-13.6, 16.4, 8, LUSH], [16.6, 6.6, 7.4, VINE], [-17.4, 2.8, 7, DEEP], [13.4, 17.6, 8.4, DEEP]] as [number, number, number, Greens][]).forEach(([x, z, high, leaves], i) => tree(site, [x, 0, z], { high, leaves, seed: i + 4, lean: [x * 0.08, z * 0.05] }));
    for (const [i, [x, z]] of ([[18.4, -8.6], [19.8, 1], [-19, -7.6], [-20.4, 9.6], [6.6, 20.6], [-5.4, 20], [20.6, 13]] as Flat[]).entries()) fir(site, 'tall', [x, 0.2, z], 4.4 + (i % 3) * 1.3, PINE, i + 3);
    ivy(site, [{ at: [-6.6, 13.6, -29], r: 1.5, hang: 4.5 }, { at: [1.4, 12.8, -29.6], r: 1.7, hang: 2.6 }, { at: [6.4, 14.6, -31.6], r: 1.3, hang: 3.8 }, { at: [21.6, 10.8, -24], r: 1.5, hang: 4 }, { at: [29.4, 11.2, -9], r: 1.5, out: [-1, 0.4, 0], hang: 4.4 }, { at: [-25, 9.4, -6], r: 1.1, out: [1, 0.4, 0.2], hang: 3 }, { at: [-24.4, 8.6, 5], r: 1.1, out: [1, 0.4, -0.2], hang: 2.6 }], VINE, 6, 0.5);
    for (let i = 0; i < 46; i++) { const a = i * 2.39996, r = 16.6 + (i % 7) * 0.7; if (i % 2) tuft(site, [sin(a) * r, (r - 17.2) * 0.12, cos(a) * r], 0.7, 7, [0x4a9c3c, 0x8ccc44, 0xc4e054], i); else flowers(site, [[sin(a) * r, (r - 17.2) * 0.14, cos(a) * r]], [0xffffff, 0xffe05a, 0xff8a5a], LUSH, i, { size: 0.44, high: 0.44, many: 4 }); }
    // A bridge of planks from one ledge to the next.
    for (let i = 0; i < 11; i++) { const t = i / 10; site.add('far', block([[-1.1, 0.24], [1.1, 0.24], [1.1, -0.24], [-1.1, -0.24]], 0.14, 0, { cut: 0.03, gap: 0, tip: 1 }), PLANKS, { at: [15.4 + t * 5.4, 2.9 - 0.7 * sin(t * PI) - t * 0.4, -14.4 - t * 2.4], turn: [0, PI / 2 + 0.42 + (roll() - 0.5) * 0.08, 0] }); }
    clump(site, [-15.4, 0.4, -12.6], 0.9, LUSH, 60, { leaves: 26 });
  }

  react(events: GameEvent[], spells: SpellView): void {
    for (const e of events) if (e.type === 'boiled') spells.scatter(e.x as number, 0.5, e.z as number, 90, { colors: [0xf4f8f6, 0xd8e8e8], width: 3.4, speed: 1.4, size: 0.9, life: 1.8, pull: 1.6 });
  }

  draw({ land, w, dt }: Seen): void {
    this.pools.draw(i => isReady({ land, time: w.time }, i), dt, 0.1);
  }
}
