import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

export type Spot = [number, number, number];
const { PI, sin, cos, max, min, abs, hypot, round } = Math;
export const vec = (s: Spot) => new THREE.Vector3(...s);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Numbers from 0 to 1 that are the same every time for the same seed, so a boss always looks the same. */
export function dice(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---- Shapes. Each is made round its own origin and grows along +y where it has a direction. ----

const ALONG = 'along';
/** How far along its length each corner of a shape is, from 0 to 1, for colours that change on the way. */
function along(g: THREE.BufferGeometry, how: (x: number, y: number, z: number, i: number) => number): THREE.BufferGeometry {
  const at = g.attributes.position, t = new Float32Array(at.count);
  for (let i = 0; i < at.count; i++) t[i] = how(at.getX(i), at.getY(i), at.getZ(i), i);
  return g.setAttribute(ALONG, new THREE.BufferAttribute(t, 1));
}
const hull = (points: THREE.Vector3[]): THREE.BufferGeometry => {
  const g = new ConvexGeometry(points);
  g.computeBoundingBox();
  const { min: low, max: high } = g.boundingBox!;
  return along(g, (_, y) => (y - low.y) / (high.y - low.y || 1));
};

/** A cut stone with large flat faces. `corners` is how many it is cut to, and `box` how square it is: 2 is round and 8 nearly a block. */
export function rock(x: number, y: number, z: number, seed = 1, corners = 22, box = 2.6): THREE.BufferGeometry {
  const roll = dice(seed), points: THREE.Vector3[] = [];
  for (let i = 0; i < corners; i++) {
    const up = 1 - (2 * (i + 0.5)) / corners, flat = Math.sqrt(1 - up * up), a = i * 2.39996 + seed + roll() * 0.7;
    const [px, py, pz] = [cos(a) * flat, up, sin(a) * flat], size = (abs(px) ** box + abs(py) ** box + abs(pz) ** box) ** (-1 / box) * (0.9 + roll() * 0.16);
    points.push(new THREE.Vector3(px * size * x, py * size * y, pz * size * z));
  }
  return hull(points);
}
/** A crystal that stands on the origin, with a cut point that leans a little. */
export function crystal(long: number, wide: number, seed = 1, sides = 6, shoulder = 0.62): THREE.BufferGeometry {
  const roll = dice(seed + 77), points: THREE.Vector3[] = [new THREE.Vector3((roll() - 0.5) * wide * 0.7, long, (roll() - 0.5) * wide * 0.7)];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * PI * 2 + roll() * 0.35, r = wide * (0.85 + roll() * 0.25), y = long * (shoulder + (roll() - 0.5) * 0.24);
    points.push(new THREE.Vector3(cos(a) * r, y, sin(a) * r), new THREE.Vector3(cos(a) * r * 0.72, 0, sin(a) * r * 0.72));
  }
  return hull(points);
}
/** A smooth line through a few places. */
export const curve = (...spots: Spot[]) => new THREE.CatmullRomCurve3(spots.map(vec), false, 'catmullrom', 0.5);

export interface TubeShape {
  /** Its radius at a place along it. `round` is the angle round it: 0 faces `up` and grows to the side. */
  radius: (t: number, round: number) => number;
  rings?: number; sides?: number;
  /** How flat it is across `up`, as a share. */
  flat?: number;
  /** Which way the first ring's zero angle faces. */
  up?: Spot;
}
/** A shape along a line, such as a horn, a branch, a limb or a neck. Its ends are closed. */
export function tube(line: THREE.Curve<THREE.Vector3>, { radius, rings = 10, sides = 6, flat = 1, up = [0, 0, 1] }: TubeShape): THREE.BufferGeometry {
  const spots: number[] = [], ts: number[] = [], faces: number[] = [], face = vec(up), way = new THREE.Vector3(), side = new THREE.Vector3(), at = new THREE.Vector3();
  for (let n = 0; n <= rings; n++) {
    const t = n / rings;
    line.getPointAt(t, at);
    line.getTangentAt(t, way);
    face.addScaledVector(way, -face.dot(way)).normalize();
    side.crossVectors(way, face);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * PI * 2, r = radius(t, a), u = cos(a) * r * flat, v = sin(a) * r;
      spots.push(at.x + face.x * u + side.x * v, at.y + face.y * u + side.y * v, at.z + face.z * u + side.z * v);
      ts.push(t);
      if (n === rings) continue;
      const a0 = n * sides + s, b0 = n * sides + ((s + 1) % sides);
      faces.push(a0, b0, a0 + sides, b0, b0 + sides, a0 + sides);
    }
  }
  for (const [ring, t] of [[0, 0], [rings, 1]]) {
    line.getPointAt(t, at);
    spots.push(at.x, at.y, at.z);
    ts.push(t);
    const middle = ts.length - 1;
    for (let s = 0; s < sides; s++) { const a = ring * sides + s, b = ring * sides + ((s + 1) % sides); faces.push(...(ring ? [a, b, middle] : [b, a, middle])); }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(faces);
  g.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  g.setAttribute(ALONG, new THREE.Float32BufferAttribute(ts, 1));
  return g;
}
/** A horn or a claw along a line: thick at the start, with a point at the end. `ridges` are rings round it. */
export const horn = (line: THREE.Curve<THREE.Vector3>, thick: number, { ridges = 0, rings = 12, sides = 6, flat = 1, blunt = 1 } = {}) =>
  tube(line, { rings, sides, flat, radius: t => thick * (1 - t) ** (0.75 * blunt) * (1 + (ridges ? 0.13 * sin(t * ridges * PI * 2) : 0)) + 0.004 });

const twoSided = (spots: number[], ts: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry(), all = [...spots], t = [...ts];
  for (let i = 0; i < spots.length; i += 9) all.push(...spots.slice(i, i + 3), ...spots.slice(i + 6, i + 9), ...spots.slice(i + 3, i + 6));
  for (let i = 0; i < ts.length; i += 3) t.push(ts[i], ts[i + 2], ts[i + 1]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
  g.setAttribute(ALONG, new THREE.Float32BufferAttribute(t, 1));
  return g;
};
/** A feather, a leaf or a blade of hair: flat, with a ridge down its middle, growing along +y and facing -z. `bend` curls its end forwards. */
export function blade(long: number, wide: number, { bend = 0, parts = 3, widest = 0.4, ridge = 0.18, sweep = 0 } = {}): THREE.BufferGeometry {
  const spots: number[] = [], ts: number[] = [];
  const row = (n: number) => {
    const t = n / parts, w = t <= 0 ? wide * 0.22 : t >= 1 ? 0 : wide * (t < widest ? 0.45 + 0.55 * (t / widest) : 1 - ((t - widest) / (1 - widest)) ** 1.6), z = -bend * t * t, x = sweep * t * t;
    return { t, left: [x - w / 2, long * t, z], right: [x + w / 2, long * t, z], mid: [x, long * t, z - w * ridge] };
  };
  for (let n = 0; n < parts; n++) {
    const a = row(n), b = row(n + 1);
    for (const [e, side] of [['left', 1], ['right', -1]] as const) {
      const quad = [a[e], a.mid, b.mid, a[e], b.mid, b[e]], t = [a.t, a.t, b.t, a.t, b.t, b.t], order = side > 0 ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
      for (const i of order) { spots.push(...quad[i]); ts.push(t[i]); }
    }
  }
  return twoSided(spots, ts);
}
/** A plate of armour: an outline whose middle is raised towards -z. */
export function plate(outline: [number, number][], rise: number, thick = 0.08): THREE.BufferGeometry {
  const n = outline.length, cx = outline.reduce((s, p) => s + p[0], 0) / n, cy = outline.reduce((s, p) => s + p[1], 0) / n, low = min(...outline.map(p => p[1])), high = max(...outline.map(p => p[1]));
  const spots: number[] = [], turn = outline.reduce((s, p, i) => { const q = outline[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % n], [a, b] = turn > 0 ? [q, p] : [p, q];
    spots.push(a[0], a[1], 0, b[0], b[1], 0, cx, cy, -rise); // the front
    spots.push(b[0], b[1], 0, a[0], a[1], 0, a[0], a[1], thick, b[0], b[1], 0, a[0], a[1], thick, b[0], b[1], thick); // the edge
    spots.push(b[0], b[1], thick, a[0], a[1], thick, cx, cy, thick);
  });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  return along(g, (_, y) => (y - low) / (high - low || 1));
}
/** A fin: skin stretched between spines that start at the origin. Each spine is its angle from +y and its length. */
export function fin(spines: [number, number][], { sag = 0.72, thick = 0.02, curl = 0 } = {}): THREE.BufferGeometry {
  const spots: number[] = [], ts: number[] = [], tip = (a: number, r: number): Spot => [sin(a) * r, cos(a) * r, -curl * r * r];
  spines.slice(1).forEach(([a1, r1], i) => {
    const [a0, r0] = spines[i], middle = tip((a0 + a1) / 2, ((r0 + r1) / 2) * sag), inner = tip((a0 + a1) / 2, ((r0 + r1) / 2) * sag * 0.5);
    inner[2] -= thick + 0.05 * (r0 + r1);
    for (const [p, q, tp, tq] of [[tip(a0, r0), middle, 1, sag], [middle, tip(a1, r1), sag, 1]] as const) {
      spots.push(0, 0, 0, ...inner, ...p, ...inner, ...q, ...p, 0, 0, 0, ...q, ...inner);
      ts.push(0, sag / 2, tp, sag / 2, tq, tp, 0, tq, sag / 2);
    }
  });
  return twoSided(spots, ts);
}

// ---- Colours ----

export interface Place { /** Where it is on the shape itself. */ local: THREE.Vector3; /** Where it is on the boss. */ at: THREE.Vector3; /** The way the face looks. */ out: THREE.Vector3; /** From 0 to 1, the same for the whole face. */ chance: number; /** How far along the shape. */ t: number }
export type Paint = (p: Place, to: THREE.Color) => void;
const hexes = new Map<number, THREE.Color>();
export const hue = (hex: number) => { let c = hexes.get(hex); if (!c) hexes.set(hex, (c = new THREE.Color(hex))); return c; };
export const clamp = (v: number) => min(1, max(0, v));
export const step = (from: number, to: number, v: number) => { const k = clamp((v - from) / (to - from)); return k * k * (3 - 2 * k); };

/** One colour, a little different on each face. */
export const plain = (color: number, vary = 0.14): Paint => (p, to) => { to.copy(hue(color)).multiplyScalar(1 - vary / 2 + p.chance * vary); };
/** Stone, bark or hide: dark underneath and light on top. */
export const shaded = (dark: number, middle: number, light: number, vary = 0.2): Paint => (p, to) => {
  const k = p.out.y * 0.5 + 0.5 + (p.chance - 0.5) * vary;
  if (k < 0.5) to.copy(hue(dark)).lerp(hue(middle), clamp(k * 2));
  else to.copy(hue(middle)).lerp(hue(light), clamp(k * 2 - 1));
  to.multiplyScalar(1 - vary / 2 + p.chance * vary);
};
/** Colours that follow each other along a shape, each with the place where it is purest. */
export const blend = (stops: [number, number][], vary = 0.16): Paint => (p, to) => {
  let i = 0;
  while (i < stops.length - 2 && p.t > stops[i + 1][0]) i++;
  const [a, b] = [stops[i], stops[i + 1]];
  to.copy(hue(a[1])).lerp(hue(b[1]), clamp((p.t - a[0]) / (b[0] - a[0]))).multiplyScalar(1 - vary / 2 + p.chance * vary);
};
/** Ice that seems lit from within: the faces that look up are palest, and it is deepest where it grows. */
export const icy = (deep: number, middle: number, pale: number): Paint => (p, to) => {
  const k = clamp(p.t * 0.75 + p.out.y * 0.22 + (p.chance - 0.5) * 0.5 + 0.05);
  if (k < 0.5) to.copy(hue(deep)).lerp(hue(middle), k * 2);
  else to.copy(hue(middle)).lerp(hue(pale), k * 2 - 1);
};
/** Another colour on some of the faces that look up, such as moss or snow. */
export const topped = (under: Paint, color: number, light: number, from = 0.55, often = 0.6): Paint => (p, to) => {
  if (p.out.y > from && p.chance < often) to.copy(hue(color)).lerp(hue(light), clamp((p.out.y - from) / (1 - from)) * 0.8 + p.chance * 0.3);
  else under(p, to);
};

// ---- Lines drawn on a surface ----

export type Line = [number, number][];
/** A spiral, as it is carved in stone. */
export const swirl = (x: number, y: number, r: number, turns = 1.6, start = 0, way = 1): Line =>
  Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = start + way * t * turns * PI * 2; return [x + cos(a) * r * (1 - t * 0.86), y + sin(a) * r * (1 - t * 0.86)]; });
/** A square spiral. */
export const maze = (x: number, y: number, r: number, turns = 2.5, spin = 0): Line => {
  const line: Line = [], corners = round(turns * 4);
  for (let i = 0; i <= corners; i++) { const a = (i / 4) * PI * 2 + PI / 4, k = r * Math.SQRT2 * (1 - i / (corners + 2)), u = cos(a) * k, v = sin(a) * k; line.push([x + u * cos(spin) - v * sin(spin), y + u * sin(spin) + v * cos(spin)]); }
  return line;
};
export const loop = (x: number, y: number, r: number, corners = 24, spin = 0, wide = 1): Line => Array.from({ length: corners + 1 }, (_, i) => { const a = (i / corners) * PI * 2 + spin; return [x + sin(a) * r * wide, y + cos(a) * r]; });
/** A jagged crack, with side cracks. */
export function crack(x: number, y: number, way: number, long: number, seed: number, forks = 2): Line[] {
  const roll = dice(seed + 5), main: Line = [[x, y]], all: Line[] = [main], steps = 5;
  for (let i = 0; i < steps; i++) {
    const a = way + (roll() - 0.5) * 1.5, [px, py] = main[i];
    main.push([px + cos(a) * (long / steps), py + sin(a) * (long / steps)]);
    if (forks && i && i % 2 === 0) all.push(...crack(...main[i], way + (roll() < 0.5 ? -1 : 1) * (0.7 + roll() * 0.5), long * 0.45, seed * 3 + i, 0));
  }
  return all;
}

export interface Drawing {
  /** The shapes to draw on, where they are on the boss. */
  on: THREE.BufferGeometry[]; lines: Line[]; width: number;
  /** The middle of the drawing, and the way the surface looks there. */
  at: Spot; out: Spot;
  /** Which way is up in the drawing. */
  up?: Spot; lift?: number; size?: number;
}
const triangle = new THREE.Triangle(), ray = new THREE.Ray(), hitSpot = new THREE.Vector3(), side = new THREE.Vector3();
/** Lays lines on a surface, like carving, inlay or cracks. They follow every facet. */
export function engrave({ on, lines, width, at, out, up = [0, 1, 0], lift = 0.012, size = 1 }: Drawing): THREE.BufferGeometry {
  const o = vec(out).normalize(), right = vec(up).cross(o).normalize(), high = o.clone().cross(right), base = vec(at), reach = max(...lines.flat().map(([x, y]) => hypot(x, y))) * size, flats: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3 }[] = [];
  for (const g of on) {
    const s = g.attributes.position;
    for (let i = 0; i < s.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(s, i + k)), n = triangle.set(a, b, c).getNormal(new THREE.Vector3());
      if (n.dot(o) < 0.02) continue;
      const us = [a, b, c].map(v => side.copy(v).sub(base).dot(right)), vs = [a, b, c].map(v => side.copy(v).sub(base).dot(high));
      if (max(...us) > -reach && min(...us) < reach && max(...vs) > -reach && min(...vs) < reach) flats.push({ a, b, c, n }); // the rest can't be under the lines
    }
  }
  const touch = (x: number, y: number) => {
    ray.origin.copy(base).addScaledVector(right, x * size).addScaledVector(high, y * size).addScaledVector(o, 6);
    ray.direction.copy(o).negate();
    let best: { at: THREE.Vector3; n: THREE.Vector3 } | null = null, far = Infinity;
    for (const f of flats) if (ray.intersectTriangle(f.a, f.b, f.c, true, hitSpot)) { const d = hitSpot.distanceToSquared(ray.origin); if (d < far) { far = d; best = { at: hitSpot.clone(), n: f.n }; } }
    return best;
  };
  const spots: number[] = [], ts: number[] = [];
  for (const line of lines) {
    const walk: { at: THREE.Vector3; n: THREE.Vector3 }[][] = [[]];
    line.forEach(([x, y], i) => {
      const [nx, ny] = line[i + 1] ?? [x, y], parts = max(1, Math.ceil((hypot(nx - x, ny - y) * size) / 0.07));
      for (let k = 0; k < (i === line.length - 1 ? 1 : parts); k++) {
        const hit = touch(lerp(x, nx, k / parts), lerp(y, ny, k / parts)), run = walk[walk.length - 1], last = run[run.length - 1];
        if (!hit || (last && last.at.distanceTo(hit.at) > 0.32)) { if (run.length) walk.push([]); if (!hit) continue; }
        walk[walk.length - 1].push(hit);
      }
    });
    for (const run of walk) {
      const edge = run.map((p, i) => {
        const way = (run[i + 1] ?? p).at.clone().sub((run[i - 1] ?? p).at), side = way.cross(p.n).normalize().multiplyScalar((width / 2) * (i === 0 || i === run.length - 1 ? 0.35 : 1)), base = p.at.clone().addScaledVector(p.n, lift);
        return [base.clone().add(side), base.sub(side)];
      });
      for (let i = 1; i < edge.length; i++) {
        const [[a, b], [c, d]] = [edge[i - 1], edge[i]], t = i / edge.length;
        for (const s of [a, c, b, b, c, d]) { spots.push(s.x, s.y, s.z); ts.push(t); }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  g.setAttribute(ALONG, new THREE.Float32BufferAttribute(ts, 1));
  return g;
}

// ---- Putting a boss together ----

export interface Put { at?: Spot; turn?: Spot; /** Points the shape's +y this way, before `turn`. */ to?: Spot; size?: number | Spot }
/** Which joint a corner follows: one, or two that share it. */
export type Follow = string | ((at: THREE.Vector3) => [string, string, number]);
/** `skin` takes the colour of what hits the boss, `trim` stays as it is, `glow` shines by itself, and `leaf` turns with the seasons. */
export type Layer = 'skin' | 'trim' | 'glow' | 'leaf';
const LAYERS: Layer[] = ['skin', 'trim', 'glow', 'leaf'];
export interface Body { root: THREE.Group; bone: Record<string, THREE.Bone>; skin: THREE.MeshLambertMaterial; trim: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial; leaf: THREE.MeshLambertMaterial; meshes: THREE.SkinnedMesh[]; triangles: number }

export const lit = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const shining = () => new THREE.MeshBasicMaterial({ vertexColors: true });

/** Collects the pieces of a boss, each on a joint, and joins them into one body that takes only a few draws. */
export class Clay {
  private readonly pieces: { layer: Layer; g: THREE.BufferGeometry; color: Float32Array; follow: Follow }[] = [];

  /** `joints` are where each one is while the boss is being made, and which one it hangs on. */
  constructor(private readonly joints: Record<string, { at: Spot; on?: string }>) {}

  /** Adds a piece and gives back its shape where it stands, to draw on. */
  add(follow: Follow, shape: THREE.BufferGeometry, paint: Paint, { at = [0, 0, 0], turn = [0, 0, 0], to, size = 1 }: Put = {}, layer: Layer = 'skin'): THREE.BufferGeometry {
    const local = shape.index ? shape.toNonIndexed() : shape, spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn));
    if (to) spin.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec(to).normalize()));
    const scale = typeof size === 'number' ? new THREE.Vector3(size, size, size) : vec(size), flip = scale.x * scale.y * scale.z < 0;
    const matrix = new THREE.Matrix4().compose(vec(at), spin, scale), from = local.attributes.position, long = local.attributes[ALONG], n = from.count;
    const spots = new Float32Array(n * 3), normals = new Float32Array(n * 3), colors = new Float32Array(n * 3);
    const p: Place = { local: new THREE.Vector3(), at: new THREE.Vector3(), out: new THREE.Vector3(), chance: 0, t: 0 }, c = new THREE.Color(), { out } = p;
    // This runs for every corner of a whole place, so it works on the plain lists of numbers.
    const src = from.array, ts = long?.array, m = matrix.elements, own = from.getX(0) * 11, [ax, ay] = at, q = new Float64Array(9);
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) {
        const j = (i + (flip && k ? 3 - k : k)) * 3, o = k * 3, x = src[j], y = src[j + 1], z = src[j + 2];
        q[o] = m[0] * x + m[4] * y + m[8] * z + m[12];
        q[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        q[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      const ux = q[6] - q[3], uy = q[7] - q[4], uz = q[8] - q[5], vx = q[0] - q[3], vy = q[1] - q[4], vz = q[2] - q[5];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, length2 = nx * nx + ny * ny + nz * nz, unit = length2 > 0 ? 1 / Math.sqrt(length2) : 0;
      const outX = unit && nx * unit, outY = unit && ny * unit, outZ = unit && nz * unit, seed = sin(round(outX * 9) * 12.9 + round(outY * 9) * 78.2 + round(outZ * 9) * 37.7 + own + ax * 3 + ay * 7) * 43758.5;
      p.chance = seed - Math.floor(seed);
      for (let k = 0; k < 3; k++) {
        const j = i + (flip && k ? 3 - k : k), o = (i + k) * 3;
        p.local.set(src[j * 3], src[j * 3 + 1], src[j * 3 + 2]);
        p.at.set(q[k * 3], q[k * 3 + 1], q[k * 3 + 2]);
        out.set(outX, outY, outZ);
        p.t = ts ? ts[j] : 0;
        paint(p, c);
        spots[o] = q[k * 3]; spots[o + 1] = q[k * 3 + 1]; spots[o + 2] = q[k * 3 + 2];
        normals[o] = out.x; normals[o + 1] = out.y; normals[o + 2] = out.z;
        colors[o] = c.r; colors[o + 1] = c.g; colors[o + 2] = c.b;
      }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3)).setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    this.pieces.push({ layer, g, color: colors, follow });
    return g;
  }

  /** Draws lines on pieces that were added before. */
  draw(follow: Follow, drawing: Drawing, paint: Paint, layer: Layer = 'skin'): void {
    this.add(follow, engrave(drawing), paint, {}, layer);
  }

  /** The pieces of one layer joined into one painted shape, as they stand. */
  cast(layer: Layer = 'skin'): THREE.BufferGeometry {
    const mine = this.pieces.filter(p => p.layer === layer), count = mine.reduce((s, p) => s + p.g.attributes.position.count, 0), spots = new Float32Array(count * 3), normals = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    let at = 0;
    for (const { g, color } of mine) {
      spots.set(g.attributes.position.array, at);
      normals.set(g.attributes.normal.array, at);
      colors.set(color, at);
      at += color.length;
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3)).setAttribute('normal', new THREE.BufferAttribute(normals, 3)).setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  build(): Body {
    const names = Object.keys(this.joints), number = new Map(names.map((n, i) => [n, i])), bones = names.map(() => new THREE.Bone()), root = new THREE.Group(), bone: Body['bone'] = {};
    names.forEach((name, i) => {
      const { at, on } = this.joints[name], from = on ? this.joints[on].at : [0, 0, 0];
      bones[i].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      (on ? bones[number.get(on)!] : root).add(bones[i]);
      bone[name] = bones[i];
    });
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones), materials = { skin: lit(), trim: lit(), glow: shining(), leaf: lit() }, meshes: THREE.SkinnedMesh[] = [];
    let triangles = 0;
    for (const layer of LAYERS) {
      const mine = this.pieces.filter(p => p.layer === layer);
      if (!mine.length) continue;
      const g = this.cast(layer), count = g.attributes.position.count, who = new Uint8Array(count * 4), share = new Float32Array(count * 4), v = new THREE.Vector3();
      let at = 0;
      for (const { g: { attributes: { position } }, follow } of mine) for (let i = 0; i < position.count; i++, at++) {
        const [a, b, k] = typeof follow === 'string' ? [follow, follow, 0] : follow(v.fromBufferAttribute(position, i));
        who[at * 4] = number.get(a)!;
        who[at * 4 + 1] = number.get(b)!;
        share[at * 4] = 1 - k;
        share[at * 4 + 1] = k;
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(who, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(share, 4));
      const mesh = new THREE.SkinnedMesh(g, materials[layer]);
      mesh.castShadow = layer !== 'glow';
      mesh.frustumCulled = false; // its joints move it far from where it was made
      mesh.bind(skeleton, new THREE.Matrix4());
      root.add(mesh);
      meshes.push(mesh);
      triangles += count / 3;
    }
    return { root, bone, ...materials, meshes, triangles };
  }
}

/** Follows a row of joints: every corner is shared by the two joints it lies between. `where` gives its place in the row, in joints. */
export const between = (names: string[], where: (at: THREE.Vector3) => number): Follow => at => {
  const w = min(names.length - 1, max(0, where(at))), i = min(names.length - 2, Math.floor(w)), k = w - i;
  return [names[i], names[i + 1], k * k * (3 - 2 * k)];
};

// ---- Things that bend: arms of a kraken, plumes, ribbons ----

/** Soft shapes that are laid along a line anew for each frame. All of them together take one draw. */
export class Strands {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly spots: THREE.BufferAttribute;
  private readonly line: THREE.Vector3[];
  private readonly way = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly round: [number, number][];

  constructor(count: number, private readonly rings: number, private readonly sides: number, material: THREE.Material, paint: (strand: number, t: number, round: number, to: THREE.Color) => void) {
    const row = sides + 1 /* the last corner lies on the first, so a pattern closes round it */, n = count * rings * row, colors = new Float32Array(n * 3), uv = new Float32Array(n * 2), faces: number[] = [], c = new THREE.Color();
    for (let i = 0; i < count; i++) for (let r = 0; r < rings; r++) for (let s = 0; s < row; s++) {
      const at = (i * rings + r) * row + s;
      paint(i, r / (rings - 1), s / sides, c);
      c.toArray(colors, at * 3);
      uv.set([s / sides, r / (rings - 1)], at * 2);
      if (r < rings - 1 && s < sides) faces.push(at, at + 1, at + row, at + 1, at + row + 1, at + row);
    }
    const g = new THREE.BufferGeometry();
    this.spots = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    g.setIndex(faces);
    g.setAttribute('position', this.spots);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.577), 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.line = Array.from({ length: rings }, () => new THREE.Vector3());
    this.round = Array.from({ length: row }, (_, s) => { const a = (s / sides) * PI * 2; return [cos(a), sin(a)]; });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** Lays one strand. `place` puts each point of its line, `size` gives half its width and half its thickness, and `up` is the way its flat side looks at the start. */
  lay(strand: number, place: (t: number, to: THREE.Vector3, n: number) => void, size: (t: number) => [wide: number, thick: number], up: THREE.Vector3): void {
    const { rings, sides, line, way, face, side, round } = this, out = this.spots.array as Float32Array;
    for (let r = 0; r < rings; r++) place(r / (rings - 1), line[r], r);
    face.copy(up);
    for (let r = 0; r < rings; r++) {
      way.copy(line[min(rings - 1, r + 1)]).sub(line[max(0, r - 1)]).normalize();
      face.addScaledVector(way, -face.dot(way)).normalize();
      side.crossVectors(way, face);
      const [wide, thick] = size(r / (rings - 1)), p = line[r];
      for (let s = 0; s <= sides; s++) {
        const u = round[s][0] * thick, v = round[s][1] * wide, i = ((strand * rings + r) * (sides + 1) + s) * 3;
        out[i] = p.x + face.x * u + side.x * v;
        out[i + 1] = p.y + face.y * u + side.y * v;
        out[i + 2] = p.z + face.z * u + side.z * v;
      }
    }
  }
  done(): void { this.spots.needsUpdate = true; }
}

/** Cloth or skin with a pattern, for strands. `paint` gives the colour at a place `across` it, from -1 to 1, on its `front` or its back, and along it. */
export function woven(paint: (across: number, t: number, front: boolean) => number, wide = 64, high = 256): THREE.Texture {
  const dots = new Uint8Array(wide * high * 4);
  const color = (x: number, y: number) => { const round = (x / wide) * PI * 2; return paint(sin(round), y / high, cos(round) > 0); };
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const four = [color(x + 0.25, y + 0.25), color(x + 0.75, y + 0.25), color(x + 0.25, y + 0.75), color(x + 0.75, y + 0.75)], mean = (shift: number) => four.reduce((sum, c) => sum + ((c >> shift) & 255), 0) / 4; // four for each dot, for smooth edges
    dots.set([mean(16), mean(8), mean(0), 255], (y * wide + x) * 4);
  }
  const cloth = new THREE.DataTexture(dots, wide, high);
  Object.assign(cloth, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return cloth;
}
