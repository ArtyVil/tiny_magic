import type { PlaceId } from '../game/places';
import { AMBIENCE, Surroundings } from './ambience';
import { Band } from './instruments';
import { barSeconds, notesIn, type Level, type Note } from './notes';
import { PIECES } from './pieces';

/** What is to be heard. */
export interface Scene {
  place: PlaceId; level: Level;
  /** How stirred up the place itself is, from 0 to 1: the ring of fire, or the tide. */
  stir: number;
  /** Heard as if through a door, while a menu covers a fight. */
  muffled: boolean;
}

/** Notes are handed over this many seconds before they are heard, so a picture that takes long to draw never makes the music stumble. */
const AHEAD = 0.45;
const COMES = 0.5, GOES = 0.55, OPEN = 18_000, SHUT = 620;

/** The sound of a room: noise that dies away, duller the later it is. */
function room(context: BaseAudioContext, seconds: number, dull: number, random: () => number): AudioBuffer {
  const rate = context.sampleRate, n = Math.ceil(rate * seconds), sound = context.createBuffer(2, n, rate);
  for (const channel of [0, 1]) {
    const d = sound.getChannelData(channel);
    for (let i = 0, low = 0; i < n; i++) {
      const t = i / n;
      low += (random() * 2 - 1 - low) * (1 - dull * (0.5 + t * 0.5));
      d[i] = low * Math.exp(-6 * t) * Math.min(1, i / (rate * 0.012));
    }
  }
  return sound;
}

/** The band and the surroundings of one place. When the place changes, one of these fades as the next begins. */
class Stage {
  /** Everything that is heard of it, the band by itself, and what is around it. */
  private readonly all: GainNode;
  private readonly tunes: GainNode;
  private readonly around: GainNode;
  private readonly echoes: GainNode;
  private readonly echo: ConvolverNode;
  private readonly surroundings: Surroundings;
  private bar = 0;
  private next: number;
  private waiting: { note: Note; at: number; lasts: number }[] = [];

  constructor(private readonly context: BaseAudioContext, readonly place: PlaceId, out: AudioNode, private readonly band: Band, private readonly random: () => number, private readonly busy: number) {
    const { seconds, loud, dull } = AMBIENCE[place].echo, now = context.currentTime, send = context.createGain();
    [this.all, this.tunes, this.around, this.echoes] = Array.from({ length: 4 }, () => context.createGain());
    this.echo = context.createConvolver(); // one for both, since it is the most work of all of this
    this.echo.buffer = room(context, seconds, dull, random);
    send.gain.value = loud;
    this.tunes.connect(this.all);
    this.tunes.connect(send).connect(this.echo);
    this.around.connect(this.all);
    this.echoes.connect(this.echo);
    this.echo.connect(this.all).connect(out);
    this.all.gain.setValueAtTime(0, now);
    this.all.gain.setTargetAtTime(1, now, COMES);
    this.surroundings = new Surroundings(context, place, this.around, this.echoes, random);
    this.next = now + 0.25;
  }

  level(music: number, around: number, how = 0.05): void {
    const now = this.context.currentTime;
    this.tunes.gain.setTargetAtTime(music, now, how);
    for (const g of [this.around.gain, this.echoes.gain]) g.setTargetAtTime(around * AMBIENCE[this.place].loud, now, how);
  }

  step(level: Level, stir: number): void {
    const now = this.context.currentTime, until = now + AHEAD, piece = PIECES[this.place], from = performance.now();
    if (this.next < now) { this.next = now + 0.05; this.waiting = []; } // the page was hidden, and drew nothing
    while (this.next < until) {
      const seconds = barSeconds(piece, level);
      for (const note of notesIn(piece, this.bar, level)) this.waiting.push({ note, at: this.next + note.at * seconds, lasts: note.lasts * seconds });
      this.waiting.sort((a, b) => a.at - b.at);
      this.next += seconds;
      this.bar++;
    }
    // The first time an instrument plays a note, its sound is worked out. The rest waits for the next picture then.
    while (this.waiting.length && this.waiting[0].at < until && performance.now() - from < this.busy) {
      const { note, at, lasts } = this.waiting.shift()!, { random } = this;
      if (at < now - 0.1) continue;
      this.band.play(note.plays, note.midi, Math.max(now, at + (random() - 0.5) * 0.014), lasts, note.loud * (0.9 + random() * 0.2), note.pan, this.tunes); // nobody plays quite like a machine
    }
    this.surroundings.step(now, until, stir);
  }

  leave(): void {
    const { gain } = this.all, now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, GOES);
    this.surroundings.stop(now + GOES * 7);
    setTimeout(() => { for (const n of [this.all, this.echo]) n.disconnect(); }, GOES * 8000);
  }
}

/** Plays the music and the surroundings of whichever place is on screen. */
export class Score {
  private readonly door: BiquadFilterNode;
  private readonly band: Band;
  private stage: Stage | null = null;
  private loud = [1, 1];
  private muffled = false;

  /** `busy` is how many milliseconds of a picture it may take. */
  constructor(private readonly context: BaseAudioContext, out: AudioNode, private readonly random: () => number = Math.random, private readonly busy = 3) {
    this.door = context.createBiquadFilter();
    this.door.type = 'lowpass';
    this.door.frequency.value = OPEN;
    this.door.Q.value = 0.5;
    this.door.connect(out);
    this.band = new Band(context, random);
  }

  /** How loud the music and the surroundings are. */
  level(music: number, around: number): void {
    this.loud = [music, around];
    this.stage?.level(music, around);
  }

  /** Call this for every picture. */
  step({ place, level, stir, muffled }: Scene): void {
    const { context } = this;
    if (this.stage?.place !== place) {
      this.stage?.leave();
      this.stage = new Stage(context, place, this.door, this.band, this.random, this.busy);
      this.stage.level(this.loud[0], this.loud[1], 0.001);
    }
    if (muffled !== this.muffled) {
      this.muffled = muffled;
      this.door.frequency.setTargetAtTime(muffled ? SHUT : OPEN, context.currentTime, 0.12);
    }
    this.stage!.step(level, stir);
  }
}
