import { expect, test } from 'vitest';
import { DEFAULTS, loadStore, saveStore } from '../src/ui/store';

function storage(value?: string): Storage {
  const map = new Map(value === undefined ? [] : [['tiny-magic', value]]);
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) } as unknown as Storage;
}
const empty = { settings: DEFAULTS, found: [], build: null, run: null, casts: {} };

test('what is saved comes back', () => {
  const s = storage(), data = { settings: { volume: 0.2, music: 0.4, around: 0, mouse: 1.5, shake: 0, flashes: false, quality: 2 as const, largeText: true, touch: 'on' as const }, found: ['steam' as const, 'hail' as const], build: null, run: 14.2, casts: { fire: 3 } };
  saveStore(data, s);
  expect(loadStore(s)).toEqual(data);
});

test('an unknown touch setting means automatic', () => {
  expect(loadStore(storage('{"settings":{"touch":"maybe"}}')).settings.touch).toBe('auto');
  expect(loadStore(storage('{"settings":{"touch":"off"}}')).settings.touch).toBe('off');
});

test.each([undefined, '', '{', 'null', '[]', '7', '{"settings":null,"found":null}', '{"settings":[],"found":{}}'])('%s gives a fresh start', text => {
  expect(loadStore(storage(text))).toEqual(empty);
});

test('wrong values are replaced one by one, and the good ones are kept', () => {
  const text = JSON.stringify({
    settings: { volume: 9, mouse: -3, shake: 'x', flashes: 'no', quality: 8, largeText: true },
    found: ['steam', 'nonsense', 'steam', 4, 'fire'],
  });
  expect(loadStore(storage(text))).toEqual({ settings: { ...DEFAULTS, volume: 1, mouse: 0.2, largeText: true }, found: ['steam'], build: null, run: null, casts: {} });
});

test('refused storage is the same as none', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } } as unknown as Storage;
  expect(loadStore(broken)).toEqual(empty);
  expect(() => saveStore(empty, broken)).not.toThrow();
});

test('a save from when wizards carried five elements still loads', () => {
  expect(loadStore(storage('{"found":["steam"],"loadout":["fire","stone","wind","frost","storm"]}'))).toEqual({ ...empty, found: ['steam'] });
});

test('the chosen character and elements are remembered', () => {
  const s = storage(), build = { character: 'sable' as const, elements: ['water', 'frost', 'storm'] as ['water', 'frost', 'storm'] };
  saveStore({ ...loadStore(s), build }, s);
  expect(loadStore(s).build).toEqual(build);
});

test('a build that can’t be is forgotten, and everything else stays', () => {
  const s = storage();
  for (const build of [{ character: 'gandalf', elements: ['fire', 'wind', 'storm'] }, { character: 'arlo', elements: ['fire', 'fire', 'fire'] }, { character: 'arlo', elements: ['fire'] }, 'arlo', 7]) {
    s.setItem('tiny-magic', JSON.stringify({ settings: { volume: 0.25 }, build }));
    expect([loadStore(s).build, loadStore(s).settings.volume]).toEqual([null, 0.25]);
  }
});

test.each(['"9"', '-1', '0', '1e9', 'null'])('a best run of %s is no run', run => {
  expect(loadStore(storage(`{"run":${run}}`)).run).toBeNull();
});

test('the casts of each spell are kept, and nonsense among them is left out', () => {
  expect(loadStore(storage('{"casts":{"fire":41,"wind":-2,"stag":100,"x":5}}')).casts).toEqual({ fire: 41, stag: 100 });
});
