import { curve, dice, hue, plain, shaded, tube, type Paint, type Spot } from '../bosses/clay';
import type { Layer, Site } from './kit';
import { puff, strands, type Card, type Greens } from './leaves';
import { stony } from './rocks';
import { brick, cutout, turned, type Flat } from './shapes';

const { PI, sin, cos, acos, max, min } = Math;

/** Old blue stone: pale where the sky falls on it, nearly night in the shade. A warm block sits in it here and there. */
export const HALL: Paint = (() => { const cool = stony({ top: 0xd4e6ff, side: 0x7c98d0, shade: 0x3a4c8e }, 0.2), warm = stony({ top: 0xffe6cc, side: 0xc8a4a4, shade: 0x6c5c98 }, 0.1); return (p, to) => (p.chance > 0.95 ? warm : cool)(p, to); })();
export const PALE_TRIM: Paint = shaded(0x5068a8, 0x9cb8e8, 0xf0f8ff, 0.1), GILT: Paint = shaded(0xa8601c, 0xf4b83c, 0xfff0a0, 0.16), DARK: Paint = shaded(0x1e2858, 0x38488c, 0x6c84c4, 0.16);
const DAY = plain(0xd4f2ff, 0.06), HAZE = plain(0x9cd8fa, 0.08);

/** Half the outline of a pointed arch over a width, from its foot at +x to its point. `r` is added on its outside. */
const bow = (wide: number, r: number, parts: number): Flat[] => { const R = wide + r, end = acos(wide / 2 / R); return Array.from({ length: parts + 1 }, (_, i): Flat => { const a = (i / parts) * end; return [cos(a) * R - wide / 2, sin(a) * R]; }); };
/** How high the point of an arch is over where it starts to bend. */
export const point = (wide: number) => wide * 0.866;
/** The closed outline of a pointed opening that stands on the ground. */
const opening = (wide: number, high: number): Flat[] => { const side = bow(wide, 0, 6); return [[-wide / 2, 0], [wide / 2, 0], ...side.map(([x, y]): Flat => [x, y + high]), ...side.slice(0, -1).reverse().map(([x, y]): Flat => [-x, y + high])]; };

interface Ogive { wide: number; /** Where it starts to bend. */ high: number; thick?: number; deep?: number; parts?: number; trim?: Paint | null; posts?: boolean; /** Stones that have fallen out, counted from the right foot over the point. */ gone?: number[] }
/** A pointed arch of cut stones, across x, with a thin bright line along its inner edge. */
export function ogive(site: Site, layer: Layer, { wide, high, thick = wide * 0.14, deep = 1, parts = 5, trim = GILT, posts = true, gone = [] }: Ogive, put: { at: Spot; turn?: Spot }, paint: Paint = HALL): void {
  const inner = bow(wide, 0, parts), outer = bow(wide, thick, parts), line = bow(wide, thick * 0.03, parts), lip = bow(wide, thick * 0.03 + 0.13, parts);
  site.group(put, () => {
    for (const s of [1, -1]) {
      for (let i = 0; i < parts; i++) {
        if (gone.includes(s > 0 ? i : parts * 2 - 1 - i)) continue;
        const q: Flat[] = [inner[i], outer[i], outer[i + 1], inner[i + 1]], flip = (l: Flat[]): Flat[] => (s > 0 ? l : l.map(([x, y]): Flat => [-x, y]).reverse());
        site.add(layer, cutout(flip(q), deep, min(0.06, thick * 0.1)), paint, { at: [0, high, 0] });
        if (trim) for (const z of [-1, 1]) site.add(layer, cutout(flip([line[i], lip[i], lip[i + 1], line[i + 1]]), 0.12), trim, { at: [0, high, (z * deep) / 2] });
      }
      if (posts) {
        const many = max(2, Math.round(high / 1.5));
        for (let i = 0; i < many; i++) site.add(layer, brick(thick * (i % 2 ? 0.94 : 1), high / many - 0.03, deep * (i % 2 ? 0.95 : 1), 0.05), paint, { at: [s * (wide / 2 + thick / 2), (i * high) / many, 0] });
        if (trim) for (const z of [-1, 1]) site.add(layer, brick(0.13, high, 0.12, 0), trim, { at: [s * (wide / 2 + 0.1), 0, (z * deep) / 2] });
        site.add(layer, brick(thick * 1.3, thick * 0.3, deep * 1.25, 0.05), PALE_TRIM, { at: [s * (wide / 2 + thick / 2), high - thick * 0.3, 0] });
      }
    }
  });
}
/** A tall pointed window with daylight behind it, thin bars, and small arches and a ring at its top. It looks towards +z. */
export function lancet(site: Site, layer: Layer, wide: number, high: number, put: { at: Spot; turn?: Spot }, { bars = 3, bright = true, frame = DARK as Paint } = {}): void {
  const top = point(wide), each = wide / bars;
  site.group(put, () => {
    site.add('glow', cutout(opening(wide, high), 0.06), bright ? DAY : HAZE);
    ogive(site, layer, { wide, high, thick: max(0.22, wide * 0.09), deep: 0.5, trim: null, posts: true, parts: 5 }, { at: [0, 0, 0.1] }, frame);
    for (let i = 1; i < bars; i++) site.add(layer, brick(0.1, high + top * 0.3, 0.16, 0), frame, { at: [-wide / 2 + i * each, 0, 0.1] });
    for (let y = high * 0.22; y < high * 0.95; y += high * 0.2) site.add(layer, brick(wide, 0.07, 0.12, 0), frame, { at: [0, y, 0.1] });
    for (let i = 0; i < bars; i++) ogive(site, layer, { wide: each * 0.92, high: 0, thick: 0.09, deep: 0.16, trim: null, posts: false, parts: 3 }, { at: [-wide / 2 + (i + 0.5) * each, high * 0.98, 0.1] }, frame);
    const r = wide * 0.17;
    site.add(layer, tube(curve(...Array.from({ length: 13 }, (_, k): Spot => [sin((k / 12) * PI * 2) * r, cos((k / 12) * PI * 2) * r, 0])), { radius: () => 0.06, sides: 4, rings: 12 }), frame, { at: [0, high + top * 0.5, 0.1] });
  });
}
/** A round window like a flower, with daylight behind it. */
export function rose(site: Site, layer: Layer, r: number, put: { at: Spot; turn?: Spot }, petals = 8): void {
  site.group(put, () => {
    site.add('glow', cutout(Array.from({ length: 20 }, (_, i): Flat => [sin((-i / 20) * PI * 2) * r, cos((-i / 20) * PI * 2) * r]), 0.06), DAY);
    const ring = (at: number, wide: number, deep: number, paint: Paint) => { for (let i = 0; i < 20; i++) { const a = -(i / 20) * PI * 2, b = -((i + 1) / 20) * PI * 2; site.add(layer, cutout([[sin(a) * at, cos(a) * at], [sin(b) * at, cos(b) * at], [sin(b) * (at + wide), cos(b) * (at + wide)], [sin(a) * (at + wide), cos(a) * (at + wide)]].reverse() as Flat[], deep), paint, { at: [0, 0, 0.1] }); } };
    ring(r * 0.98, r * 0.16, 0.9, HALL); ring(r * 0.95, r * 0.05, 1.0, GILT); ring(r * 0.26, r * 0.07, 0.24, DARK);
    for (let i = 0; i < petals; i++) site.group({ turn: [0, 0, (i / petals) * PI * 2] }, () => { site.add(layer, brick(0.12, r * 0.66, 0.2, 0), DARK, { at: [0, r * 0.32, 0.1] }); });
    for (let i = 0; i < petals; i++) site.group({ turn: [0, 0, ((i + 0.5) / petals) * PI * 2] }, () => ogive(site, layer, { wide: r * 0.58, high: 0, thick: 0.1, deep: 0.2, trim: null, posts: false, parts: 3 }, { at: [0, r * 0.52, 0.1] }, DARK));
  });
}
/** A pier of one thick shaft with four thin ones round it, bound with gold, on a square foot. */
export function pier(site: Site, layer: Layer, at: Spot, high: number, r: number, { stump = false } = {}): void {
  site.group({ at }, () => {
    site.add(layer, brick(r * 2.9, 0.5, r * 2.9, 0.1), HALL);
    site.add(layer, brick(r * 2.5, 0.35, r * 2.5, 0.08), PALE_TRIM, { at: [0, 0.5, 0] });
    const drums = max(2, Math.round(high / 1.9));
    for (let i = 0; i < drums; i++) site.add(layer, turned([[r * 0.9, 0.02], [r * 0.93, 0.08], [r * 0.93, high / drums - 0.08], [r * 0.9, high / drums - 0.02]], 10, i), HALL, { at: [0, 0.85 + (i * high) / drums, 0] });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; site.add(layer, turned([[r * 0.24, 0], [r * 0.24, high * (stump ? 0.7 + 0.1 * i : 1)]], 6), i % 2 ? DARK : HALL, { at: [sin(a) * r, 0.85, cos(a) * r] }); }
    if (stump) return;
    for (const y of [0.32, 0.66]) site.add(layer, turned([[r * 1.12, 0], [r * 1.3, 0.06], [r * 1.3, 0.2], [r * 1.12, 0.26]], 10), GILT, { at: [0, 0.85 + y * high, 0] });
    site.add(layer, turned([[r * 1.0, 0], [r * 1.12, 0.12], [r * 1.15, 0.4], [r * 1.65, 0.95], [r * 1.7, 1.1]], 10), PALE_TRIM, { at: [0, 0.75 + high, 0] });
    site.add(layer, turned([[r * 1.05, 0], [r * 1.26, 0.08], [r * 1.05, 0.2]], 10), GILT, { at: [0, 0.75 + high, 0] });
    site.add(layer, brick(r * 3.3, 0.4, r * 3.3, 0.08), HALL, { at: [0, 1.85 + high, 0] });
  });
}
/** A gold ring of candles on a long chain. `at` is where it hangs from. */
export function chandelier(site: Site, layer: Layer, at: Spot, drop: number, r: number, arms = 8): void {
  site.group({ at: [at[0], at[1] - drop, at[2]] }, () => {
    site.add(layer, tube(curve([0, r * 1.2, 0], [0, drop, 0]), { radius: () => 0.05, sides: 4, rings: 1 }), GILT);
    site.add(layer, turned([[0, -r * 0.9], [r * 0.12, -r * 0.75], [r * 0.05, -r * 0.6], [r * 0.2, -r * 0.4], [r * 0.09, -r * 0.1], [r * 0.16, r * 0.3], [r * 0.06, r * 0.6], [r * 0.14, r * 0.95], [0.04, r * 1.25]], 8), GILT);
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * PI * 2, k = i % 2 ? 1 : 0.68, y = i % 2 ? 0 : r * 0.42, out = (t: number, h: number): Spot => [sin(a) * r * t * k, h + y, cos(a) * r * t * k];
      site.add(layer, tube(curve(out(0.1, -r * 0.2), out(0.5, -r * 0.42), out(0.92, -r * 0.22), out(1, r * 0.08)), { radius: () => r * 0.035, sides: 4, rings: 6 }), GILT);
      site.add(layer, turned([[r * 0.03, 0], [r * 0.12, r * 0.05], [r * 0.12, r * 0.09]], 6), GILT, { at: out(1, r * 0.06) });
      site.add(layer, turned([[r * 0.045, 0], [r * 0.045, r * 0.26], [0, r * 0.27]], 5), plain(0xfff4d8, 0.05), { at: out(1, r * 0.1) });
      site.add('glow', turned([[0, 0], [r * 0.055, r * 0.07], [0, r * 0.24]], 5), plain(0xffe08a), { at: out(1, r * 0.37) });
    }
    for (const y of [-r * 0.2, r * 0.22]) site.add(layer, tube(curve(...Array.from({ length: 13 }, (_, i): Spot => { const k = r * (y < 0 ? 0.94 : 0.62); return [sin((i / 12) * PI * 2) * k, y, cos((i / 12) * PI * 2) * k]; })), { radius: () => r * 0.028, sides: 4, rings: 16 }), GILT);
  });
}
/** A stone rail on short posts, from one place to another. */
export function rail(site: Site, layer: Layer, from: Spot, to: Spot, high = 1): void {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], long = Math.hypot(dx, dz), turn = Math.atan2(-dz, dx), many = max(2, Math.round(long / 0.62));
  for (let i = 0; i <= many; i++) site.add(layer, brick(0.24, high, 0.2, 0.03), i % 2 ? HALL : PALE_TRIM, { at: [from[0] + (dx * i) / many, from[1] + (dy * i) / many, from[2] + (dz * i) / many], turn: [0, turn, 0] });
  const tilt = Math.atan2(dy, long), size = Math.hypot(long, dy) + 0.5;
  site.add(layer, brick(size, 0.24, 0.5, 0.06), PALE_TRIM, { at: [from[0] + dx / 2, from[1] + dy / 2 + high, from[2] + dz / 2], turn: [0, turn, tilt] });
  for (const p of [from, to]) { site.add(layer, brick(0.62, high + 0.42, 0.62, 0.08), HALL, { at: p, turn: [0, turn, 0] }); site.add(layer, brick(0.8, 0.2, 0.8, 0.06), PALE_TRIM, { at: [p[0], p[1] + high + 0.42, p[2]], turn: [0, turn, 0] }); }
}
/** A big heap of ivy along a ledge, bright on top, whose strands hang over the edge. It runs along the way between two places. */
export function garland(site: Site, from: Spot, to: Spot, { fat = 0.7, hang = 1.8, out = [0, 0.4, 1] as Spot, greens, seed, leaf = 0.36 }: { fat?: number; hang?: number; out?: Spot; greens: Greens; seed: number; leaf?: number }): void {
  const roll = dice(seed), long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), many = max(1, Math.round(long / (fat * 1.1))), tips: Spot[] = [];
  for (let i = 0; i <= many; i++) {
    const t = i / max(1, many), k = fat * (0.6 + roll() * 0.7), at: Spot = [0, 1, 2].map(n => from[n] + (to[n] - from[n]) * t + (n === 1 ? 0 : (roll() - 0.5) * 0.3)) as Spot;
    site.leaves(puff(at, k, greens, seed + i * 5, { many: Math.round(16 + 14 * k), flat: 0.7, leaf }));
    for (let n = 0; n < 2; n++) tips.push([at[0] + out[0] * k * 0.8 + (roll() - 0.5) * k, at[1] - k * 0.2, at[2] + out[2] * k * 0.8 + (roll() - 0.5) * k]);
  }
  if (hang) site.leaves(strands(tips, hang, greens, seed + 3, { leaf: leaf * 0.9, out, vary: 0.8 }));
}
/** A tall heap of flowers, like hydrangeas: round heads of blossom over dark leaves. */
export function blossoms(site: Site, at: Spot, size: number, colors: number[], greens: Greens, seed: number, heads = 5): void {
  const roll = dice(seed), cards: Card[] = puff(at, size, greens, seed, { many: 26, flat: 0.7, leaf: size * 0.42 });
  for (let i = 0; i < heads; i++) {
    const a = i * 2.4 + seed, r = size * (0.35 + roll() * 0.55), k = size * (0.24 + roll() * 0.14), color = hue(colors[i % colors.length]), mid: Spot = [at[0] + sin(a) * r, at[1] + size * (0.35 + roll() * 0.4), at[2] + cos(a) * r];
    for (let n = 0; n < 11; n++) { const b = n * 2.4, up = 1 - (1.5 * (n + 0.5)) / 11, q = Math.sqrt(max(0, 1 - up * up)) * k; cards.push({ at: [mid[0] + sin(b) * q, mid[1] + up * k, mid[2] + cos(b) * q], out: [sin(b) * q, up + 0.4, cos(b) * q], color: color.clone().multiplyScalar(0.72 + up * 0.35 + roll() * 0.15), size: k * 0.52, kind: 'bloom', heart: mid, round: k, swing: 0.03, turn: roll() * 6 }); }
  }
  site.leaves(cards);
}
