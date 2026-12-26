import * as THREE from 'three';
import { thingsOf } from '../../game/places';
import type { RuneId } from '../../spells';
import { curve, dice, horn, hue, plain, rock, shaded, swirl, topped, tube, type Line, type Paint, type Spot } from '../bosses/clay';
import type { Air } from './air';
import { arch, bowl, flatLine, fronds, jar, paved, ringOf, rubble, rune, soil } from './builders';
import { drift, shaft, under } from './flow';
import { ivy } from './village';
import type { Greens } from './leaves';
import { cliff, PALE_ROCK } from './rocks';
import { garland, GILT, HALL } from './gothic';
import { lay, near, rising, Site, things, toward, type Lamp, type PlaceView, type Seen } from './kit';
import { brick, cutout, ground, hills, loft, sector, shape, slab, turned, type Flat } from './shapes';

const { PI, sin, cos, hypot, abs, min, max } = Math;
const AIR: Air = {
  top: 0xa8f0ff, middle: 0x3ca4ec, horizon: 0x2c80dc, below: 0x1c50b0, sun: 0xf4ffff, sunAt: [0.1, 1, -0.25], sunSize: 0,
  cloud: 0x9ce4fc, clouds: 0.3, fog: 0x3c94e4, near: 26, far: 120, light: 0xf4fce0, bright: 2.8, fill: 0xc4ccff, filling: 1.2, sky: 0x9cd0ff, ground: 0x5070b8, around: 1.7,
  grade: { shade: 0x2038a8, tint: 0.55, rich: 1.06, glow: 0.8, ring: 0x8afff0 },
};
const GOLD = 0xffd05c, PEARL = 0xd8fff8, CORAL = 0xff6c5c, PLINTHS = thingsOf({ place: 'kraken', seats: 1 });
const WEED: Greens = [0x186c6c, 0x4cb464, 0xe0f46c], KELP: Greens = [0x145c78, 0x2c9c84, 0x9ce080];
const BAYS = 14, FAR = 21.4, SCHOOL = 46;
/** The statues that hold the lights, by the pier they stand at. */
const KEEPERS = [0, 2, 4, 6, 8, 10, 12].map(i => ((i + 0.5) / BAYS) * PI * 2 + PI / BAYS);

/**
 * The Drowned Rotunda, for the kraken: a round hall on the floor of the sea. Its dome still keeps most of the water out, and
 * light falls through the hole at its top. The keepers in stone still hold their lamps. When the tide comes in over the
 * mosaic, only three round platforms stay above it.
 */
export class Rotunda implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly fish: THREE.InstancedMesh;
  private readonly whale: THREE.InstancedMesh;
  private readonly swims: { far: number; at: number; high: number; pace: number; size: number }[];

  constructor() {
    const site = new Site(), lamps: Lamp[] = [...KEEPERS.map((a): Lamp => ({ at: [sin(a) * 17.4, 3.4, cos(a) * 17.4], color: 0x7ff0dc, reach: 6.5, power: 0.6 })), { at: [0, 14, 0], color: 0xd8fff0, reach: 17, power: 0.34 }];
    this.floor(site, lamps);
    this.hall(site, lamps);
    this.sea(site);
    this.root = site.build();
    const roll = dice(33);
    this.swims = Array.from({ length: SCHOOL }, (_, i) => { const school = i % 3; return { far: 27 + school * 5 + roll() * 3.4, at: school * 2.1 + roll() * 0.62, high: 3.4 + school * 2.4 + roll() * 2.6, pace: (school % 2 ? -1 : 1) * (0.07 + school * 0.012), size: 0.55 + roll() * 0.5 }; });
    this.fish = things(SCHOOL, clay => {
      const side: Paint = (p, to) => { to.copy(hue(p.local.y > 0.08 ? 0xff9a4e : 0xffe0a0)).multiplyScalar(0.86 + p.chance * 0.24); };
      clay.add('', rock(0.13, 0.34, 0.74, 3, 14, 2), side);
      for (const s of [-1, 1]) clay.add('', shape([0, 0, -0.62, 0, s * 0.44, -1.16, 0.02, s * 0.06, -0.92, 0, 0, -0.62, 0.02, s * 0.06, -0.92, 0, s * 0.44, -1.16]), plain(0xff7a3c, 0.2));
      clay.add('', shape([0, 0.26, 0.24, 0, 0.6, -0.2, 0, 0.24, -0.36, 0, 0.26, 0.24, 0, 0.24, -0.36, 0, 0.6, -0.2]), plain(0xff7a3c, 0.2));
    });
    this.fish.castShadow = this.fish.receiveShadow = false;
    // One old whale goes round far out.
    this.whale = things(1, clay => {
      const skin: Paint = (p, to) => { to.copy(hue(p.out.y > -0.25 ? 0x3c70c4 : 0xc4ecff)).multiplyScalar(0.84 + p.chance * 0.24 + p.out.y * 0.16); }, ring = (z: number, w: number, h: number, y = 0): Spot[] => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * PI * 2; return [sin(a) * w, y + cos(a) * h, z]; });
      clay.add('', loft([ring(10, 0.1, 0.1, 0.4), ring(9.2, 2, 1.5, 0.3), ring(6, 3.1, 2.7), ring(1, 3.2, 2.9), ring(-4, 2.2, 2.1, 0.3), ring(-9, 0.9, 0.9, 0.9), ring(-12, 0.4, 0.35, 1.3)].map(r => [...r].reverse()), true), skin);
      for (const s of [-1, 1]) {
        clay.add('', cutout([[0, 0], [2.6, 0.9], [5.2, -0.6], [4.4, -1.4], [1.4, -1.6]].map(([x, y]): [number, number] => [s * x, y]), 0.3, 0.1), skin, { at: [0, 1.3, -12], turn: [PI / 2 - 0.1, 0, 0] });
        clay.add('', cutout([[0, 0], [2.4, 0.3], [5.4, -2.4], [4.6, -2.8], [0.6, -1.4]].map(([x, y]): [number, number] => [s * x, y]), 0.3, 0.1), skin, { at: [s * 2.6, -1, 4.4], turn: [PI / 2 - 0.4, 0, 0] });
      }
    });
    this.whale.castShadow = this.whale.receiveShadow = false;
    this.root.add(under('water', [0x0b46a8, 0x1f9be6, 0xffffff], -0.15, 19), this.fish, this.whale, shaft([1.5, 30, -5], [0, 0, 0], 4.2, 7.4, 0xc8fff0, 0.34), shaft([-9, 26, -16], [-10, 0, -8], 0.8, 1.9, 0xc8fff0, 0.24),
      drift({ kind: 'bubble', count: 170, colors: [0xd8fff8, 0x9ff0f0], high: 15, wide: 46, speed: 0.8, size: 1.3 }), drift({ kind: 'mote', count: 130, colors: [0xe4fff8, 0xffffff], high: 11, wide: 40, size: 0.6 }));
  }

  private floor(site: Site, lamps: Lamp[]) {
    const pale = near(paved([0xa0bce0, 0xacc8e6, 0x94b0da, 0xb8d0e8], { vary: 0.12, dim: 16 }), lamps), teal = near(paved([0x4c98d0, 0x58a4d8, 0x408cc8], { vary: 0.16, edge: 1.3, dim: 16 }), lamps), deep = near(paved([0x3c60b4, 0x446abc], { edge: 1.4, dim: 16 }), lamps), gold = near(paved([0xf0bc54, 0xf8cc68], { vary: 0.1, dim: 16 }), lamps), roll = dice(3);
    site.add('floor', turned([[24, -0.17], [0, -0.16]], 28), plain(0x1c54b4, 0.1));
    // In the middle, small tiles, and on them the beast that the hall was built to please.
    site.add('floor', turned([[1.1, -0.1], [1.1, 0], [0, 0]], 16), deep);
    for (let i = 0, r = 1.13; i < 7; i++, r += 0.56) ringOf(site, r, r + 0.54, 10 + i * 5, i === 6 ? gold : i % 2 ? deep : teal, i + 2, { gap: 0.016, cut: 0.02, bumps: 0.006, loose: 0.2 });
    const beast = plain(CORAL, 0.14), line = plain(0xffd8a0, 0.1);
    for (let i = 0; i < 8; i++) {
      const way = i % 2 ? 1 : -1, arm: Line = [...Array.from({ length: 9 }, (_, k): [number, number] => [way * 0.32 * sin((k / 8) * PI * 1.1), 0.5 + (k / 8) * 2.1])], tip = arm[8], curl = swirl(tip[0] + way * -0.46, tip[1], 0.46, 1.25, way > 0 ? PI / 2 : -PI / 2, way > 0 ? -1 : 1), put = { at: [0, 0.012, 0] as Spot, turn: [0, (i / 8) * PI * 2, 0] as Spot };
      site.add('floor', flatLine([...arm.slice(0, 5)], 0.4), beast, put);
      site.add('floor', flatLine([...arm.slice(4)], 0.28), beast, put);
      site.add('floor', flatLine(curl, 0.17), beast, put);
      for (let k = 1; k < 8; k++) site.add('floor', turned([[0.055, 0], [0.05, 0.006], [0, 0.006]], 6), line, { at: [0, 0.018, 0], turn: [0, (i / 8) * PI * 2, 0], size: 1 });
    }
    site.add('floor', turned([[0.86, 0.012], [0.84, 0.022], [0, 0.022]], 16), beast);
    for (const s of [-1, 1]) { site.add('floor', turned([[0.25, 0.024], [0.24, 0.03], [0, 0.03]], 10), line, { at: [s * 0.34, 0, 0.18] }); site.add('floor', turned([[0.11, 0.032], [0.1, 0.036], [0, 0.036]], 8), deep, { at: [s * 0.34, 0, 0.2] }); }
    // Rings of marble, and a band of waves near the edge.
    ringOf(site, 5.08, 7.2, 18, pale, 11, { gap: 0.03, loose: 0.12 });
    ringOf(site, 7.24, 7.66, 34, teal, 12, { gap: 0.02, cut: 0.03 });
    ringOf(site, 7.7, 10.1, 24, pale, 13, { gap: 0.03, loose: 0.12 });
    ringOf(site, 10.14, 10.5, 44, gold, 14, { gap: 0.02, cut: 0.03, loose: 0.2 });
    ringOf(site, 10.54, 12.5, 40, teal, 15, { gap: 0.025, loose: 0.1 });
    ringOf(site, 12.54, 12.9, 52, gold, 16, { gap: 0.02, cut: 0.03, loose: 0.2 });
    ringOf(site, 12.94, 15.4, 34, pale, 17, { gap: 0.035, loose: 0.14 });
    ringOf(site, 15.44, 18.6, 38, deep, 18, { gap: 0.04, bumps: 0.05, loose: 0.16 });
    const crest = plain(0xe8f4dc, 0.1);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2, at: Spot = [sin(a) * 11.52, 0.012, cos(a) * 11.52]; site.add('floor', flatLine(i % 5 ? swirl(0, 0, 0.62, 1.5, 0, 1) : rune((['wave', 'cup', 'spiral', 'circle'] as RuneId[])[i / 5], 1.3), i % 5 ? 0.14 : 0.13), i % 5 ? crest : plain(GOLD), { at, turn: [0, a + PI, 0] }); }
    // The three platforms, which the tide does not reach.
    PLINTHS.forEach(({ x, z, r, up = 0 }, n) => site.group({ at: [x, 0, z], turn: [0, Math.atan2(x, z) + PI, 0] }, () => {
      site.add('tall', turned([[r + 0.16, -0.05], [r + 0.16, 0.14], [r + 0.08, 0.2], [r + 0.02, up - 0.06], [r - 0.06, up]], 24), near(shaded(0x5c7cc4, 0xb0ccf0, 0xffffff, 0.1), lamps));
      for (let i = 0; i < 12; i++) site.add('floor', slab(sector(r * 0.52, r - 0.07, (i / 12) * PI * 2, ((i + 1) / 12) * PI * 2, 2), { top: up, gap: 0.02, cut: 0.03, deep: 0.1 }), i % 2 ? pale : teal);
      site.add('floor', turned([[r * 0.52, up - 0.05], [r * 0.5, up], [0, up]], 16), deep);
      site.add('glow', turned([[r + 0.1, up - 0.2], [r + 0.1, up - 0.13]], 24), plain(0x8ffff0));
      site.add('glow', turned([[r - 0.02, up + 0.006], [r - 0.12, up + 0.006]], 28), plain(0x8ffff0));
      site.add('glow', flatLine(rune((['wave', 'cup', 'circle'] as RuneId[])[n], 1.35), 0.14), plain(0xd8fff4), { at: [0, up + 0.012, 0] });
    }));
    // Sand and weed have come in at the edges.
    const sand = near(soil(0x8cc4d4, 0xf4ecc8, { size: 2, dim: 40, steep: 0x7ca4d0 }), lamps);
    site.add('floor', ground(12.4, 26, (x, z) => { const r = hypot(x, z); return hills(x * 2.1, z * 2.1, 5) * 0.2 - 0.17 + max(0, r - 15) * 0.09; }, 9, 64), sand);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * PI * 2 + roll() * 0.18, r = 15.6 + roll() * 1.9; if (i % 3 === 0) coral(site, 'tall', [sin(a) * r, 0.1, cos(a) * r], 0.8 + roll() * 0.7, i, near(plain([CORAL, 0xffa85c, 0xc46ad8, 0xff86a8][i % 4], 0.3), lamps)); else if (i % 3 === 1) weed(site, [sin(a) * r, 0, cos(a) * r], 1 + roll() * 1.2, i); else fronds(site, 'leaf', [sin(a) * r, 0.05, cos(a) * r], 0.9, 8, shaded(0x8c3cb4, 0xdc74dc, 0xffc4ec), i, { up: 1.3, droop: 0.5, wide: 0.1 }); }
    for (const [i, [a, r]] of ([[0.86, 15.9], [0.95, 16.3], [-1.75, 15.8], [2.5, 16.1], [-2.6, 15.9], [-2.52, 16.5]] as Flat[]).entries()) site.add('tall', jar(1.2 + (i % 2) * 0.4, 0.46), near(shaded(0x9c4448, 0xe0805c, 0xffc88c, 0.18), lamps), { at: [sin(a) * r, 0.16, cos(a) * r], turn: i % 3 === 2 ? [1.45, i, 0] : [0.05, i, 0.05] });
  }

  private hall(site: Site, lamps: Lamp[]) {
    const stone: Paint = near(rising(HALL, -0.5, 5, 0.8), lamps), trim: Paint = near(shaded(0x5c80c4, 0xb0d0f4, 0xffffff, 0.1), lamps), gold = near(GILT, lamps), moss = topped(stone, 0x3ca864, 0xb8e45c, 0.74, 0.5), roll = dice(19);
    for (let i = 0; i < BAYS; i++) {
      const a = ((i + 0.5) / BAYS) * PI * 2, ruined = i === 4 || i === 10;
      site.group({ at: [sin(a) * FAR, -0.2, cos(a) * FAR], turn: [0, a, 0] }, () => {
        const top = arch(site, 'far', { wide: 5.9, high: 6.4, thick: 1.5, deep: 2, stones: 9, courses: 4 }, { at: [0, 0, 0] }, i % 3 ? stone : moss, { key: gold, broken: ruined ? [4, 5, 6] : [] });
        // A second, thinner arch stands inside it on columns of its own.
        if (!ruined) for (const s of [-1, 1]) { site.add('far', turned([[0.62, 0], [0.62, 0.3], [0.42, 0.45], [0.38, 5.5], [0.6, 5.9], [0.66, 6.3]], 9), trim, { at: [s * 2.5, 0, -1.5] }); }
        if (!ruined) for (let k = 0; k < 7; k++) { const from = -PI / 2 + (k / 7) * PI; site.add('far', wedgeOf(2.1, 2.9, from, from + PI / 7, 0.9), trim, { at: [0, 6.3, -1.5] }); }
        // The frieze: waves in gold on a dark band.
        if (!ruined) {
          site.add('far', brick(9.7, 1.0, 2.5, 0.1), stone, { at: [0, top - 0.15, 0] });
          site.add('far', brick(9.7, 1.5, 2.2, 0.06), near(plain(0x3450a8, 0.12), lamps), { at: [0, top + 0.85, 0] });
          for (let k = -1; k <= 1; k++) site.add('far', flatLine(swirl(k * 3, 0, 0.6, 1.5, 0, 1), 0.16), plain(GOLD, 0.14), { at: [0, top + 1.6, -1.14], turn: [-PI / 2, 0, 0] });
          site.add('far', brick(9.9, 0.7, 2.9, 0.12), trim, { at: [0, top + 2.35, 0] });
          for (const y of [0.78, 2.3]) site.add('far', brick(9.8, 0.14, 2.6, 0.02), gold, { at: [0, top + y, 0] });
          if (i % 2) garland(site, [-4.2, top + 3.1, -1.1], [4.2, top + 3.1, -1.1], { fat: 0.8, hang: 2.6, out: [0, 0.4, -1], greens: i % 4 === 1 ? WEED : KELP, seed: i, leaf: 0.46 });
          else ivy(site, [{ at: [i % 4 ? 3.6 : -3.6, 5.4, -1.3], r: 1.1, out: [0, 0.3, -1], hang: 2.2 }], WEED, i, 0.4);
        }
      });
      // A rib of the dome goes up from each pier, to the ring round the hole.
      const b = (i / BAYS) * PI * 2, at = (r: number, y: number): Spot => [sin(b) * r, y, cos(b) * r];
      if (![4, 5, 10, 11].includes(i)) site.add('far', tube(curve(at(FAR + 0.6, 12), at(20, 18), at(15.4, 23.6), at(9.6, 27), at(6, 28)), { radius: t => 0.95 - t * 0.35, sides: 5, rings: 11 }), stone);
      else site.add('far', tube(curve(at(FAR + 0.6, 12), at(21, 15), at(19.4, 18.6)), { radius: t => 0.95 - t * 0.2, sides: 5, rings: 4 }), stone);
      if (![3, 4, 5, 9, 10, 11].includes(i)) { const c = ((i + 1) / BAYS) * PI * 2, rows = [[FAR + 1, 12.4], [20.5, 18.2], [16, 23.6], [10, 27.2], [6.2, 28.2]] as Flat[]; site.add('far', loft(rows.slice(0, i % 4 === 1 ? 3 : 5).map(([r, y]) => [b, (b + c) / 2, c].map((d): Spot => [sin(d) * r, y, cos(d) * r]).reverse())), near(rising(plain(0x5488d4, 0.2), 8, 28, 1.2), lamps)); }
    }
    for (let i = 0; i < 18; i++) if (i % 6 !== 4) { const a = (i / 18) * PI * 2; site.add('far', brick(2.1, 1.1, 1.4, 0.14), trim, { at: [sin(a) * 5.9, 27.6, cos(a) * 5.9], turn: [0, a, 0] }); }
    // The keepers, in robes and hoods, each with a lamp in both hands.
    const robe = near(shaded(0x5068b8, 0x9cb8ec, 0xf0faff, 0.16), lamps), dark = plain(0x18245c, 0.2);
    KEEPERS.forEach((a, n) => site.group({ at: [sin(a) * 18.9, -0.05, cos(a) * 18.9], turn: [0, a + PI, 0], size: 1.12 }, () => {
      const broken = n === 5;
      site.add('tall', brick(2.5, 0.7, 2.5, 0.12), stone);
      site.add('tall', brick(2.1, 0.3, 2.1, 0.08), trim, { at: [0, 0.7, 0] });
      const folds = (r: number, y: number): Spot[] => Array.from({ length: 16 }, (_, i) => { const b = (i / 16) * PI * 2, k = r * (i % 2 ? 0.86 : 1.06); return [sin(b) * k, y, cos(b) * k * 0.8]; });
      site.add('tall', loft([folds(0.95, 1), folds(0.8, 2.2), folds(0.66, 3.4), folds(0.74, 4.1), folds(0.5, 4.7), folds(0.2, 4.95)], true), robe);
      if (!broken) { site.add('tall', rock(0.52, 0.66, 0.56, 4, 22, 2.2), robe, { at: [0, 5.15, -0.02] }); site.add('tall', horn(curve([0, 5.5, -0.1], [0, 5.9, -0.3], [0, 6.0, -0.6]), 0.34, { sides: 5, rings: 3 }), robe); site.add('tall', rock(0.32, 0.42, 0.16, 5, 14, 2.2), dark, { at: [0, 5.08, 0.46] }); }
      else site.add('tall', rock(0.5, 0.56, 0.5, 4, 20, 2.2), robe, { at: [1.5, 0.5, 1.7], turn: [1, 0.4, 0.8] });
      for (const s of [-1, 1]) site.add('tall', tube(curve([s * 0.7, 4.3, 0], [s * 0.95, 3.5, 0.5], [s * 0.34, 3.05, 1.12]), { radius: t => 0.3 + t * 0.1, sides: 6, rings: 5 }), robe);
      site.add('tall', bowl(0.62, 0.52, 8), gold, { at: [0, 2.72, 1.2] });
      site.add('glow', rock(0.34, 0.34, 0.34, 6, 20, 2), shaded(0x5fd8cc, PEARL, 0xffffff), { at: [0, 3.5, 1.2] });
    }));
    for (const [i, a] of [((4 + 0.5) / BAYS) * PI * 2, ((10 + 0.5) / BAYS) * PI * 2].entries()) { rubble(site, 'tall', [sin(a) * 17.4, 0, cos(a) * 17.4], 1.8, 8, 0.85, moss, i + 5, 0.15); site.add('far', brick(5.4, 1.2, 1.9, 0.14), moss, { at: [sin(a) * 19.6, 0.4, cos(a) * 19.6], turn: [0.3, a + 0.5, 0.24] }); }
    for (let i = 0; i < 22; i++) { const a = roll() * PI * 2, r = 19.4 + roll() * 1.2, y = 9.6 + roll() * 0.6; site.add('far', tube(curve([sin(a) * r, y, cos(a) * r], [sin(a) * (r - 0.3), y - 1.4, cos(a) * (r - 0.3)], [sin(a + 0.02) * r, y - 2 - roll() * 2.6, cos(a + 0.02) * r]), { radius: t => 0.1 * (1 - t * 0.7), sides: 3, rings: 4 }), plain(0x4cb064, 0.3)); }
  }

  /** What is outside: a drowned town, a wreck, and gardens of coral and weed. */
  private sea(site: Site) {
    const roll = dice(51), sand = soil(0x74b8dc, 0xe8ecd0, { size: 6, dim: 999, steep: 0x5c90d0 }), high = (x: number, z: number) => -0.4 + (hypot(x, z) - 24) * 0.05 + hills(x * 0.7, z * 0.7, 4) * 2.2 * min(1, (hypot(x, z) - 24) / 14), stone = topped(shaded(0x4070c4, 0x7cb4ec, 0xd4f4ff, 0.16), 0x4cb884, 0xb4e87c, 0.74, 0.5);
    site.add('far', ground(25, 110, high, 9, 48), sand);
    for (let i = 0; i < 44; i++) {
      const a = roll() * PI * 2, r = 25.5 + roll() * 20, x = sin(a) * r, z = cos(a) * r, y = high(x, z) - 0.2;
      if (i % 3 === 0) coral(site, 'far', [x, y, z], 2.2 + roll() * 2.6, i + 40, plain([CORAL, 0xffa85c, 0xc46ad8, 0xff86a8, 0x7a6af0][i % 5], 0.3));
      else if (i % 3 === 1) cliff(site, 'far', [x, y, z], { wide: 2.4 + roll() * 1.6, high: 2 + roll() * 4, seed: i, stone: { ...PALE_ROCK, side: 0x9cbcec, shade: 0x6484cc, cap: 0x4cb884, capLight: 0xb4e87c }, many: 7, ledge: 1.4, grows: i % 2 ? WEED : KELP });
      else for (let k = 0; k < 3; k++) weed(site, [x + (roll() - 0.5) * 3, y, z + (roll() - 0.5) * 3], 5 + roll() * 7, i * 3 + k, 'far');
    }
    // Towers and temples of the town, where the water turns blue.
    ([[0.34, 52, 5, 17], [-0.3, 56, 6, 21], [0.0, 68, 8, 27], [-0.85, 48, 4.4, 13], [0.92, 60, 6, 22], [1.7, 52, 5, 15], [-1.6, 56, 6, 20], [2.4, 50, 5, 15], [-2.4, 58, 6, 21], [3.0, 54, 6, 18]] as [number, number, number, number][]).forEach(([a, far, wide, tall], i) => {
      const x = sin(a) * far, z = -cos(a) * far;
      site.group({ at: [x, high(x, z) - 1, z], turn: [(i % 3 - 1) * 0.05, -a + (i % 2) * 0.5, ((i * 2) % 5 - 2) * 0.03] }, () => {
        if (i % 3 === 0) { // a temple
          for (const [w, h, y] of [[wide * 2.2, 1.4, 0], [wide * 2, 1.2, 1.4]]) site.add('far', brick(w, h, w * 0.7, 0.2), stone, { at: [0, y, 0] });
          for (let k = 0; k < 5; k++) site.add('far', turned([[0.8, 0], [0.62, tall * 0.5], [0.9, tall * 0.54]], 8), stone, { at: [(k - 2) * wide * 0.44, 2.6, wide * 0.6] });
          site.add('far', cutout([[-wide * 1.15, 0], [-wide * 1.15, 1.4], [0, 1.4 + wide * 0.7], [wide * 1.15, 1.4], [wide * 1.15, 0]], wide * 1.3, 0.2), stone, { at: [0, 2.6 + tall * 0.54, 0] });
        } else { // a tower with a dome, and windows that still shine
          site.add('far', turned([[wide * 0.62, 0], [wide * 0.5, tall * 0.7], [wide * 0.62, tall * 0.72], [wide * 0.6, tall * 0.78], [wide * 0.52, tall * 0.88], [wide * 0.26, tall], [0.1, tall * 1.12]], 9), stone);
          for (let k = 0; k < 5; k++) { const b = k * 1.1 - 2; site.add('glow', brick(0.55, 1.3, 0.3, 0.05), plain(0x9ffce8, 0.3), { at: [sin(b) * wide * 0.55, tall * (0.2 + (k % 3) * 0.17), cos(b) * wide * 0.55], turn: [0, b, 0] }); }
        }
      });
    });
    // A ship lies on its side behind the arches.
    const wood = topped(shaded(0x5c4c80, 0xa88490, 0xf0ccac, 0.22), 0x4cb884, 0xb4e87c, 0.8, 0.4);
    site.group({ at: [31, 0.4, -25], turn: [0.12, 0.7, 0.42], size: 1.15 }, () => {
      const hull = (t: number, s: number): Spot => { const w = 3.6 * sin(min(1, t * 1.35 + 0.1) * PI * 0.62) * (t > 0.85 ? 1 - (t - 0.85) * 5 : 1), a = (s - 0.5) * PI * 0.92; return [sin(a) * w, 3.6 - cos(a) * 3.6 + abs(t - 0.45) * 2.4, (t - 0.5) * 19]; };
      for (let n = 0; n < 9; n++) { const t = n / 8; site.add('far', tube(curve(...[0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map(s => hull(t, s))), { radius: () => 0.24, sides: 4, rings: 9 }), wood); }
      for (let k = 0; k < 9; k++) if (k !== 5 && k !== 6) site.add('far', loft(Array.from({ length: 9 }, (_, n) => [hull(n / 8, k / 9 + 0.01), hull(n / 8, (k + 1) / 9 - 0.012)]).slice(k % 3 === 1 ? 2 : 0, k % 4 === 2 ? 7 : 9)), wood);
      for (let k = 0; k < 9; k++) if (k !== 5 && k !== 6) site.add('far', loft(Array.from({ length: 9 }, (_, n) => [hull(n / 8, (k + 1) / 9 - 0.012), hull(n / 8, k / 9 + 0.01)]).slice(k % 3 === 1 ? 2 : 0, k % 4 === 2 ? 7 : 9)), wood);
      site.add('far', tube(curve([0, 1, 1.5], [0.4, 9, 1.2], [1.4, 15.4, 0.4]), { radius: t => 0.36 - t * 0.2, sides: 6, rings: 5 }), wood);
      site.add('far', tube(curve([-3.6, 10.4, 1], [4.6, 11.2, 1.4]), { radius: () => 0.17, sides: 5, rings: 2 }), wood);
    });
  }

  draw({ clock }: Seen): void {
    this.swims.forEach(({ far, at, high, pace, size }, i) => { const a = at + clock * pace, r = far + sin(clock * 0.6 + i) * 0.5; lay(this.fish, i, sin(a) * r, high + sin(clock * 0.8 + i * 1.3) * 0.3, cos(a) * r, size, [0, a + (pace > 0 ? PI / 2 : -PI / 2) + 0.12 * sin(clock * 7 + i), 0]); });
    const a = clock * 0.035 + 2.6;
    lay(this.whale, 0, sin(a) * 62, 21 + 2 * sin(clock * 0.2), cos(a) * 62, 1.25, [0.06 * sin(clock * 0.4), a + PI / 2, 0.08]);
  }
}
/** Branches of coral. */
function coral(site: Site, layer: 'tall' | 'far', at: Spot, high: number, seed: number, paint: Paint): void {
  const roll = dice(seed), grow = (from: Spot, way: THREE.Vector3, long: number, thick: number, left: number) => {
    const end: Spot = [from[0] + way.x * long, from[1] + way.y * long, from[2] + way.z * long], bend: Spot = [(from[0] + end[0]) / 2 + (roll() - 0.5) * long * 0.3, (from[1] + end[1]) / 2, (from[2] + end[2]) / 2 + (roll() - 0.5) * long * 0.3];
    site.add(layer, tube(curve(from, bend, end), { radius: t => thick * (1 - t * 0.35), sides: 4, rings: 1 }), toward(paint, 0xffffff, at[1] + high * 0.5, at[1] + high * 1.3, 0.35));
    if (left) for (let i = 0; i < 2 + (roll() < 0.4 ? 1 : 0); i++) grow(end, way.clone().add(new THREE.Vector3(roll() - 0.5, 0.25, roll() - 0.5).multiplyScalar(1.5)).normalize(), long * 0.72, thick * 0.68, left - 1);
  };
  site.group({ at }, () => { for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + roll(); grow([sin(a) * high * 0.08, -0.1, cos(a) * high * 0.08], new THREE.Vector3(sin(a) * 0.55, 1, cos(a) * 0.55).normalize(), high * 0.4, high * 0.07, layer === 'far' ? 1 : 2); } });
}
/** A strand of weed that stands up in the water, with leaves on both sides. */
function weed(site: Site, at: Spot, high: number, seed: number, layer: 'leaf' | 'far' = 'leaf'): void {
  const roll = dice(seed), spots: number[] = [], ts: number[] = [], parts = Math.round(5 + high * 0.8), lean = (t: number): Spot => [sin(t * 4 + seed) * 0.12 * high * t, t * high, cos(t * 3.4 + seed) * 0.12 * high * t], w = 0.035 + high * 0.012;
  for (let i = 0; i < parts; i++) {
    const t0 = i / parts, t1 = (i + 1) / parts, a = lean(t0), b = lean(t1), turn = roll() * 6, l = 0.16 * high ** 0.6 * (1.2 - t0 * 0.6), dx = sin(turn), dz = cos(turn);
    spots.push(a[0] - w, a[1], a[2], a[0] + w, a[1], a[2], b[0], b[1], b[2], a[0], a[1], a[2] + w, a[0], a[1], a[2] - w, b[0], b[1], b[2]);
    for (const s of [-1, 1]) spots.push(a[0], a[1], a[2], a[0] + s * dx * l - dz * l * 0.24, a[1] + l * 0.8, a[2] + s * dz * l + dx * l * 0.24, a[0] + s * dx * l * 1.1, a[1] + l * 1.5, a[2] + s * dz * l * 1.1);
    ts.push(...Array(12).fill((t0 + t1) / 2));
  }
  const paint: Paint = (p, to) => { to.copy(hue(0x1c7c64)).lerp(hue(0xbcec64), p.t * 0.8 + p.chance * 0.2); };
  site.add(layer, shape(spots, ts), paint, { at }, 0.12 * high ** 0.7);
}
const wedgeOf = (near: number, far: number, from: number, to: number, deep: number) => cutout([[sin(from) * near, cos(from) * near], [sin(from) * far, cos(from) * far], [sin(to) * far, cos(to) * far], [sin(to) * near, cos(to) * near]], deep, 0.06);
