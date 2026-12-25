import * as THREE from 'three';
import { RUNE_SHAPES } from '../../casting/rune';
import type { RuneId } from '../../spells';
import { clamp, crystal, dice, hue, plain, rock, shaded, step, tube, curve, type Line, type Paint, type Put, type Spot } from '../bosses/clay';
import { rising, soft, type Layer, type Site } from './kit';
import { cutout, hills, inset, sector, shape, slab, turned, wedge, brick, type Flat } from './shapes';

const { PI, sin, cos, max, min, hypot, abs } = Math;

/** The rune of a spell as lines to carve. Everything written in these places can be drawn and cast. */
export function rune(id: RuneId, size = 1): Line {
  const line = RUNE_SHAPES[id], xs = line.map(p => p[0]), ys = line.map(p => p[1]), mx = (max(...xs) + min(...xs)) / 2, my = (max(...ys) + min(...ys)) / 2, k = size / max(max(...xs) - min(...xs), max(...ys) - min(...ys));
  return line.map(([x, y]) => [(x - mx) * k, (my - y) * k]);
}

// ---- Floors ----

interface Paved { /** How different two stones are. */ vary?: number; /** What shines up between them, on their sides. */ glow?: number; edge?: number; /** Darker away from the middle, from this far. */ dim?: number }
/** Stones of a floor: each has its own shade, the cut edges catch the light, and wear makes large soft patches. */
export const paved = (colors: number[], { vary = 0.14, glow, edge = 1.16, dim = 13 }: Paved = {}): Paint => (p, to) => {
  const pick = p.chance * colors.length, i = min(colors.length - 1, Math.floor(pick)), far = hypot(p.at.x, p.at.z);
  to.copy(hue(colors[i])).multiplyScalar(1 - vary / 2 + (pick - i) * vary);
  if (p.out.y > 0.95) to.multiplyScalar(0.96 + 0.09 * hills(p.at.x * 2.4, p.at.z * 2.4, 3));
  else if (p.out.y > 0.2) to.multiplyScalar(edge);
  else if (glow === undefined) to.multiplyScalar(0.5);
  else to.multiplyScalar(0.5).lerp(hue(glow), 0.7 * step(0.02, -0.25, p.at.y));
  to.multiplyScalar(1 - 0.35 * step(dim, dim + 7, far));
};
/** One ring of stones of different lengths. */
export function ringOf(site: Site, near: number, far: number, count: number, paint: Paint, seed: number, { gap = 0.035, cut = 0.05, bumps = 0.012, top = 0, loose = 0.5, skip = 0 } = {}): void {
  const roll = dice(seed), cuts = Array.from({ length: count }, (_, i) => ((i + (roll() - 0.5) * loose) / count) * PI * 2 + seed);
  cuts.forEach((from, i) => {
    const to = i === count - 1 ? cuts[0] + PI * 2 : cuts[i + 1], high = top - roll() * bumps;
    if (roll() < skip) return;
    site.add('floor', slab(sector(near, far, from, to), { top: high, gap, cut }), paint);
  });
}

/** A line that lies flat on the floor, to be read from +z. */
export function flatLine(points: Line, wide: number): THREE.BufferGeometry {
  const spots: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], far = hypot(bx - ax, bz - az) || 1, nx = ((bz - az) / far) * wide / 2, nz = (-(bx - ax) / far) * wide / 2, ex = ((bx - ax) / far) * wide * 0.3, ez = ((bz - az) / far) * wide * 0.3;
    const q = [[ax - ex + nx, -(az - ez + nz)], [ax - ex - nx, -(az - ez - nz)], [bx + ex - nx, -(bz + ez - nz)], [bx + ex + nx, -(bz + ez + nz)]].map(([x, z]) => [x, 0, z]);
    spots.push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]);
  }
  return shape(spots);
}

// ---- Rock ----

/** The rough underside of a floating piece of land, from its edge down to a point. */
export function crag(far: number, deep: number, seed: number, { rows = 7, sides = 26, top = -0.4, lean = 0 } = {}): THREE.BufferGeometry {
  const roll = dice(seed), bumps = Array.from({ length: (rows + 1) * sides }, () => roll()), spots: number[] = [], ts: number[] = [];
  const at = (n: number, s: number): Spot => {
    const t = n / rows, k = s % sides, b = bumps[n * sides + k], a = (k / sides) * PI * 2, r = n === rows ? 0 : far * (1 - t) ** 0.72 * (n ? 0.78 + b * 0.4 : 1) * (1 - 0.1 * (n % 2));
    return [sin(a) * r + lean * t * t * far, top - deep * (t ** 0.9 + (n && n < rows ? (b - 0.5) * 0.12 : 0)), cos(a) * r];
  };
  for (let n = 0; n < rows; n++) for (let s = 0; s < sides; s++) {
    const [a, b, c, d] = [at(n, s), at(n, s + 1), at(n + 1, s + 1), at(n + 1, s)];
    spots.push(...a, ...d, ...c, ...a, ...c, ...b);
    ts.push(1 - n / rows, 1 - (n + 1) / rows, 1 - (n + 1) / rows, 1 - n / rows, 1 - (n + 1) / rows, 1 - n / rows);
  }
  return shape(spots, ts);
}
/** A mountain or a cliff with a flat top, standing on the origin. `steep` is how wide its top is, as a share. */
export function mesa(far: number, high: number, seed: number, { rows = 6, sides = 13, steep = 0.6 } = {}): THREE.BufferGeometry {
  const roll = dice(seed), bumps = Array.from({ length: (rows + 1) * sides }, () => roll()), folds = Array.from({ length: sides }, () => 0.8 + roll() * 0.4), spots: number[] = [], ts: number[] = [];
  const at = (n: number, s: number): Spot => {
    const t = n / rows, k = s % sides, b = bumps[n * sides + k], a = ((k + 0.3 * (n % 2)) / sides) * PI * 2, ledge = n % 2 ? 1.05 : 0.95, r = far * (1 - (1 - steep) * t ** 0.7) * folds[k] * (0.88 + b * 0.24) * ledge;
    return [sin(a) * r, high * (t + (n && n < rows ? (b - 0.5) * 0.08 : n ? b * 0.05 : 0)), cos(a) * r];
  };
  for (let n = 0; n < rows; n++) for (let s = 0; s < sides; s++) {
    const [a, b, c, d] = [at(n, s), at(n, s + 1), at(n + 1, s + 1), at(n + 1, s)], [t0, t1] = [n / rows, (n + 1) / rows];
    spots.push(...a, ...b, ...c, ...a, ...c, ...d);
    ts.push(t0, t0, t1, t0, t1, t1);
    if (n === rows - 1) { spots.push(...d, ...c, 0, high * 1.03, 0); ts.push(1, 1, 1); }
  }
  return shape(spots, ts);
}
/** A round pillar painted in bands. Each band is [how high it reaches as a share, its colour], and `wide` gives its thickness along the way. */
export function pillar(high: number, wide: (t: number) => number, bands: [number, number][], sides = 12): { shape: THREE.BufferGeometry; paint: Paint } {
  const cuts = [...new Set([0, ...bands.map(b => b[0]), ...Array.from({ length: 7 }, (_, i) => i / 6)])].sort((a, b) => a - b);
  const paint: Paint = (p, to) => { const [, color] = bands.find(([t]) => p.t < t) ?? bands[bands.length - 1]; to.copy(hue(color)).multiplyScalar(0.9 + p.chance * 0.16); };
  return { shape: turned(cuts.map(t => [wide(t), t * high]), sides, 0, true), paint };
}
/** Broken stones on the ground round a spot. */
export function rubble(site: Site, layer: Layer, [x, , z]: Spot, spread: number, count: number, size: number, paint: Paint, seed: number, low = 0): void {
  const roll = dice(seed);
  for (let i = 0; i < count; i++) {
    const a = roll() * PI * 2, r = spread * (0.35 + roll() * 0.65), k = size * (0.4 + roll() * 0.8);
    site.add(layer, rock(k, k * (0.55 + roll() * 0.4), k * 0.85, seed + i, 9, 4), paint, { at: [x + sin(a) * r, low + k * 0.2, z + cos(a) * r], turn: [roll() * 0.6, roll() * 6, roll() * 0.6] });
  }
}
/** Cut points of stone that lean away from a middle. */
export function spikes(site: Site, layer: Layer, at: Spot, high: number, count: number, paint: Paint, seed: number, { lean = 0.35, wide = 0.2, sides = 5, away = [0, 0] as Flat } = {}): void {
  const roll = dice(seed);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * PI * 2 + roll(), k = i ? 0.45 + roll() * 0.4 : 1, r = i ? high * 0.17 * (0.7 + roll() * 0.6) : 0;
    site.add(layer, crystal(high * k, high * wide * (0.7 + k * 0.5), seed + i * 7, sides, 0.5), paint, { at: [at[0] + sin(a) * r, at[1], at[2] + cos(a) * r], to: [sin(a) * (i ? lean : 0.06) + away[0], 1, cos(a) * (i ? lean : 0.06) + away[1]] });
  }
}

// ---- Things people made ----

/** A sword far too large for anyone, point down. Its origin is where the blade meets the guard, so it reaches down from there. */
export function sword(site: Site, layer: Layer, long: number, put: { at: Spot; turn?: Spot }, colors: { iron: number; edge: number; hot: number; grip: number; metal: number }, { runes = null as RuneId[] | null, ember = 0.55, seed = 1 } = {}): void {
  const w = long * 0.085, t = long * 0.035;
  // Hot where it stands in the ground, and dark iron above.
  const steel = (side: number): Paint => (p, to) => { to.copy(hue(side)).lerp(hue(colors.iron), 0.35 + p.chance * 0.3).lerp(hue(colors.hot), ember * step(0.75, 0.05, p.t)).multiplyScalar(p.out.x > 0 ? 1.12 : 0.88); };
  site.group(put, () => {
    const half: [number, number][] = [[w * 0.86, 0], [w * 1.12, -long * 0.05], [w * 0.8, -long * 0.09], [w * 0.92, -long * 0.6], [w * 0.7, -long * 0.86], [0, -long]];
    // Two slanted halves with a flat groove between them, which is what makes it look like a blade.
    for (const s of [1, -1]) for (const f of [1, -1]) {
      const spots: number[] = [], ts: number[] = [], edge = half, groove = w * 0.3;
      for (let i = 1; i < edge.length; i++) {
        const [x0, y0] = edge[i - 1], [x1, y1] = edge[i], g0 = min(groove, x0), g1 = min(groove, x1), a: Spot = [s * x0, y0, 0], b: Spot = [s * x1, y1, 0], c: Spot = [s * g1, y1, f * t * (x1 ? 1 : 0)], d: Spot = [s * g0, y0, f * t];
        spots.push(...(s * f > 0 ? [...a, ...d, ...c, ...a, ...c, ...b] : [...a, ...c, ...d, ...a, ...b, ...c]));
        const [ta, tb] = [1 + y0 / long, 1 + y1 / long];
        ts.push(...(s * f > 0 ? [ta, ta, tb, ta, tb, tb] : [ta, tb, ta, ta, tb, tb]));
      }
      site.add(layer, shape(spots, ts), steel(colors.edge));
    }
    const flat = site.add(layer, cutout([[-w * 0.3, 0], [-w * 0.3, -long * 0.86], [0, -long * 0.97], [w * 0.3, -long * 0.86], [w * 0.3, 0]], t * 1.5), steel(colors.iron));
    runes?.forEach((id, i) => {
      for (const out of [[0, 0, 1], [0, 0, -1]] as Spot[]) site.carve('glow', { on: [flat], lines: [rune(id, w * 0.44)], width: long * 0.006, at: [0, -long * (0.17 + i * 0.11), 0], out, lift: long * 0.0015 }, plain(colors.hot, 0.1));
    });
    const metal = shaded(colors.iron, colors.metal, colors.metal, 0.2), roll = dice(seed);
    // The guard dips in the middle and turns up at its ends.
    for (const s of [1, -1]) site.add(layer, tube(curve([0, long * 0.012, 0], [s * w * 1.5, long * 0.004, 0], [s * w * 2.7, long * 0.03, 0], [s * w * 3.3, long * 0.075, 0]), { radius: k => t * (1.5 - k * 0.7), sides: 4, rings: 6, flat: 0.8 }), metal);
    site.add(layer, rock(w * 0.75, w * 0.6, t * 2.2, seed, 14, 3), metal, { at: [0, long * 0.012, 0] });
    site.add(layer, turned(Array.from({ length: 9 }, (_, i): [number, number] => [t * (i % 2 ? 0.85 : 1.05), long * (0.02 + i * 0.026)]), 6), plain(colors.grip, 0.3));
    site.add(layer, rock(w * 0.55, w * 0.55, w * 0.42, seed + 3 + Math.floor(roll() * 9), 14, 2.2), metal, { at: [0, long * 0.25, 0] });
    site.add('glow', rock(w * 0.2, w * 0.2, w * 0.46, 5, 10, 2), plain(colors.hot, 0.2), { at: [0, long * 0.25, 0] });
  });
}
/** A flat standing stone with a rune on the side that faces -z before it is turned. */
export function tablet(wide: number, high: number, thick: number, seed: number): THREE.BufferGeometry {
  const roll = dice(seed), j = () => (roll() - 0.5) * wide * 0.12, w = wide / 2;
  return cutout([[-w, 0], [-w + j() * 0.4, high * 0.45], [-w + j(), high * (0.8 + roll() * 0.08)], [-w * 0.55 + j(), high * (0.93 + roll() * 0.06)], [w * 0.3 + j(), high], [w + j() * 0.6, high * (0.78 + roll() * 0.12)], [w + j() * 0.3, high * 0.4], [w, 0]], thick, thick * 0.22);
}
/** An arch of cut stones between two pillars, across x and open towards z. Gives back how high it is. */
export function arch(site: Site, layer: Layer, { wide, high, thick, deep, stones = 9, courses = 4 }: { wide: number; high: number; thick: number; deep: number; stones?: number; courses?: number }, put: { at: Spot; turn?: Spot }, paint: Paint, { key = paint, broken = [] as number[], cap = true } = {}): number {
  const half = wide / 2;
  site.group(put, () => {
    for (const s of [-1, 1]) {
      for (let i = 0; i < courses; i++) site.add(layer, brick(thick * (i ? 1 : 1.2), high / courses - 0.03, deep * (i ? 1 : 1.15), thick * 0.08), paint, { at: [s * (half + thick / 2), (i * high) / courses, 0], turn: [0, ((i * 7 + (s > 0 ? 3 : 0)) % 5 - 2) * 0.012, 0] });
      if (cap) site.add(layer, brick(thick * 1.3, thick * 0.32, deep * 1.2), key, { at: [s * (half + thick / 2), high, 0] });
    }
    const base = high + (cap ? thick * 0.32 : 0);
    for (let i = 0; i < stones; i++) {
      if (broken.includes(i)) continue;
      const a = -PI / 2 + (i / stones) * PI, middle = i === (stones - 1) / 2;
      site.add(layer, wedge(half * (middle ? 0.95 : 1), half + thick * (middle ? 1.25 : 1), a, a + PI / stones, deep * (middle ? 1.18 : 1)), middle ? key : paint, { at: [0, base, 0] });
    }
  });
  return high + half + thick;
}
/** Steps that go up towards -z. */
export function stairs(site: Site, layer: Layer, { wide, steps, rise, run }: { wide: number; steps: number; rise: number; run: number }, put: { at: Spot; turn?: Spot }, paint: Paint): void {
  site.group(put, () => { for (let i = 0; i < steps; i++) site.add(layer, brick(wide - i * 0.02, rise * (i + 1), run + 0.04, 0.05), paint, { at: [0, 0, -run * (i + 0.5)] }); });
}
/** A bowl on a foot, for a fire. It is `high` to its rim. */
export function bowl(high: number, wide: number, sides = 8): THREE.BufferGeometry {
  return turned([[wide * 0.62, 0], [wide * 0.6, high * 0.1], [wide * 0.3, high * 0.2], [wide * 0.2, high * 0.45], [wide * 0.34, high * 0.62], [wide * 0.92, high * 0.86], [wide, high], [wide * 0.84, high], [wide * 0.7, high * 0.9], [0, high * 0.88]], sides);
}
/** Cloth that hangs from a bar along x and moves in the wind. */
export function cloth(site: Site, wide: number, long: number, put: { at: Spot; turn?: Spot }, paint: Paint, { tail = 0.2, swing = 0.16, rows = 6 } = {}): void {
  const spots: number[] = [], ts: number[] = [], cols = 3;
  const at = (r: number, c: number): Spot => { const u = c / cols - 0.5, t = r / rows; return [u * wide * (1 - 0.06 * sin(t * PI)), -long * t - (r === rows ? tail * long * (0.5 - abs(u)) * -1 : 0), 0.05 * wide * sin(t * 5 + u * 4)]; };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const [a, b, d, e] = [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)], [t0, t1] = [r / rows, (r + 1) / rows];
    spots.push(...a, ...d, ...e, ...a, ...e, ...b);
    ts.push(t0, t1, t1, t0, t1, t0);
  }
  site.group(put, () => site.add('leaf', shape(spots, ts), paint, {}, swing));
}

/** A small wooden house with a steep roof and light in its windows. Its door faces +z. */
export function cottage(site: Site, layer: Layer, { wide, deep, high, steep = 1.1 }: { wide: number; deep: number; high: number; steep?: number }, put: { at: Spot; turn?: Spot }, { wood, roof, light, foot }: { wood: Paint; roof: Paint; light: Paint; foot: Paint }, seed: number): void {
  const roll = dice(seed), half = wide / 2 + 0.35, rise = half * steep, slope = Math.atan2(rise, half), long = hypot(half, rise) + 0.2;
  site.group(put, () => {
    site.add(layer, brick(wide * 1.06, 1.4, deep * 1.06, 0.1), foot, { at: [0, -1, 0] });
    site.add(layer, brick(wide, high, deep, 0.05), wood);
    for (const s of [-1, 1]) {
      site.add(layer, cutout([[-wide / 2, 0], [0, (wide / 2) * steep], [wide / 2, 0]], 0.14), wood, { at: [0, high, s * (deep / 2 - 0.07)] });
      site.add(layer, brick(long, 0.2, deep + 0.9, 0.04), wood, { at: [(s * half) / 2, high + rise / 2 - 0.3, 0], turn: [0, 0, -s * slope] });
      site.add(layer, brick(long * 0.97, 0.34, deep + 0.7, 0.14), roof, { at: [(s * half) / 2 + s * sin(slope) * 0.2, high + rise / 2 - 0.3 + cos(slope) * 0.2, 0], turn: [0, 0, -s * slope] });
      for (const x of [-wide / 2, wide / 2]) site.add(layer, brick(0.2, high, 0.2, 0.03), wood, { at: [x, 0, (s * deep) / 2] });
      if (roll() < 0.8) site.add('glow', brick(0.62, 0.74, 0.08, 0.02), light, { at: [s * wide * 0.27, high * 0.42, deep / 2 + 0.02] });
      for (const z of [-deep * 0.24, deep * 0.24]) if (roll() < 0.75) site.add('glow', brick(0.08, 0.74, 0.62, 0.02), light, { at: [s * (wide / 2 + 0.02), high * 0.42, z] });
    }
    site.add(layer, brick(0.8, 1.5, 0.12, 0.03), foot, { at: [0, 0, deep / 2 + 0.02] });
    site.add('glow', brick(0.5, 0.5, 0.08, 0.02), light, { at: [0, high + rise * 0.24, deep / 2 + 0.02] });
    site.add(layer, brick(0.6, 1.6, 0.6, 0.06), foot, { at: [wide * 0.24, high + rise * 0.5, -deep * 0.2] });
  });
}

// ---- Things that grow ----

/** A clump of leaves: a cut shape with loose leaves round it, so that its edge isn't smooth. */
export function clump(site: Site, at: Spot, size: number, colors: [dark: number, middle: number, light: number], seed: number, { leaves = 14, flat = 0.75, layer = 'leaf' as Layer, corners = 16, leaf = 0, above = false } = {}): void {
  const roll = dice(seed), [dark, middle, light] = colors;
  // Leaves that are looked up at have the light behind them.
  const paint: Paint = (p, to) => { const k = clamp((above ? 0.42 - p.out.y * 0.16 : p.out.y * 0.45 + 0.45) + (p.chance - 0.5) * (above ? 0.9 : 0.5)); if (k < 0.5) to.copy(hue(dark)).lerp(hue(middle), k * 2); else to.copy(hue(middle)).lerp(hue(light), k * 2 - 1); };
  site.add(layer, rock(size, size * flat, size * 0.95, seed, corners, 2.2), paint, { at, turn: [0, roll() * 6, 0] }, 0.07 * size);
  if (!leaves) return;
  const middleOf = at[1];
  const spots: number[] = [], ts: number[] = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < leaves; i++) {
    const up = 1 - 1.6 * roll(), turn = roll() * PI * 2, r = Math.sqrt(1 - min(1, up * up)), long = (leaf || size * 0.36) * (0.72 + roll() * 0.56);
    v.set(cos(turn) * r * size, up * size * flat, sin(turn) * r * size).multiplyScalar(0.9 + roll() * 0.16);
    a.set(roll() - 0.5, roll() - 0.5, roll() - 0.5).normalize().multiplyScalar(long);
    b.set(roll() - 0.5, roll() - 0.5, roll() - 0.5).cross(a).normalize().multiplyScalar(long * 0.42);
    const p = v.toArray(), q: Spot = [v.x + a.x * 0.5 + b.x, v.y + a.y * 0.5 + b.y, v.z + a.z * 0.5 + b.z], s: Spot = [v.x + a.x * 0.5 - b.x, v.y + a.y * 0.5 - b.y, v.z + a.z * 0.5 - b.z], e: Spot = [v.x + a.x, v.y + a.y, v.z + a.z];
    spots.push(...p, ...q, ...e, ...p, ...e, ...s);
    ts.push(...Array(6).fill(1));
  }
  const loose = site.add(layer, shape(spots, ts), (p, to) => { const k = p.chance * 0.55 + (p.out.y * 0.5 + 0.5) * 0.1 + (p.at.y - middleOf) / (size * flat) * 0.28 + 0.18; if (k < 0.4) to.copy(hue(dark)).lerp(hue(middle), max(0, k) / 0.4); else to.copy(hue(middle)).lerp(hue(light), min(1, (k - 0.4) / 0.5)); }, { at }, -0.1 * size), { position, normal } = loose.attributes;
  const heart = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) heart.add(v.fromBufferAttribute(position, i));
  heart.divideScalar(position.count);
  for (let i = 0; i < position.count; i++) { v.fromBufferAttribute(position, i).sub(heart); v.y /= flat; v.normalize(); normal.setXYZ(i, v.x, v.y, v.z); }
}
/** Grass or reeds: thin blades that bend. */
export function tuft(site: Site, [x, y, z]: Spot, high: number, count: number, colors: number[], seed: number, layer: Layer = 'leaf', spread = 0.35): void {
  const roll = dice(seed), spots: number[] = [], ts: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = roll() * PI * 2, r = roll() * spread * high, h = high * (0.6 + roll() * 0.6), w = high * 0.06, lean = high * (0.12 + roll() * 0.3), bx = sin(a) * r, bz = cos(a) * r, sx = cos(a) * w, sz = -sin(a) * w, mx = bx + sin(a) * lean * 0.35, mz = bz + cos(a) * lean * 0.35;
    const L: Spot = [bx - sx, 0, bz - sz], R: Spot = [bx + sx, 0, bz + sz], ML: Spot = [mx - sx * 0.8, h * 0.6, mz - sz * 0.8], MR: Spot = [mx + sx * 0.8, h * 0.6, mz + sz * 0.8], T: Spot = [bx + sin(a) * lean, h, bz + cos(a) * lean];
    spots.push(...L, ...R, ...MR, ...L, ...MR, ...ML, ...ML, ...MR, ...T);
    ts.push(0, 0, 0.6, 0, 0.6, 0.6, 0.6, 0.6, 1);
  }
  site.add(layer, shape(spots, ts), (p, to) => { to.copy(hue(colors[min(colors.length - 1, Math.floor(p.chance * colors.length))])).multiplyScalar(0.6 + p.t * 0.55); }, { at: [x, y, z] }, 0.14 * high);
}
/** A floating piece of land far away, with something on it. */
export function isle(site: Site, at: Spot, size: number, top: Paint, under: Paint, seed: number, on?: () => void): void {
  site.group({ at }, () => {
    site.add('far', slab(inset(sector(0, size, 0, PI * 2, 9).slice(0, -2), 0), { top: 0, gap: 0, cut: size * 0.06, deep: size * 0.2 }), top);
    site.add('far', crag(size, size * 1.5, seed, { rows: 5, sides: 11, top: -size * 0.12 }), under);
    on?.();
  });
}
export { rising };
export type { Put };
/** Turns numbers for a place on the ground into ones that don't repeat, for paint that changes over a surface. */
export const mottle = (x: number, z: number, size = 1): number => clamp(0.5 + 0.5 * hills(x * 3.1 / size, z * 3.1 / size, 1.7) + 0.25 * sin(x * 2.3 / size + z * 3.7 / size));
/** Ground such as grass, sand or snow: two colours that flow into each other, and darker away from the middle. */
export const soil = (dark: number, light: number, { size = 1, dim = 16, steep = dark }: { size?: number; dim?: number; steep?: number } = {}): Paint => soft((p, to) => {
  to.copy(hue(dark)).lerp(hue(light), clamp(mottle(p.at.x, p.at.z, size) * 0.8 + p.t * 0.3 - 0.05)).lerp(hue(steep), step(0.92, 0.6, p.out.y));
  to.multiplyScalar(1 - 0.3 * step(dim, dim + 9, hypot(p.at.x, p.at.z)));
});
export interface Birch { high?: number; leaves: [number, number, number]; seed: number; lean?: Flat; layer?: Layer; rich?: number }
/** A birch: a pale trunk with dark marks, and leaves in clumps that start well above anyone's head. */
export function birch(site: Site, at: Spot, { high = 9, leaves, seed, lean = [0, 0], layer = 'tall', rich = 1 }: Birch): void {
  const roll = dice(seed), bark: Paint = (p, to) => { to.copy(hue(0x6f6a72)).lerp(hue(0xe9e2d6), step(0, 0.16, p.t)).multiplyScalar(0.82 + 0.2 * p.chance + (p.out.x + p.out.y) * 0.04); }, thick = high * 0.028 + 0.06;
  const mid: Spot = [lean[0] * 0.35 + (roll() - 0.5) * 0.5, high * 0.45, lean[1] * 0.35 + (roll() - 0.5) * 0.5], top: Spot = [lean[0], high * 0.86, lean[1]], way = curve([0, -0.3, 0], mid, top);
  const near = layer === 'tall', sway: Layer = near ? 'leaf' : layer;
  site.group({ at, turn: [0, 0, 0] }, () => {
    site.add(layer, tube(way, { radius: t => thick * (1 - t * 0.72) * (t < 0.06 ? 1.55 : 1), sides: near ? 7 : 5, rings: near ? 7 : 4 }), bark);
    if (near) for (let i = 0; i < 8; i++) { // the marks
      const t = 0.08 + i * 0.09 + roll() * 0.04, p = way.getPointAt(t), a = roll() * PI * 2, r = thick * (1 - t * 0.72) * 0.94;
      site.add(layer, rock(thick * (0.5 + roll() * 0.4), 0.035 + roll() * 0.05, 0.05, seed + i, 7, 2.4), plain(0x3b3640), { at: [p.x + sin(a) * r, p.y, p.z + cos(a) * r], turn: [0, a, 0] });
    }
    if (near) for (let i = 0; i < 4; i++) { const a = roll() * 6, r = thick * (3.4 + roll() * 3); site.add(layer, tube(curve([sin(a) * thick * 0.5, 0.35, cos(a) * thick * 0.5], [sin(a) * r * 0.5, 0.1, cos(a) * r * 0.5], [sin(a + 0.4) * r, -0.12, cos(a + 0.4) * r]), { radius: t => thick * 0.5 * (1 - t * 0.7), sides: 4, rings: 3 }), bark); } // roots
    const many = near ? 5 : 3;
    for (let i = 0; i < many; i++) {
      const t = 0.62 + (i / many) * 0.36, p = way.getPointAt(min(1, t)), a = i * 2.4 + roll(), r = high * (0.2 + roll() * 0.1) * (1.15 - t * 0.5), end: Spot = [p.x + sin(a) * r, p.y + high * (0.08 + roll() * 0.06), p.z + cos(a) * r];
      if (near) site.add(layer, tube(curve(p.toArray() as Spot, [p.x + sin(a) * r * 0.5, p.y + high * 0.03, p.z + cos(a) * r * 0.5], end), { radius: k => thick * 0.34 * (1 - k * 0.6), sides: 4, rings: 3 }), bark);
      clump(site, end, high * (0.13 + roll() * 0.05) * rich, leaves, seed + i * 3, { leaves: near ? 105 : 16, layer: sway, corners: near ? 18 : 12 });
    }
    clump(site, [top[0], high * 0.93, top[2]], high * 0.17 * rich, leaves, seed + 40, { leaves: near ? 125 : 20, layer: sway, corners: near ? 18 : 13 });
  });
}
/** A ring of carved stones that stands on its edge, partly in the ground. It faces along z. */
export function stoneRing(site: Site, layer: Layer, { far, thick, deep, stones, runes, glow, missing = [] }: { far: number; thick: number; deep: number; stones: number; runes: RuneId[]; glow: number; missing?: number[] }, put: { at: Spot; turn?: Spot }, paint: Paint): void {
  site.group(put, () => {
    for (let i = 0; i < stones; i++) {
      if (missing.includes(i)) continue;
      const a = (i / stones) * PI * 2, half = PI / stones, r = far - thick / 2, stone = site.add(layer, wedge(far - thick, far, a - half, a + half, deep, 0.05), paint);
      for (const s of [1, -1]) site.carve('glow', { on: [stone], lines: [rune(runes[i % runes.length], thick * 0.52)], width: thick * 0.065, at: [sin(a) * r, cos(a) * r, (s * deep) / 2], out: [0, 0, s], up: [sin(a), cos(a), 0], lift: 0.02 }, plain(glow, 0.15));
    }
  });
}
/** A lantern that hangs from a bent post. Its light is at (0.62, `high` - 0.75) from its foot. */
export function lampPost(site: Site, at: Spot, high: number, turn: number, wood: Paint): void {
  site.group({ at, turn: [0, turn, 0] }, () => {
    site.add('tall', tube(curve([0, -0.2, 0], [-0.08, high * 0.55, 0], [0.06, high * 0.93, 0], [0.38, high * 1.02, 0], [0.62, high * 0.9, 0]), { radius: t => 0.12 - t * 0.075, sides: 5, rings: 8 }), wood);
    site.add('tall', turned([[0.26, -0.12], [0.3, 0], [0.2, 0.16], [0.05, 0.26]], 6), wood, { at: [0.62, high * 0.9 - 0.32, 0] });
    site.add('tall', turned([[0.12, -0.08], [0.2, 0], [0.2, 0.05]], 6), wood, { at: [0.62, high * 0.9 - 0.92, 0] });
  });
}
/** A wall of large blocks along x, facing z. `courses` says how many are left standing at each place, from 0 to 1 along it. */
export function wall(site: Site, layer: Layer, { long, block, high, deep, courses, gap = () => false }: { long: number; block: number; high: number; deep: number; courses: (t: number) => number; gap?: (x: number, y: number) => boolean }, put: { at: Spot; turn?: Spot }, paint: Paint, seed: number): void {
  const roll = dice(seed), many = Math.round(long / block), wide = long / many;
  site.group(put, () => {
    for (let i = 0; i <= many; i++) for (let row = 0; ; row++) {
      const x = -long / 2 + (i + (row % 2) / 2) * wide;
      if (row >= courses(clamp(x / long + 0.5)) - (roll() < 0.3 ? 1 : 0)) break;
      if (x > long / 2 || gap(x, (row + 0.5) * high)) continue;
      site.add(layer, brick(wide - 0.05, high - 0.05, deep, 0), paint, { at: [x, row * high, (roll() - 0.5) * 0.16], turn: [0, (roll() - 0.5) * 0.012, 0] });
    }
  });
}
/** A clay jar. */
export const jar = (high: number, wide: number): THREE.BufferGeometry => turned([[wide * 0.4, 0], [wide * 0.86, high * 0.24], [wide, high * 0.5], [wide * 0.74, high * 0.76], [wide * 0.4, high * 0.86], [wide * 0.52, high], [wide * 0.36, high * 0.99], [0, high * 0.8]], 9);
/** A fir: rings of branches that get smaller, with snow on them or not. */
export function fir(site: Site, layer: Layer, at: Spot, high: number, colors: [dark: number, middle: number, light: number], seed: number, tiers = 5): void {
  // Dark at the edge of every ring of branches, and light, or white with snow, towards the trunk.
  const roll = dice(seed), needles: Paint = (p, to) => { if (p.out.y < 0) to.copy(hue(colors[0])); else to.copy(hue(colors[1])).lerp(hue(colors[2]), clamp(p.t * 1.5 - 0.28 + (p.chance - 0.5) * 0.5)).multiplyScalar(0.92 + p.out.x * 0.12); };
  site.group({ at, turn: [(roll() - 0.5) * 0.08, roll() * 6, (roll() - 0.5) * 0.08] }, () => {
    site.add(layer, turned([[high * 0.045, -0.3], [high * 0.03, high * 0.4]], 5), plain(0x3d3040, 0.2));
    for (let i = 0; i < tiers; i++) { const t = i / tiers, r = high * 0.27 * (1 - t * 0.82), y = high * (0.14 + t * 0.7), h = high * 0.3 * (1 - t * 0.35), n = 7; // a star, so that its edge is jagged
      const spots: number[] = [], ts: number[] = [];
      for (let s = 0; s < n * 2; s++) { const a = (s / (n * 2)) * PI * 2 + i, b = ((s + 1) / (n * 2)) * PI * 2 + i, p = s % 2 ? 0.66 : 1.06, q = s % 2 ? 1.06 : 0.66; spots.push(sin(a) * r * p, y - (p > 1 ? h * 0.14 : 0), cos(a) * r * p, sin(b) * r * q, y - (q > 1 ? h * 0.14 : 0), cos(b) * r * q, 0, y + h, 0, sin(b) * r * q, y - (q > 1 ? h * 0.14 : 0), cos(b) * r * q, sin(a) * r * p, y - (p > 1 ? h * 0.14 : 0), cos(a) * r * p, 0, y + h * 0.1, 0); ts.push(0, 0, 1, 0, 0, 0); }
      site.add(layer, shape(spots, ts), needles);
    }
  });
}
/** Fronds that fall outwards from a middle, for palms and ferns. */
export function fronds(site: Site, layer: Layer, at: Spot, long: number, count: number, paint: Paint, seed: number, { up = 0.5, droop = 0.9, wide = 0.16 } = {}): void {
  const roll = dice(seed), spots: number[] = [], ts: number[] = [], parts = 5;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * PI * 2 + roll() * 0.4, k = long * (0.8 + roll() * 0.4), rise = up * (0.7 + roll() * 0.6), row = (t: number) => { const r = k * t * (1 - 0.12 * t), y = k * (rise * t - droop * t * t), w = k * wide * sin(min(1, t * 1.15 + 0.12) * PI) * 0.9 + 0.01; return { l: [sin(a) * r - cos(a) * w, y - w * 0.5, cos(a) * r + sin(a) * w] as Spot, m: [sin(a) * r, y, cos(a) * r] as Spot, r: [sin(a) * r + cos(a) * w, y - w * 0.5, cos(a) * r - sin(a) * w] as Spot }; };
    for (let n = 0; n < parts; n++) { const p = row(n / parts), q = row((n + 1) / parts), t0 = n / parts, t1 = (n + 1) / parts; for (const [s, e] of [['l', 1], ['r', -1]] as const) { spots.push(...(e > 0 ? [...p[s], ...p.m, ...q.m, ...p[s], ...q.m, ...q[s]] : [...p.m, ...p[s], ...q.m, ...p[s], ...q[s], ...q.m])); ts.push(t0, t0, t1, t0, t1, t1); } }
  }
  site.add(layer, shape(spots, ts), paint, { at }, 0.09 * long);
}
