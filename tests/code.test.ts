import { expect, test } from 'vitest';
import { makeCode, normaliseCode } from '../src/net/code';
import { seeded } from './helpers';

test('codes use 5 letters with no 0, O, 1 or I', () => {
  const random = seeded(3);
  for (let i = 0; i < 500; i++) expect(makeCode(random)).toMatch(/^[A-HJKMNP-Z2-9]{5}$/);
});

test('normalises typed codes', () => {
  expect(normaliseCode(' k7m-pq ')).toEqual({ code: 'K7MPQ' });
  expect(normaliseCode('k7 mpq')).toEqual({ code: 'K7MPQ' });
});

test('explains a code that cannot be right', () => {
  expect(normaliseCode('K0MPQ')).toEqual({ problem: 'Codes never contain 0. Check the code your friend sent.' });
  expect(normaliseCode('K7MP')).toEqual({ problem: 'Codes have 5 characters.' });
  expect(normaliseCode('')).toEqual({ problem: 'Type the code your friend sent.' });
});
