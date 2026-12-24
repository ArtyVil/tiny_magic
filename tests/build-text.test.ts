import { expect, test } from 'vitest';
import { CHARACTERS } from '../src/game/characters';
import { KITS, buildOf, kitOf, loadout, type Build } from '../src/game/loadout';
import { SPECS } from '../src/game/spellbook';
import { isSignature } from '../src/spells';
import { bonds, choose, guards, listed, numbers, statsOf } from '../src/ui/build-text';

const build = (character: Build['character'], ...elements: Build['elements']): Build => ({ character, elements });
const kit = (b: Build) => loadout(kitOf(b))!;

test('elements are added until there are three, and pressing one again takes it out', () => {
  expect(choose([], 'fire')).toEqual(['fire']);
  expect(choose(['fire', 'wind'], 'storm')).toEqual(['fire', 'wind', 'storm']);
  expect(choose(['fire', 'wind', 'storm'], 'wind')).toEqual(['fire', 'storm']);
});

test('a fourth element takes the place of the one chosen first', () => {
  expect(choose(['fire', 'wind', 'storm'], 'nature')).toEqual(['wind', 'storm', 'nature']);
});

test('the numbers show what the elements change about a character', () => {
  const stats = statsOf(kit(build('arlo', 'fire', 'stone', 'wind')));
  const health = stats.find(s => s.name === 'Health')!, speed = stats.find(s => s.name === 'Speed')!, strength = stats.find(s => s.name === 'Spell strength')!;
  expect([health.value, health.change, health.good]).toEqual(['97', '+7', true]); // 90, less 8 and plus 15
  expect([speed.value, speed.good]).toEqual(['114%', true]);
  expect([strength.value, strength.change]).toEqual(['105%', '+5%']);
});

test('a slower staff is shown as worse, though its number is higher', () => {
  const slow = statsOf(kit(build('sable', 'frost', 'stone', 'nature'))).find(s => s.name === 'Recharge')!;
  expect(slow.good).toBe(false);
  expect(slow.change.startsWith('+')).toBe(true);
});

test('what hurts less and more adds up over the three elements', () => {
  const { less, more } = guards(kit(build('arlo', 'wind', 'water', 'fire'))); // wind and water both fear storm and frost, fire resists frost
  expect(more).toContainEqual({ element: 'storm', by: 24 });
  expect(more).toContainEqual({ element: 'frost', by: 12 });
  expect(less).toContainEqual({ element: 'stone', by: 24 });
});

test('every build says how its three elements get on, whatever they are', () => {
  for (let k = 0; k < KITS; k++) {
    const l = loadout(k)!, says = bonds(l);
    expect(says.length).toBe(l.harmonies.length + l.clashes.length + 1);
    expect(says.at(-1)!.kind).toBe(l.constellation ? 'constellation' : 'chain');
    for (const s of says) expect(s.text).not.toMatch(/undefined|NaN/);
  }
});

test('the numbers of a spell are those of this build', () => {
  const l = kit(build('linden', 'fire', 'storm', 'nature'));
  expect(numbers('fire', l)).toContain(`${l.cost.fire} mana`);
  expect(l.cost.fire).not.toBe(SPECS.fire.cost);
  expect(numbers('fire')).toContain(`${SPECS.fire.cost} mana`);
  expect(numbers('barkskin', l)).not.toContain('damage,'); // it does none
});

test('the list has the character’s own four first, with one spell of each element, and the rest after', () => {
  for (let k = 0; k < KITS; k++) {
    const l = loadout(k)!, [first, second, ...none] = listed(l);
    expect(none).toEqual([]);
    expect(first.map(s => isSignature(s.id))).toEqual([true, true, true, true, false, false, false]);
    expect(second).toHaveLength(6);
    expect(new Set([...first, ...second].map(s => s.id)).size).toBe(13);
    expect(buildOf(k).elements.every(e => [...first, ...second].some(s => s.element === e))).toBe(true);
  }
});

test('every character says what they are good and bad at', () => {
  for (const c of Object.values(CHARACTERS)) expect([c.strengths.length, c.weaknesses.length, c.story.length > 20, c.style.length > 10]).toEqual([3, 3, true, true]);
});
