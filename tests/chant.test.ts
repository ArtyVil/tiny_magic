import { expect, test } from 'vitest';
import { scoreChant, type CastScore, type HeardWord } from '../src/casting/chant';
import { clarityOf } from '../src/casting/clarity';
import { SPELLS } from '../src/spells';

const words = (text: string, conf = 1): HeardWord[] => text.split(' ').filter(Boolean).map(word => ({ word, conf }));
const say = (text: string, clarity = 10) => scoreChant(words(text), clarity);
function judged(s: CastScore) {
  if (s.kind !== 'judged') throw new Error(`expected a judged cast, got a retry: ${s.reason}`);
  return s;
}

test.each([
  ['rise bright flame and burn', 'fire', 1, null, []],
  ['rise bright flame burn', 'fire', 0.958, null, []],
  ['rise bright flame and', 'fire', 0.75, null, []],
  ['rise bright', 'fire', 0.375, null, []],
  ['rise bright frost and burn', 'fire', 0.667, 'steam', ['frost']],
  ['stand strong stone and break', 'stone', 0.75, 'rocks', ['break']],
  ['rise bright flame and burn flame', 'fire', 0.95, null, []],
])('"%s"', (text, spell, quality, mix, swapped) => {
  const s = judged(say(text));
  expect(s.spell).toBe(spell);
  expect(s.quality).toBeCloseTo(quality, 3);
  expect(s.mix).toBe(mix);
  expect(s.swapped).toEqual(swapped);
  expect(s.great).toBe(false);
});

test('marks which chant words were heard', () => {
  expect(judged(say('rise flame and')).hits).toEqual([true, false, true, true, false]);
});

test('"great" strengthens a chant without changing its accuracy', () => {
  const s = judged(say('great rise bright flame and burn'));
  expect(s).toMatchObject({ spell: 'fire', quality: 1, great: true });
});

test('right words in the wrong order score badly', () => {
  expect(judged(say('burn and flame bright rise')).quality).toBeLessThan(0.3);
});

test.each(SPELLS)('$name scores 100% for its own chant', spell => {
  expect(judged(scoreChant(words(spell.chant.join(' ')), 10, SPELLS.map(s => s.id)))).toMatchObject({ spell: spell.id, quality: 1, mix: null });
});

test('with several swaps the element decides, then the final word, then the first heard', () => {
  expect(judged(say('strike bright frost and push')).mix).toBe('blizzard');
  expect(judged(say('blow bright frost and burn')).mix).toBe('steam');
  expect(judged(say('blow bright flame and freeze')).mix).toBe('steam');
  expect(judged(say('blow cold flame and burn')).mix).toBe('firewhirl');
});

test.each([
  ['', 10, 'no-words'],
  ['great', 10, 'no-words'],
  ['[unk] [unk]', 10, 'no-words'],
  ['[unk] [unk] rise', 10, 'unclear'],
  ['rise bright flame', 2.9, 'too-noisy'],
])('"%s" at clarity %s is a free retry: %s', (text, clarity, reason) => {
  expect(say(text, clarity)).toEqual({ kind: 'retry', reason });
});

test('words the recogniser was unsure of are a free retry', () => {
  expect(scoreChant(words('rise bright flame and burn', 0.5), 10)).toEqual({ kind: 'retry', reason: 'unclear' });
  expect(scoreChant(words('rise bright flame and burn', 0.55), 10).kind).toBe('judged');
});

test('noise never blocks a good chant', () => {
  expect(judged(say('rise bright flame and burn', 1.5)).quality).toBe(1);
  expect(say('rise bright flame', 3).kind).toBe('judged');
});

test('clarity compares speech with the background', () => {
  expect(clarityOf([0, 0.1, 0.1, 0.1, 0.5, 0.5])).toBeCloseTo(5);
  expect(clarityOf([])).toBe(Infinity);
  expect(clarityOf([0, 0])).toBe(Infinity);
});

test('"great" heard in the final place is taken as "break", which sounds the same in noise', () => {
  expect(judged(say('strike swift storm and great'))).toMatchObject({ spell: 'storm', quality: 1, great: false });
  expect(judged(say('great strike swift storm and great'))).toMatchObject({ spell: 'storm', quality: 1, great: true });
  expect(judged(say('rise bright flame and burn great'))).toMatchObject({ spell: 'fire', quality: 1, great: true });
});
