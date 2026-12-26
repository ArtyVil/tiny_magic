import { clamp, curve, dice, hue, plain, rock, shaded, step, tube, type Paint, type Spot } from '../bosses/clay';
import type { Layer, Site } from './kit';
import { puff, shades, strands, type Card, type Greens } from './leaves';
import { brick, cutout, shape, turned, wedge } from './shapes';

const { PI, sin, cos, atan2, hypot, max, min } = Math;

export const TIMBER: Paint = shaded(0x4a2630, 0x8e4634, 0xd08050, 0.2), PLASTER: Paint = shaded(0xb8a48c, 0xf2ddb0, 0xfff0cc, 0.08), PLANKS: Paint = shaded(0x5c3a34, 0xa86c44, 0xe8ac6c, 0.24), IRON: Paint = shaded(0x23203c, 0x3c3c5c, 0x6c7090, 0.2);
/** Roof stones: each has its own shade, and moss lies on some. */
export const shingle = (dark: number, middle: number, light: number, moss = 0.12): Paint => (p, to) => {
  if (p.chance < moss) to.copy(hue(0x5c9a3c)).lerp(hue(0xb4d84c), p.chance / moss);
  else to.copy(hue(dark)).lerp(hue(p.chance > 0.6 ? light : middle), clamp(0.35 + p.out.y * 0.7 + (p.chance - 0.5) * 0.5));
};
export const SLATE = shingle(0x2f4a74, 0x5f86a8, 0x9cc0d0), BLUE_TILES = shingle(0x26479c, 0x4a78d0, 0x86aef0), RED_TILES = shingle(0x8a2c34, 0xe0603a, 0xff9c5c, 0.06);
const LIGHT = plain(0xffdc8a, 0.1), GLASS = plain(0xbfe8ff, 0.2);

/** One side of a roof, laid with rows of single shingles. It runs along z, falls towards +x, and bends a little so that its eaves turn up. */
function slope(site: Site, layer: Layer, { long, fall, drop, paint, seed, bend = 0.12, each = 0.42 }: { long: number; fall: number; drop: number; paint: Paint; seed: number; bend?: number; each?: number }, side: number): void {
  const roll = dice(seed), rows = max(3, Math.round(hypot(fall, drop) / (each * 0.95))), spots: number[] = [], ts: number[] = [];
  const at = (t: number): [number, number] => [side * fall * t, -drop * (t + bend * sin(t * PI) * 1.0)];
  for (let r = 0; r < rows; r++) {
    const many = Math.round(long / each);
    for (let i = 0; i < many; i++) {
      const w = long / many, z0 = -long / 2 + (i + (r % 2) * 0.5) * w - w * 0.25, z1 = min(long / 2 + 0.05, z0 + w * 0.95), t0 = max(0, (r - 0.25) / rows), t1 = min(1.04, (r + 1 + roll() * 0.2) / rows), [x0, y0] = at(t0), [x1, y1] = at(t1), up = 0.05 + roll() * 0.05, k = z0 + (z1 - z0) * 0.5, low = roll() * 0.04;
      const a: Spot = [x0, y0 + 0.02, z0], b: Spot = [x0, y0 + 0.02, z1], c: Spot = [x1, y1 + up, z1 - low], d: Spot = [x1, y1 + up, z0 + low], e: Spot = [x1 * 1.012, y1 + up - 0.02, k], c2: Spot = [x1, y1 - 0.06, z1], d2: Spot = [x1, y1 - 0.06, z0];
      const face = (...s: Spot[]): void => { for (let q = 0; q < s.length; q += 3) spots.push(...(side > 0 ? [...s[q], ...s[q + 1], ...s[q + 2]] : [...s[q], ...s[q + 2], ...s[q + 1]])); ts.push(...s.map(() => r / rows)); };
      face(a, b, c, a, c, e, a, e, d, d, e, d2, e, c2, d2, e, c, c2);
    }
  }
  site.add(layer, shape(spots, ts), paint);
}
/** A steep roof over a box, with beams at its ends that curl up. It stands on the top of the walls. */
export function roof(site: Site, layer: Layer, { wide, deep, high, over = 0.45, paint, seed, curl = 0.35 }: { wide: number; deep: number; high: number; over?: number; paint: Paint; seed: number; curl?: number }, at: Spot): void {
  const half = wide / 2 + over, long = deep + over * 1.6;
  site.group({ at }, () => {
    for (const s of [-1, 1]) {
      site.group({ at: [0, high, 0] }, () => slope(site, layer, { long, fall: half, drop: high * (half / (wide / 2)) * 0.92, paint, seed: seed + s }, s));
      // A closed underside, the boards at both ends, and the walls under the roof.
      for (const z of [-1, 1]) {
        site.add(layer, tube(curve([0, high + 0.1, (z * long) / 2], [s * half * 0.5, high * 0.44, (z * long) / 2], [s * half * 1.02, high * -0.02, (z * long) / 2]), { radius: () => 0.13, sides: 4, rings: 5 }), TIMBER);
        if (s > 0) site.add(layer, cutout([[-wide / 2, 0], [0, high * 0.94], [wide / 2, 0]], 0.12), PLASTER, { at: [0, 0, z * (deep / 2 - 0.05)] });
      }
      site.add(layer, brick(hypot(half, high) * 0.98, 0.08, long * 0.98, 0), TIMBER, { at: [(s * half) / 2, high * 0.42, 0], turn: [0, 0, -s * atan2(high * 1.02, half)] });
    }
    site.add(layer, tube(curve([0, high + 0.12 + curl, -long / 2 - 0.35], [0, high + 0.1, -long * 0.3], [0, high + 0.06, 0], [0, high + 0.1, long * 0.3], [0, high + 0.12 + curl, long / 2 + 0.35]), { radius: t => 0.13 + 0.05 * Math.abs(t - 0.5), sides: 5, rings: 9 }), TIMBER);
  });
}
/** A window with a round top, leaded panes and light behind them. It looks towards +z. */
export function window(site: Site, layer: Layer, wide: number, high: number, at: Spot, { lit = true, shutters = false, turn = 0, wood = TIMBER } = {}): void {
  const w = wide / 2, arch = Array.from({ length: 7 }, (_, i): [number, number] => { const a = (i / 6) * PI; return [cos(a) * w, high - w + sin(a) * w]; }), line: [number, number][] = [[-w, 0], [w, 0], ...arch];
  site.group({ at, turn: [0, turn, 0] }, () => {
    site.add('glow', cutout(line, 0.04), lit ? LIGHT : GLASS, { at: [0, 0, 0.02] });
    for (let i = 0; i < 7; i++) site.add(layer, wedge(w, w * 1.3, -PI / 2 + (i / 7) * PI, -PI / 2 + ((i + 1) / 7) * PI, 0.16, 0), wood, { at: [0, high - w, 0.04] });
    for (const s of [-1, 1]) site.add(layer, brick(w * 0.3, high - w, 0.16, 0.02), wood, { at: [s * w * 1.15, 0, 0.04] });
    site.add(layer, brick(wide * 1.5, 0.12, 0.3, 0.03), wood, { at: [0, -0.1, 0.1] });
    site.add(layer, brick(0.05, high, 0.06, 0), wood, { at: [0, 0, 0.06] });
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) if (Math.abs(i) < 2 || high > wide * 1.5) site.add(layer, brick(wide * 0.98, 0.022, 0.03, 0), wood, { at: [0, high * 0.45 + i * high * 0.2, 0.06], turn: [0, 0, s * 0.7] });
    if (shutters) for (const s of [-1, 1]) site.add(layer, brick(w * 0.95, high * 0.92, 0.08, 0.02), shaded(0x7a2a34, 0xc04a3c, 0xee8060), { at: [s * w * 1.95, 0, 0.08], turn: [0, s * -0.35, 0] });
  });
}
/** Dark beams on a wall that looks towards +z: posts, rails and slanted braces. */
export function framing(site: Site, layer: Layer, wide: number, high: number, at: Spot, turn = 0, { posts = 4, braces = true } = {}): void {
  site.group({ at, turn: [0, turn, 0] }, () => {
    for (let i = 0; i <= posts; i++) site.add(layer, brick(0.2, high, 0.14, 0.02), TIMBER, { at: [(i / posts - 0.5) * wide, 0, 0] });
    for (const y of [0, high - 0.18]) site.add(layer, brick(wide + 0.3, 0.2, 0.17, 0.02), TIMBER, { at: [0, y, 0] });
    if (braces) for (const s of [-1, 1]) { const w = wide / posts, a = atan2(high * 0.8, w); site.add(layer, brick(0.14, hypot(w, high) * 0.86, 0.1, 0.02), TIMBER, { at: [s * (wide / 2 - w * 0.96), 0.08, 0.01], turn: [0, 0, s * (a - PI / 2)] }); }
  });
}
/** A round-topped door of planks in a frame of beams. */
export function door(site: Site, layer: Layer, wide: number, high: number, at: Spot, paint: Paint = shaded(0x8a2a2e, 0xe0482e, 0xff8a54), turn = 0): void {
  const w = wide / 2, line: [number, number][] = [[-w, 0], [w, 0], ...Array.from({ length: 7 }, (_, i): [number, number] => { const a = (i / 6) * PI; return [cos(a) * w, high - w + sin(a) * w]; })];
  site.group({ at, turn: [0, turn, 0] }, () => {
    site.add(layer, cutout(line.map(([x, y]): [number, number] => [x * 1.28, y ? y + w * 0.28 : 0]), 0.2, 0.03), TIMBER);
    site.add(layer, cutout(line, 0.28, 0.02), paint);
    for (let i = 1; i < 4; i++) site.add(layer, brick(0.025, high * 0.8, 0.3, 0), TIMBER, { at: [(i / 4 - 0.5) * wide, 0, 0] });
    site.add('glow', cutout(Array.from({ length: 8 }, (_, i): [number, number] => [sin((i / 8) * PI * 2) * w * 0.4, high * 0.68 + cos((i / 8) * PI * 2) * w * 0.4]), 0.32), LIGHT);
    site.add(layer, rock(0.05, 0.05, 0.05, 2, 8, 2), plain(0xffd86a), { at: [w * 0.65, high * 0.42, 0.17] });
    site.add(layer, brick(wide * 1.6, 0.16, 0.6, 0.04), shaded(0x5a5c84, 0xa4a8bc, 0xe0e4e8), { at: [0, -0.04, 0.35] });
  });
}
export function barrel(site: Site, layer: Layer, at: Spot, size: number, lies = 0): void {
  site.group({ at: lies ? [at[0], at[1] + size * 0.42, at[2]] : at, turn: lies ? [PI / 2, 0, lies] : [0, 0, 0] }, () => {
    const mid = lies ? -size * 0.5 : 0;
    site.add(layer, turned([[size * 0.36, 0], [size * 0.46, size * 0.3], [size * 0.48, size * 0.52], [size * 0.46, size * 0.74], [size * 0.36, size * 1.04], [size * 0.3, size * 1.0], [0, size * 1.0]], 10), PLANKS, { at: [0, mid, 0] });
    for (const y of [0.18, 0.78]) site.add(layer, turned([[size * 0.45, 0], [size * 0.485, size * 0.05], [size * 0.45, size * 0.1]], 10), IRON, { at: [0, mid + y * size, 0] });
  });
}
export function crate(site: Site, layer: Layer, at: Spot, size: number, turn = 0): void {
  site.group({ at, turn: [0, turn, 0] }, () => {
    site.add(layer, brick(size * 0.92, size * 0.92, size * 0.92, 0), PLANKS, { at: [0, size * 0.04, 0] });
    for (const s of [-1, 1]) for (const [w, h, x, y] of [[1, 0.13, 0, 0], [1, 0.13, 0, 0.87], [0.13, 1, -0.435, 0], [0.13, 1, 0.435, 0]].map(l => l.map(v => v * size))) { site.add(layer, brick(w, h, 0.07 * size, 0.01), TIMBER, { at: [x, y, s * size * 0.48] }); site.add(layer, brick(0.07 * size, h, w, 0.01), TIMBER, { at: [s * size * 0.48, y, x] }); }
  });
}
/** Rough posts with two rails, from one place to the next. */
export function fence(site: Site, layer: Layer, spots: Spot[], seed: number, high = 0.95): void {
  const roll = dice(seed);
  spots.forEach(([x, y, z], i) => {
    site.add(layer, brick(0.17, high * (0.95 + roll() * 0.3), 0.17, 0.03), PLANKS, { at: [x, y - 0.15, z], turn: [(roll() - 0.5) * 0.14, roll() * 0.6, (roll() - 0.5) * 0.14] });
    const next = spots[i + 1];
    if (!next) return;
    const dx = next[0] - x, dy = next[1] - y, dz = next[2] - z, long = hypot(dx, dy, dz);
    for (const h of [0.36, 0.72]) site.add(layer, brick(long + 0.3, 0.1, 0.07, 0.02), PLANKS, { at: [x + dx / 2, y + dy / 2 + high * h + (roll() - 0.5) * 0.08, z + dz / 2], turn: [0, atan2(-dz, dx), Math.asin(dy / long) + (roll() - 0.5) * 0.08] });
  });
}
/** A post with a few arrows of wood. */
export function signpost(site: Site, layer: Layer, at: Spot, high: number, ways: number[]): void {
  site.group({ at }, () => {
    site.add(layer, brick(0.2, high, 0.2, 0.03), PLANKS, { turn: [0.03, 0.2, -0.04] });
    ways.forEach((a, i) => site.add(layer, cutout([[-0.5, 0], [0.55, 0], [0.8, 0.16], [0.55, 0.32], [-0.5, 0.32], [-0.42, 0.16]], 0.09, 0.015), PLANKS, { at: [sin(a) * 0.1, high * 0.84 - i * 0.42, cos(a) * 0.1], turn: [0, a, (i % 2 ? 1 : -1) * 0.05] }));
  });
}
/** Leaves that climb over something: patches of ivy round a few places, with strands that hang from them. */
export function ivy(site: Site, spots: { at: Spot; r: number; out?: Spot; hang?: number }[], greens: Greens, seed: number, leaf = 0.3): void {
  const roll = dice(seed);
  for (const { at, r, out: way, hang = 0 } of spots) {
    const out: Spot = way ?? [0, 0.4, 1], many = Math.round(10 + (r / leaf) ** 2 * 5), cards: Card[] = [], tilt = hypot(out[0], out[2]) || 1, side: Spot = [out[2] / tilt, 0, -out[0] / tilt];
    for (let i = 0; i < many; i++) {
      const k = r * Math.sqrt(roll()), a = roll() * PI * 2, u = cos(a) * k, v = sin(a) * k * 0.75, lift = 0.05 + roll() * 0.16;
      cards.push({ at: [at[0] + side[0] * u + out[0] * lift, at[1] + v + out[1] * lift, at[2] + side[2] * u + out[2] * lift], out, color: shades(greens, clamp(0.5 + (v / r) * 0.35 + (roll() - 0.5) * 0.5)), size: leaf * (0.8 + roll() * 0.5), heart: at, round: r * 0.6, swing: 0.02, turn: roll() * 6 });
    }
    site.leaves(cards);
    if (hang) site.leaves(strands(Array.from({ length: Math.ceil(r * 2.6) }, (): Spot => { const u = (roll() - 0.5) * 1.8 * r; return [at[0] + side[0] * u + out[0] * 0.12, at[1] - r * 0.3, at[2] + side[2] * u + out[2] * 0.12]; }), hang, greens, seed + 7, { leaf: leaf * 0.9, out }));
  }
}
/** Bunches of flowers low on the ground: blossoms over a few leaves. */
export function flowers(site: Site, spots: Spot[], colors: number[], greens: Greens, seed: number, { size = 0.34, high = 0.3, many = 5 } = {}): void {
  const roll = dice(seed);
  spots.forEach(([x, y, z]) => {
    const color = colors[Math.floor(roll() * colors.length)], heart: Spot = [x, y + high * 0.5, z], cards: Card[] = [];
    for (let i = 0; i < 2; i++) cards.push({ at: [x + (roll() - 0.5) * size, y + high * 0.42, z + (roll() - 0.5) * size], out: [0, 1, 0], color: shades(greens, 0.3 + roll() * 0.4), size: size * 0.95, heart, round: high, swing: 0.02, turn: roll() * 6 });
    for (let i = 0; i < many; i++) cards.push({ at: [x + (roll() - 0.5) * size * 1.5, y + high * (0.72 + roll() * 0.5), z + (roll() - 0.5) * size * 1.5], out: [0, 1, 0.2], color: hue(color).clone().multiplyScalar(0.9 + roll() * 0.35), size: size * (0.42 + roll() * 0.28), kind: 'bloom', heart, round: high, swing: 0.03, turn: roll() * 6 });
    site.leaves(cards);
  });
}
/** A low bush. */
export const bush = (site: Site, at: Spot, size: number, greens: Greens, seed: number, many = 46): void => { site.add('far', rock(size * 0.7, size * 0.5, size * 0.7, seed, 10, 2), plain(greens[0], 0.1), { at }); site.leaves(puff(at, size, greens, seed, { many, flat: 0.72, leaf: size * 0.34 })); };

/** A windmill: a stone tower with a wooden gallery and a pointed roof. Its sails are made on their own, because they turn. The hub is at (0, high * 0.82, wide * 1.15). */
export function mill(site: Site, layer: Layer, at: Spot, high: number, wide: number, tiles: Paint, seed: number, turn = 0): void {
  const stone: Paint = (p, to) => { shaded(0x5c6a9c, 0xa8b4cc, 0xe8ecec, 0.3)(p, to); to.lerp(hue(0x8cb85a), step(0.2, 0.0, p.t) * 0.6); };
  site.group({ at, turn: [0, turn, 0] }, () => {
    const line: [number, number][] = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [wide * (1 - t * 0.3), t * high * 0.72]; });
    site.add(layer, turned(line, 12), stone);
    for (const t of [0.3, 0.56]) site.add(layer, turned([[wide * (1.02 - t * 0.3), 0], [wide * (1.1 - t * 0.3), 0.1], [wide * (1.1 - t * 0.3), 0.3], [wide * (1 - t * 0.3), 0.4]], 12), stone, { at: [0, t * high, 0] });
    site.add(layer, turned([[wide * 0.74, 0], [wide * 1.12, 0.16], [wide * 1.12, 0.34], [wide * 0.76, 0.34]], 12), PLANKS, { at: [0, high * 0.68, 0] });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; site.add(layer, brick(0.09, 0.7, 0.09, 0.01), TIMBER, { at: [sin(a) * wide * 1.06, high * 0.69, cos(a) * wide * 1.06] }); }
    site.add(layer, turned([[wide * 1.05, 0], [wide * 1.09, 0.05], [wide * 1.05, 0.1]], 12), TIMBER, { at: [0, high * 0.69 + 0.66, 0] });
    site.add(layer, turned([[wide * 0.72, high * 0.7], [wide * 0.76, high * 0.86]], 12), PLASTER);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + 0.2; site.add(layer, brick(0.12, high * 0.17, 0.12, 0.01), TIMBER, { at: [sin(a) * wide * 0.75, high * 0.69, cos(a) * wide * 0.75] }); }
    cone(site, layer, [0, high * 0.85, 0], wide * 1.0, high * 0.34, tiles, seed);
    for (const [y, a] of [[0.2, 0.2], [0.42, -0.5], [0.42, 0.9]]) { const r = wide * (1 - y * 0.42); window(site, layer, 0.6, 1.1, [sin(a) * r, y * high, cos(a) * r], { turn: a }); }
    door(site, layer, 1.0, 1.9, [0, 0, wide * 0.99]);
    site.add(layer, tube(curve([0, high * 0.82, 0], [0, high * 0.82, wide * 1.1]), { radius: () => 0.2, sides: 6, rings: 1 }), TIMBER);
  });
}
/** A pointed round roof of shingles, wider at its foot. */
export function cone(site: Site, layer: Layer, at: Spot, wide: number, high: number, paint: Paint, seed: number, { lean = 0, flare = 1.25 } = {}): void {
  const rows = max(5, Math.round(high / 0.5)), roll = dice(seed), spots: number[] = [], ts: number[] = [], r = (t: number) => wide * ((1 - t) ** 1.18 * (flare - 0.15) + 0.16 * (1 - t) ** 6) + 0.02, mid = (t: number) => lean * t * t * high;
  for (let n = 0; n < rows; n++) {
    const t0 = n / rows, t1 = (n + 1.25) / rows, many = max(6, Math.round((r(t0) * PI * 2) / 0.55)), up = min(1, t1);
    for (let i = 0; i < many; i++) {
      const a = ((i + (n % 2) / 2) / many) * PI * 2, b = a + ((PI * 2) / many) * 0.96, m = (a + b) / 2, R = r(t0) * 1.03 + roll() * 0.05, q = r(up), y0 = high * t0 - roll() * 0.08, y1 = high * up;
      const L: Spot = [sin(a) * R + mid(t0), y0 + 0.07, cos(a) * R], P: Spot = [sin(m) * R * 1.02 + mid(t0), y0 - 0.02, cos(m) * R * 1.02], Q: Spot = [sin(b) * R + mid(t0), y0 + 0.07, cos(b) * R], T: Spot = [sin(b) * q + mid(up), y1, cos(b) * q], S: Spot = [sin(a) * q + mid(up), y1, cos(a) * q];
      spots.push(...L, ...P, ...S, ...P, ...T, ...S, ...P, ...Q, ...T); ts.push(...Array(9).fill(t0));
    }
  }
  site.add(layer, shape(spots, ts), paint, { at });
  site.add(layer, turned([[r(0) * 0.98, 0], [0, 0.1]], 12), TIMBER, { at: [at[0], at[1] - 0.02, at[2]] });
  site.add(layer, turned([[0.1, 0], [0.16, 0.12], [0.05, 0.3], [0.03, 0.9], [0, 1.0]], 6), plain(0xffd05a), { at: [at[0] + lean * high, at[1] + high * 0.97, at[2]] });
}
/** The four sails of a windmill, round their own middle, turning about z. */
export function sails(site: Site, long: number): void {
  for (let i = 0; i < 4; i++) site.group({ turn: [0, 0, (i * PI) / 2 + 0.3] }, () => {
    site.add('far', brick(0.16, long, 0.16, 0.02), TIMBER);
    const w = long * 0.2;
    site.add('far', cutout([[0.1, long * 0.22], [w, long * 0.2], [w * 1.08, long * 0.98], [0.1, long * 0.96]], 0.05), shaded(0xc0c8e4, 0xf4f2ea, 0xffffff, 0.06));
    for (let k = 0; k < 6; k++) site.add('far', brick(w * 1.05, 0.05, 0.09, 0), TIMBER, { at: [w * 0.53, long * (0.22 + k * 0.148), 0] });
    site.add('far', brick(0.06, long * 0.78, 0.09, 0), TIMBER, { at: [w * 1.04, long * 0.2, 0] });
  });
  site.add('far', rock(0.34, 0.34, 0.3, 3, 14, 2.2), TIMBER);
}

/** A house of dark beams and pale plaster with steep roofs: a tall middle part, a low wing, a round-topped door and a chimney. Its door looks towards +z. */
export function manor(site: Site, layer: Layer, at: Spot, size: number, turn: number, tiles: Paint, seed: number, greens: Greens): void {
  const stone = shaded(0x5a5c84, 0xa0a4bc, 0xdce0e6, 0.24);
  site.group({ at, turn: [0, turn, 0], size }, () => {
    site.add(layer, brick(9.4, 0.7, 4.4, 0.1), stone, { at: [0.6, -0.3, 0] });
    // The low wing, and the tall part that stands through it.
    site.add(layer, brick(9, 2.1, 4, 0.05), PLASTER, { at: [0.6, 0.3, 0] });
    framing(site, layer, 9, 2.1, [0.6, 0.3, 2.02], 0, { posts: 6 });
    framing(site, layer, 4, 2.1, [5.12, 0.3, 0], PI / 2, { posts: 3 });
    framing(site, layer, 4, 2.1, [-3.92, 0.3, 0], -PI / 2, { posts: 3 });
    site.group({ at: [0.6, 2.4, 0], turn: [0, PI / 2, 0] }, () => roof(site, layer, { wide: 4, deep: 9, high: 2.1, paint: tiles, seed }, [0, 0, 0]));
    site.add(layer, brick(3.1, 5, 3.6, 0.05), PLASTER, { at: [-0.9, 0.3, 0.4] });
    framing(site, layer, 3.1, 2.3, [-0.9, 3.0, 2.23], 0, { posts: 2 });
    framing(site, layer, 3.6, 2.3, [0.67, 3.0, 0.4], PI / 2, { posts: 2 });
    framing(site, layer, 3.6, 2.3, [-2.47, 3.0, 0.4], -PI / 2, { posts: 2 });
    roof(site, layer, { wide: 3.1, deep: 3.6, high: 3.6, paint: tiles, seed: seed + 5, over: 0.5 }, [-0.9, 5.3, 0.4]);
    window(site, layer, 1.5, 1.5, [-0.9, 3.4, 2.26]);
    window(site, layer, 1.5, 1.35, [-0.9, 0.75, 2.26], { shutters: true });
    window(site, layer, 0.8, 1.05, [-0.9, 5.7, 2.26]);
    window(site, layer, 0.9, 1.1, [0.72, 3.5, 0.4], { turn: PI / 2 });
    // The door has a small roof of its own.
    site.add(layer, brick(1.9, 2.7, 0.8, 0.05), PLASTER, { at: [3.4, 0.3, 2.3] });
    door(site, layer, 1.15, 2.1, [3.4, 0.3, 2.74]);
    roof(site, layer, { wide: 1.9, deep: 0.9, high: 1.15, paint: tiles, seed: seed + 9, over: 0.32, curl: 0.16 }, [3.4, 3.0, 2.3]);
    window(site, layer, 0.7, 0.9, [1.7, 1.05, 2.08]);
    // Two small windows in the roof, and the chimney.
    for (const x of [1.7, -3.0]) { site.add(layer, brick(0.95, 0.95, 1.1, 0.03), PLASTER, { at: [x, 2.7, 1.2] }); window(site, layer, 0.5, 0.7, [x, 2.85, 1.78]); roof(site, layer, { wide: 0.95, deep: 1.1, high: 0.7, paint: tiles, seed: seed + x, over: 0.2, curl: 0.1 }, [x, 3.6, 1.2]); }
    site.add(layer, brick(0.75, 2.6, 0.75, 0.08), stone, { at: [3.7, 3.2, -0.5] });
    site.add(layer, brick(1.0, 0.24, 1.0, 0.05), stone, { at: [3.7, 5.7, -0.5] });
    site.add(layer, turned([[0.2, 0], [0.26, 0.1], [0.2, 0.5]], 7), RED_TILES, { at: [3.7, 5.9, -0.5] });
    barrel(site, layer, [0.6, 0, 2.8], 0.95); barrel(site, layer, [1.6, 0, 3.0], 0.85, 0.5); crate(site, layer, [-3.6, 0, 2.8], 0.9, 0.3);
    ivy(site, [{ at: [-1.0, 8.6, 1.1], r: 0.7, out: [0.5, 0.6, 0.6], hang: 0.8 }, { at: [0.7, 3.1, 2.1], r: 0.95, out: [0, 0.6, 0.8], hang: 1.2 }, { at: [2.5, 2.6, 2.3], r: 0.7, out: [0, 0.5, 0.9], hang: 1.6 }, { at: [-3.8, 2.4, 2.1], r: 0.7, out: [-0.3, 0.4, 0.9], hang: 1.3 }], greens, seed, 0.3);
  });
}

/** A few small houses with orange roofs round a pointed tower, simple enough to stand far away. */
export function hamlet(site: Site, at: Spot, size: number, seed: number, many = 7): void {
  const roll = dice(seed), wall = shaded(0x8c94c8, 0xf0e8dc, 0xffffff, 0.1), tiles = shaded(0xa83c38, 0xf0703c, 0xffac64, 0.22);
  site.group({ at }, () => {
    for (let i = 0; i < many; i++) {
      const a = i * 2.4 + seed, r = size * (0.34 + 0.66 * Math.sqrt(i / many)), w = size * (0.2 + roll() * 0.08), h = w * (0.8 + roll() * 0.5), d = w * (1.1 + roll() * 0.5);
      site.group({ at: [sin(a) * r, 0, cos(a) * r], turn: [0, roll() * 6, 0] }, () => {
        site.add('far', brick(w, h, d, 0), wall, { at: [0, -0.1, 0] });
        site.add('far', cutout([[-w * 0.68, 0], [w * 0.68, 0], [0, w * 0.85]], d * 1.2), tiles, { at: [0, h - 0.12, 0] });
        for (const s of [-1, 1]) site.add('far', brick(w * 0.2, h * 0.36, 0.05, 0), IRON, { at: [s * w * 0.24, h * 0.35, d / 2 + 0.01] });
      });
    }
    site.add('far', turned([[size * 0.15, 0], [size * 0.13, size * 0.85], [size * 0.18, size * 0.88], [size * 0.18, size * 0.96]], 8), wall);
    site.add('far', turned([[size * 0.23, 0], [size * 0.08, size * 0.3], [0, size * 0.7]], 8), tiles, { at: [0, size * 0.94, 0] });
  });
}
