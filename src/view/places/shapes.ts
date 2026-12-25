import * as THREE from 'three';
import { dice, type Spot } from '../bosses/clay';

const { PI, sin, cos, max, min, hypot, sqrt } = Math;
export type Flat = [x: number, z: number];

/** A shape from triangles. `along` says how far along it each corner is, from 0 to 1, for colours that change on the way. */
export function shape(spots: number[], along?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  return along ? g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1)) : g;
}
const quad = (to: number[], a: Spot, b: Spot, c: Spot, d: Spot) => to.push(...a, ...b, ...c, ...a, ...c, ...d);

// ---- Floors. Every outline goes round the way that puts its top upwards: from +z towards +x. ----

/** Moves an outline inwards, with sharp corners. */
export function inset(line: Flat[], by: number): Flat[] {
  return line.map(([x, z], i) => {
    const [px, pz] = line[(i + line.length - 1) % line.length], [nx, nz] = line[(i + 1) % line.length];
    const a = hypot(x - px, z - pz) || 1, b = hypot(nx - x, nz - z) || 1, ax = (z - pz) / a, az = (px - x) / a, bx = (nz - z) / b, bz = (x - nx) / b; // both point inwards
    const mx = ax + bx, mz = az + bz, k = by / max(0.35, (mx * mx + mz * mz) / 2);
    return [x + mx * k, z + mz * k];
  });
}
/** One stone of a floor, with a cut edge. Between it and the next there is a gap to look down into. */
export function slab(line: Flat[], { top = 0, gap = 0.04, cut = 0.06, deep = 0.5, sink = 0 } = {}): THREE.BufferGeometry {
  const spots: number[] = [], outer = inset(line, gap), inner = inset(line, gap + cut), n = line.length;
  const cx = inner.reduce((s, p) => s + p[0], 0) / n, cz = inner.reduce((s, p) => s + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [a, b, c, d] = [inner[i], inner[j], outer[i], outer[j]], low = top - cut * 0.7;
    spots.push(cx, top - sink, cz, a[0], top, a[1], b[0], top, b[1]);
    quad(spots, [a[0], top, a[1]], [c[0], low, c[1]], [d[0], low, d[1]], [b[0], top, b[1]]);
    quad(spots, [c[0], low, c[1]], [c[0], top - deep, c[1]], [d[0], top - deep, d[1]], [d[0], low, d[1]]);
  }
  return shape(spots);
}
/** Part of a ring, from one angle to another. An angle of 0 is towards +z. */
export function sector(near: number, far: number, from: number, to: number, parts = max(1, Math.ceil(((to - from) * far) / 1.6))): Flat[] {
  const line: Flat[] = [];
  for (let i = 0; i <= parts; i++) { const a = from + ((to - from) * i) / parts; line.push([sin(a) * far, cos(a) * far]); }
  if (near <= 0) return [...line, [0, 0]];
  for (let i = parts; i >= 0; i--) { const a = from + ((to - from) * i) / parts; line.push([sin(a) * near, cos(a) * near]); }
  return line;
}
export const disc = (r: number, sides: number, turn = 0): Flat[] => Array.from({ length: sides }, (_, i) => { const a = turn + (i / sides) * PI * 2; return [sin(a) * r, cos(a) * r]; });
/** What is left of an outline on the near side of a line through `at` that looks along (nx, nz). */
export function trim(line: Flat[], [x, z]: Flat, nx: number, nz: number): Flat[] {
  const out: Flat[] = [], side = (p: Flat) => (p[0] - x) * nx + (p[1] - z) * nz;
  line.forEach((p, i) => {
    const q = line[(i + 1) % line.length], a = side(p), b = side(q);
    if (a <= 0) out.push(p);
    if (a * b < 0) { const k = a / (a - b); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  });
  return out;
}
/** Splits an outline into broken stones, one round each seed. */
export function cells(seeds: Flat[], line: Flat[]): Flat[][] {
  return seeds.map(s => seeds.reduce<Flat[]>((left, o) => {
    if (o === s || left.length < 3) return left;
    const dx = o[0] - s[0], dz = o[1] - s[1];
    return trim(left, [(s[0] + o[0]) / 2, (s[1] + o[1]) / 2], dx, dz);
  }, line)).filter(c => c.length > 2 && area(c) > 0.05).map(tidy);
}
const area = (line: Flat[]) => Math.abs(line.reduce((s, p, i) => { const q = line[(i + 1) % line.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
/** Without corners that lie on top of each other. */
const tidy = (line: Flat[]): Flat[] => line.filter((p, i) => { const q = line[(i + 1) % line.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 0.08; });
/** Seeds spread evenly but not in rows. */
export function scatter(count: number, far: number, seed: number, loose = 0.5, near = 0): Flat[] {
  const roll = dice(seed);
  return Array.from({ length: count }, (_, i) => {
    const r = sqrt(near * near + ((i + 0.5) / count) * (far * far - near * near)), a = i * 2.39996 + (roll() - 0.5) * loose * 2, k = r + (roll() - 0.5) * loose * 2;
    return [sin(a) * k, cos(a) * k];
  });
}

// ---- Buildings ----

/** A block with cut edges, standing on the origin. */
export function brick(wide: number, high: number, deep: number, cut = min(wide, high, deep) * 0.12): THREE.BufferGeometry {
  const spots: number[] = [], [x, y, z] = [wide / 2, high / 2, deep / 2], half = [x, y, z];
  // Each side is a flat smaller by the cut, and the cuts join them.
  const corner = (axis: number, s: number[]): Spot => s.map((v, i) => v * (i === axis ? half[i] : half[i] - cut)) as Spot;
  const face = (a: Spot, b: Spot, c: Spot, d: Spot) => {
    const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))), m = new THREE.Vector3(...a).add(new THREE.Vector3(...c));
    if (n.dot(m) > 0) quad(spots, a, b, c, d); else quad(spots, d, c, b, a);
  };
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3], at = (s: number, p: number, q: number) => { const k = [0, 0, 0]; k[axis] = s; k[u] = p; k[v] = q; return k; };
    for (const s of [-1, 1]) face(corner(axis, at(s, -1, -1)), corner(axis, at(s, 1, -1)), corner(axis, at(s, 1, 1)), corner(axis, at(s, -1, 1)));
    if (cut > 0) for (const p of [-1, 1]) for (const q of [-1, 1]) face(corner(u, at(-1, p, q)), corner(u, at(1, p, q)), corner(v, at(1, p, q)), corner(v, at(-1, p, q))); // the edges that run along this axis
  }
  if (cut > 0) for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    const k = [a, b, c], [p, q, r] = [corner(0, k), corner(1, k), corner(2, k)];
    spots.push(...(a * b * c > 0 ? [...p, ...q, ...r] : [...p, ...r, ...q]));
  }
  for (let i = 1; i < spots.length; i += 3) spots[i] += y;
  return shape(spots, spots.filter((_, i) => i % 3 === 1).map(v => v / high));
}
/** A round thing from its outline, as [how wide, how high] going up. `sides` can be few, for a cut look. With `sharp`, colours change at its rings and not in between. */
export function turned(line: [number, number][], sides = 10, turn = 0, sharp = false): THREE.BufferGeometry {
  const spots: number[] = [], ts: number[] = [], low = line[0][1], high = line[line.length - 1][1] - low || 1;
  const at = (r: number, y: number, s: number): Spot => { const a = turn + (s / sides) * PI * 2; return [sin(a) * r, y, cos(a) * r]; };
  for (let n = 1; n < line.length; n++) {
    const [r0, y0] = line[n - 1], [r1, y1] = line[n], half = (y0 + y1) / 2, t0 = ((sharp ? half : y0) - low) / high, t1 = ((sharp ? half : y1) - low) / high;
    for (let s = 0; s < sides; s++) {
      const [a, b, c, d] = [at(r0, y0, s), at(r0, y0, s + 1), at(r1, y1, s + 1), at(r1, y1, s)];
      if (r0 > 1e-4) { spots.push(...a, ...b, ...c); ts.push(t0, t0, t1); }
      if (r1 > 1e-4) { spots.push(...a, ...c, ...d); ts.push(t0, t1, t1); }
    }
  }
  return shape(spots, ts);
}
/** A flat outline pushed out to a thickness. It faces -z, and its outline is [to the side, up]. */
export function cutout(line: [number, number][], thick: number, cut = 0): THREE.BufferGeometry {
  const spots: number[] = [], n = line.length, turn = line.reduce((s, p, i) => { const q = line[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0, l = (turn ? line : [...line].reverse()) as Flat[], inner = inset([...l].reverse(), cut).reverse(), h = thick / 2;
  const cx = inner.reduce((s, p) => s + p[0], 0) / n, cy = inner.reduce((s, p) => s + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [a, b, c, d] = [inner[i], inner[j], l[i], l[j]];
    spots.push(cx, cy, h, a[0], a[1], h, b[0], b[1], h, cx, cy, -h, b[0], b[1], -h, a[0], a[1], -h);
    quad(spots, [a[0], a[1], h], [c[0], c[1], h - cut], [d[0], d[1], h - cut], [b[0], b[1], h]);
    quad(spots, [b[0], b[1], -h], [d[0], d[1], cut - h], [c[0], c[1], cut - h], [a[0], a[1], -h]);
    quad(spots, [c[0], c[1], h - cut], [c[0], c[1], cut - h], [d[0], d[1], cut - h], [d[0], d[1], h - cut]);
  }
  const ys = l.map(p => p[1]), low = min(...ys), high = max(...ys) - low || 1;
  return shape(spots, spots.filter((_, i) => i % 3 === 1).map(y => (y - low) / high));
}
/** One stone of an arch, in the plane that faces -z: a part of a ring that is `deep` thick. An angle of 0 is straight up. */
export function wedge(near: number, far: number, from: number, to: number, deep: number, gap = 0.03): THREE.BufferGeometry {
  const g = gap / far;
  return cutout([[sin(from + g) * near, cos(from + g) * near], [sin(from + g) * far, cos(from + g) * far], [sin(to - g) * far, cos(to - g) * far], [sin(to - g) * near, cos(to - g) * near]], deep, min(0.12, (far - near) * 0.12));
}
/** A ground of bumps, from its height at each place. How far `along` a face is says how light it is, by chance. */
export function ground(near: number, far: number, high: (x: number, z: number) => number, rings = 6, sides = 48): THREE.BufferGeometry {
  const spots: number[] = [], luck: number[] = [], roll = dice(rings * sides), at = (n: number, s: number): Spot => { const r = near + (far - near) * (n / rings) ** 1.4, a = ((s + (n % 2) / 2) / sides) * PI * 2, x = sin(a) * r, z = cos(a) * r; return [x, high(x, z), z]; };
  for (let n = 0; n < rings; n++) for (let s = 0; s < sides; s++) {
    const [a, b, c, d] = [at(n, s), at(n, s + 1), at(n + 1, s + 1), at(n + 1, s)];
    spots.push(...a, ...d, ...b, ...b, ...d, ...c);
    for (const v of [roll(), roll()]) luck.push(v, v, v);
  }
  return shape(spots, luck);
}
/** Rolling numbers from -1 to 1 for hills and dunes. */
export const hills = (x: number, z: number, seed = 0): number => (sin(x * 0.21 + seed) * cos(z * 0.17 - seed * 1.7) + sin(x * 0.09 - z * 0.13 + seed * 2.3) + sin(x * 0.43 + z * 0.37 + seed) * 0.4) / 2.4;
/** A skin over a row of outlines with as many corners each, such as the hull of a ship. */
export function loft(rows: Spot[][], closed = false): THREE.BufferGeometry {
  const spots: number[] = [], ts: number[] = [];
  for (let n = 1; n < rows.length; n++) for (let i = 0; i < rows[n].length - (closed ? 0 : 1); i++) {
    const j = (i + 1) % rows[n].length, [a, b, c, d] = [rows[n - 1][i], rows[n - 1][j], rows[n][j], rows[n][i]], [t0, t1] = [(n - 1) / (rows.length - 1), n / (rows.length - 1)];
    spots.push(...a, ...b, ...c, ...a, ...c, ...d);
    ts.push(t0, t0, t1, t0, t1, t1);
  }
  return shape(spots, ts);
}
