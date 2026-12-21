import { expect, test } from 'vitest';
import { RUNE_SHAPES, scoreRune as score, type Point } from '../src/casting/rune';
import type { CastScore } from '../src/casting/chant';
import { SPELLS, type RuneId } from '../src/spells';
import { seeded } from './helpers';

const SCREEN = 720;
/** These tests look at every rune, so they carry all six elements. */
const scoreRune = (stroke: Point[], height: number) => score(stroke, height, SPELLS.map(s => s.id));
const RUNES = SPELLS.map(s => [s.rune, s.id] as const);

/** The shape drawn `width` pixels wide, with `count` points spread evenly along the line. */
function draw(rune: RuneId, width = 200, count = 120, part = 1): Point[] {
  return spread(RUNE_SHAPES[rune], count, part).map(([x, y], _, all) => {
    const xs = all.map(p => p[0]), w = Math.max(...xs) - Math.min(...xs);
    return [400 + (x * width) / w, 300 + (y * width) / w];
  });
}
function spread(shape: Point[], count: number, part: number): Point[] {
  const at = [0];
  for (let i = 1; i < shape.length; i++) at.push(at[i - 1] + Math.hypot(shape[i][0] - shape[i - 1][0], shape[i][1] - shape[i - 1][1]));
  return Array.from({ length: count }, (_, k) => {
    const d = (at[at.length - 1] * part * k) / (count - 1);
    let i = 1;
    while (i < shape.length - 1 && at[i] < d) i++;
    const t = (d - at[i - 1]) / (at[i] - at[i - 1]);
    return [shape[i - 1][0] + t * (shape[i][0] - shape[i - 1][0]), shape[i - 1][1] + t * (shape[i][1] - shape[i - 1][1])];
  });
}
const tilt = (p: Point[], degrees: number): Point[] => {
  const a = (degrees * Math.PI) / 180;
  return p.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
};
/** A smooth wobble, as an unsteady hand would add. */
function wobble(p: Point[], size: number, random: () => number): Point[] {
  const width = Math.max(...p.map(q => q[0])) - Math.min(...p.map(q => q[0]));
  const waves = [0, 1].map(() => [1, 2, 3].map(f => ({ f: f + random(), phase: random() * 7, amp: (random() * size * width) / f })));
  return p.map((q, i) => q.map((v, axis) =>
    v + waves[axis].reduce((s, w) => s + w.amp * Math.sin(w.phase + (w.f * 2 * Math.PI * i) / p.length), 0)) as Point);
}
function judged(s: CastScore) {
  if (s.kind !== 'judged') throw new Error(`expected a judged rune, got a retry: ${s.reason}`);
  return s;
}

test.each(RUNES)('a clean %s is read as %s however it is drawn', (rune, spell) => {
  const p = draw(rune);
  const ways: Point[][] = [p, [...p].reverse(), p.map(([x, y]) => [x - 350, y + 200]), draw(rune, 100), draw(rune, 400), tilt(p, 15), tilt(p, -15)];
  for (const way of ways) {
    const s = judged(scoreRune(way, 5000));
    expect(s.spell).toBe(spell);
    expect(s.quality).toBeGreaterThanOrEqual(0.97);
    expect(s.mix).toBeNull();
  }
});

test.each(RUNES)('a slightly wobbly %s still works', (rune, spell) => {
  const random = seeded(7), got = Array.from({ length: 60 }, () => judged(scoreRune(wobble(draw(rune), 0.06, random), SCREEN)));
  expect(got.filter(s => s.spell === spell).length).toBe(60);
  expect(got.map(s => s.quality).sort((a, b) => a - b)[30]).toBeGreaterThanOrEqual(0.75);
});

test.each(RUNES)('a very wobbly %s is usually recognised', (rune, spell) => {
  const random = seeded(11), got = Array.from({ length: 60 }, () => judged(scoreRune(wobble(draw(rune), 0.15, random), SCREEN)));
  expect(got.filter(s => s.spell === spell).length).toBeGreaterThanOrEqual(45);
});

test.each(RUNES)('half a %s never counts as a whole one', (rune, spell) => {
  const p = draw(rune, 200, 120, 0.5);
  for (const half of [p, draw(rune).slice(60)]) {
    const s = judged(scoreRune(half, SCREEN));
    if (s.spell === spell) expect(s.quality).toBeLessThan(0.6);
  }
});

test('a stroke that is too short is a free retry', () => {
  const short = { kind: 'retry', reason: 'too-short' };
  expect(scoreRune([], SCREEN)).toEqual(short);
  expect(scoreRune([[0, 0], [300, 0], [0, 300]], SCREEN)).toEqual(short);
  expect(scoreRune(draw('circle', 20), SCREEN)).toEqual(short);
  expect(scoreRune(Array.from({ length: 50 }, () => [5, 5] as Point), SCREEN)).toEqual(short);
});

test('a rune taller than half the screen is great', () => {
  const p = draw('circle', 360), ys = p.map(q => q[1]), tall = Math.max(...ys) - Math.min(...ys);
  expect(judged(scoreRune(p, tall * 2)).great).toBe(false);
  expect(judged(scoreRune(p, tall * 2 - 4)).great).toBe(true);
});

test('a shape between circle and triangle is not a clean cast of either', () => {
  const a = draw('circle'), b = draw('triangle');
  const s = judged(scoreRune(a.map((p, i) => [(p[0] + b[i][0]) / 2, (p[1] + b[i][1]) / 2]), SCREEN));
  expect(s.mix !== null || s.quality < 0.9).toBe(true);
});

test('some in-between shape gives the mix of its two spells', () => {
  const a = draw('circle'), b = draw('triangle'), seen = new Set<string | null>();
  for (let t = 0; t <= 1; t += 0.05)
    seen.add(judged(scoreRune(a.map((p, i) => [p[0] * t + b[i][0] * (1 - t), p[1] * t + b[i][1] * (1 - t)]), SCREEN)).mix);
  expect(seen).toContain('lavawall');
});

test('a long stroke is scored quickly', () => {
  const long = draw('star', 300, 2000);
  const start = performance.now();
  scoreRune(long, SCREEN);
  expect(performance.now() - start).toBeLessThan(50);
});

test.each([
  ['flat', [[0, 0], [300, 0]]], ['upright', [[0, 0], [0, 300]]], ['sloped', [[0, 0], [300, 70]]],
] as [string, Point[]][])('a straight %s line is not a spell', (_, ends) => {
  expect(judged(scoreRune(spread(ends, 60, 1), SCREEN)).quality).toBeLessThan(0.3);
});

test('low and tall waves both count as waves', () => {
  for (const height of [0.6, 1.5]) {
    const s = judged(scoreRune(draw('wave').map(([x, y]) => [x, y * height]), SCREEN));
    expect(s.spell).toBe('wind');
    expect(s.quality).toBeGreaterThanOrEqual(0.85);
  }
});
