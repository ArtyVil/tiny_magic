import { expect, test } from 'vitest';
import { scoreChant, type HeardWord } from '../src/casting/chant';
import { oddsFor } from '../src/casting/odds';
import { RAPID_AT, RAPID_QUALITY, addCasts, mostCasts, nameWords, rapidIn, readCasts } from '../src/casting/rapid';
import { readScore } from '../src/online/messages';
import { SIGNATURES, SPELLS, signaturesOf, wordsFor, type CastId } from '../src/spells';

const words = (text: string, conf = 1): HeardWord[] => text.split(' ').filter(Boolean).map(word => ({ word, conf }));
const WICK = [...SPELLS, ...signaturesOf('wick')];
const say = (text: string, rapid: CastId[], conf = 1, clarity = 10) => scoreChant(words(text, conf), clarity, WICK, new Set(rapid));

test('after a hundred casts the name of a spell is enough, and it always works', () => {
  expect(rapidIn({ fire: RAPID_AT - 1, frost: RAPID_AT })).toEqual(new Set(['frost']));
  expect(say('fireball', ['fire'])).toEqual({ kind: 'judged', spell: 'fire', quality: RAPID_QUALITY, mix: null, great: false, hits: [true, true], swapped: [], rapid: true });
  expect(oddsFor(RAPID_QUALITY, false).fizzle ?? 0).toBe(0);
  expect(say('wind blade', ['wind', 'windblade'])).toMatchObject({ spell: 'windblade', rapid: true });
  expect(say('wind', ['wind', 'windblade'])).toMatchObject({ spell: 'wind', rapid: true });
});

test.each([...SPELLS, ...SIGNATURES].map(s => [s.name, s] as const))('%s can be cast by its name, alone among all the others', (_, s) => {
  const among = [...SPELLS, ...SIGNATURES], all = new Set(among.map(x => x.id));
  expect(scoreChant(words(nameWords(s).join(' ')), 10, among, all)).toMatchObject({ kind: 'judged', spell: s.id, rapid: true, great: false });
  expect(scoreChant(words(`great ${nameWords(s).join(' ')}`), 10, among, all)).toMatchObject({ kind: 'judged', spell: s.id, rapid: true, great: true });
  expect(scoreChant(words(s.chant.join(' ')), 10, among, all)).toMatchObject({ kind: 'judged', spell: s.id, quality: 1 }); // the chant still works
});

test('a name means nothing before that', () => {
  expect(say('wind', [])).toMatchObject({ kind: 'judged', spell: 'wind', mix: null });
  expect((say('wind', []) as { quality: number }).quality).toBeLessThan(0.4);
  expect(say('wind', [])).not.toHaveProperty('rapid');
});

test('the long chant still works for a spell with a name, and still mixes', () => {
  expect(say('rise bright flame and burn', ['fire'])).toMatchObject({ spell: 'fire', quality: 1 });
  expect(say('rise bright flame and burn', ['fire'])).not.toHaveProperty('rapid');
  expect(say('rise bright frost and burn', ['fire', 'frost'])).toMatchObject({ spell: 'fire', mix: 'steam' });
  expect(say('blow wild wind and push', ['wind'])).toMatchObject({ spell: 'wind', quality: 1 });
});

test('a word of a name inside a chant is taken for the word that rhymes with it', () => {
  expect(say('ball cold frost and freeze', ['orb'])).toMatchObject({ spell: 'frost', quality: 1 });
});

test('part of a name, or one that was heard badly, is a free retry', () => {
  for (const text of ['blade', 'ball', 'fire ball fire ball', 'thorn rise', 'heart fire ball']) expect(say(text, ['fire', 'windblade', 'orb', 'nature']), text).toEqual({ kind: 'retry', reason: 'unclear' });
  expect(say('fireball', ['fire'], 0.6)).toEqual({ kind: 'retry', reason: 'unclear' });
  expect(say('fireball', ['fire'], 1, 1)).toMatchObject({ kind: 'judged', spell: 'fire' }); // one short word never sounds clear by itself
  expect(say('lightning', ['storm', 'orb'], 0.87)).toEqual({ kind: 'retry', reason: 'unclear' }); // it may have been "ball lightning"
  expect(say('feather', ['bubble'])).toEqual({ kind: 'retry', reason: 'unclear' }); // how "bubble" is heard in noise
  expect(scoreChant(words('heart forest'), 10, signaturesOf('linden'), new Set<CastId>(['heartwood']))).toMatchObject({ spell: 'heartwood', rapid: true }); // the small words are easily lost
  expect(say('lightning', ['storm'], 0.87)).toMatchObject({ spell: 'storm' });
});

test('"great" belongs to the Great lighthouse, and a second one makes it stronger', () => {
  expect(say('great lighthouse', ['lighthouse'])).toMatchObject({ spell: 'lighthouse', great: false });
  expect(say('lighthouse', ['lighthouse'])).toMatchObject({ spell: 'lighthouse', great: false });
  expect(say('great great lighthouse', ['lighthouse'])).toMatchObject({ spell: 'lighthouse', great: true });
});

test('names are listened for only once they count', () => {
  expect(wordsFor(SPELLS)).not.toContain('ball');
  expect(wordsFor(SPELLS, nameWords(SPELLS[0]))).toEqual(expect.arrayContaining(['fire', 'ball']));
  expect(nameWords(SIGNATURES.find(s => s.id === 'runestorm')!)).toEqual(['rune', 'storm']);
});

test('counts are read with care, and two of them put together', () => {
  expect(readCasts({ fire: 3, frost: -1, wind: 1.5, storm: '9', nonsense: 4, water: 1e12 })).toEqual({ fire: 3, water: 1_000_000 });
  expect(readCasts(null)).toEqual({});
  expect(readCasts([1, 2])).toEqual({});
  expect(mostCasts({ fire: 3, wind: 1 }, { fire: 2, frost: 5 })).toEqual({ fire: 3, wind: 1, frost: 5 });
  expect(addCasts({ fire: 3, wind: 1 }, { fire: 2, frost: 5 })).toEqual({ fire: 5, wind: 1, frost: 5 });
});

test('the match server passes on that a cast was rapid', () => {
  const score = say('fireball', ['fire']);
  expect(readScore(JSON.parse(JSON.stringify(score)))).toEqual(score);
  expect(readScore({ ...score, rapid: 'yes' })).not.toHaveProperty('rapid');
});
