import { expect, test } from 'vitest';
import { drape, gait, reach, stretch } from '../src/view/motion';

const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const shoulder = { x: 0.25, y: 0.47, z: 0 };

test('an arm bends so that its hand is exactly where it should be', () => {
  for (const hand of [{ x: 0.44, y: 0.1, z: -0.22 }, { x: 0.3, y: 0.46, z: -0.45 }, { x: 0.1, y: 0.3, z: 0.2 }]) {
    const arm = reach(shoulder, hand, 0.26, 0.26, { x: 1, y: -0.5, z: 0.5 });
    expect(far(arm.hand, hand)).toBeCloseTo(0, 5);
    expect(far(shoulder, arm.elbow)).toBeCloseTo(0.26, 5);
    expect(far(arm.elbow, arm.hand)).toBeCloseTo(0.26, 5);
  }
});

test('an arm stretches towards something out of reach without coming apart', () => {
  const arm = reach(shoulder, { x: 0.25, y: 0.47, z: -9 }, 0.26, 0.26, { x: 0, y: -1, z: 0 });
  expect(far(shoulder, arm.hand)).toBeLessThanOrEqual(0.52);
  expect(far(shoulder, arm.hand)).toBeGreaterThan(0.5);
  expect(Number.isFinite(arm.elbow.y)).toBe(true);
});

test('legs step the way the wizard goes: ahead, sideways, or backwards without turning round', () => {
  expect(gait(5, 0)).toEqual({ turn: 0, way: 1 });
  expect(gait(0, 5).turn).toBeGreaterThan(0.8);
  expect(gait(0, -5).turn).toBeLessThan(-0.8);
  expect(gait(-5, 0).way).toBe(-1);
  expect(Math.abs(gait(-5, 0).turn)).toBeLessThan(0.01);
  for (let a = 0; a < 6.3; a += 0.1) expect(Math.abs(gait(Math.cos(a) * 5, Math.sin(a) * 5).turn)).toBeLessThanOrEqual(1.2); // hips never twist off
  expect(gait(0, 0)).toEqual({ turn: 0, way: 1 });
});

test('the cape hangs behind the legs at rest, streams back at a run, and keeps its length', () => {
  const rest = drape(10, 1.1, { stream: 0, side: 0, flap: 0, clock: 0 }), run = drape(10, 1.1, { stream: 1, side: 0, flap: 1, clock: 3 });
  expect(rest).toHaveLength(11);
  const end = rest[10], blown = run[10];
  expect(end.y).toBeLessThan(-0.95);
  expect(end.z).toBeGreaterThan(0.1);
  expect(blown.z).toBeGreaterThan(end.z + 0.25);
  expect(blown.y).toBeGreaterThan(end.y);
  for (const line of [rest, run]) for (let i = 1; i < line.length; i++) expect(far(line[i], line[i - 1])).toBeCloseTo(0.11, 2);
});

test('a body stretches along a dodge, squashes when it lands, and keeps about its size', () => {
  expect(stretch(0, 0, 1, 0)).toEqual({ x: 1, y: 1, z: 1 });
  const ahead = stretch(1, 0, 1, 0), aside = stretch(1, 0, 0, -1), landed = stretch(0, 1, 0, 0);
  expect(ahead.z).toBeGreaterThan(1.1);
  expect(ahead.y).toBeLessThan(1);
  expect(aside.x).toBeGreaterThan(1.1);
  expect(landed.y).toBeLessThan(0.95);
  expect(landed.x).toBeGreaterThan(1);
  for (const s of [ahead, aside, landed]) { expect(s.x * s.y * s.z).toBeGreaterThan(0.9); expect(s.x * s.y * s.z).toBeLessThan(1.1); }
});
