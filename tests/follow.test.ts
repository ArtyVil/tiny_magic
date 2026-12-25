import { expect, test } from 'vitest';
import { Follow } from '../src/view/follow';

const still = { x: 0, z: 0, up: 0, aim: 0 };
const go = (f: Follow, seconds: number, at: (t: number) => { x: number; z: number; up?: number; aim?: number }, motion = 1) => { for (let i = 1; i <= seconds * 60; i++) f.step({ ...still, ...at(i / 60) }, 1 / 60, motion); };

test('it stands exactly on a wizard who stands still', () => {
  const f = new Follow();
  go(f, 1, () => ({ x: 3, z: 4 }));
  expect(f.x).toBeCloseTo(3);
  expect(f.z).toBeCloseTo(4);
  expect(f.roll).toBeCloseTo(0);
  expect(f.wide).toBeCloseTo(0);
});

test('it trails a runner a little along the view, and hardly to the side, where it would spoil the aim', () => {
  const ahead = new Follow(), aside = new Follow();
  go(ahead, 2, t => ({ x: 0, z: -7 * t }));
  go(aside, 2, t => ({ x: 7 * t, z: 0 }));
  expect(ahead.z - -14).toBeGreaterThan(0.15);
  expect(ahead.z - -14).toBeLessThanOrEqual(0.36);
  expect(14 - aside.x).toBeGreaterThan(0);
  expect(14 - aside.x).toBeLessThanOrEqual(0.121);
});

test('it jumps along with a wizard who is suddenly somewhere else', () => {
  const f = new Follow();
  go(f, 1, () => ({ x: 0, z: 7 }));
  f.step({ ...still, x: -8, z: -3 }, 1 / 60, 1);
  expect([f.x, f.z]).toEqual([-8, -3]);
});

test('casting leans the view in a little, however fast the spells come', () => {
  const f = new Follow();
  let least = 0;
  for (let i = 0; i < 120; i++) { if (i % 9 === 0) f.cast(); f.step(still, 1 / 60, 1); least = Math.min(least, f.wide); }
  expect(least).toBeLessThan(-0.3);
  expect(least).toBeGreaterThan(-2.5);
});

test('a dodge widens the view and a hit tips it, and both settle', () => {
  const f = new Follow();
  f.dash(); f.jolt(1, 1);
  let wide = 0, roll = 0;
  for (let i = 0; i < 180; i++) { f.step(still, 1 / 60, 1); wide = Math.max(wide, f.wide); roll = Math.max(roll, Math.abs(f.roll)); }
  expect(wide).toBeGreaterThan(2);
  expect(wide).toBeLessThan(8);
  expect(roll).toBeGreaterThan(0.01);
  expect(roll).toBeLessThan(0.08);
  expect(Math.abs(f.wide)).toBeLessThan(0.05);
  expect(Math.abs(f.roll)).toBeLessThan(0.002);
});

test('without motion it neither trails, tips nor widens', () => {
  const f = new Follow();
  f.dash(); f.jolt(1, 1);
  go(f, 1, t => ({ x: 7 * t, z: 0 }), 0);
  expect(f.x).toBeCloseTo(7);
  expect(f.roll).toBe(0);
  expect(f.wide).toBe(0);
});

test('it rises smoothly with a wizard who steps on a stone', () => {
  const f = new Follow();
  f.step(still, 1 / 60, 1);
  f.step({ ...still, up: 0.42 }, 1 / 60, 1);
  expect(f.up).toBeGreaterThan(0);
  expect(f.up).toBeLessThan(0.15);
  go(f, 1, () => ({ x: 0, z: 0, up: 0.42 }));
  expect(f.up).toBeCloseTo(0.42);
});
