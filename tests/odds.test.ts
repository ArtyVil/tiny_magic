import { expect, test } from 'vitest';
import { oddsFor, roll } from '../src/casting/odds';
import { ELEMENTS, MIX_NAMES, SPELLS, VOCAB, mixOf, type MixId } from '../src/spells';

test.each([
  [0.95, false, { work: 1 }],
  [0.9, true, { altered: 1 }],
  [0.75, false, { work: 0.775, weak: 0.1575, fizzle: 0.0675 }],
  [0.6, true, { altered: 0.88, fizzle: 0.12 }],
  [0.3, false, { work: 0.1, misfire: 0.27, fizzle: 0.63 }],
  [0.29, false, { fizzle: 1 }],
])('odds at %s, mixed %s', (q, mixed, want: Record<string, number>) => {
  const got = oddsFor(q, mixed);
  for (const k of ['work', 'altered', 'weak', 'misfire', 'fizzle'] as const)
    expect(got[k] ?? 0).toBeCloseTo(want[k] ?? 0, 4);
});

test('odds always total 1', () => {
  for (let q = 0; q <= 1; q += 0.01)
    for (const mixed of [true, false])
      expect(Object.values(oddsFor(q, mixed)).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
});

test('a clean cast never fails', () => {
  for (let r = 0; r < 1; r += 0.001) {
    expect(roll(oddsFor(0.9, false), r)).toBe('work');
    expect(roll(oddsFor(0.9, true), r)).toBe('altered');
  }
});

test('a roll lands in each outcome by its share', () => {
  const odds = oddsFor(0.75, false);
  expect(roll(odds, 0.77)).toBe('work');
  expect(roll(odds, 0.78)).toBe('weak');
  expect(roll(odds, 0.94)).toBe('fizzle');
});

test('twenty-one distinct mixes, same in either order, all named', () => {
  const ids = ELEMENTS.map(e => e.id), seen = new Set<MixId>();
  for (const a of ids) for (const b of ids) if (a !== b) {
    expect(mixOf(a, b)).toBe(mixOf(b, a));
    seen.add(mixOf(a, b)!);
  }
  expect(seen.size).toBe(21);
  expect(Object.keys(MIX_NAMES).sort()).toEqual([...seen].sort());
});

test('the recogniser listens for every chant word and "great"', () => {
  for (const s of SPELLS) for (const w of s.chant) expect(VOCAB).toContain(w);
  expect(VOCAB).toContain('great');
  expect(new Set(VOCAB).size).toBe(VOCAB.length);
});
