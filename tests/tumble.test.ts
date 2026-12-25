import { expect, test } from 'vitest';
import { ball, box, Tumble, type Body } from '../src/view/tumble';

const run = (t: Tumble, seconds: number) => { for (let i = 0; i < seconds * 60; i++) t.step(1 / 60); };
const speed = (b: Body) => Math.hypot(b.v[0], b.v[1], b.v[2]);

test('a crate that falls comes to rest on one of its faces', () => {
  const t = new Tumble(), b = t.add(box(0.5, 0.5, 0.5), { x: 1, y: 2, z: 1, turn: [0.4, 0.2, 0.3] });
  run(t, 4);
  expect(b.asleep).toBe(true);
  expect(b.at[1]).toBeGreaterThan(0.23);
  expect(b.at[1]).toBeLessThan(0.3);
});

test('a blast throws things away from it, and harder the nearer they are', () => {
  const t = new Tumble(), near = t.add(box(0.4, 0.4, 0.4), { x: 1, y: 0.2, z: 0 }), far = t.add(box(0.4, 0.4, 0.4), { x: 0, y: 0.2, z: -3 }), out = t.add(box(0.4, 0.4, 0.4), { x: 8, y: 0.2, z: 0 });
  t.blast({ x: 0, z: 0, r: 4, power: 8, lift: 0.8 });
  expect(near.v[0]).toBeGreaterThan(2);
  expect(far.v[2]).toBeLessThan(0);
  expect(speed(near)).toBeGreaterThan(speed(far));
  expect(speed(out)).toBe(0);
  run(t, 0.2);
  expect(near.at[1]).toBeGreaterThan(0.4); // it leaves the ground
});

test('a blast in one direction leaves what is behind it alone', () => {
  const t = new Tumble(), front = t.add(ball(0.3), { x: 0, y: 0.3, z: -3 }), back = t.add(ball(0.3), { x: 0, y: 0.3, z: 3 });
  t.blast({ x: 0, z: 0, r: 8, power: 8, lift: 0.4, angle: 0, half: 0.8 }); // angle 0 looks towards -z, as everywhere in the game
  expect(front.v[2]).toBeLessThan(-1);
  expect(speed(back)).toBe(0);
});

test('a ball that is walked into rolls on ahead, and stops in the end', () => {
  const t = new Tumble(), b = t.add(ball(0.3), { x: 0, y: 0.3, z: 0 });
  for (let i = 0; i < 20; i++) { t.shove({ x: 0, z: 1 - i * 0.08, r: 0.45, vx: 0, vz: -4.8 }); t.step(1 / 60); }
  run(t, 0.3);
  expect(b.at[2]).toBeLessThan(-1);
  expect(b.w[0]).toBeLessThan(-1); // it turns the way it goes
  run(t, 12);
  expect(b.asleep).toBe(true);
});

test('nothing goes through a column or leaves the arena', () => {
  const t = new Tumble({ edge: 14 });
  t.solids = [{ x: 3, z: 0, r: 0.9 }];
  const b = t.add(ball(0.3), { x: 0, y: 0.3, z: 0 }), c = t.add(box(0.5, 0.5, 0.5), { x: -12, y: 0.25, z: 0 });
  b.v = [14, 0, 0]; c.v = [-20, 6, 0]; b.asleep = c.asleep = false;
  for (let i = 0; i < 240; i++) {
    t.step(1 / 60);
    expect(Math.hypot(b.at[0] - 3, b.at[2])).toBeGreaterThan(1.1);
    expect(Math.hypot(c.at[0], c.at[2])).toBeLessThan(14.01);
  }
});

test('a hard landing is told, with how hard it was, and lying still is not', () => {
  const t = new Tumble(), told: number[] = [], b = t.add(box(0.5, 0.5, 0.5), { x: 0, y: 3, z: 0 });
  t.knock = (body, hard) => { expect(body).toBe(b); told.push(hard); };
  run(t, 3);
  expect(Math.max(...told)).toBeGreaterThan(5);
  const before = told.length;
  run(t, 2);
  expect(told.length).toBe(before);
});

test('things that bump into each other share the push', () => {
  const t = new Tumble(), a = t.add(ball(0.3), { x: 0, y: 0.3, z: 0 }), b = t.add(ball(0.3), { x: 1.2, y: 0.3, z: 0 });
  a.v = [6, 0, 0]; a.asleep = false;
  run(t, 0.4);
  expect(b.v[0]).toBeGreaterThan(1);
  expect(a.v[0]).toBeLessThan(b.v[0]);
});

test('a storm of pushes never makes anything explode or sink', () => {
  const t = new Tumble({ edge: 14 }), all = Array.from({ length: 14 }, (_, i) => t.add(i % 3 ? box(0.3 + (i % 4) * 0.1, 0.4, 0.5) : ball(0.3), { x: Math.sin(i) * 9, y: 0.3, z: Math.cos(i * 1.7) * 9 }));
  t.solids = [{ x: 6, z: 4, r: 0.9 }, { x: -6, z: 4, r: 0.9 }];
  for (let i = 0; i < 1800; i++) {
    if (i % 20 === 0) t.blast({ x: Math.sin(i * 1.3) * 8, z: Math.cos(i * 0.7) * 8, r: 5, power: 12, lift: 1 });
    t.swirl({ x: 0, z: 0, r: 7, spin: 9, pull: 4, lift: 6 }, 1 / 60);
    t.step(1 / 60);
    for (const b of all) {
      expect(Number.isFinite(b.at[0] + b.at[1] + b.at[2] + b.q[3])).toBe(true);
      expect(b.at[1]).toBeGreaterThan(0);
      expect(b.at[1]).toBeLessThan(16);
      expect(Math.hypot(b.at[0], b.at[2])).toBeLessThan(14.01);
    }
  }
});

test('a long frame is cut short instead of being worked through', () => {
  const t = new Tumble(), b = t.add(ball(0.3), { x: 0, y: 3, z: 0 });
  t.step(5);
  expect(b.at[1]).toBeGreaterThan(2);
});
