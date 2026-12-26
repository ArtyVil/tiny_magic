import * as THREE from 'three';
import { curve, dice, horn, hue, shaded, step, type Paint, type Spot } from '../bosses/clay';
import type { Layer, Site } from './kit';
import { puff, type Greens } from './leaves';
import { cells, hills, inset, scatter, shape, type Flat } from './shapes';

const { PI, sin, cos, max, min, hypot } = Math;
/** Where the sun of every place stands, for paint that knows its light side. */
const SUN = new THREE.Vector3(9, 14, -16).normalize();

/** The colours of one kind of stone: flat tops in the sun, sides that still see it, and sides in the shade. */
export interface Stone { top: number; side: number; shade: number; /** What grows or lies on flat tops, how much of them, and its light edge. */ cap?: number; capLight?: number; capped?: number }
export const TAN: Stone = { top: 0xf0d0a0, side: 0xb58a6e, shade: 0x66608c, cap: 0x7cb83a, capLight: 0xc6e04e, capped: 0.5 };
export const PALE_ROCK: Stone = { top: 0xe8ecf0, side: 0xa9aebf, shade: 0x7a84ac, cap: 0x74b43c, capLight: 0xbcdc4c, capped: 0.55 };
export const SNOWY: Stone = { top: 0xf4f6ff, side: 0xc0c0d0, shade: 0x9ca0c0, cap: 0xf6f8ff, capLight: 0xffffff, capped: 1 };

/** Stone as if painted with a broad brush: light where it looks up, warm towards the sun, blue-violet away from it. */
export const stony = ({ top, side, shade, cap, capLight = cap, capped = 0 }: Stone, vary = 0.14): Paint => (p, to) => {
  const sun = p.out.dot(SUN);
  if (p.out.y > 0.62) {
    if (cap !== undefined && p.chance < capped) to.copy(hue(cap)).lerp(hue(capLight!), step(0.25, 0.85, 0.5 + 0.5 * hills(p.at.x * 5, p.at.z * 5, 2)));
    else to.copy(hue(side)).lerp(hue(top), step(0.6, 0.9, p.out.y));
  } else to.copy(hue(shade)).lerp(hue(side), step(-0.35, 0.55, sun + (p.chance - 0.5) * 0.3)).lerp(hue(top), step(0.45, 0.62, p.out.y) * 0.5);
  to.multiplyScalar(1 - vary / 2 + p.chance * vary);
};

/** A standing block with a flat top and a cut edge. `tip` is how much of its width is left at its foot, and `lean` moves its top. */
export function block(line: Flat[], top: number, low: number, { cut = 0.1, gap = 0.02, tip = 1.04, slope = 0 } = {}): THREE.BufferGeometry {
  const outer = inset(line, gap), inner = inset(line, gap + cut), n = line.length, spots: number[] = [], ts: number[] = [];
  const cx = outer.reduce((s, p) => s + p[0], 0) / n, cz = outer.reduce((s, p) => s + p[1], 0) / n, foot = outer.map(([x, z]): Flat => [cx + (x - cx) * tip, cz + (z - cz) * tip]), rim = top - cut * 0.8, up = (x: number, z: number) => (x - cx) * slope + (z - cz) * slope * 0.6;
  const put = (t: number[], ...s: Spot[]) => { spots.push(...s.flat()); ts.push(...t); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = inner[i], b = inner[j], c = outer[i], d = outer[j], e = foot[i], f = foot[j], A: Spot = [a[0], top + up(...a), a[1]], B: Spot = [b[0], top + up(...b), b[1]], C: Spot = [c[0], rim + up(...c), c[1]], D: Spot = [d[0], rim + up(...d), d[1]], E: Spot = [e[0], low, e[1]], F: Spot = [f[0], low, f[1]];
    put([1, 1, 1], [cx, top, cz], A, B);
    put([1, 0.9, 0.9], A, C, D); put([1, 0.9, 1], A, D, B);
    put([0.9, 0, 0], C, E, F); put([0.9, 0, 0.9], C, F, D);
    if (tip < 1) put([0, 0, 0], [cx, low, cz], F, E);
  }
  return shape(spots, ts);
}
/** An outline that is nearly round, with a few bays. */
export const blob = (r: number, seed: number, sides = 13, wild = 0.22, flat = 1): Flat[] => { const roll = dice(seed); return Array.from({ length: sides }, (_, i) => { const a = (i / sides) * PI * 2, k = r * (1 - wild / 2 + roll() * wild); return [sin(a) * k, cos(a) * k * flat]; }); };

export interface Heap { wide: number; high: number; seed: number; stone: Stone; /** How many blocks. */ many?: number; /** How flat it is from front to back. */ flat?: number; /** How soon it rises: small is a wall and large a cone. */ steep?: number; /** The height of one ledge. */ ledge?: number; low?: number; /** Shrubs on its ledges. */ grows?: Greens }
/** A cliff of blocks that lean against each other and rise in ledges towards its middle. Each block stands on a wider one. */
export function cliff(site: Site, layer: Layer, at: Spot, { wide, high, seed, stone, many = 26, flat = 0.8, steep = 1, ledge = high / 5, low = -1, grows }: Heap): void {
  const roll = dice(seed + 50), line = blob(wide, seed, 13, 0.24, flat), seeds = scatter(many, wide * 0.94, seed, wide * 0.09).map(([x, z]): Flat => [x, z * flat]), paint = stony(stone), off = blob(wide * 0.16, seed + 3, 3, 1);
  site.group({ at }, () => {
    for (const c of cells(seeds, line)) {
      const x = c.reduce((s, p) => s + p[0], 0) / c.length, z = c.reduce((s, p) => s + p[1], 0) / c.length, r = min(1, hypot(x - off[0][0], (z - off[0][1]) / flat) / wide), grown = high * (1 - r ** steep) * (0.8 + roll() * 0.34), cut = min(high * 0.03, wide * 0.05) + 0.02;
      const steps = max(1, Math.round(grown / ledge)), size = inset(c, wide * 0.004);
      for (let k = 1; k <= steps; k++) {
        const t = (k - 1) / steps, top = ledge * (k - 0.25 + roll() * 0.4), out = -wide * 0.075 * (1 - t) - (roll() - 0.5) * wide * 0.03, turn = (roll() - 0.5) * 0.16, line2 = inset(size, out).map(([px, pz]): Flat => [x + (px - x) * cos(turn) - (pz - z) * sin(turn), z + (px - x) * sin(turn) + (pz - z) * cos(turn)]);
        site.add(layer, block(line2, top, k === 1 ? low : ledge * (k - 1.35), { cut, gap: 0, tip: 1.08 + roll() * 0.1, slope: (roll() - 0.5) * 0.3 }), paint);
        if (grows && roll() < (k === steps ? 0.75 : 0.35)) { const q = wide * (0.05 + roll() * 0.06), a = Math.atan2(x, z), edge = k === steps ? 0 : wide * 0.12; site.leaves(puff([x + sin(a) * edge, top + q * 0.3, z + cos(a) * edge], q, grows, seed + k * 7 + x, { many: 9, leaf: q * 0.7, swing: 0 })); }
      }
    }
  });
}
/** Loose boulders, each a cut block that lies askew. */
export function boulders(site: Site, layer: Layer, spots: Spot[], size: number, stone: Stone, seed: number): void {
  const roll = dice(seed), paint = stony(stone);
  spots.forEach(([x, y, z], i) => { const k = size * (0.55 + roll() * 0.7); site.add(layer, block(blob(k, seed + i, 7, 0.3, 0.8), k * (0.5 + roll() * 0.4), -k * 0.4, { cut: k * 0.16, tip: 1.08, slope: (roll() - 0.5) * 0.35 }), paint, { at: [x, y, z], turn: [0, roll() * 6, 0] }); });
}

export interface Isle { size: number; seed: number; stone: Stone; grass: Paint; deep?: number; many?: number; on?: () => void; layer?: Layer }
/** A floating piece of land: a grassy top with an edge that hangs over, on blocks that taper to a point far below. */
export function island(site: Site, at: Spot, { size, seed, stone, grass, deep = size * 1.7, many = 17, on, layer = 'far' }: Isle): void {
  const roll = dice(seed + 20), line = blob(size, seed, 15, 0.26), paint = stony({ ...stone, cap: undefined });
  site.group({ at }, () => {
    site.add(layer, block(line.map(([x, z]): Flat => [x * 1.03, z * 1.03]), 0, -size * 0.09, { cut: size * 0.05, gap: 0, tip: 0.93 }), grass);
    for (const c of cells(scatter(many, size * 0.93, seed, size * 0.08), line)) {
      const x = c.reduce((s, p) => s + p[0], 0) / c.length, z = c.reduce((s, p) => s + p[1], 0) / c.length, r = min(1, hypot(x, z) / size);
      site.add(layer, block(c, -size * 0.05, -deep * ((1 - r) ** 0.85 * (0.75 + roll() * 0.35) + 0.12 + roll() * 0.08), { cut: size * 0.02, gap: size * 0.004, tip: 0.38 + roll() * 0.25 }), paint);
    }
    on?.();
  });
}
/** The blocks that carry the edge of an arena, all round it, down into the air. */
export function brim(site: Site, far: number, deep: number, seed: number, stone: Stone, { many = 34, top = -0.35, thick = 4 } = {}): void {
  const roll = dice(seed), paint = stony({ ...stone, cap: undefined });
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < many - ring * 8; i++) {
    const n = many - ring * 8, a = ((i + (roll() - 0.5) * 0.4) / n) * PI * 2, half = (PI / n) * (1.05 + roll() * 0.3), r = far - ring * thick * 0.9 + roll() * 0.5, line: Flat[] = [[sin(a - half) * r, cos(a - half) * r], [sin(a) * r * 1.015, cos(a) * r * 1.015], [sin(a + half) * r, cos(a + half) * r], [sin(a + half * 0.8) * (r - thick), cos(a + half * 0.8) * (r - thick)], [sin(a - half * 0.8) * (r - thick), cos(a - half * 0.8) * (r - thick)]];
    site.add('far', block(line, top - roll() * 0.25 - ring * 1.5, -deep * (0.35 + roll() * 0.4 + ring * 0.4), { cut: 0.25, tip: 0.55 + roll() * 0.25 }), paint);
  }
}
/** Round boulders piled up along the way between two places, like a wall. `high` says how high the pile is along it, and `gap` leaves some out. */
export function pile(site: Site, layer: Layer, from: Spot, to: Spot, { high, size, seed, stone, back = 0.35, gap = () => false }: { high: (t: number) => number; size: number; seed: number; stone: Stone; /** How far each row stands behind the one below it. */ back?: number; gap?: (along: number, y: number) => boolean }): void {
  const roll = dice(seed + 9), paint = stony(stone, 0.18), dx = to[0] - from[0], dz = to[2] - from[2], long = hypot(dx, dz), side = [dz / long, -dx / long];
  for (let row = 0, y = 0; row < 14; row++, y += size * 0.92) for (let x = (row % 2) * size * 0.5; x <= long; x += size * (0.72 + roll() * 0.7)) {
    const t = x / long, k = size * (0.62 + roll() * 0.3), off = row * size * back + (roll() - 0.5) * size * 0.5;
    if (y > high(t) || gap(x, y)) continue;
    site.add(layer, block(blob(k * 1.12, seed + row * 31 + Math.round(x * 7), 9, 0.2, 0.9), size * (0.84 + roll() * 0.5), -size * 0.45, { cut: size * 0.17, tip: 1.02 + roll() * 0.08, slope: (roll() - 0.5) * 0.22 }), paint, { at: [from[0] + dx * t - side[0] * off, from[1] + (to[1] - from[1]) * t + y, from[2] + dz * t - side[1] * off], turn: [0, roll() * 6, 0] });
  }
}
export const FROZEN: Paint = shaded(0x3c94e0, 0x8ed0f8, 0xf2fcff, 0.2);
/** Icicles that hang in a row from one place to the next, longest in the middle. */
export function icicles(site: Site, layer: Layer, from: Spot, to: Spot, long: number, seed: number, many = Math.round(hypot(to[0] - from[0], to[2] - from[2]) / 0.34)): void {
  const roll = dice(seed);
  for (let i = 0; i <= many; i++) { const t = i / many, deep = long * (0.25 + roll() * 0.5 + 0.35 * sin(t * PI)), at = [0, 1, 2].map(n => from[n] + (to[n] - from[n]) * t) as Spot; site.add(layer, horn(curve([at[0], at[1] + 0.1, at[2]], [at[0], at[1] - deep, at[2]]), 0.07 + deep * 0.055, { sides: 5, rings: 1 }), FROZEN); }
}
