import { expect, test } from 'vitest';
import { QualityControl } from '../src/view/quality';

/** Feeds frames of one length for some seconds and gives the final level. */
function run(q: QualityControl, seconds: number, fps: number) {
  let level = -1;
  for (let t = 0; t < seconds; t += 1 / fps) level = q.sample(1000 / fps);
  return level;
}

test('three slow seconds lower the quality by one step', () => {
  const q = new QualityControl(3);
  expect(run(q, 2.9, 40)).toBe(3);
  expect(run(q, 0.3, 40)).toBe(2);
});

test('smooth play keeps the quality', () => {
  expect(run(new QualityControl(2), 30, 60)).toBe(2);
  expect(run(new QualityControl(2), 30, 51)).toBe(2);
});

test('one long frame changes nothing', () => {
  const q = new QualityControl(2);
  run(q, 5, 60);
  expect(q.sample(900)).toBe(2);
  expect(run(q, 5, 60)).toBe(2);
});

test('steps are at least five seconds apart, and stop at the lowest', () => {
  const q = new QualityControl(2);
  expect(run(q, 3.2, 30)).toBe(1);
  expect(run(q, 4.6, 30)).toBe(1);
  expect(run(q, 0.8, 30)).toBe(0);
  expect(run(q, 30, 30)).toBe(0);
});

test('quality never rises by itself', () => {
  const q = new QualityControl(1);
  run(q, 4, 30);
  expect(run(q, 60, 120)).toBe(0);
});
