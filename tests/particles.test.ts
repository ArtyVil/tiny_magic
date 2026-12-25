import { expect, test } from 'vitest';
import { Particles } from '../src/view/particles';

const drawn = (p: Particles) => p.points.geometry.drawRange.count;

test('only sparks that are alive are drawn', () => {
  const p = new Particles();
  p.step(0.01);
  expect(drawn(p)).toBe(0);
  for (let i = 0; i < 50; i++) p.add(i, 1, 0, 0xffffff, 0, 1, i < 20 ? 0.1 : 10, 0);
  p.step(0.01);
  expect(p.alive).toBe(50);
  expect(drawn(p)).toBe(50);
  p.step(0.2);
  expect(p.alive).toBe(30);
  expect(drawn(p)).toBe(30);
});

test('the sparks that are left stay where they were when others go out', () => {
  const p = new Particles();
  for (let i = 0; i < 50; i++) p.add(i, 1, 0, 0xffffff, 0, 1, i % 3 ? 10 : 0.1, 0);
  p.step(0.2);
  const at = p.points.geometry.attributes.position, xs = Array.from({ length: p.alive }, (_, i) => at.getX(i)).sort((a, b) => a - b);
  expect(xs).toEqual(Array.from({ length: 50 }, (_, i) => i).filter(i => i % 3));
});

test('when there are too many, new ones still appear', () => {
  const p = new Particles();
  for (let i = 0; i < 5000; i++) p.add(0, 1, 0, 0xffffff, 0, 1, 10, 0);
  p.add(77, 1, 0, 0xffffff, 0, 1, 10, 0);
  p.step(0.01);
  expect(p.alive).toBe(4000);
  const at = p.points.geometry.attributes.position;
  expect(Array.from({ length: 4000 }, (_, i) => at.getX(i))).toContain(77);
});
