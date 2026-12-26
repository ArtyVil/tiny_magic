import * as THREE from 'three';
import { STAR_REACH, thingsOf } from '../../game/places';
import { ARENA_RADIUS } from '../../game/world';
import type { RuneId } from '../../spells';
import { curve, dice, plain, rock, shaded, topped, tube, type Spot } from '../bosses/clay';
import type { Air } from './air';
import { arch, cloth, flatLine, paved, ringOf, rubble, rune, soil, sword, tablet, tree, tuft } from './builders';
import { drift, Flames } from './flow';
import type { Greens } from './leaves';
import { lay, picked, rising, Site, things, type PlaceView, type Seen } from './kit';
import { block, blob, boulders, brim, cliff, island, stony, TAN } from './rocks';
import { brick, cells, disc, ground, hills, scatter, slab, trim, turned, type Flat } from './shapes';
import { bush, flowers, hamlet, ivy } from './village';

const { PI, sin, cos, hypot, atan2 } = Math;
const AIR: Air = {
  top: 0x1248b8, middle: 0x2b86ee, horizon: 0xa8e0fa, below: 0x6cb4ee, sun: 0xfff4d0, sunAt: [0.5, 0.5, -1], sunSize: 0.05,
  cloud: 0xfffdf4, cloudShade: 0x90a8e0, clouds: 1, fog: 0x9cd0f4, near: 44, far: 210, light: 0xfff0c0, bright: 3.0, fill: 0xd4dcff, filling: 1.2, sky: 0xb0ccff, ground: 0x647c80, around: 1.7,
  grade: { shade: 0x2838a4, tint: 0.52, rich: 1.05, glow: 0.75, ring: 0xffd070 },
};
const STONE = [0xb6c2de, 0xa8b6d6, 0xc4cee4, 0x9eacd0], DARK = [0x6a80bc, 0x7288c2, 0x6276b2], GOLD = 0xffc85a, MOSS = 0x5ca838, HOT = 0x7ee8ff, AZURE = 0x4cb4ff;
const LUSH: Greens = [0x0f5a50, 0x4aa03c, 0xd8ea4c], DEEP: Greens = [0x0d4a50, 0x2f8c48, 0xa0d44a], VINE: Greens = [0x24664a, 0x7ab438, 0xf0ea5c], PETALS = [0xffffff, 0xffe05a, 0xff7a6a, 0x7a8cff];
const IRON = { iron: 0x5a6ca8, edge: 0xb8c8ec, hot: 0x7ee8ff, grip: 0x7c3440, metal: 0xe0a840 }, BLUE_STONE = stony({ top: 0xe4ecf8, side: 0x9aacd4, shade: 0x5c70b0, cap: 0x74b43c, capLight: 0xc4e04c, capped: 0.3 }), GRASS = soil(0x3f9c44, 0xb8dc4c, { size: 2.4, dim: 999, steep: 0xb58a5a });
/** The sides' colours, on the banners behind where each starts. */
const BANNERS = [[0xb8442c, 0xe8b45a], [0x2f5fa8, 0xcfd9ea]];
const EDGE = 17.4, FLAMES = 46;

/**
 * The Circle of Blades, for duels: an eight-sided platform on an island high over the clouds. Its rings of stone lead the eye to
 * the star in the middle, which is worth holding, and four tablets stand halfway out to hide behind. Swords from some older and
 * much larger fight stand all round it, and ivy has climbed them.
 */
export class Blades implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly tablets: THREE.InstancedMesh;
  private readonly fire = new Flames(Array.from({ length: FLAMES }, () => ({ at: [0, 0, 0] as Spot, size: 0.0001 })));
  private readonly burnt: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly star: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly blocks: THREE.InstancedMesh;
  private readonly afloat: { at: Spot; size: number; turn: number; pace: number }[];
  private laidFor = 0;
  private safe = ARENA_RADIUS;
  private held = 0;

  constructor() {
    const site = new Site();
    this.floor(site);
    this.rim(site);
    this.beyond(site);
    this.root = site.build();

    const stone = topped(shaded(0x5468a8, 0x9cacd4, 0xe4ecf8, 0.2), 0x74b43c, 0xc4e04c, 0.75, 0.2);
    this.tablets = things(4, clay => {
      const slabs = [clay.add('', tablet(1.62, 2.35, 0.62, 3), rising(stone, 0, 0.5), { at: [0, -0.1, 0] })];
      for (const [i, id] of (['eight', 'zigzag', 'star'] as RuneId[]).entries()) for (const out of [[0, 0, 1], [0, 0, -1]] as Spot[])
        clay.draw('', { on: slabs, lines: [rune(id, 0.44)], width: 0.055, at: [0, 0.62 + i * 0.6, 0], out, lift: 0.014 }, plain(GOLD, 0.1));
      const roll = dice(8);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2, k = 0.16 + roll() * 0.14; clay.add('', rock(k, k * 0.7, k, i + 2, 9, 4), stone, { at: [sin(a) * 0.86, k * 0.3, cos(a) * 0.5], turn: [0, roll() * 6, 0] }); }
    });
    const roll = dice(21);
    this.afloat = Array.from({ length: 11 }, (_, i) => { const a = i * 2.39 + 0.6, far = 24 + roll() * 16; return { at: [sin(a) * far, 1.5 + roll() * 11, cos(a) * far], size: 0.8 + roll() * 1.5, turn: roll() * 6, pace: 0.3 + roll() * 0.4 }; });
    this.blocks = things(this.afloat.length, clay => {
      clay.add('', block(blob(1.1, 4, 8, 0.2, 0.85), 1, 0.72, { cut: 0.1 }), GRASS); clay.add('', block(blob(1.02, 4, 8, 0.2, 0.85), 0.74, -1.9, { cut: 0.05, tip: 0.3 }), stony(TAN));
      for (let i = 0; i < 3; i++) clay.add('', rock(0.3 + i * 0.1, 0.3 + i * 0.08, 0.3, i, 10, 2.2), shaded(...DEEP, 0.2), { at: [i * 0.45 - 0.5, 1.15, i % 2 * 0.4 - 0.2] });
    });
    this.blocks.castShadow = this.blocks.receiveShadow = false;

    const flat = (shape: THREE.BufferGeometry, color: number, opacity: number) => new THREE.Mesh(shape.rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    this.burnt = flat(new THREE.RingGeometry(1, 2, 64, 1), 0xb02a10, 0.42);
    this.burnt.position.y = 0.05;
    this.star = flat(new THREE.RingGeometry(STAR_REACH - 0.07, STAR_REACH + 0.03, 48), GOLD, 0.5);
    this.star.position.y = 0.045;
    this.root.add(this.tablets, this.blocks, this.fire.mesh, this.burnt, this.star, drift({ kind: 'leaf', count: 90, colors: [0xffffff, 0xf4f04c, 0xffc4dc, 0x9cd84c], high: 13, wide: 46 }), drift({ kind: 'mote', count: 90, colors: [0xffffff, 0xfff0a8], high: 8, wide: 42, size: 0.7 }));
    this.fire.mesh.visible = this.burnt.visible = false;
  }

  private floor(site: Site) {
    const light = paved(STONE, { glow: MOSS }), dark = paved(DARK, { glow: MOSS }), gold = plain(GOLD, 0.16);
    site.add('floor', turned([[20.6, -0.42], [15, -0.16], [0, -0.16]], 28), plain(MOSS, 0.1));
    // The star: eight points, each cut in two so that one side is in the light.
    site.add('floor', slab(disc(2.5, 32), { top: -0.012, gap: 0, cut: 0.03 }), paved([0x4660b0], { vary: 0.04 }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2, long = i % 2 ? 1.5 : 2.32, wide = 0.42, tip: Flat = [sin(a) * long, cos(a) * long];
      for (const s of [-1, 1]) {
        const b = a + s * (PI / 8) * 1.02, elbow: Flat = [sin(b) * wide * 1.75, cos(b) * wide * 1.75], line: Flat[] = s > 0 ? [[0, 0], tip, elbow] : [[0, 0], elbow, tip];
        site.add('floor', slab(line, { top: 0.012 - (i % 2) * 0.008, gap: 0.012, cut: 0.02, deep: 0.04 }), s > 0 ? paved([0xfff4dc], { vary: 0.05 }) : paved([0xf0c070], { vary: 0.05 }));
      }
    }
    site.add('floor', turned([[0.3, 0.016], [0.24, 0.03], [0, 0.03]], 12), gold);
    ringOf(site, 2.52, 2.72, 16, gold, 1, { gap: 0.01, cut: 0.02, loose: 0, bumps: 0 });
    ringOf(site, 2.76, 4.5, 11, light, 2);
    ringOf(site, 4.5, 6.3, 15, light, 3, { gap: 0.045 });
    ringOf(site, 6.36, 7.7, 24, dark, 4, { loose: 0.1, bumps: 0.004 });
    ringOf(site, 7.76, 9.7, 21, light, 5, { gap: 0.05 });
    ringOf(site, 9.7, 11.8, 24, light, 6, { gap: 0.045 });
    ringOf(site, 11.8, 13.6, 30, light, 7, { gap: 0.05 });
    // Old runes on the dark band, one for each way you can come from.
    (['triangle', 'circle', 'wave', 'star', 'zigzag', 'spiral', 'snake', 'heart'] as RuneId[]).forEach((id, i) => {
      const a = (i / 8) * PI * 2 + PI / 8, at: Flat = [sin(a) * 7.03, cos(a) * 7.03];
      site.group({ at: [at[0], 0.02, at[1]], turn: [0, a, 0] }, () => site.add('floor', flatLine(rune(id, 0.8), 0.07), gold));
    });
    // Broken stones between the rings and the edge.
    const outline = disc(EDGE, 8, PI / 8);
    for (const c of cells(scatter(64, EDGE + 0.6, 5, 0.7, 13.9), outline)) {
      const [x, z] = [c.reduce((s, p) => s + p[0], 0) / c.length, c.reduce((s, p) => s + p[1], 0) / c.length], r = hypot(x, z), cut = trim(c, [(x / r) * 13.66, (z / r) * 13.66], -x / r, -z / r);
      if (cut.length > 2) site.add('floor', slab(cut, { top: -0.03 + ((x * 7.3 + z * 3.1) % 1) * 0.03, gap: 0.05, cut: 0.07 }), paved(STONE, { glow: MOSS, vary: 0.2 }));
    }
  }

  private rim(site: Site) {
    const stone = BLUE_STONE, roll = dice(4);
    // A low kerb shows where you can go no further.
    for (let i = 0; i < 40; i++) {
      const a = ((i + 0.5) / 40) * PI * 2;
      if (roll() < 0.14) continue;
      site.add('tall', brick(1.7 + roll() * 0.4, 0.26 + roll() * 0.14, 0.42, 0.06), stone, { at: [sin(a) * 14.75, -0.04, cos(a) * 14.75], turn: [0, a + (roll() - 0.5) * 0.05, 0] });
    }
    // Along the eight edges, blocks in two heights, and a post with a glowing stone at each corner.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2, side = [cos(a), -sin(a)], out = [sin(a), cos(a)], far = EDGE * cos(PI / 8) - 0.35;
      for (let k = -3; k <= 3; k++) {
        if (roll() < 0.16) continue;
        site.add('tall', brick(1.72, 0.55 + roll() * 0.3, 1.0, 0.1), stone, { at: [out[0] * far + side[0] * k * 1.8, -0.1, out[1] * far + side[1] * k * 1.8], turn: [(roll() - 0.5) * 0.05, a + (roll() - 0.5) * 0.06, 0] });
      }
      const b = a + PI / 8, x = sin(b) * (EDGE - 0.4), z = cos(b) * (EDGE - 0.4);
      site.add('tall', brick(1.5, 1.35, 1.5, 0.14), stone, { at: [x, -0.1, z], turn: [0, b, 0] });
      site.add('tall', brick(1.0, 0.3, 1.0, 0.08), stone, { at: [x, 1.25, z], turn: [0, b, 0] });
      site.add('glow', rock(0.3, 0.4, 0.3, i + 3, 12, 2), picked([HOT, 0xc8f8ff, AZURE]), { at: [x, 1.85, z], turn: [0, b, 0] });
    }
    // Grass outside the kerb, with bushes, flowers and a few trees that lean away.
    const high = (x: number, z: number) => { const r = hypot(x, z); return r < 17 ? -0.34 : -0.3 + (r - 17) * 0.14 * (0.6 + hills(x * 2, z * 2, 4)); };
    site.add('tall', ground(14.6, 21.4, high, 5, 56), GRASS);
    for (let i = 0; i < 70; i++) { const a = i * 2.39996, r = 17.6 + ((i * 7) % 10) * 0.32, x = sin(a) * r, z = cos(a) * r; if (i % 2) tuft(site, [x, high(x, z), z], 0.5 + (i % 3) * 0.16, 7, [0x5cac3c, 0x8ccc44, 0xc4e054], i); else flowers(site, [[x, high(x, z), z]], PETALS, LUSH, i, { size: 0.42, high: 0.42, many: 4 }); }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + PI / 8 + (i % 2 ? 0.2 : -0.18), x = sin(a) * 19.4, z = cos(a) * 19.4;
      bush(site, [x, 0.3, z], 1.0 + (i % 3) * 0.2, i % 2 ? DEEP : VINE, i + 30);
      boulders(site, 'tall', [[sin(a + 0.1) * 18.8, 0, cos(a + 0.1) * 18.8], [sin(a - 0.12) * 20, 0, cos(a - 0.12) * 20]], 0.9, TAN, i + 3);
    }
    for (const [i, [a, high_]] of ([[1.2, 6.6], [1.95, 7.4], [-1.15, 7.2], [-2.0, 6.4]] as Flat[]).entries()) tree(site, [sin(a) * 20, 0, cos(a) * 20], { high: high_, leaves: [LUSH, DEEP, VINE, LUSH][i], seed: i + 11, lean: [sin(a) * 1.1, cos(a) * 1.1] });
    brim(site, 21.2, 20, 9, TAN);
    // Banners of the two sides, behind where each of them starts.
    for (const [i, [cloth_, trimmed]] of BANNERS.entries()) for (const s of [-1, 1]) {
      const a = i * PI + s * 0.3, x = sin(a) * 18.6, z = cos(a) * 18.6, wood = shaded(0x4a2630, 0x8e4634, 0xd08050);
      site.add('tall', tube(curve([x, -2, z], [x, 3, z], [x, 7.4, z]), { radius: t => 0.13 - t * 0.04, sides: 5, rings: 3 }), wood);
      site.add('tall', tube(curve([x - cos(a) * 1.1, 6.9, z + sin(a) * 1.1], [x, 7.02, z], [x + cos(a) * 1.1, 6.9, z - sin(a) * 1.1]), { radius: () => 0.07, sides: 5, rings: 3 }), wood);
      site.add('glow', rock(0.16, 0.3, 0.16, 3, 10, 2), plain(GOLD), { at: [x, 7.65, z] });
      cloth(site, 1.7, 4.2, { at: [x, 6.85, z], turn: [0, a, 0] }, (p, to) => (Math.abs(p.local.x) > 0.72 || (p.t > 0.3 && p.t < 0.36) ? plain(trimmed) : plain(cloth_, 0.2))(p, to), { swing: 0.3 });
    }
  }

  private beyond(site: Site) {
    const stone = BLUE_STONE, land = GRASS;
    // The greatest of the swords, straight ahead, with a broken ring of stone behind it.
    island(site, [0, -5, -44], { size: 13, seed: 31, stone: TAN, grass: land, on: () => {
      sword(site, 'far', 33, { at: [0, 27.5, 0], turn: [0.03, 0.12, 0.06] }, IRON, { runes: ['triangle', 'star', 'zigzag', 'spiral', 'heart'], seed: 2, ember: 0.1 });
      ivy(site, [{ at: [0.6, 4, 1.3], r: 2.6, hang: 1.5 }, { at: [-0.8, 10.4, 1.5], r: 2.0, hang: 3.4 }, { at: [0.9, 17.4, 1.3], r: 1.5, hang: 3.2 }, { at: [1.2, 27.6, 1.4], r: 1.8, hang: 3.6 }], VINE, 5, 0.75);
      boulders(site, 'far', [[3.4, 0, 3], [-3, 0, 4], [5, 0, 5], [-5.6, 0, 1.8], [1, 0, 5.6]], 1.7, TAN, 8);
      for (const [i, [x, z]] of ([[-8, -3], [8.4, -2], [-5, 6], [6, -8]] as Flat[]).entries()) tree(site, [x, 0, z], { high: 8 + (i % 3) * 1.6, leaves: i % 2 ? LUSH : DEEP, seed: i + 40, layer: 'far', rich: 1.25 });
    } });
    for (let i = 0; i < 15; i++) if (![3, 4, 9].includes(i)) { const a = (i / 15) * PI * 2, r = 19 + (i % 3) * 0.3; site.group({ at: [sin(a) * r, 14 + cos(a) * r, -62], turn: [0, 0, -a] }, () => { const b = site.add('far', brick(6.6, 3, 2.6, 0.3), stone, { at: [0, -1.5, 0] }); site.carve('glow', { on: [b], lines: [rune((['circle', 'wave', 'heart', 'snake', 'up'] as RuneId[])[i % 5], 1.6)], width: 0.18, at: [0, 0, 1.3], out: [0, 0, 1], lift: 0.05 }, plain(AZURE)); }); }
    ivy(site, [{ at: [-13, 28, -60.4], r: 2.6, hang: 5 }, { at: [16, 24, -60.4], r: 2.4, hang: 6 }, { at: [3, 33.4, -60.4], r: 2.4, hang: 3.4 }], LUSH, 15, 1.0);
    // Smaller ones, each in its own piece of land, leaning every way.
    const others: [number, number, number, number, number][] = [[-0.55, 27, 15, 0.2, -0.24], [0.62, 26, 13, -0.24, 0.2], [-1.15, 30, 17, 0.1, 0.22], [1.25, 29, 14, 0.18, -0.2], [2.1, 27, 13, -0.2, -0.14], [-2.0, 28, 15, 0.22, 0.12], [2.75, 32, 18, -0.12, 0.2], [-2.7, 33, 14, 0.24, -0.2]];
    others.forEach(([a, far, long, x, z], i) => {
      const at: Spot = [sin(a) * far, -2.4 - (i % 3) * 0.9, -cos(a) * far], size = 4.2 + (i % 3) * 0.8;
      island(site, at, { size, seed: 40 + i, stone: TAN, grass: land, many: 11, on: () => {
        sword(site, 'far', long, { at: [0, long * 0.8, 0], turn: [x, a + 0.4 * (i % 2 ? 1 : -1), z] }, IRON, { runes: i % 2 ? ['wave', 'circle'] : ['zigzag', 'eight', 'up'], seed: i + 3, ember: 0.1 });
        const face: Spot = [-sin(a), 0.3, cos(a)];
        ivy(site, [{ at: [face[0] * 0.5, 1.6, face[2] * 0.5], r: 1.1, out: face, hang: 0.6 }, { at: [z * -long * 0.4 + face[0] * 0.6, long * 0.42, x * long * 0.4 + face[2] * 0.6], r: 0.8, out: face, hang: 1.8 }], i % 2 ? LUSH : VINE, i + 60, 0.42);
        bush(site, [size * 0.5, 0.2, -size * 0.2], size * 0.24, i % 2 ? DEEP : LUSH, i + 70, 26); bush(site, [-size * 0.45, 0.2, size * 0.3], size * 0.2, VINE, i + 80, 22);
        boulders(site, 'far', [[1.6, 0, 1.2], [-1.4, 0, 1.6], [0.2, 0, -1.8]], 0.8, TAN, i + 50);
      } });
    });
    // Standing tablets between them, close enough to read.
    ([[-0.3, 23.5, 5.4, 'triangle'], [0.34, 23.2, 4.8, 'star'], [-0.86, 23.6, 4.4, 'zigzag'], [0.95, 23.8, 5.2, 'spiral'], [1.75, 24, 4.6, 'wave'], [-1.6, 24, 5, 'circle'], [2.45, 24, 4.4, 'heart'], [-2.35, 23.8, 4.8, 'loops']] as [number, number, number, RuneId][]).forEach(([a, far, high, id], i) => {
      const x = sin(a) * far, z = -cos(a) * far;
      site.group({ at: [x, -1.3, z], turn: [(i % 2 ? 1 : -1) * 0.05, -a + PI, (i % 3 - 1) * 0.07] }, () => {
        const t = site.add('far', tablet(high * 0.62, high, high * 0.24, i + 11), stone);
        for (const s of [1, -1]) site.carve('glow', { on: [t], lines: [rune(id, high * 0.3)], width: 0.1, at: [0, high * 0.58, 0], out: [0, 0, s], lift: 0.03 }, plain(AZURE, 0.12));
      });
      island(site, [x, -1.1, z], { size: 2.5, seed: i + 90, stone: TAN, grass: land, many: 7 });
    });
    // Islands high and low, with woods and hamlets, and cliffs far below them in the haze.
    ([[-0.36, 92, 15, 17], [0.42, 84, 12, 13], [-0.95, 78, 10, -4], [1.0, 74, 11, 22], [1.62, 70, 12, 0], [-1.6, 72, 13, 12], [2.4, 74, 13, 9], [-2.4, 70, 11, 18], [3.1, 90, 15, 8]] as number[][]).forEach(([a, far, size, y], i) => island(site, [sin(a) * far, y, -cos(a) * far], { size, seed: i + 120, stone: TAN, grass: land, deep: size * 1.8, on: () => {
      if (i % 2 === 0) hamlet(site, [0, 0, size * 0.2], size * 0.4, i + 3);
      for (let k = 0; k < 6; k++) { const b = k * 1.05 + i, r = size * (0.52 + 0.2 * (k % 2)); tree(site, [sin(b) * r, -0.2, cos(b) * r], { high: size * (0.42 + 0.1 * (k % 3)), leaves: k % 2 ? DEEP : LUSH, seed: k + i * 9, layer: 'far', rich: 1.5 }); }
    } }));
    ([[0.05, 150, 30, 34], [1.9, 130, 26, 30], [-1.25, 140, 28, 30]] as number[][]).forEach(([a, far, wide, high], i) => cliff(site, 'far', [sin(a) * far, -34, -cos(a) * far], { wide, high: high + 14, seed: i + 7, stone: TAN, many: 18, ledge: 10, steep: 1.1, grows: LUSH }));
    // A broken bridge leads away behind the first side, to a gate on the next island.
    for (let i = 0; i < 6; i++) if (i !== 3) site.add('far', brick(4.2 - (i % 2) * 0.3, 0.7, 2.2, 0.12), stone, { at: [0.2 * (i % 2 ? 1 : -1), -1 - i * 0.12, 18.6 + i * 2.5], turn: [0.03 * (i % 3 - 1), 0.05 * (i % 2 ? 1 : -1), 0.04 * (i % 3 - 1)] });
    island(site, [0, -2, 42], { size: 10, seed: 77, stone: TAN, grass: land, on: () => { arch(site, 'far', { wide: 5, high: 5.4, thick: 1.5, deep: 1.8, stones: 9 }, { at: [0, 0, -4] }, stone, { broken: [6] }); ivy(site, [{ at: [-3, 6.4, -4.9], r: 1.4, out: [0, 0.4, -1], hang: 2.6 }], VINE, 4, 0.5); rubble(site, 'far', [2, 0, -2], 5, 9, 0.9, stone, 88); for (const [i, x] of [-6.4, 6.6].entries()) tree(site, [x, 0, 1], { high: 9 + i, leaves: i ? LUSH : DEEP, seed: i + 95, layer: 'far', rich: 1.2 }); } });
  }

  draw({ land, w, dt, clock }: Seen): void {
    if (this.laidFor !== land.seats) {
      this.laidFor = land.seats;
      const stones = thingsOf(land).filter(s => s.use === 'stone');
      this.tablets.count = stones.length;
      stones.forEach((s, i) => lay(this.tablets, i, s.x, 0, s.z, 1, [0, atan2(s.x, s.z), 0]));
    }
    this.afloat.forEach(({ at, size, turn, pace }, i) => lay(this.blocks, i, at[0], at[1] + sin(clock * pace + i * 2) * 0.5, at[2], size, [sin(clock * pace * 0.7 + i) * 0.08, turn + clock * 0.03 * (i % 2 ? 1 : -1), cos(clock * pace * 0.6 + i) * 0.08]));
    // The star burns brighter while one side has it.
    const on = w.duel ? new Set(w.players.filter(p => !p.down && hypot(p.x, p.z) <= STAR_REACH).map(p => p.side)).size : 0;
    this.held += ((on === 1 ? 1 : on > 1 ? 0.35 : 0) - this.held) * (1 - Math.exp(-6 * dt));
    this.star.material.opacity = 0.35 + this.held * 0.6;
    this.star.material.color.setHex(on > 1 ? 0xff5a3a : GOLD);
    this.star.scale.setScalar(1 + this.held * 0.02 * sin(clock * 5));
    this.closeIn(land.safe, clock);
  }

  /** The ring of fire that ends a long duel. */
  private closeIn(safe: number, clock: number) {
    const burns = safe < ARENA_RADIUS - 0.02;
    this.fire.mesh.visible = this.burnt.visible = burns;
    if (!burns) { this.safe = safe; return; }
    for (let i = 0; i < FLAMES; i++) {
      const a = (i / FLAMES) * PI * 2 + sin(clock * 0.3) * 0.02, r = safe + 0.12 + 0.18 * sin(i * 2.7);
      this.fire.put(i, sin(a) * r, cos(a) * r, 0.75 + 0.3 * sin(clock * 3 + i * 1.9));
    }
    if (Math.abs(safe - this.safe) < 0.01) return;
    this.safe = safe;
    const at = this.burnt.geometry.attributes.position, half = at.count / 2;
    for (let i = 0; i < at.count; i++) { const a = (i % half) / (half - 1) * PI * 2, r = i < half ? safe : 15; at.setXYZ(i, sin(a) * r, 0, cos(a) * r); }
    at.needsUpdate = true;
  }
}
