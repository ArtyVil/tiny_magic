import { SPELLS, mixOf, type RuneId } from '../spells';
import type { CastScore } from './chant';

export type Point = [number, number];

const COUNT = 64;
const TILTS = [-20, -15, -10, -5, 0, 5, 10, 15, 20].map(d => (d * Math.PI) / 180);
const STARTS = 16;
const MIN_POINTS = 8, MIN_LENGTH = 80;
/** Below this share of the ideal line's length, part of the rune is missing, so the score drops quickly. */
const ENOUGH_LINE = 0.75;
/** Average distance from the ideal line, as a share of the rune's size. */
const CAREFUL = 0.03, UNREADABLE = 0.25;

const dist = (a: Point, b: Point) => { const x = a[0] - b[0], y = a[1] - b[1]; return Math.sqrt(x * x + y * y); };
const lengthOf = (p: Point[]) => p.reduce((sum, q, i) => (i ? sum + dist(p[i - 1], q) : 0), 0);

/** A ring of straight sides starting at the top. `skip` 2 draws a star. */
const ring = (sides: number, skip = 1): Point[] => Array.from({ length: sides + 1 }, (_, i) => {
  const a = -Math.PI / 2 + (i * skip * 2 * Math.PI) / sides;
  return [Math.cos(a), Math.sin(a)];
});

/** `count` points along a curve, where `at` takes 0 to 1. */
const curve = (count: number, at: (t: number) => Point): Point[] => Array.from({ length: count + 1 }, (_, i) => at(i / count));
const TURN = 2 * Math.PI;

/** Every rune is one stroke, and looks a little like what it does. */
export const RUNE_SHAPES: Record<RuneId, Point[]> = {
  triangle: ring(3),
  circle: ring(48),
  star: ring(5, 2),
  wave: Array.from({ length: 81 }, (_, i) => [i / 32, -0.5 * Math.sin((i / 40) * 2 * Math.PI)]),
  zigzag: [[0, 0], [1, 0], [0, 1], [1, 1]],
  // An inward spiral, one and a half turns, so nothing else is easily mistaken for it.
  spiral: Array.from({ length: 73 }, (_, i) => {
    const t = i / 72, a = t * 3 * Math.PI, r = 1 - 0.8 * t;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }),
  // A vine climbing a wall.
  snake: curve(60, t => [0.7 * Math.sin(t * TURN), t * 2 - 1]),
  // Three wisps in a row.
  loops: curve(120, t => [t * 2.6 - 0.42 * Math.sin(t * 3 * TURN), 0.5 * Math.cos(t * 3 * TURN)]),
  // A bird with its wings up.
  wings: [[0, 1], [0.25, 0], [0.5, 0.65], [0.75, 0], [1, 1]],
  // A boulder rolling along the ground.
  roll: curve(60, t => [t * 2 - 0.62 * Math.sin(t * TURN), 0.5 * Math.cos(t * TURN)]),
  // Ground broken into blocks.
  battlement: [[0, 0.6], [0, 0], [0.5, 0], [0.5, 0.6], [1, 0.6], [1, 0], [1.5, 0], [1.5, 0.6]],
  arrow: [[0, 0.4], [1.3, 0.4], [0.8, 0], [1.3, 0.4], [0.8, 0.8]],
  boomerang: [[0, 0], [0.8, 0.5], [0, 1]],
  spear: [[0, 1], [0.4, 0], [0.8, 1]],
  // A snowman's two balls of snow.
  eight: curve(80, t => [0.5 * Math.sin(2 * t * TURN), -Math.cos(t * TURN)]),
  // A ball with a spark trailing off it.
  six: curve(80, t => {
    if (t < 0.35) return [0.55 - 0.9 * Math.sin((t / 0.35) * (TURN / 4)), -1.2 + 1.5 * (t / 0.35)];
    const a = Math.PI - ((t - 0.35) / 0.65) * TURN * 0.95;
    return [0.1 + 0.45 * Math.cos(a), 0.3 + 0.45 * Math.sin(a)];
  }),
  up: [[0.5, 1.4], [0.5, 0], [0, 0.5], [0.5, 0], [1, 0.5]],
  cup: curve(40, t => [(t * 2 - 1) * 0.75, -(Math.abs(t * 2 - 1) ** 3) * 1.1]),
  // A tap.
  hook: [...curve(24, t => [0.4 - 0.4 * Math.cos(Math.PI * t), -0.4 * Math.sin(Math.PI * t)]), [0.8, 1.2]],
  heart: curve(80, t => {
    const a = t * TURN;
    return [Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16];
  }),
  seedling: [[0.5, 1.2], [0.5, 0.5], [0, 0], [0.5, 0.5], [1, 0]],
};
const CLOSED: ReadonlySet<RuneId> = new Set(['triangle', 'circle', 'star', 'eight', 'heart']);

/** Points spread evenly along a line. */
function resample(p: Point[], count = COUNT): Point[] {
  const at = [0];
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + dist(p[i - 1], p[i]));
  const total = at[at.length - 1];
  let i = 1;
  return Array.from({ length: count }, (_, k) => {
    const d = (total * k) / (count - 1);
    while (i < p.length - 1 && at[i] < d) i++;
    const gap = at[i] - at[i - 1], t = gap ? Math.min(1, (d - at[i - 1]) / gap) : 0;
    return [p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), p[i - 1][1] + t * (p[i][1] - p[i - 1][1])];
  });
}

function bounds(p: Point[]) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, y0, width: x1 - x0, height: y1 - y0 };
}

/** Centred, with the longer side equal to 1. */
function normalise(p: Point[]): Point[] {
  const { x0, y0, width, height } = bounds(p), size = Math.max(width, height) || 1;
  return p.map(([x, y]) => [(x - x0 - width / 2) / size, (y - y0 - height / 2) / size]);
}

const turn = (p: Point[], a: number): Point[] =>
  p.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);

/** Evens out a shaky hand, which would otherwise bunch points together. */
const smooth = (p: Point[]): Point[] => p.map((_, i) => {
  const near = p.slice(Math.max(0, i - 2), i + 3);
  return [near.reduce((s, q) => s + q[0], 0) / near.length, near.reduce((s, q) => s + q[1], 0) / near.length];
});

/** Each shape in both directions and, for closed shapes, from many starting points. */
const TEMPLATES = SPELLS.map(spell => {
  const shape = resample(smooth(resample(RUNE_SHAPES[spell.rune], 128)));
  const ways = [shape, [...shape].reverse()].flatMap(way => {
    if (!CLOSED.has(spell.rune)) return [normalise(way)];
    const loop = way.slice(0, COUNT - 1);
    return Array.from({ length: STARTS }, (_, k) => {
      const from = Math.round((k * (COUNT - 1)) / STARTS);
      return normalise(resample([...loop.slice(from), ...loop.slice(0, from), loop[from]]));
    });
  });
  return { spell, ways, length: lengthOf(normalise(shape)) };
});

export function scoreRune(stroke: Point[], screenHeight: number): CastScore {
  if (stroke.length < MIN_POINTS || lengthOf(stroke) < MIN_LENGTH) return { kind: 'retry', reason: 'too-short' };
  const line = resample(smooth(resample(stroke, 128)));
  const tilted = TILTS.map(a => normalise(turn(line, a)));
  const length = lengthOf(normalise(line));
  const ranked = TEMPLATES.map(t => {
    let off = Infinity;
    for (const p of tilted) for (const way of t.ways) {
      let sum = 0;
      for (let i = 0; i < COUNT && sum < off * COUNT; i++) sum += dist(p[i], way[i]);
      off = Math.min(off, sum / COUNT);
    }
    const complete = Math.min(1, length / t.length / ENOUGH_LINE) ** 3;
    return { spell: t.spell, quality: complete * Math.min(1, Math.max(0, 1 - (off - CAREFUL) / (UNREADABLE - CAREFUL))) };
  }).sort((a, b) => b.quality - a.quality);
  const [best, next] = ranked;
  const between = best.quality < 0.9 && next.quality > 0.3 && best.quality - next.quality < 0.12;
  return {
    kind: 'judged', spell: best.spell.id, quality: best.quality, mix: between ? mixOf(best.spell.id, next.spell.id) : null,
    great: bounds(stroke).height > screenHeight / 2, hits: [], swapped: [],
  };
}
