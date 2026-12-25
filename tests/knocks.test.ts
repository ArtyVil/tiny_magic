import { expect, test } from 'vitest';
import { Knocks } from '../src/sound/knocks';

test('a hard knock close by is louder and lower than a soft one', () => {
  const soft = new Knocks().hear(2, 0.3, 1)!, hard = new Knocks().hear(2, 1, 1)!;
  expect(hard.loud).toBeGreaterThan(soft.loud);
  expect(hard.pitch).toBeLessThan(soft.pitch);
  expect(hard.loud).toBeLessThanOrEqual(1);
});

test('knocks fade with distance until nobody hears them', () => {
  const near = new Knocks().hear(1, 0.8, 1)!, far = new Knocks().hear(14, 0.8, 1)!;
  expect(far.loud).toBeLessThan(near.loud * 0.5);
  expect(new Knocks().hear(40, 1, 1)).toBeNull();
  expect(new Knocks().hear(1, 0.01, 1)).toBeNull(); // hardly touched
});

test('many things falling at once are not all heard, but a much louder one always is', () => {
  const k = new Knocks();
  let heard = 0;
  for (let i = 0; i < 100; i++) if (k.hear(2, 0.5, 1 + i / 100)) heard++;
  expect(heard).toBeGreaterThan(5);
  expect(heard).toBeLessThan(20);
  const loud = new Knocks();
  loud.hear(2, 0.1, 1);
  expect(loud.hear(2, 1, 1.01)).not.toBeNull();
});
