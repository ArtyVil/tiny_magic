import { expect, test } from 'vitest';
import { LAMPS, LanternRun } from '../src/game/lanterns';
import { solidsOf, layLand } from '../src/game/places';
import { ARENA_RADIUS, BODY } from '../src/game/world';

const at = (i: number) => ({ x: LAMPS[i % LAMPS.length].x, z: LAMPS[i % LAMPS.length].z }), middle = { x: 0, z: 0 };

test('every lamp can be reached on foot', () => {
  for (const l of LAMPS) {
    const far = Math.hypot(l.x, l.z), edge = ARENA_RADIUS - 0.6, near = far > edge ? { x: (l.x * edge) / far, z: (l.z * edge) / far } : l;
    expect(new LanternRun().step(near, 0)).toBe('started');
    for (const s of solidsOf(layLand('training'))) expect(Math.hypot(s.x - l.x, s.z - l.z)).toBeGreaterThan(s.r + BODY);
  }
});

test('all lamps burn until the first is touched, and then only those that have been reached', () => {
  const run = new LanternRun();
  expect(run.step(middle, 0)).toBeNull();
  expect(LAMPS.map((_, i) => run.lit(i))).toEqual(LAMPS.map(() => true));
  expect(run.step(at(2), 1)).toBe('started');
  expect(LAMPS.map((_, i) => run.lit(i))).toEqual(LAMPS.map((_, i) => i === 2));
  expect(run.step(at(2), 1.1)).toBeNull();
  expect(run.step(at(3), 2)).toBe('lamp');
  expect(run).toMatchObject({ reached: 2, running: true });
});

test('the time runs from the first lamp to the last, in any order, and then all burn again', () => {
  const run = new LanternRun();
  [0, 2, 1, 5, 4].forEach((i, n) => run.step(at(i), 10 + n * 2));
  expect(run.seconds(19)).toBeCloseTo(9);
  expect(run.step(at(3), 21.5)).toBe('done');
  expect(run.took).toBeCloseTo(11.5);
  expect(run.running).toBe(false);
  expect(run.lit(0)).toBe(true);
  expect(run.step(at(3), 21.6)).toBeNull(); // the next run doesn't start where the last one ended
  run.step(middle, 23);
  expect(run.step(at(3), 25)).toBe('started');
});

test('a run is given up after a while without a new lamp', () => {
  const run = new LanternRun();
  run.step(at(0), 5);
  expect(run.step(middle, 14)).toBeNull();
  expect(run.step(middle, 16)).toBe('over');
  expect(run.running).toBe(false);
  expect(LAMPS.every((_, i) => run.lit(i))).toBe(true);
});
