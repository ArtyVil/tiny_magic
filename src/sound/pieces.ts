import type { PlaceId } from '../game/places';
import type { Piece } from './notes';

/**
 * The music of each place. All of it is written for this game, and played by `instruments.ts`.
 *
 * The spells sound in C major, so every piece uses a scale that shares at least six of its seven notes with it, and spells
 * fit into the music instead of rubbing against it. One short theme runs through all of them, on the steps 3 5 1' 7.
 */
const MAJOR = [0, 2, 4, 5, 7, 9, 11], LYDIAN = [0, 2, 4, 6, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], MINOR = [0, 2, 3, 5, 7, 8, 10], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10], HIJAZ = [0, 1, 4, 5, 7, 8, 10];

export const PIECES: Record<PlaceId, Piece> = {
  /** The Rune Garden: an unhurried waltz for harp, flute and thumb piano. A drum joins in when the target fights back, and everyone runs with the lantern run. */
  training: {
    key: 60, scale: MAJOR, tempo: 92, beats: 3, order: 'ACBCE',
    sections: {
      A: { chords: '1 3 4 1 6 2 4 5', tunes: { flute: "3 - 5 - 1' - | 7 - - 5 - - | 6 - - 5 4 3 | 5 - - - - . | 1' - 7 - 6 - | 6 - - 4 - - | 4 - 6 - 1' - | 7 - - 5 - ." } },
      C: { chords: '1 3 4 1 6 2 5 1', tunes: { flute: "3 - 5 - 1' - | 7 - - 5 - - | 6 - - 5 4 3 | 5 - - - - . | 1' - 2' - 3' - | 2' - - 6 - - | 7 - 6 - 5 - | 1' - - - - ." } },
      B: { chords: '6 6 2 2 4 4 5 5', tunes: { thumbs: "6 . 1' . 3' . | 1' . 7 . 6 . | 4' . 3' . 2' . | 6 - - . . . | 4 . 6 . 1' . | 1' . 7 . 6 . | 7 - - 2' - - | 5 - - - - ." } },
      E: { chords: '4 1 2 6 4 1 5 1', tunes: { thumbs: "1' - - . . . | 5 - - . . . | 6 - - . 4 . | 3 - - . . . | 1' - - . 6 . | 5 - - . 3 . | 2 - - . 5 . | 1 - - . . ." } },
    },
    band: {
      harp: { plays: 'harp', figure: '1 5 8 10 8 5 | 1 5 10 8 5 3', floor: 48, loud: 0.4, pan: -0.45 },
      strings: { plays: 'strings', around: 62, loud: 0.13, rests: 'E' },
      flute: { plays: 'flute', octave: 1, loud: 0.5, pan: 0.12 },
      thumbs: { plays: 'thumbs', octave: 1, loud: 0.5, pan: 0.54 },
      bass: { plays: 'bass', figure: '1 - - 5 - .', floor: 36, loud: 0.34, from: 1 },
      drum: { plays: 'frame', beat: 'X . o x . o', loud: 0.42, from: 1, pan: -0.18 },
      shaker: { plays: 'shaker', beat: 'x o x o x o x o x o x o', loud: 0.42, from: 2, pan: 0.63 },
      wood: { plays: 'wood', beat: '. . x . . x | . x . . x x', loud: 0.38, from: 2, pan: -0.72 },
    },
  },

  /** The Circle of Blades: big drums, running strings and a horn that carries the theme like a banner. */
  duel: {
    key: 62, scale: DORIAN, tempo: 126, beats: 4, order: 'ABACAB',
    sections: {
      A: { chords: '1 1 4 7 1 1 3 7', tunes: { horn: "3 - 5 - 1' - - - | 7 - 5 - - - . . | 6 - 5 - 4 - 6 - | 7 - - - 2' - - - | 3 - 5 - 1' - - - | 3' - 2' - 1' - - - | 5' - 3' - 7 - 5 - | 4' - - - 2' - - -" } },
      B: { chords: '3 7 1 1 3 7 4 5', tunes: { zither: "5 . 7 . 3' . 2' . | 2' . 4' . 2' . 7 . | 1' . 3' . 5 - . . | . . 5 . 1' . 3' . | 5' . 3' . 7 . 3' . | 4' . 2' . 7 . 2' . | 6 - - . 1' - - . | 2' - - . 7 - - ." } },
      C: { chords: '1 1 4 4 1 1 7 5', tunes: { zither: "1' . . . . . 5 . | . . 1' . . . . . | 6 . . . . . 4 . | . . 6 . . . . . | 1' . . . . . 3' . | . . 1' . . . 5 . | 7 . . . 2' . . . | 5 . . . 7 . . ." } },
    },
    band: {
      bows: { plays: 'bows', figure: '1 1 8 1 5 1 8 5 | 1 1 8 1 5 8 10 8', floor: 45, loud: 0.27, from: 1, pan: -0.36 },
      horn: { plays: 'horn', loud: 0.44, from: 1, pan: 0.18 },
      zither: { plays: 'zither', octave: 1, loud: 0.44, pan: 0.54 },
      harp: { plays: 'harp', figure: '1 - 5 - 8 - 5 -', floor: 50, loud: 0.38, upTo: 0 },
      strings: { plays: 'strings', around: 60, loud: 0.13 },
      bass: { plays: 'bass', figure: '1 - 1 . 5 - 1 .', floor: 33, loud: 0.38, from: 1 },
      taiko: { plays: 'taiko', beat: 'X . . x . . x . | X . . x x . x x', loud: 0.6, from: 1 },
      sticks: { plays: 'wood', beat: '. . x . . . x . | . . x . . x x .', loud: 0.35, from: 1, pan: 0.72 },
      tom: { plays: 'tom', beat: '. . o o . . x o . o x . x o x x', loud: 0.42, from: 2, pan: -0.63 },
      shaker: { plays: 'shaker', beat: 'x o o x o o x o x o o x o o x o', loud: 0.42, from: 2, pan: 0.54 },
      choir: { plays: 'choir', around: 67, loud: 0.14, from: 2 },
    },
  },

  /** The Buried Hall: an oud and a reed flute over a frame drum, as if the feast went on under the sand. */
  golem: {
    key: 52, scale: HIJAZ, tempo: 98, beats: 4, order: 'ABAC',
    sections: {
      A: { chords: '1 1 2 1 1 4 2 1', tunes: { oud: "3 4 5 - 4 3 2 - | 1 - - . 5 4 3 - | 4 5 6 - 5 4 2 - | 3 - 2 - 1 - - - | 5 6 7 - 6 5 4 5 | 4 - 6 - 1' - - - | 6 7 6 5 4 5 4 2 | 1 - - - . . . ." } },
      B: { chords: '1 7 2 1 4 4 2 1', tunes: { reed: "3 - 5 - 1' - - - | 7 - - - 4 - - - | 6 - 5 - 4 - - - | 5 - - - - - . . | 1' - - - 2' - 1' - | 6 - - - 4 - - - | 4 - 3 - 2 - - - | 1 - - - - - - ." } },
      C: { chords: '1 1 1 1 2 2 7 1', tunes: { oud: "1 1 . 1 . 1 2 1 | 1 1 . 1 . 3 2 1 | 1 1 . 1 . 1 2 1 | 5 4 3 4 3 2 1 - | 2 2 . 2 . 2 3 2 | 2 2 . 2 . 4 3 2 | 7, 1 2 4 3 2 1 2 | 1 - - - . . . ." } },
    },
    band: {
      oud: { plays: 'oud', octave: 0, loud: 0.5, pan: -0.15 },
      reed: { plays: 'flute', octave: 1, loud: 0.5, pan: 0.36 },
      drone: { plays: 'strings', around: 50, loud: 0.13 },
      bass: { plays: 'bass', figure: '1 - . 1 - . 5 .', floor: 40, loud: 0.38, from: 1 },
      dum: { plays: 'frame', beat: 'X . . . X . . . | X . . . X . x .', loud: 0.72, from: 1 },
      tek: { plays: 'tek', beat: '. x . x . . x . | . x . x . o x o', loud: 0.45, from: 1, pan: 0.45 },
      taiko: { plays: 'taiko', beat: 'X . . . . . X . | X . . x . . X .', loud: 0.54, from: 2 },
      shaker: { plays: 'shaker', beat: 'x o o o x o o o x o o o x o x o', loud: 0.39, from: 2, pan: -0.63 },
      choir: { plays: 'choir', around: 56, loud: 0.14, from: 2 },
    },
  },

  /** The Elder's Bones: war drums in threes and twos, low horns, and a choir for what lies here. */
  dragon: {
    key: 47, scale: PHRYGIAN, tempo: 112, beats: 4, order: 'ABAC',
    sections: {
      A: { chords: '1 1 2 1 6 7 2 1', tunes: { horn: "1 - - 1 3 - 2 - | 1 - - - . . . . | 4 - - 4 6 - 5 - | 3 - - - 1 - - - | 3 - 5 - 1' - - - | 7 - - - 2' - - - | 6 - 4 - 2 - - - | 1 - - - - - . ." } },
      B: { chords: '6 6 7 7 1 1 2 2', tunes: { singers: "1' - - - | 3' - 1' - | 2' - - - | 7 - 4 - | 5 - - - | 3 - 5 - | 6 - - - | 4 - 2 -" } },
      C: { chords: '1 2 1 2 1 2 6 2', tunes: { horn: ". . . . 1 - 1 - | 2 - - - . . . . | . . . . 3 - 1 - | 2 - - - . . . . | . . . . 5 - 3 - | 4 - - - . . . . | 1' - - - 6 - - - | 4 - - - 2 - - -" } },
    },
    band: {
      bows: { plays: 'bows', figure: '1 . 1 1 . 1 8 5 | 1 . 1 1 . 1 5 3', floor: 42, loud: 0.3, from: 1, pan: -0.36 },
      horn: { plays: 'horn', octave: 1, loud: 0.44, from: 1, pan: 0.22 },
      singers: { plays: 'choir', octave: 1, loud: 0.42 },
      strings: { plays: 'strings', around: 57, loud: 0.15 },
      harp: { plays: 'harp', figure: '1 - 5 - 8 - - -', floor: 47, loud: 0.4, upTo: 0 },
      bass: { plays: 'bass', figure: '1 - - 1 - - 1 -', floor: 33, loud: 0.4, from: 1 },
      taiko: { plays: 'taiko', beat: 'X . . X . . x . | X . . X . . x x', loud: 0.68, from: 1 },
      anvil: { plays: 'anvil', beat: '. . . . x . . . | . . . . x . . o', loud: 0.2, from: 1, pan: 0.72 },
      tom: { plays: 'tom', beat: '. . x o . . x o . . x o x o x x', loud: 0.45, from: 2, pan: -0.63 },
      wall: { plays: 'choir', around: 62, loud: 0.14, from: 2 },
    },
  },

  /** The Last Hearth: small bells over snow, the choir of an empty village, and slow, heavy steps below. */
  titan: {
    key: 57, scale: MINOR, tempo: 84, beats: 4, order: 'ABAC',
    sections: {
      A: { chords: '1 6 3 7 1 6 4 5', tunes: { bells: "3 - 5 - 1' - 7 - | 6 - - - 5 - 3 - | 5 - - - 7 - 5 - | 4 - - - 2 - - - | 3 - 5 - 1' - 2' - | 3' - - - 1' - 6 - | 4' - 3' - 1' - 6 - | 5 - - - - - . ." } },
      B: { chords: '6 3 4 1 6 3 5 5M', tunes: { singers: "1' - - 6 | 5 - 7 - | 6 - 4 - | 3 - - - | 1' - 3' - | 5' - 3' - | 2' - 7 - | 2' - #7 -" } },
      C: { chords: '1 1 6 6 1 1 4 5', tunes: { bells: "1' - - - . . 5 - | . . . . 3' - - - | 1' - - - . . 6 - | . . . . 3' - - - | 5' - - - . . 3' - | . . 1' - . . 5 - | 6 - - - . . 4 - | 5 - - - 7 - - -" } },
    },
    band: {
      bells: { plays: 'bells', octave: 1, loud: 0.5, pan: 0.36 },
      singers: { plays: 'choir', octave: 0, loud: 0.42 },
      strings: { plays: 'strings', around: 60, loud: 0.16 },
      harp: { plays: 'harp', figure: '1 5 8 10 12 10 8 5', floor: 45, loud: 0.27, upTo: 0, pan: -0.54 },
      bows: { plays: 'bows', figure: '1 1 1 5 1 1 8 1 1 5 1 1 | 1 1 1 5 1 1 8 5 1 10 8 5', floor: 45, loud: 0.26, from: 1, pan: -0.45 },
      bass: { plays: 'bass', figure: '1 - - 1 - - 5 -', floor: 33, loud: 0.4, from: 1 },
      taiko: { plays: 'taiko', beat: 'X . . . x . . . | X . . x x . . .', loud: 0.68, from: 1 },
      shaker: { plays: 'shaker', beat: 'x . o x . o x . o x . o', loud: 0.36, from: 1, pan: 0.63 },
      tom: { plays: 'tom', beat: '. . . x . o . . . x o x', loud: 0.45, from: 2, pan: -0.54 },
      horn: { plays: 'horn', figure: '1 - - - 5 - - -', floor: 45, loud: 0.32, from: 2, pan: 0.27 },
    },
  },

  /** The Broken Stair: strings that gallop in threes up a stair that isn't there, with a flute riding the wind. */
  roc: {
    key: 52, scale: MINOR, tempo: 132, beats: 4, order: 'ABACAB',
    sections: {
      A: { chords: '1 1 6 6 3 7 6 1', tunes: { flute: "3 - - 5 - - 1' - - - - - | 7 - - 5 - - - - - . . . | 6 - - 5 - 3 1 - - - - - | 3 - - 5 - - 6 - - - - - | 5 - - 7 - - 3' - - 2' - - | 2' - - 7 - - 4 - - - - - | 1' - - 6 - - 3 - - 6 - - | 5 - - - - - . . . . . ." } },
      B: { chords: '3 7 1 1 3 7 6 7', tunes: { horn: "3' - - - - - 2' - - 7 - - | 2' - - - - - 4 - - - - - | 5 - - 3 - - 5 - - 1' - - | 5 - - - - - - - - . . . | 5 - - 7 - - 3' - - - - - | 4' - - 2' - - 7 - - - - - | 6 - - 1' - - 3' - - - - - | 2' - - - - - - - - . . ." } },
      C: { chords: '1 7 1 7 1 7 6 7', tunes: { flute: "5 5 5 7 - - 5 - - . . . | 4 4 4 7 - - 4 - - . . . | 5 5 5 1' - - 5 - - . . . | 4 4 4 2' - - 7 - - . . . | 3' 2' 1' 5 - - 3 - - . . . | 2' 7 4 7 - - 2 - - . . . | 1' - - 3' - - 5' - - 3' - - | 4' - - - - - 2' - - - - -" } },
    },
    band: {
      bows: { plays: 'bows', figure: '1 5 8 1 5 8 1 5 8 10 8 5 | 1 5 8 1 5 8 10 8 5 8 5 3', floor: 52, loud: 0.24, from: 1, pan: -0.45 },
      flute: { plays: 'flute', octave: 1, loud: 0.5, pan: 0.12 },
      horn: { plays: 'horn', octave: 0, loud: 0.44, pan: 0.09 },
      strings: { plays: 'strings', around: 62, loud: 0.15 },
      harp: { plays: 'harp', figure: '1 - - 5 - - 8 - - 10 - -', floor: 52, loud: 0.34, upTo: 0, pan: -0.45 },
      bass: { plays: 'bass', figure: '1 - - . . 1 5 - - . . 1', floor: 36, loud: 0.38, from: 1 },
      tom: { plays: 'tom', beat: 'X . . x . o x . . x . o', loud: 0.5, from: 1 },
      tek: { plays: 'tek', beat: '. . o . . x . . o . . x | . . o . . x . o x . o x', loud: 0.38, from: 1, pan: 0.63 },
      taiko: { plays: 'taiko', beat: 'X . . . . . X . . . . . | X . . . . x X . . x . .', loud: 0.58, from: 2 },
      choir: { plays: 'choir', around: 67, loud: 0.14, from: 2 },
    },
  },

  /** The Elder Roots: wood on wood, a thumb piano for the stars in the wells, and something old and deep that hums along. */
  tree: {
    key: 53, scale: LYDIAN, tempo: 100, beats: 4, order: 'ABAC',
    sections: {
      A: { chords: '1 2 1 2 3 6 2 1', tunes: { thumbs: "3 - 5 - 1' - 7 - | 4 - - - 6 - - - | 5 - - - 3 - 1 - | 2 - - - 4 - - - | 3 - 5 - 7 - - - | 1' - - - 6 - - - | 6 - 4 - 2 - 4 - | 5 - - - - - . ." } },
      B: { chords: '6 6 2 2 3 3 1 1', tunes: { horn: "6, - - - 1 - 7, - | 6, - - - 3 - - - | 4 - - - 6 - 5 - | 4 - - - 2 - - - | 5 - - - 7 - 6 - | 5 - - - 3 - - - | 1 - 3 - 5 - 4 - | 3 - - - - - . ." } },
      C: { chords: '1 2 1 2 6 3 2 2', tunes: { thumbs: "1' . . 5 . . 3 . | 2' . . 6 . . 4 . | 1' . . 5 . . 7 . | 2' . . 6 . . 4' . | 3' . 1' . 6 . 1' . | 7 . 5 . 3 . 5 . | 4 . 6 . 2' . 6 . | 4 - - - . . . ." } },
    },
    band: {
      marimba: { plays: 'marimba', figure: '1 5 3 8 5 10 8 5 | 1 3 5 8 10 8 5 3', floor: 48, loud: 0.34, pan: -0.45 },
      thumbs: { plays: 'thumbs', octave: 1, loud: 0.5, pan: 0.45 },
      horn: { plays: 'horn', octave: 0, loud: 0.44 },
      strings: { plays: 'strings', around: 60, loud: 0.13 },
      hum: { plays: 'choir', around: 53, loud: 0.14 },
      bass: { plays: 'bass', figure: '1 - . 5 - . 1 -', floor: 34, loud: 0.4, from: 1 },
      logs: { plays: 'tom', beat: 'X . . x . x . . | X . x . . x . x', loud: 0.55, from: 1 },
      wood: { plays: 'wood', beat: '. x . . x . x . | . x . x . . x .', loud: 0.4, from: 1, pan: 0.72 },
      run: { plays: 'marimba', figure: '. 8 . 10 . 8 . 12 . 10 . 8 . 10 . 5', floor: 60, loud: 0.26, from: 2, pan: 0.54 },
      taiko: { plays: 'taiko', beat: 'X . . . . . x . | X . . x . . X .', loud: 0.58, from: 2 },
      shaker: { plays: 'shaker', beat: 'o x o x o x o x o x o x o x x x', loud: 0.39, from: 2, pan: -0.63 },
    },
  },

  /** The Drowned Rotunda: a slow song of the sea in twelve, with a squeezebox that rocks and a choir under the water. */
  kraken: {
    key: 50, scale: MINOR, tempo: 92, beats: 4, order: 'ABAC',
    sections: {
      A: { chords: '1 1 6 3 4 1 5M 5M', tunes: { fiddle: "3 - - 5 - - 1' - - 7 - - | 5 - - - - 4 3 - - . . . | 6 - - 1' - - 3' - - 1' - - | 7 - - 5 - - - - - . . . | 4' - - 3' - - 1' - - 6 - - | 5 - - 3 - - 1 - - - - - | 2 - - 4 - - 3 - - 2 - - | #7, - - - - - 5, - - . . ." } },
      B: { chords: '6 7 1 1 6 7 5M 5M', tunes: { singers: "1' - 6 - | 2' - 7 - | 5 - - - | 3 - 5 - | 3' - 1' - | 4' - 2' - | 5' - 2' - | #7 - - -" } },
      C: { chords: '1 6 1 6 4 4 5M 5M', tunes: { chimes: "1' - - - - - . . . 5 - - | . . . . . . 3' - - - - - | 1' - - - - - . . . 5 - - | . . . . . . 6 - - - - - | 4 - - - - - . . . 6 - - | . . . . . . 1' - - - - - | 2' - - - - - . . . 5 - - | #7 - - - - - - - - - - -" } },
    },
    band: {
      harp: { plays: 'harp', figure: '1 - - 5 - - 8 - - 5 - -', floor: 50, loud: 0.36, pan: -0.45 },
      fiddle: { plays: 'reed', octave: 1, loud: 0.42, pan: 0.27 },
      singers: { plays: 'choir', octave: 0, loud: 0.42 },
      chimes: { plays: 'chimes', octave: 1, loud: 0.45, pan: 0.54 },
      strings: { plays: 'strings', around: 58, loud: 0.16 },
      bass: { plays: 'bass', figure: '1 - - . . . 5 - - . . 1', floor: 34, loud: 0.42, from: 1 },
      squeeze: { plays: 'squeeze', figure: '. . . 3 . 3 . . . 3 . 3', floor: 50, loud: 0.15, from: 1, pan: -0.54 },
      squeezeToo: { plays: 'squeeze', figure: '. . . 5 . 5 . . . 5 . 5', floor: 50, loud: 0.15, from: 1, pan: -0.54 },
      barrel: { plays: 'taiko', beat: 'X . . . . . x . . . . o', loud: 0.64, from: 1 },
      tek: { plays: 'tek', beat: '. . . x . o . . . x . o', loud: 0.35, from: 1, pan: 0.63 },
      bows: { plays: 'bows', figure: '1 1 8 1 1 5 1 1 8 5 3 1', floor: 38, loud: 0.27, from: 2, pan: 0.36 },
      tom: { plays: 'tom', beat: '. . x . x x . . x . x x', loud: 0.45, from: 2, pan: -0.54 },
    },
  },
};
