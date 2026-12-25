import type { InstrumentName } from './instruments';

/** How much is going on: 0 is calm, 1 a fight, and 2 a fight that has turned dangerous. */
export type Level = 0 | 1 | 2;

/**
 * One player of the band. It plays a tune written for a section, or the same thing in every bar:
 * a `figure` of tones of the chord, the whole chord held, or hits.
 */
export interface Member {
  plays: InstrumentName;
  loud: number;
  /** From and up to which level it plays. */
  from?: Level; upTo?: Level;
  /** -1 is left and 1 is right. */
  pan?: number;
  /** For tunes: how many octaves above the key. */
  octave?: number;
  /** Tones of the chord: 1 is its root, 3 and 5 are above it, and 8, 10 and 12 are the same an octave up. The root is the first one from `floor` up. */
  figure?: string; floor?: number;
  /** Holds the chord, with each tone as near to this note as it gets, so that chords flow into each other. */
  around?: number;
  /** Hits: X hard, x normal, o soft. */
  beat?: string;
  /** Sections it sits out. */
  rests?: string;
}
/** Bars are split by |, and each is cut evenly by what is written in it: a number is a step of the scale, ' and , an octave up and down, # and b half a step, - goes on and . is silent. */
export interface Section { /** One for each bar: the step it is built on, with M for a raised third. */ chords: string; tunes?: Record<string, string> }
export interface Piece {
  /** The first step of the scale, as a MIDI number, and the seven steps in half tones. */
  key: number; scale: readonly number[];
  /** Beats in a minute, and in a bar. */
  tempo: number; beats: number;
  sections: Record<string, Section>;
  /** The sections one after another, and then again. */
  order: string;
  band: Record<string, Member>;
}
/** A note to play. Times are in bars from the start of its bar. */
export interface Note { plays: InstrumentName; midi: number; at: number; lasts: number; loud: number; pan: number }

/** Playing gets a little faster when it gets dangerous. */
export const HASTE: Record<Level, number> = { 0: 1, 1: 1, 2: 1.06 };
export const barSeconds = (p: Piece, level: Level = 1): number => (p.beats * 60) / (p.tempo * HASTE[level]);
export const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

const barsOf = (line: string): string[][] => line.split('|').map(b => b.trim().split(/\s+/));
/** Half tones above the key of a step such as 5, 3' or #7, */
export function stepOf(scale: readonly number[], text: string): number {
  const m = /^([#b]?)([1-9])([',]*)$/.exec(text);
  if (!m) throw new Error(`“${text}” is not a step of a scale.`);
  const [, bent, step, octaves] = m, n = Number(step) - 1;
  return scale[n % 7] + (n > 6 ? 12 : 0) + (bent === '#' ? 1 : bent === 'b' ? -1 : 0) + [...octaves].reduce((s, o) => s + (o === "'" ? 12 : -12), 0);
}
/** The three tones of a chord, in half tones above the key. */
export function chordOf(scale: readonly number[], text: string): [number, number, number] {
  const m = /^([1-7])(M?)$/.exec(text);
  if (!m) throw new Error(`“${text}” is not a chord.`);
  const at = (n: number) => scale[n % 7] + (n > 6 ? 12 : 0), n = Number(m[1]) - 1, root = at(n);
  return [root, m[2] ? root + 4 : at(n + 2), at(n + 4)];
}
/** The first note of this name from `floor` up. */
const fold = (midi: number, floor: number): number => floor + ((((midi - floor) % 12) + 12) % 12);
const TONES: Record<string, [tone: number, up: number]> = { 1: [0, 0], 3: [1, 0], 5: [2, 0], 8: [0, 12], 10: [1, 12], 12: [2, 12], 15: [0, 24] };
const HITS: Record<string, number> = { X: 1, x: 0.62, o: 0.34 };

interface Sung { bar: number; at: number; lasts: number; semis: number }
const sung = new Map<string, Sung[]>();
/** The notes of a tune. A - at the start of a bar goes on with the last note of the bar before it. */
function tuneOf(p: Piece, line: string): Sung[] {
  const id = `${p.scale}/${line}`;
  let notes = sung.get(id);
  if (notes) return notes;
  sung.set(id, notes = []);
  let last: Sung | null = null;
  barsOf(line).forEach((bar, b) => bar.forEach((text, i) => {
    if (text === '-') { if (last) last.lasts += 1 / bar.length; }
    else if (text === '.') last = null;
    else notes!.push(last = { bar: b, at: i / bar.length, lasts: 1 / bar.length, semis: stepOf(p.scale, text) });
  }));
  return notes;
}

/** How many bars a piece has before it begins again, and which section and bar of it the nth is. */
const chordsOf = (s: Section): string[] => s.chords.trim().split(/\s+/);
export const barsIn = (p: Piece): number => [...p.order].reduce((sum, s) => sum + chordsOf(p.sections[s]).length, 0);
export function placeInPiece(p: Piece, n: number): { name: string; bar: number } {
  let left = n % barsIn(p);
  for (const name of p.order) {
    const bars = chordsOf(p.sections[name]).length;
    if (left < bars) return { name, bar: left };
    left -= bars;
  }
  return { name: p.order[0], bar: 0 };
}

/** Everything the band plays in the nth bar. */
export function notesIn(p: Piece, n: number, level: Level): Note[] {
  const { name, bar } = placeInPiece(p, n), section = p.sections[name], chords = chordsOf(section), chord = chordOf(p.scale, chords[bar]), notes: Note[] = [];
  for (const [who, m] of Object.entries(p.band)) {
    if (level < (m.from ?? 0) || level > (m.upTo ?? 2) || m.rests?.includes(name)) continue;
    const note = (midi: number, at: number, lasts: number, loud = 1) => notes.push({ plays: m.plays, midi, at, lasts, loud: loud * m.loud, pan: m.pan ?? 0 });
    if (m.beat) {
      const bars = barsOf(m.beat), hits = bars[n % bars.length];
      hits.forEach((h, i) => { if (HITS[h]) note(60, i / hits.length, 1 / hits.length, HITS[h]); });
    } else if (m.figure) {
      const bars = barsOf(m.figure), tones = bars[n % bars.length], root = fold(p.key + chord[0], m.floor!);
      tones.forEach((t, i) => {
        if (t === '.' || t === '-') return;
        let lasts = 1;
        while (tones[i + lasts] === '-') lasts++;
        const [tone, up] = TONES[t];
        note(root + chord[tone] - chord[0] + up, i / tones.length, lasts / tones.length, i ? 0.85 : 1);
      });
    } else if (m.around !== undefined) {
      if (bar && chords[bar - 1] === chords[bar]) continue; // it is still being held
      let lasts = 1;
      while (chords[bar + lasts] === chords[bar]) lasts++;
      for (const tone of chord) note(fold(p.key + tone, m.around - 6), 0, lasts);
    } else {
      const line = section.tunes?.[who];
      if (line) for (const s of tuneOf(p, line)) if (s.bar === bar) note(p.key + s.semis + 12 * (m.octave ?? 0), s.at, s.lasts);
    }
  }
  return notes;
}
