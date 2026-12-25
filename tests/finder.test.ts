import { expect, test } from 'vitest';
import { Finder } from '../src/online/finder';

test('whoever waits is found by the next one, once', () => {
  const f = new Finder();
  expect(f.take(0)).toBeNull();
  expect(f.offer('BCDF', 0)).toBe(false);
  expect(f.take(1)).toBe('BCDF');
  expect(f.take(1)).toBeNull();
});

test('two who wait in different rooms get together: one of them looks again, and finds the other', () => {
  const f = new Finder();
  expect(f.offer('BCDF', 0)).toBe(false);
  expect(f.offer('BCDF', 10)).toBe(false); // the same room again
  expect(f.offer('GHJK', 11)).toBe(true);
  expect(f.take(12)).toBe('BCDF');
  expect(f.take(12)).toBeNull(); // the one who looks is no longer in the room that they left
});

test('a room that doesn’t say any more that somebody waits is forgotten', () => {
  const f = new Finder();
  f.offer('BCDF', 0);
  expect(f.take(26)).toBeNull();
  f.offer('BCDF', 30);
  expect(f.offer('GHJK', 60)).toBe(false);
  expect(f.take(60)).toBe('GHJK');
});
