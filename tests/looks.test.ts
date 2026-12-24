import { expect, test } from 'vitest';
import { CHARACTERS } from '../src/game/characters';
import { kitOf, NEUTRAL } from '../src/game/loadout';
import { createTeamWorld, createWorld } from '../src/game/world';
import { ROBES } from '../src/view/models';
import { lookOf } from '../src/view/wizard-view';

const arlo = kitOf({ character: 'arlo', elements: ['fire', 'wind', 'storm'] }), linden = kitOf({ character: 'linden', elements: ['nature', 'stone', 'water'] });
const hex = (css: string) => parseInt(css.slice(1), 16);

test('alone, a wizard wears their own colours and carries a staff to match', () => {
  const w = createWorld('fight', 'golem', linden);
  expect(lookOf(w.player, w.players)).toEqual({ who: 'linden', accent: hex(CHARACTERS.linden.color), band: hex(CHARACTERS.linden.color) });
});

test('in a team, the staff carries the colour of the seat', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A', kit: linden }, { id: 2, slot: 1, name: 'B', kit: arlo }]);
  expect(lookOf(w.players[1], w.players)).toEqual({ who: 'arlo', accent: hex(CHARACTERS.arlo.color), band: ROBES[1] });
});

test('two friends who play the same character do not look the same', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 0, name: 'A', kit: linden }, { id: 2, slot: 1, name: 'B', kit: linden }, { id: 3, slot: 2, name: 'C', kit: linden }]);
  const colours = w.players.map(p => lookOf(p, w.players).accent);
  expect(new Set(colours).size).toBe(3);
});

test('a wizard without a build looks as before', () => {
  const w = createTeamWorld('fight', [{ id: 1, slot: 2, name: 'A', kit: NEUTRAL }]);
  expect(lookOf(w.player, w.players)).toEqual({ who: 'arlo', accent: ROBES[2], band: ROBES[2] });
});
