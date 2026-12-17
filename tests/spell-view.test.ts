import { expect, test } from 'vitest';
import { place } from '../src/game/effects';
import { createWorld } from '../src/game/world';
import { SpellView } from '../src/view/spell-view';

test("the friend's spell and mine with the same number are both drawn", () => {
  const w = createWorld('fight', { mode: 'duel', host: true });
  w.started = true;
  place(w, 'stone', 1, 1, 0, { x: 0, z: 7 }, 'me', 3);
  place(w, 'fire', 1, 1, Math.PI, { x: 0, z: -7 }, 'other', 3);
  const view = new SpellView();
  view.draw(w, 0.016);
  expect(view.count).toBe(2);
  w.effects = w.effects.filter(e => e.owner === 'other');
  view.draw(w, 0.016);
  expect(view.count).toBe(1);
});
