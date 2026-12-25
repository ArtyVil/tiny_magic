import type { PlaceId } from '../game/places';
import { hiss, noiseFor, playLayers, tone, type Layer } from './layers';

/** A sound that never stops: noise through a filter, which comes and goes slowly, as wind and water do. */
interface Bed {
  through: BiquadFilterType; at: number; q: number; loud: number;
  /** How many seconds it takes to come and go, how much of it goes, and how far its pitch moves with it, in parts of `at`. */
  every: number; sways: number; bends?: number;
  /** How far to the side it wanders. */
  wide?: number;
  /** How much louder it is when the place is stirred up, or that it is only heard then. */
  stirs?: number; onlyStirred?: boolean;
}
/** Something heard now and then, at a slightly different height and from another side each time. */
interface Call { every: [least: number, most: number]; layers: Layer[]; /** How far its height varies: 0.1 is up to a tenth. */ varies?: number; /** Between 0, right here, and 1, only its echo. */ far?: number; /** How often in a row, and how many seconds apart. */ again?: [most: number, apart: number] }
interface Ambience { /** Evens out how loud the places are. */ loud: number; /** How long a sound rings here in seconds, how much of it, and how muffled. */ echo: { seconds: number; loud: number; dull: number }; beds: Bed[]; calls: Call[] }

const chirp = (from: number, to: number, time: number, at = 0, loud = 0.05) => tone('sine', from, to, time, at, loud, 0.015);
const bell = (note: number, loud: number): Layer[] => [tone('sine', note, note, 3.4, 0, loud), tone('sine', note * 2.02, note * 2.02, 2.2, 0, loud * 0.5), tone('sine', note * 2.76, note * 2.76, 1.4, 0, loud * 0.35), tone('sine', note * 5.4, note * 5.4, 0.5, 0, loud * 0.15)];
const CRACKLE: Call = { every: [0.12, 1.1], layers: [hiss(3400, 1800, 0.03, 0, 0.16, 0.002)], varies: 0.5, far: 0.15, again: [4, 0.07] };
const thunder = (loud: number) => [hiss(210, 70, 3.2, 0, loud, 0.25), hiss(120, 50, 4.2, 0.7, loud * 0.9, 0.8), hiss(320, 90, 1.1, 0.25, loud * 0.5, 0.05)];

/** What each place sounds like when nobody plays or fights. */
export const AMBIENCE: Record<PlaceId, Ambience> = {
  /** Wind in dry leaves, birds, water in the star pools and the ropes of the airship. */
  training: {
    loud: 1.4, echo: { seconds: 1.6, loud: 0.3, dull: 0.45 },
    beds: [
      { through: 'bandpass', at: 2600, q: 0.5, loud: 0.03, every: 9, sways: 0.75, bends: 0.2, wide: 0.5 }, { through: 'lowpass', at: 320, q: 0.4, loud: 0.07, every: 13, sways: 0.6 },
      { through: 'bandpass', at: 1050, q: 2.2, loud: 0.011, every: 3.1, sways: 0.35, bends: 0.25, wide: 0.7 },
    ],
    calls: [
      { every: [3, 9], layers: [chirp(3100, 3900, 0.09), chirp(3900, 3300, 0.08, 0.11), chirp(3300, 4200, 0.12, 0.21)], varies: 0.15, far: 0.5, again: [3, 0.55] },
      { every: [5, 14], layers: [chirp(2350, 2350, 0.14, 0, 0.045), chirp(2790, 2790, 0.14, 0.18, 0.045), chirp(2090, 2090, 0.28, 0.36, 0.045)], varies: 0.06, far: 0.7, again: [2, 1.3] },
      { every: [7, 18], layers: Array.from({ length: 9 }, (_, i) => chirp(3600, 4300, 0.035, i * 0.055, 0.028)), varies: 0.1, far: 0.6 },
      { every: [6, 15], layers: [hiss(3800, 5200, 0.7, 0, 0.09, 0.3)], varies: 0.2, far: 0.2 },
      { every: [16, 34], layers: [tone('sawtooth', 92, 78, 0.7, 0, 0.025, 0.2), hiss(420, 300, 0.7, 0, 0.09, 0.2)], varies: 0.15, far: 0.6 },
    ],
  },
  /** High wind, steel that hums in it, flags, and embers. The closing ring of fire is heard as it comes. */
  duel: {
    loud: 1.3, echo: { seconds: 2, loud: 0.3, dull: 0.4 },
    beds: [
      { through: 'bandpass', at: 520, q: 0.9, loud: 0.09, every: 7, sways: 0.65, bends: 0.35, wide: 0.5 }, { through: 'bandpass', at: 1320, q: 22, loud: 0.05, every: 5.3, sways: 0.85, bends: 0.015, wide: 0.6 },
      { through: 'bandpass', at: 880, q: 26, loud: 0.05, every: 8.7, sways: 0.85, bends: 0.012, wide: 0.6 }, { through: 'lowpass', at: 460, q: 0.5, loud: 0.3, every: 1.7, sways: 0.35, bends: 0.3, onlyStirred: true },
    ],
    calls: [
      { ...CRACKLE, every: [0.4, 2.2] },
      { every: [4, 11], layers: [0, 0.09, 0.2, 0.29].map((at, i) => hiss(520, 260, 0.1, at, 0.16 - i * 0.03, 0.02)), varies: 0.25, far: 0.4 },
      { every: [11, 26], layers: [tone('sine', 1760, 1755, 3, 0, 0.022, 0.3), tone('sine', 2637, 2630, 2.4, 0, 0.012, 0.4), tone('sine', 4699, 4690, 1.4, 0, 0.006, 0.2)], varies: 0.02, far: 0.8 },
    ],
  },
  /** A big empty room: air that moans in the gate, sand that runs, and stone that settles. */
  golem: {
    loud: 1.35, echo: { seconds: 2.6, loud: 0.42, dull: 0.6 },
    beds: [
      { through: 'bandpass', at: 210, q: 2.6, loud: 0.2, every: 11, sways: 0.7, bends: 0.25, wide: 0.3 }, { through: 'bandpass', at: 430, q: 9, loud: 0.05, every: 7.3, sways: 0.9, bends: 0.12, wide: 0.5 },
      { through: 'highpass', at: 5200, q: 0.4, loud: 0.008, every: 6.1, sways: 0.7, wide: 0.6 },
    ],
    calls: [
      { every: [5, 13], layers: [hiss(5200, 3400, 2.2, 0, 0.06, 0.5)], varies: 0.2, far: 0.35 },
      { every: [9, 22], layers: [hiss(150, 105, 1.8, 0, 0.4, 0.5), tone('sawtooth', 58, 49, 1.6, 0.1, 0.035, 0.5)], varies: 0.2, far: 0.6 },
      { every: [14, 32], layers: [tone('sine', 96, 46, 0.5, 0, 0.2), hiss(500, 130, 0.35, 0, 0.2), hiss(2400, 1400, 0.9, 0.12, 0.04, 0.05)], varies: 0.25, far: 0.85 },
      { every: [2.5, 8], layers: [hiss(4200, 3600, 0.03, 0, 0.06, 0.003), hiss(3600, 3000, 0.025, 0.09, 0.04, 0.003)], varies: 0.4, far: 0.5, again: [3, 0.2] },
    ],
  },
  /** Lava below the floor, bubbles, embers, and old bone that creaks in the heat. */
  dragon: {
    loud: 0.9, echo: { seconds: 2.2, loud: 0.3, dull: 0.6 },
    beds: [
      { through: 'lowpass', at: 135, q: 0.8, loud: 0.42, every: 6, sways: 0.45, bends: 0.25 }, { through: 'bandpass', at: 760, q: 0.7, loud: 0.035, every: 4.3, sways: 0.6, bends: 0.3, wide: 0.5 },
      { through: 'highpass', at: 4800, q: 0.4, loud: 0.006, every: 9, sways: 0.6, wide: 0.6 },
    ],
    calls: [
      { every: [0.7, 2.6], layers: [tone('sine', 82, 190, 0.15, 0, 0.16, 0.04), hiss(420, 240, 0.09, 0.12, 0.08, 0.01)], varies: 0.45, far: 0.2, again: [3, 0.21] },
      { ...CRACKLE, every: [0.15, 1.3] },
      { every: [8, 20], layers: [tone('sawtooth', 118, 92, 0.5, 0, 0.03, 0.12), hiss(900, 500, 0.42, 0.05, 0.08, 0.1)], varies: 0.3, far: 0.5 },
      { every: [13, 30], layers: [hiss(110, 60, 3, 0, 0.6, 1), tone('sine', 44, 38, 2.6, 0, 0.16, 0.8)], varies: 0.15, far: 0.5 },
    ],
  },
  /** A blizzard that howls between the houses, four fires that still burn, ice that cracks, and a bell far below. */
  titan: {
    loud: 1.15, echo: { seconds: 2.6, loud: 0.32, dull: 0.35 },
    beds: [
      { through: 'bandpass', at: 640, q: 0.8, loud: 0.1, every: 8, sways: 0.7, bends: 0.4, wide: 0.6 }, { through: 'bandpass', at: 1080, q: 11, loud: 0.05, every: 5.7, sways: 0.92, bends: 0.2, wide: 0.7 },
      { through: 'highpass', at: 4200, q: 0.4, loud: 0.011, every: 4.4, sways: 0.6, wide: 0.6 },
    ],
    calls: [
      { ...CRACKLE, every: [0.3, 1.9] },
      { every: [6, 17], layers: [tone('triangle', 2500, 820, 0.09, 0, 0.05), hiss(5200, 2200, 0.12, 0, 0.14, 0.002), hiss(2600, 1400, 0.3, 0.06, 0.05, 0.01)], varies: 0.35, far: 0.5 },
      { every: [20, 42], layers: bell(440, 0.06), varies: 0, far: 0.92, again: [3, 2.6] },
    ],
  },
  /** A gale over a drop, thunder below, pebbles that fall and are not heard to land, and something that calls. */
  roc: {
    loud: 0.9, echo: { seconds: 2.4, loud: 0.3, dull: 0.45 },
    beds: [
      { through: 'bandpass', at: 430, q: 0.7, loud: 0.16, every: 5.1, sways: 0.65, bends: 0.45, wide: 0.6 }, { through: 'bandpass', at: 980, q: 8, loud: 0.05, every: 7.3, sways: 0.9, bends: 0.25, wide: 0.7 },
      { through: 'lowpass', at: 95, q: 0.7, loud: 0.3, every: 12, sways: 0.6 },
    ],
    calls: [
      { every: [7, 18], layers: thunder(0.42), varies: 0.2, far: 0.6 },
      { every: [15, 34], layers: [tone('triangle', 1250, 1720, 0.16, 0, 0.05, 0.03), tone('triangle', 1720, 980, 0.6, 0.15, 0.05, 0.02), tone('sawtooth', 1740, 990, 0.55, 0.16, 0.012, 0.03)], varies: 0.12, far: 0.85, again: [2, 1.1] },
      { every: [5, 13], layers: [0, 0.13, 0.22, 0.29, 0.34].map((at, i) => hiss(1700 - i * 130, 900, 0.035, at, 0.12 - i * 0.02, 0.003)), varies: 0.3, far: 0.4 },
    ],
  },
  /** A wood at night: crickets, an owl, old timber, and the wells that ring when a star falls in. */
  tree: {
    loud: 1.7, echo: { seconds: 2.4, loud: 0.36, dull: 0.55 },
    beds: [
      { through: 'bandpass', at: 1500, q: 0.4, loud: 0.024, every: 10, sways: 0.65, bends: 0.2, wide: 0.5 }, { through: 'lowpass', at: 210, q: 0.6, loud: 0.12, every: 14, sways: 0.5 },
    ],
    calls: [
      { every: [0.9, 2.4], layers: Array.from({ length: 5 }, (_, i) => tone('sine', 4450, 4420, 0.035, i * 0.048, 0.016, 0.008)), varies: 0.05, far: 0.35 },
      { every: [1.6, 5], layers: Array.from({ length: 9 }, (_, i) => tone('sine', 3720, 3700, 0.03, i * 0.036, 0.01, 0.008)), varies: 0.04, far: 0.6 },
      { every: [11, 27], layers: [tone('sine', 392, 385, 0.32, 0, 0.09, 0.07), tone('sine', 370, 392, 0.14, 0.52, 0.07, 0.04), tone('sine', 392, 349, 0.62, 0.7, 0.09, 0.08)], varies: 0.03, far: 0.75 },
      { every: [8, 19], layers: [tone('sawtooth', 74, 101, 0.75, 0, 0.032, 0.25), hiss(620, 380, 0.7, 0, 0.1, 0.25)], varies: 0.25, far: 0.45 },
      { every: [5, 13], layers: [tone('sine', 1319, 1319, 1.5, 0, 0.03), tone('sine', 1760, 1760, 1.3, 0.13, 0.024), tone('sine', 2637, 2637, 1.1, 0.27, 0.017)], varies: 0, far: 0.7 },
    ],
  },
  /** Waves in a round of arches, drops from the roof, a buoy, and something big and slow a long way out. */
  kraken: {
    loud: 0.7, echo: { seconds: 2.9, loud: 0.45, dull: 0.5 },
    beds: [
      { through: 'bandpass', at: 390, q: 0.6, loud: 0.17, every: 6.4, sways: 0.8, bends: 0.45, wide: 0.45, stirs: 1.3 }, { through: 'highpass', at: 2600, q: 0.4, loud: 0.014, every: 6.4, sways: 0.9, wide: 0.6, stirs: 1.8 },
      { through: 'lowpass', at: 105, q: 0.8, loud: 0.3, every: 13, sways: 0.5, stirs: 0.6 },
    ],
    calls: [
      { every: [0.8, 3.4], layers: [tone('sine', 950, 1650, 0.05, 0, 0.07, 0.006), tone('sine', 1650, 1250, 0.05, 0.05, 0.025, 0.006)], varies: 0.35, far: 0.65, again: [2, 0.31] },
      { every: [15, 33], layers: [tone('sine', 175, 330, 1.7, 0, 0.13, 0.6), tone('sine', 330, 147, 2.2, 1.3, 0.13, 0.5), tone('triangle', 350, 660, 1.5, 0.1, 0.02, 0.6)], varies: 0.12, far: 0.92 },
      { every: [10, 22], layers: bell(587, 0.035), varies: 0, far: 0.85, again: [2, 1.45] },
      { every: [6, 15], layers: [0, 0.12, 0.21, 0.33].map(at => tone('sine', 210, 420, 0.09, at, 0.06, 0.03)), varies: 0.35, far: 0.5 },
    ],
  },
};

/** What has to happen before the next call, and when. */
interface Waiting { call: Call; next: number }

/** The sounds of a place that nobody makes. */
export class Surroundings {
  private readonly stirred: { gain: AudioParam; bed: Bed }[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly waiting: Waiting[];
  private stir = -1;

  constructor(private readonly context: BaseAudioContext, place: PlaceId, private readonly out: AudioNode, private readonly echo: AudioNode, private readonly random: () => number = Math.random) {
    const { beds, calls } = AMBIENCE[place], from = context.currentTime;
    for (const bed of beds) this.lay(bed, from);
    this.waiting = calls.map(call => ({ call, next: from + 0.5 + random() * call.every[1] * 0.6 }));
  }

  private lay(bed: Bed, from: number) {
    const { context, random } = this, noise = context.createBufferSource(), filter = context.createBiquadFilter(), swell = context.createGain(), side = context.createStereoPanner(), stir = context.createGain();
    noise.buffer = noiseFor(context);
    noise.loop = true;
    noise.playbackRate.value = 0.9 + random() * 0.2;
    filter.type = bed.through;
    filter.frequency.value = bed.at;
    filter.Q.value = bed.q;
    swell.gain.value = bed.loud * (1 - bed.sways / 2) * Math.sqrt(Math.max(1, bed.q)); // a narrow filter lets less through
    stir.gain.value = bed.onlyStirred ? 0 : 1;
    noise.connect(filter).connect(swell).connect(side).connect(stir).connect(this.out);
    noise.start(from, random() * 6);
    this.sources.push(noise);
    const slowly = (seconds: number, much: number, ...what: AudioParam[]) => {
      const o = context.createOscillator(), depth = context.createGain();
      o.frequency.value = 1 / seconds;
      depth.gain.value = much;
      o.connect(depth);
      for (const w of what) depth.connect(w);
      o.start(from + random() * 0.01);
      this.sources.push(o);
    };
    slowly(bed.every, swell.gain.value * bed.sways / (2 - bed.sways), swell.gain);
    slowly(bed.every * 0.37, swell.gain.value * bed.sways * 0.25, swell.gain); // so that it never comes and goes quite the same way
    if (bed.bends) slowly(bed.every, bed.at * bed.bends, filter.frequency);
    if (bed.wide) slowly(bed.every * 1.7, bed.wide, side.pan);
    if (bed.stirs || bed.onlyStirred) this.stirred.push({ gain: stir.gain, bed });
  }

  /** Plays every call that is due before `until`. `stir` is how stirred up the place is, from 0 to 1. */
  step(now: number, until: number, stir: number): void {
    if (Math.abs(stir - this.stir) > 0.02) {
      this.stir = stir;
      for (const { gain, bed } of this.stirred) gain.setTargetAtTime(bed.onlyStirred ? stir : 1 + (bed.stirs ?? 0) * stir, now, 0.6);
    }
    for (const w of this.waiting) {
      if (w.next > until) continue;
      if (w.next >= now) this.call(w.call, w.next); // otherwise nobody was here to hear it
      const [least, most] = w.call.every;
      w.next = Math.max(w.next, now) + least + this.random() * (most - least);
    }
  }

  private call({ layers, varies = 0, far = 0.5, again }: Call, when: number) {
    const { context, random } = this, side = context.createStereoPanner(), near = context.createGain(), away = context.createGain(), times = again ? 1 + Math.floor(random() * again[0]) : 1;
    side.pan.value = (random() * 2 - 1) * 0.85;
    near.gain.value = 1 - far * 0.75;
    away.gain.value = 0.3 + far * 1.5;
    side.connect(near).connect(this.out);
    side.connect(away).connect(this.echo);
    const pitch = 1 + (random() * 2 - 1) * varies;
    for (let i = 0; i < times; i++) playLayers(context, side, layers, when + i * (again?.[1] ?? 0) * (0.9 + random() * 0.2), pitch * (1 + (random() * 2 - 1) * varies * 0.15));
  }

  stop(at: number): void { for (const s of this.sources) s.stop(at); }
}
