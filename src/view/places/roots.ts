import * as THREE from 'three';
import { isReady, thingsOf } from '../../game/places';
import type { GameEvent } from '../../game/world';
import type { RuneId } from '../../spells';
import { curve, dice, horn, hue, plain, shaded, step, topped, tube, type Paint, type Spot } from '../bosses/clay';
import type { SpellView } from '../spell-view';
import type { Air } from './air';
import { clump, flatLine, fronds, mottle, paved, ringOf, rubble, rune, soil, tablet, tuft } from './builders';
import { drift, flowing, Glows, Pools, shaft } from './flow';
import { puff, strands, type Greens } from './leaves';
import { Meadow } from './meadow';
import { near, Site, soft, toward, type Lamp, type Layer, type PlaceView, type Seen } from './kit';
import { cells, disc, ground, hills, scatter, slab, trim, turned, type Flat } from './shapes';
import { flowers, ivy } from './village';

const { PI, sin, cos, hypot, abs, min, max } = Math;
const AIR: Air = {
  top: 0x1c5cbc, middle: 0x54b4e4, horizon: 0xe4f6d0, below: 0x7cb49c, sun: 0xfff6cc, sunAt: [-0.22, 0.3, -1], sunSize: 0.07,
  cloud: 0xfffdf0, cloudShade: 0x98bcdc, clouds: 0.9, fog: 0x94d0cc, near: 30, far: 135, light: 0xfff0b0, bright: 3.0, fill: 0xccdcff, filling: 1.25, sky: 0xa8ccf0, ground: 0x4c7868, around: 1.7,
  grade: { shade: 0x1c4c9c, tint: 0.52, rich: 1.06, glow: 0.78, ring: 0x7cf4c8 },
};
const TEAL = 0x5ff2dc, WELLS = thingsOf({ place: 'tree', seats: 1 }), POOLS = WELLS.map(({ x, z, r }) => ({ x, z, r: r * 0.93 }));
const FALL: Greens = [0x0f5a50, 0x4aa03c, 0xd8ea4c], RED: Greens = [0x0d4a54, 0x2f8c4c, 0xa0d44a], MOSS: Greens = [0x24664a, 0x7ab438, 0xf0ea5c], BLUE: Greens = [0x14506c, 0x3c8c84, 0xa8d484], PETALS = [0xffffff, 0xffe05a, 0xff9cc4, 0x7a8cff];

/**
 * The Elder Roots, for the ancient tree: a stone circle that one tree has grown over. Its trunk closes off the far side and
 * its roots arch over everything, as thick as towers. In four old wells the night sky still lies, and it gives strength to
 * whoever stands in it.
 */
export class Roots implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly pools = new Pools(POOLS, flowing('stars', 0x1034a4, 0x2c9cf0, 0xffffff, 0x4c6c6c), 0.03);
  private readonly meadow: Meadow;
  private readonly light = new Glows(WELLS.map(({ x, z, r }) => ({ x, z, r: r * 1.9 })), 0x3ad8e0, 0.42);

  constructor() {
    const site = new Site(), lamps: Lamp[] = WELLS.map(({ x, z }) => ({ at: [x, 0.5, z], color: TEAL, reach: 4, power: 0.3 }));
    const grass = this.floor(site, lamps);
    this.elder(site);
    this.beyond(site);
    this.root = site.build();
    this.meadow = new Meadow(this.root, { count: 36000, near: 0.5, far: 20.5, high: (x, z) => { const r = hypot(x, z); return r < 7.2 ? -0.035 : r < 17.3 ? hills(x * 2.4, z * 2.4, 4) * 0.075 - 0.022 : -0.05 + (r - 17) * 0.1; }, bare: POOLS.map(({ x, z, r }) => ({ x, z, r: r + 0.35 })), soil: grass, tips: [0xa8cc50, 0x7cb848, 0xd8dc70, 0x8ccc6c], low: 0.2, tall: 0.5 });
    this.root.add(this.meadow.root);
    this.root.add(this.pools.mesh, this.light.mesh, shaft([-13, 24, -20], [-4, 0, -3], 1.6, 3.6, 0xffeeb0, 0.3), shaft([3, 26, -24], [7.5, 0, 3], 1.2, 2.8, 0xffeeb0, 0.24), shaft([-20, 24, -6], [-11, 0, 7], 1.2, 2.4, 0xffeeb0, 0.2),
      drift({ kind: 'leaf', count: 130, colors: [0xf4ec54, 0x9cd84c, 0xffffff, 0xffc4dc], high: 15, wide: 46, speed: 0.75 }), drift({ kind: 'mote', count: 260, colors: [TEAL, 0xa8fff0, 0xfff0a8], high: 8, wide: 42, size: 1.0 }));
  }

  private floor(site: Site, lamps: Lamp[]): Paint {
    const stone = near(paved([0xb4bcc8, 0xc0c6cc, 0xa6b0c0, 0xccccc4], { vary: 0.16, edge: 1.2, dim: 14 }), lamps), old = near(paved([0xe4dcc0, 0xeee6cc], { vary: 0.14, dim: 14 }), lamps), dark = near(paved([0x7084b0, 0x7c8eb8], { edge: 1.3, dim: 14 }), lamps), roll = dice(8);
    // An old pavement: rings round the middle, and broken stones further out, with grass between them.
    site.add('floor', turned([[1.5, -0.2], [1.5, -0.03], [1.44, 0.006], [0, 0.006]], 10), old);
    ringOf(site, 1.54, 2.7, 9, stone, 4, { gap: 0.05 });
    ringOf(site, 2.74, 3.2, 20, dark, 5, { gap: 0.03 });
    ringOf(site, 3.24, 5.2, 13, stone, 6, { gap: 0.06, bumps: 0.02 });
    ringOf(site, 5.24, 6.6, 18, old, 7, { gap: 0.05, bumps: 0.02 });
    ringOf(site, 6.64, 7.1, 38, dark, 8, { gap: 0.04, bumps: 0.02 });
    for (const c of cells(scatter(120, 17.6, 9, 0.7), disc(17.6, 26))) {
      const x = c.reduce((s, p) => s + p[0], 0) / c.length, z = c.reduce((s, p) => s + p[1], 0) / c.length, r = hypot(x, z);
      let line: Flat[] = r < 7.2 ? [] : trimIn(c, 7.16);
      for (const p of POOLS) { const dx = p.x - x, dz = p.z - z, d = hypot(dx, dz) || 1; if (d < p.r * 0.5) line = []; else if (d < p.r + 2.2) line = trim(line, [p.x - (dx / d) * (p.r + 0.42), p.z - (dz / d) * (p.r + 0.42)], dx / d, dz / d); }
      if (line.length < 3 || roll() < (r - 12.5) / 7) continue;
      site.add('floor', slab(line, { top: -roll() * 0.03, gap: 0.07 + roll() * 0.08 + max(0, r - 12) * 0.03, cut: 0.07, deep: 0.3 }), roll() < 0.12 ? old : stone);
    }
    site.add('floor', flatLine(rune('snake', 2.1), 0.15), plain(TEAL, 0.1), { at: [0, 0.016, 0] });
    (['circle', 'loops', 'heart', 'snake', 'star', 'loops', 'snake', 'up', 'heart', 'loops'] as RuneId[]).forEach((id, i) => { const a = ((i + 0.5) / 10) * PI * 2; site.add('glow', flatLine(rune(id, 0.8), 0.085), plain(0x58d8c4, 0.1), { at: [sin(a) * 5.92, 0.012, cos(a) * 5.92], turn: [0, a + PI, 0] }); });
    // Grass, lighter in patches the further out it is.
    const littered = (under: Paint, size: number, from: number): Paint => soft((p, to) => { under(p, to); to.lerp(hue(p.t < 0.5 ? 0xc4d850 : 0xe8e868), 0.4 * step(0.42, 0.85, mottle(p.at.x + 40, p.at.z - 12, size)) * step(from, from + 7, hypot(p.at.x, p.at.z))); });
    const grass = near(littered(soil(0x2f8a4c, 0x9cc84c, { size: 1.6, dim: 40, steep: 0xa88468 }), 2.6, 8), lamps);
    site.add('floor', ground(0.5, 7.2, () => -0.035, 4, 30), grass);
    site.add('floor', ground(7.1, 17.5, (x, z) => hills(x * 2.4, z * 2.4, 4) * 0.075 - 0.022 - (POOLS.some(p => hypot(p.x - x, p.z - z) < p.r + 0.9) ? 0.2 : 0), 12, 72), grass);
    site.add('floor', ground(17.2, 46, (x, z) => { const r = hypot(x, z); return -0.05 + (r - 17) * 0.1 + (hills(x * 1.3, z * 1.3, 7) + 0.4) * min(1, (r - 17) / 5) * 0.9; }, 9, 54), littered(soil(0x2c8248, 0x98c84c, { size: 3, dim: 999, steep: 0xa88468 }), 4, 9));
    // The wells: a rim of old stones that is level with the floor, and moss on it.
    const rim = near(topped(shaded(0x5c6c98, 0xa4b0c4, 0xe8ecec, 0.2), MOSS[1], MOSS[2], 0.8, 0.35), lamps);
    WELLS.forEach(({ x, z, r }, n) => site.group({ at: [x, 0, z], turn: [0, n * 0.4, 0] }, () => {
      for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2, b = ((i + 1) / 11) * PI * 2, m = (a + b) / 2, o = r + 0.42, k = r * 0.94; site.add('floor', slab([[sin(a) * o, cos(a) * o], [sin(m) * o, cos(m) * o], [sin(b) * o, cos(b) * o], [sin(b) * k, cos(b) * k], [sin(a) * k, cos(a) * k]], { top: 0.075 - (i % 3) * 0.012, gap: 0.03, cut: 0.05, deep: 0.3 }), rim); }
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5, far = r + 0.75; mushrooms(site, [sin(a) * far, 0, cos(a) * far], 0.3 + (i % 2) * 0.14, i + n * 7, 'tall'); }
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.2, far = r + 0.62 + roll() * 0.3; tuft(site, [sin(a) * far, 0, cos(a) * far], 0.4 + roll() * 0.25, 6, [MOSS[0], MOSS[1], MOSS[2]], i + n * 11); }
    }));
    // What grows round the open floor, and leaves that have come down.
    for (let i = 0; i < 34; i++) { const a = (i / 34) * PI * 2 + roll() * 0.14, r = 15.2 + roll() * 2.6; if (i % 3) tuft(site, [sin(a) * r, 0, cos(a) * r], 0.6 + roll() * 0.6, 8, [MOSS[0], MOSS[1], MOSS[2]], i); else fronds(site, 'leaf', [sin(a) * r, 0.05, cos(a) * r], 1.1 + roll() * 0.5, 8, shaded(0x1c6c48, 0x5cb040, 0xd4e854), i, { up: 0.85, droop: 0.7 }); }
    const spots: Record<number, number[]> = {};
    for (let i = 0; i < 1500; i++) { const a = roll() * PI * 2, r = 3 + 21 * Math.sqrt(roll()), x = sin(a) * r, z = cos(a) * r, b = roll() * 6, k = 0.09 + roll() * 0.09; if (roll() > 0.12 + 0.9 * step(0.45, 0.8, mottle(x + 40, z - 12, 2.6)) * step(4, 13, r) || r > 17) continue; if (POOLS.some(p => hypot(p.x - x, p.z - z) < p.r + 0.2)) continue; (spots[i % 4] ??= []).push(x + sin(b) * k, 0.02, z + cos(b) * k, x + cos(b) * k * 0.5, 0.045, z - sin(b) * k * 0.5, x - sin(b) * k, 0.02, z - cos(b) * k, x + sin(b) * k, 0.02, z + cos(b) * k, x - sin(b) * k, 0.02, z - cos(b) * k, x - cos(b) * k * 0.5, 0.045, z + sin(b) * k * 0.5); }
    for (const [i, at] of Object.entries(spots)) site.add('floor', new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), (p, to) => { to.copy(hue([0xffffff, 0xf4ec54, 0xffb4d0, 0x9cd84c][+i])).multiplyScalar(0.8 + p.chance * 0.35); });
    return grass;
  }

  /** The great tree: its trunk far too wide to see round, and its roots over everything. */
  private elder(site: Site) {
    const bark: Paint = topped(shaded(0x5c3c5c, 0xb07c5c, 0xf0c088, 0.22), MOSS[0], MOSS[1], 0.72, 0.5), under: Paint = toward(shaded(0x4c3458, 0xa07058, 0xe8b880, 0.22), 0x3c9c74, 5, -2, 0.3), roll = dice(17);
    const trunk = (n: number, s: number): Spot => { const t = n / 9, a = (s / 20) * PI * 2, fold = 1 + 0.12 * sin(s * 2.5) + 0.07 * sin(s * 5 + n), r = (11.5 + 11 * (1 - t) ** 3.2 + 3 * max(0, t - 0.8) * 5) * fold; return [sin(a) * r, -2 + t * 40, -52 + cos(a) * r * 0.8]; };
    const spots: number[] = [], ts: number[] = [];
    for (let n = 0; n < 9; n++) for (let s = 0; s < 20; s++) { const [a, b, c, d] = [trunk(n, s), trunk(n, s + 1), trunk(n + 1, s + 1), trunk(n + 1, s)]; spots.push(...a, ...b, ...c, ...a, ...c, ...d); ts.push(...Array(6).fill(n / 9)); }
    site.add('far', new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)).setAttribute('along', new THREE.Float32BufferAttribute(ts, 1)), under);
    // Old light runs in its bark, up from the ground.
    for (let i = 0; i < 11; i++) {
      const from = (i - 5) * 0.62, long = 0.3 + roll() * 0.34, up = (t: number): Spot => { const p = trunk(0.6 + t * long * 9, from + 0.16 * sin(t * 9 + i * 2)); return [p[0] * 1.012, p[1], p[2] + 0.12]; };
      site.add('glow', tube(curve(...Array.from({ length: 9 }, (_, k) => up(k / 8))), { radius: t => 0.13 * (1 - t * 0.6), sides: 3, rings: 12 }), (p, to) => { to.copy(hue(0x2a7f78)).lerp(hue(0xc8fff0), step(2, 16, p.at.y)); });
    }
    // Roots, each one from the trunk to where it goes into the ground.
    const ways: [Spot[], number][] = [
      [[[-9, 9, -44], [-15, 14.5, -31], [-20.5, 13, -19], [-23.5, 6, -9], [-24, -1.4, -4]], 2.4],
      [[[9, 10, -44], [14, 16.5, -33], [20.5, 16, -21], [25, 9, -10.5], [26, -1.4, -3]], 2.6],
      [[[-15, 7, -47], [-27, 13, -30], [-31, 14.5, -8], [-27.5, 9.5, 8], [-22, -1.4, 15.5]], 2.2],
      [[[15, 7, -47], [28, 12, -29], [32, 13, -5], [27.5, 8, 11], [21, -1.4, 18]], 2.1],
      [[[-3, 7, -41], [-9.5, 9.4, -30], [-11, 5, -23], [-9.4, -1.2, -19.4]], 1.5],
      [[[4, 6, -41], [9, 8.4, -30], [13.4, 5.4, -23.4], [13.5, -1.2, -18.4]], 1.4],
      [[[-26, 5, 24], [-16, 10.6, 25], [-3, 12, 25.6], [9, 9, 25], [17, -1.4, 23]], 1.7],
    ];
    ways.forEach(([way, thick], i) => bigRoot(site, 'far', way, thick, bark, i + 3));
    // Shelves of fungus, vines and moss hang from them.
    ways.forEach(([way], i) => {
      const line = curve(...way);
      for (let k = 0; k < 7; k++) {
        const t = 0.2 + k * 0.1 + roll() * 0.05, p = line.getPointAt(t), thick = ways[i][1];
        if (p.y < 3) continue;
        const long = 1.6 + roll() * 3.4;
        if (k % 2) { site.add('far', tube(curve([0, 0, 0], [0.1, -long * 0.5, 0.05], [0, -long, 0]), { radius: s => 0.06 * (1 - s * 0.5), sides: 3, rings: 3 }), plain(MOSS[0], 0.2), { at: [p.x, p.y - thick * 0.8, p.z] }); clump(site, [p.x, p.y - thick * 0.8 - long, p.z], 0.34, MOSS, i * 9 + k, { leaves: 8 }); }
        else { const s = p.x < 0 ? 1 : -1; for (let m = 0; m < 3; m++) site.add('glow', turned([[0, -0.05], [0.62 - m * 0.13, 0.02], [0.5 - m * 0.1, 0.14], [0, 0.2]], 9), shaded(0x1f9f94, 0x4fe0cc, 0xd0fff4, 0.2), { at: [p.x + s * thick * 0.72, p.y - thick * 0.5 - m * 0.5 + 0.4, p.z + (m - 1) * 0.6] }); }
      }
    });
    for (const [i, [a, r]] of ([[0.72, 18.6], [-0.8, 18.4], [1.75, 18.2], [-1.6, 18.6], [2.5, 18.8], [-2.5, 18.4]] as Flat[]).entries()) mushrooms(site, [sin(a) * r, 0.1, -cos(a) * r], 1.1 + (i % 3) * 0.45, i + 60, 'far');
  }

  private beyond(site: Site) {
    const roll = dice(29), stone: Paint = topped(shaded(0x5c6c98, 0xa4b0c4, 0xe8ecec, 0.2), MOSS[1], MOSS[2], 0.6, 0.55), bark = shaded(0x3c4470, 0x7c6c78, 0xc09c80, 0.2);
    // What still stands of the circle.
    ([[0.42, 17.4, 3.6, 'heart'], [-0.5, 17.6, 4.2, 'snake'], [1.12, 17.5, 4.4, 'star'], [-1.2, 17.3, 3.4, 'circle'], [2.0, 17.6, 3.8, 'loops'], [-2.05, 17.5, 4.3, 'up'], [2.95, 17.8, 3.6, 'snake']] as [number, number, number, RuneId][]).forEach(([a, r, high, id], i) => site.group({ at: [sin(a) * r, -0.2, -cos(a) * r], turn: [i % 2 ? 0.1 : -0.06, -a + PI, i % 3 === 1 ? 0.14 : -0.05] }, () => {
      const t = site.add('tall', tablet(high * 0.44, high, high * 0.24, i + 5), stone);
      for (const s of [1, -1]) site.carve('glow', { on: [t], lines: [rune(id, high * 0.24)], width: 0.075, at: [0, high * 0.62, 0], out: [0, 0, s], lift: 0.02 }, plain(TEAL, 0.12));
      clump(site, [high * 0.2, 0.2, 0.3], 0.5, MOSS, i + 30, { leaves: 12 });
    }));
    rubble(site, 'tall', [-15.6, 0, -8.2], 1.6, 6, 0.7, stone, 3, 0.05); rubble(site, 'tall', [15.8, 0, 8.6], 1.6, 6, 0.7, stone, 4, 0.05);
    // Its leaves close over the place, and the forest goes on behind.
    ([[-15, 21, -34, 6.5], [15, 22.5, -35, 7], [0, 27, -38, 8], [-27, 19.5, -22, 6.4], [28, 20, -21, 6.6], [-34, 19, -4, 6], [35, 18.5, -2, 6], [-31, 16, 14, 5.4], [31, 16.5, 16, 5.6], [-17, 17, 30, 5.6], [15, 17, 31, 5.8], [-24, 26, -40, 8], [25, 27, -41, 8], [0, 18.5, 34, 5]] as [number, number, number, number][]).forEach(([x, y, z, size], i) => {
      canopy(site, [x, y, z], size * 1.25, i % 3 === 1 ? RED : FALL, i + 2, 210);
      for (let k = 0; k < 2; k++) { const a = roll() * PI * 2; canopy(site, [x + sin(a) * size, y - 1.4 + roll() * 1.4, z + cos(a) * size], size * 0.7, i % 2 ? RED : FALL, i * 5 + k, 80); }
    });
    // Long strands hang from the roof of leaves, and ivy from the roots.
    const tips: Spot[] = [];
    for (const [x, y, z, size] of [[-15, 19, -31, 6], [16, 20, -31, 6], [0, 24, -34, 7], [-27, 17.6, -20, 5], [28, 18, -19, 5], [-30, 14.6, 13, 4], [30, 15, 15, 4], [0, 17, 31, 5]]) for (let k = 0; k < 13; k++) { const a = k * 2.4, r = size * Math.sqrt(k / 13); tips.push([x + sin(a) * r, y - 0.6, z + cos(a) * r]); }
    site.leaves(strands(tips, 7, FALL, 8, { leaf: 0.62, kind: 'hang', vary: 0.6, swing: 0.24, out: [0, 0.5, 0.6] }));
    ivy(site, [{ at: [-14.6, 12.6, -29], r: 2, hang: 4.4 }, { at: [14.4, 14.4, -30], r: 2.1, hang: 5 }, { at: [-20.2, 11, -17.4], r: 1.8, out: [0.7, 0.3, 0.7], hang: 4.6 }, { at: [20, 13.8, -19], r: 1.9, out: [-0.7, 0.3, 0.7], hang: 5 }, { at: [-28.4, 12, -6], r: 1.7, out: [1, 0.3, 0], hang: 3.6 }, { at: [28.6, 11.4, -4], r: 1.7, out: [-1, 0.3, 0], hang: 3.6 }, { at: [-3, 10.6, 24], r: 1.8, out: [0, 0.3, -1], hang: 3.4 }], MOSS, 12, 0.6);
    for (let i = 0; i < 44; i++) { const a = i * 2.39996, r = 14.8 + (i % 9) * 0.6; flowers(site, [[sin(a) * r, max(0, (r - 17) * 0.1), cos(a) * r]], PETALS, FALL, i, { size: 0.4, high: 0.4, many: 4 }); }
    // The edge of the forest closes the view.
    for (let i = 0; i < 38; i++) { const a = (i / 38) * PI * 2 + roll() * 0.1, r = 40 + roll() * 9, x = sin(a) * r, z = -cos(a) * r; if (z < -26 && abs(x) < 20) continue; canopy(site, [x, 1.6 + roll() * 1.6, z], 4.6 + roll() * 2.4, ([BLUE, RED, FALL, BLUE])[i % 4], i + 200, 90, 1.3); }
    for (let i = 0; i < 60; i++) {
      const a = roll() * PI * 2, r = 40 + roll() * 46, x = sin(a) * r, z = -cos(a) * r, high = 22 + roll() * 16, k = 0.9 + roll() * 1.3;
      if (z < -28 && abs(x) < 24) continue;
      site.add('far', turned([[k * 1.9, -2], [k * 1.1, 2], [k * 0.8, high * 0.5], [k * 0.5, high]], 7), bark, { at: [x, 0, z], turn: [(roll() - 0.5) * 0.1, i, (roll() - 0.5) * 0.1] });
      if (i % 2) canopy(site, [x, high * 0.8, z], 5 + roll() * 3, i % 3 ? FALL : RED, i + 70, 36);
    }
    // Undergrowth between the roots.
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * PI * 2 + roll() * 0.12, r = 19.5 + roll() * 13, x = sin(a) * r, z = -cos(a) * r, y = (r - 17) * 0.1 + 0.3, k = 0.7 + roll() * 1.1;
      if (i % 4 === 3) fronds(site, 'far', [x, y, z], 1.7 + k * 0.5, 8, shaded(0x1c6c48, 0x5cb040, 0xd4e854), i, { up: 0.95, droop: 0.7 });
      else { canopy(site, [x, y + k * 0.3, z], k * 1.15, i % 4 === 0 ? RED : i % 4 === 1 ? FALL : MOSS, i + 11, 60, 1.5, 0.34); canopy(site, [x + k * 1.1, y + k * 0.1, z + k * 0.5], k * 0.7, i % 4 === 0 ? FALL : MOSS, i + 51, 26, 1.4, 0.3); }
    }
    site.add('far', ground(45, 140, (x, z) => 2.6 + hills(x * 0.5, z * 0.5, 3) * 3 + (hypot(x, z) - 45) * 0.05, 5, 36), soil(0x3c9444, 0xb0d850, { size: 9, dim: 999 }));
  }

  dense(share: number): void { this.meadow.dense = share; }

  react(events: GameEvent[], spells: SpellView): void {
    for (const e of events) if (e.type === 'drank' || e.type === 'woken') spells.scatter(e.x as number, 0.3, e.z as number, 60, { colors: [TEAL, 0xd8fbff, 0x7fb8ff], width: 2.4, speed: 1.6, size: 0.2, life: 1.3, pull: 2.4 });
  }

  draw({ land, w, dt }: Seen): void {
    const full = (i: number) => isReady({ land, time: w.time }, i);
    this.pools.draw(full, dt, 0.06);
    this.light.draw(i => (full(i) ? 1 : 0), dt);
  }
}
/** A root as thick as a tower, with others wound round it. */
function bigRoot(site: Site, layer: Layer, way: Spot[], thick: number, bark: Paint, seed: number): void {
  const line = curve(...way), roll = dice(seed), size = (t: number) => thick * (1.12 - t * 0.55) * (0.94 + 0.08 * sin(t * 22 + seed));
  site.add(layer, tube(line, { radius: size, sides: 9, rings: 20, up: [0, 1, 0.01] }), bark);
  for (let k = 0; k < 3; k++) {
    const turn = roll() * 6, spin = (roll() < 0.5 ? -1 : 1) * (2.2 + roll() * 2), spots: Spot[] = [];
    for (let i = 0; i <= 9; i++) { const t = 0.03 + (i / 9) * 0.95, p = line.getPointAt(t), d = line.getTangentAt(t), a = turn + spin * t, side = new THREE.Vector3(-d.z, 0, d.x).normalize(), up = new THREE.Vector3().crossVectors(side, d).normalize(), r = size(t) * 0.86; p.addScaledVector(side, cos(a) * r).addScaledVector(up, sin(a) * r); spots.push(p.toArray() as Spot); }
    site.add(layer, tube(curve(...spots), { radius: t => thick * 0.32 * (1 - t * 0.45), sides: 5, rings: 18 }), bark);
  }
  const end = way[way.length - 1]; // it splits where it goes into the ground
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + roll(), r = thick * (1.5 + roll()); site.add(layer, horn(curve([end[0], 1.9, end[2]], [end[0] + sin(a) * r * 0.6, 1.0, end[2] + cos(a) * r * 0.6], [end[0] + sin(a) * r * 1.3, -0.5, end[2] + cos(a) * r * 1.3]), thick * 0.42, { sides: 5, rings: 5, blunt: 0.6 }), bark); }
}
/** A heap or layer of leaves, darker inside and below. `thick` is how high it is for its width. */
function canopy(site: Site, at: Spot, size: number, greens: Greens, seed: number, leaves: number, thick = 0.5, leaf = 0.8 + size * 0.05): void {
  site.leaves(puff(at, size, greens, seed, { many: Math.round(leaves * 0.42), flat: min(1, thick * 0.9), leaf: leaf * 1.25, below: 1, swing: 0.1 }));
}
/** A few mushrooms that shine a little. */
function mushrooms(site: Site, at: Spot, high: number, seed: number, layer: Layer): void {
  const roll = dice(seed);
  site.group({ at }, () => { for (let i = 0; i < 4; i++) {
    const a = i * 1.9 + roll(), r = i ? high * (0.4 + roll() * 0.35) : 0, h = high * (i ? 0.4 + roll() * 0.35 : 1), x = sin(a) * r, z = cos(a) * r;
    site.add(layer, turned([[h * 0.13, 0], [h * 0.08, h * 0.45], [h * 0.09, h * 0.86]], 6), plain(0xd8e4cc, 0.16), { at: [x, 0, z] });
    site.add('glow', turned([[0, h * 0.8], [h * 0.36, h * 0.72], [h * 0.42, h * 0.8], [h * 0.28, h * 1.04], [0, h * 1.14]], 9), shaded(0x1c9a94, 0x46dcca, 0xc8fff2, 0.2), { at: [x, 0, z] });
  } });
}
/** The part of a stone that lies outside a circle round the middle. */
const trimIn = (line: Flat[], r: number): Flat[] => { const x = line.reduce((s, p) => s + p[0], 0) / line.length, z = line.reduce((s, p) => s + p[1], 0) / line.length, d = hypot(x, z) || 1; return trim(line, [(x / d) * r, (z / d) * r], -x / d, -z / d); };
