import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { nextToCast } from '../src/casting/waiting';

const judged = (spell: string, quality: number) => ({ kind: 'judged', spell, quality, mix: null, great: false, hits: [], swapped: [] }) as unknown as Extract<CastScore, { kind: 'judged' }>;

test('the first cast during a pause is kept', () => {
  expect(nextToCast(null, judged('fire', 0.4)).spell).toBe('fire');
});
test('a worse cast never replaces a good one', () => {
  expect(nextToCast(judged('fire', 1), judged('frost', 0.5)).spell).toBe('fire');
});
test('a better cast, or another sure one, replaces it, so players can change their mind', () => {
  expect(nextToCast(judged('fire', 0.5), judged('frost', 0.7)).spell).toBe('frost');
  expect(nextToCast(judged('fire', 1), judged('stone', 0.92)).spell).toBe('stone');
});
