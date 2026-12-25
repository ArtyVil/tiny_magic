import { describe, expect, test } from 'vitest';
import type { PlaceId } from '../src/game/places';
import { createDuel, createWorld } from '../src/game/world';
import { AMBIENCE } from '../src/sound/ambience';
import { levelOf, sceneOf, stirOf } from '../src/sound/mood';
import { barsIn, barSeconds, chordOf, notesIn, placeInPiece, stepOf, type Level, type Piece } from '../src/sound/notes';
import { PIECES } from '../src/sound/pieces';

const PLACES = Object.keys(PIECES) as PlaceId[], LEVELS: Level[] = [0, 1, 2], MAJOR = [0, 2, 4, 5, 7, 9, 11];
const bars = (line: string) => line.split('|').map(b => b.trim().split(/\s+/));

test('steps and chords are read as written', () => {
  expect(['1', '5', "1'", '7,', '#4', 'b3', "3''"].map(s => stepOf(MAJOR, s))).toEqual([0, 7, 12, -1, 6, 3, 28]);
  expect(chordOf(MAJOR, '1')).toEqual([0, 4, 7]);
  expect(chordOf(MAJOR, '6')).toEqual([9, 12, 16]);
  expect(chordOf([0, 2, 3, 5, 7, 8, 10], '5M')).toEqual([7, 11, 14]); // the raised third that leads home
  expect(() => stepOf(MAJOR, 'x')).toThrow('not a step');
});

test('a note is held over - and over the end of a bar, and . is silent', () => {
  const p: Piece = { key: 60, scale: MAJOR, tempo: 60, beats: 4, order: 'A', sections: { A: { chords: '1 1', tunes: { a: '1 - . 3 | - - 5 .' } } }, band: { a: { plays: 'flute', loud: 1 } } };
  expect(notesIn(p, 0, 0).map(n => [n.midi, n.at, n.lasts])).toEqual([[60, 0, 0.5], [64, 0.75, 0.75]]);
  expect(notesIn(p, 1, 0).map(n => [n.midi, n.at, n.lasts])).toEqual([[67, 0.5, 0.25]]);
  expect(notesIn(p, 2, 0)).toEqual(notesIn(p, 0, 0)); // and round again
});

test('a held chord moves as little as it can, and is not struck again while it stays', () => {
  const p: Piece = { key: 60, scale: MAJOR, tempo: 60, beats: 4, order: 'A', sections: { A: { chords: '1 1 4' } }, band: { a: { plays: 'strings', around: 64, loud: 1 } } };
  expect(notesIn(p, 0, 0).map(n => [n.midi, n.lasts])).toEqual([[60, 2], [64, 2], [67, 2]]);
  expect(notesIn(p, 1, 0)).toEqual([]);
  expect(notesIn(p, 2, 0).map(n => n.midi).sort()).toEqual([60, 65, 69]);
});

describe.each(PLACES)('the music of %s', place => {
  const p = PIECES[place];

  test('is written out in full: every tune has a bar for each chord, in parts the beat can be cut into', () => {
    for (const [name, s] of Object.entries(p.sections)) {
      const chords = s.chords.split(' ');
      expect(chords).toHaveLength(8);
      for (const [who, line] of Object.entries(s.tunes ?? {})) {
        expect(p.band[who], `${name}: ${who} is in the band`).toBeDefined();
        expect(bars(line), `${name}: ${who}`).toHaveLength(8);
        for (const b of bars(line)) expect([p.beats, p.beats * 2, p.beats * 3, p.beats * 4], `${name}: ${b.join(' ')}`).toContain(b.length);
      }
    }
    for (const s of Object.keys(p.sections)) expect(p.order).toContain(s);
    expect(barsIn(p) * barSeconds(p)).toBeGreaterThan(55); // seconds before it comes round again
  });

  test('begins every bar of a tune on a note of its chord or its seventh, unless it was already sounding', () => {
    for (const s of Object.values(p.sections)) for (const line of Object.values(s.tunes ?? {})) bars(line).forEach((b, i) => {
      if (/^[.-]$/.test(b[0])) return;
      const chord = chordOf(p.scale, s.chords.split(' ')[i]);
      const fits = [...chord, chord[0] + 10].map(n => n % 12);
      expect(fits, `bar ${i + 1}: ${b.join(' ')}`).toContain((stepOf(p.scale, b[0]) + 12) % 12);
    });
  });

  test('stays where the instruments sound good, is never silent, and gets fuller', () => {
    const count = [0, 0, 0];
    for (const level of LEVELS) for (let n = 0; n < barsIn(p); n++) {
      const notes = notesIn(p, n, level);
      count[level] += notes.length;
      if (level) expect(notes.length, `bar ${n + 1} at ${level}`).toBeGreaterThan(5);
      for (const note of notes) {
        expect(note.midi, `${note.plays} in bar ${n + 1}`).toBeGreaterThanOrEqual(note.plays === 'bass' ? 31 : 38);
        expect(note.midi, `${note.plays} in bar ${n + 1}`).toBeLessThanOrEqual(['flute', 'thumbs', 'bells', 'chimes', 'zither', 'marimba'].includes(note.plays) ? 93 : 84);
        expect(note.at).toBeLessThan(1);
        expect(note.lasts).toBeGreaterThan(0);
      }
    }
    expect(count[0]).toBeGreaterThan(barsIn(p)); // something plays when it is calm, too
    expect(count[1]).toBeGreaterThan(count[0]);
    expect(count[2]).toBeGreaterThan(count[1]);
  });

  test('fits the spells, which sound in C major, and has the theme in it', () => {
    const notes = p.scale.map(s => (p.key + s) % 12);
    expect(notes.filter(n => MAJOR.includes(n)).length).toBeGreaterThanOrEqual(6);
    const lines = Object.values(p.sections).flatMap(s => Object.values(s.tunes ?? {})).map(l => l.replace(/[-|.]/g, ' ').replace(/\s+/g, ' '));
    expect(lines.some(l => l.includes("3 5 1' 7"))).toBe(true);
  });

  test('has surroundings that go on, and some that come and go', () => {
    const { beds, calls, echo } = AMBIENCE[place];
    expect(beds.length).toBeGreaterThan(1);
    expect(calls.length).toBeGreaterThan(2);
    expect(echo.seconds).toBeLessThanOrEqual(3.5); // longer ones are a lot of work
    for (const c of calls) {
      expect(c.every[0]).toBeLessThan(c.every[1]);
      for (const l of c.layers) expect(l.rise ?? 0.01, 'a sound is louder before it fades').toBeLessThan(l.time);
    }
  });
});

test('no two places share a scale, or keep the same time', () => {
  expect(new Set(PLACES.map(p => `${PIECES[p].key % 12} ${PIECES[p].scale}`)).size).toBe(PLACES.length);
  expect(new Set(PLACES.map(p => PIECES[p].tempo * 10 + PIECES[p].beats)).size).toBeGreaterThanOrEqual(PLACES.length - 1);
});

test('the first section comes first, and the order is kept', () => {
  const p = PIECES.training;
  expect([0, 7, 8, 16, 40].map(n => placeInPiece(p, n))).toEqual([{ name: 'A', bar: 0 }, { name: 'A', bar: 7 }, { name: 'C', bar: 0 }, { name: 'B', bar: 0 }, { name: 'A', bar: 0 }]);
});

test('practice is calm, a target that fights back is a fight, and a lantern run is urgent', () => {
  const w = createWorld('practice');
  expect(levelOf(w, false)).toBe(0);
  expect(levelOf(w, true)).toBe(2);
  w.land.drill = 'sparring';
  expect(levelOf(w, false)).toBe(1);
});

test('a boss below half health is dangerous, and a fight that is over is calm', () => {
  const w = createWorld('fight', 'dragon');
  expect(levelOf(w, false)).toBe(1);
  w.golem!.hp = w.golem!.maxHp / 2;
  expect(levelOf(w, false)).toBe(2);
  for (const phase of ['won', 'lost'] as const) expect(levelOf({ ...w, phase }, false)).toBe(0);
});

test('the ring of fire and the tide stir up their places', () => {
  const duel = createDuel([{ id: 1, slot: 0, name: 'Ada' }, { id: 2, slot: 1, name: 'Grace' }], 0);
  expect([levelOf(duel, false), stirOf(duel)]).toEqual([1, 0]);
  duel.land.safe = 10;
  expect(levelOf(duel, false)).toBe(2);
  expect(stirOf(duel)).toBeGreaterThan(0.3);
  duel.land.safe = 4.5;
  expect(stirOf(duel)).toBeCloseTo(1);
  const sea = createWorld('fight', 'kraken');
  sea.golem!.tide = 0;
  expect(stirOf(sea)).toBe(0);
  sea.golem!.tide = 3;
  expect(stirOf(sea)).toBe(1);
});

test('a menu over a fight muffles it, but the title, the lobby and the result do not', () => {
  const fight = createWorld('fight', 'roc'), practice = createWorld('practice');
  expect(sceneOf(fight, false, true, true)).toMatchObject({ place: 'roc', muffled: true });
  expect(sceneOf(fight, false, false, true).muffled).toBe(false);
  expect(sceneOf(practice, false, true, true)).toMatchObject({ place: 'training', muffled: false }); // the title: nothing has begun
  practice.time = 5;
  expect(sceneOf(practice, false, true, true).muffled).toBe(true);
  expect(sceneOf(practice, false, true, false).muffled).toBe(false); // the lobby, where friends practise behind the menu
  expect(sceneOf({ ...fight, phase: 'won' }, false, true, true).muffled).toBe(false);
});
