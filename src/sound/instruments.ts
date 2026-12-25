import { noiseFor } from './layers';
import { hertz } from './notes';

/** Plucked and struck instruments, which are worked out once for a note and then replayed, and those that sing for as long as a note lasts. */
type Plucked = 'harp' | 'oud' | 'zither';
type Struck = 'bells' | 'chimes' | 'thumbs' | 'marimba' | 'anvil';
type Drum = 'taiko' | 'tom' | 'frame' | 'tek' | 'shaker' | 'wood';
type Sung = 'flute' | 'reed' | 'horn' | 'strings' | 'bows' | 'choir' | 'bass' | 'squeeze';
export type InstrumentName = Plucked | Struck | Drum | Sung;

/** A string that is plucked: how long it rings, how bright it starts, how fast the brightness goes, and where along it the finger is. */
const STRINGS: Record<Plucked, { rings: number; bright: number; dulls: number; finger: number }> = {
  harp: { rings: 2.6, bright: 0.28, dulls: 0.5, finger: 0.4 }, oud: { rings: 1.5, bright: 0.55, dulls: 0.42, finger: 0.17 }, zither: { rings: 1.9, bright: 0.85, dulls: 0.3, finger: 0.11 },
};
/** Something that is struck: how high each overtone is, how loud, and how many seconds it takes to fade to a third. */
const OVERTONES: Record<Struck, [ratio: number, loud: number, fades: number][]> = {
  bells: [[1, 1, 0.7], [2, 0.3, 0.5], [4.07, 0.45, 0.2], [6.9, 0.22, 0.09]],
  chimes: [[1, 0.8, 1.5], [2, 0.6, 1.1], [2.76, 0.45, 0.8], [4.1, 0.35, 0.5], [5.43, 0.25, 0.3], [0.5, 0.3, 1.8]],
  thumbs: [[1, 1, 0.42], [2.02, 0.22, 0.22], [5.4, 0.4, 0.07], [8.9, 0.2, 0.03]],
  marimba: [[1, 1, 0.24], [3.93, 0.5, 0.09], [9.2, 0.3, 0.03]],
  anvil: [[1, 0.5, 0.3], [2.63, 0.7, 0.35], [3.91, 0.5, 0.22], [5.77, 0.4, 0.14], [8.3, 0.2, 0.06]],
};
/** A drum: from which pitch to which its skin falls and how fast, how long it rings, and how much of it is noise, how bright and how long. */
const DRUMS: Record<Drum, { from: number; to: number; falls: number; rings: number; skin: number; noise: number; bright: number; lasts: number }> = {
  taiko: { from: 150, to: 76, falls: 0.045, rings: 0.2, skin: 1, noise: 4, bright: 0.2, lasts: 0.04 }, tom: { from: 205, to: 118, falls: 0.04, rings: 0.11, skin: 1, noise: 2.4, bright: 0.3, lasts: 0.03 },
  frame: { from: 170, to: 102, falls: 0.03, rings: 0.13, skin: 1, noise: 2, bright: 0.35, lasts: 0.035 }, tek: { from: 520, to: 380, falls: 0.01, rings: 0.02, skin: 0.5, noise: 1, bright: 0.7, lasts: 0.03 },
  shaker: { from: 200, to: 200, falls: 1, rings: 0.01, skin: 0, noise: 1, bright: 1, lasts: 0.03 }, wood: { from: 930, to: 880, falls: 0.02, rings: 0.032, skin: 1, noise: 0.15, bright: 0.8, lasts: 0.006 },
};
/** Evens out how loud they seem, so that `loud` means the same for all of them. */
const EVEN: Record<InstrumentName, number> = {
  harp: 0.42, oud: 0.65, zither: 0.68, bells: 0.15, chimes: 0.147, thumbs: 0.2, marimba: 0.29, anvil: 0.25, taiko: 0.43, tom: 0.38, frame: 0.39, tek: 0.38, shaker: 0.22, wood: 0.33,
  flute: 0.22, reed: 0.28, horn: 0.27, strings: 0.34, bows: 0.38, choir: 0.53, bass: 0.3, squeeze: 0.3,
};
/** A plucked or struck note is worked out for every fourth half tone, and shifted to those between. */
const APART = 4, STRUCK_LASTS = 3.2;

const peakTo = (d: Float32Array, top: number) => { let most = 0; for (const v of d) most = Math.max(most, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= top / (most || 1); };

export class Band {
  private readonly made = new Map<string, AudioBuffer>();
  constructor(private readonly context: BaseAudioContext, private readonly random: () => number = Math.random) {}

  /** Plays one note. */
  play(name: InstrumentName, midi: number, when: number, seconds: number, loud: number, pan: number, out: AudioNode): void {
    const { context } = this, gain = context.createGain(), level = loud * EVEN[name];
    let to: AudioNode = out;
    if (pan) { const side = context.createStereoPanner(); side.pan.value = pan; side.connect(out); to = side; }
    gain.connect(to);
    if (name in DRUMS) return this.replay(this.drum(name as Drum), when, 0.97 + this.random() * 0.06, level, gain);
    if (name in STRINGS || name in OVERTONES) {
      const base = Math.round(midi / APART) * APART;
      return this.replay(name in STRINGS ? this.string(name as Plucked, base) : this.struck(name as Struck, base), when, 2 ** ((midi - base) / 12), level, gain);
    }
    this.sing(name as Sung, hertz(midi), when, seconds, level, gain);
  }

  private replay(sound: AudioBuffer, when: number, rate: number, level: number, gain: GainNode) {
    const s = this.context.createBufferSource();
    s.buffer = sound;
    s.playbackRate.value = rate;
    gain.gain.value = level;
    s.connect(gain);
    s.start(when);
  }

  private make(id: string, seconds: number, fill: (d: Float32Array, rate: number) => void): AudioBuffer {
    let sound = this.made.get(id);
    if (sound) return sound;
    const rate = this.context.sampleRate;
    sound = this.context.createBuffer(1, Math.ceil(seconds * rate), rate);
    const d = sound.getChannelData(0);
    fill(d, rate);
    peakTo(d, 1);
    for (let i = 0, n = Math.min(d.length, Math.round(rate * 0.02)); i < n; i++) d[d.length - 1 - i] *= i / n; // no click at the end
    this.made.set(id, sound);
    return sound;
  }

  /** A burst of noise that goes round and round in a loop as long as one wave, and loses a little of its brightness each time. */
  private string(name: Plucked, midi: number) {
    const { rings, bright, dulls, finger } = STRINGS[name];
    return this.make(`${name} ${midi}`, rings, (d, rate) => {
      const wave = rate / hertz(midi), n = Math.floor(wave - dulls), part = wave - dulls - n, loop = new Float32Array(n + 1), burst = new Float32Array(n + 1);
      let soft = 0;
      for (let i = 0; i <= n; i++) burst[i] = soft += (this.random() * 2 - 1 - soft) * bright;
      const at = Math.max(1, Math.round(n * finger)), mean = burst.reduce((s, v) => s + v, 0) / (n + 1);
      for (let i = 0; i <= n; i++) loop[i] = burst[i] - (i >= at ? burst[i - at] : mean);
      const keeps = 0.001 ** (1 / (hertz(midi) * rings)); // it has faded by the end
      let before = 0;
      for (let i = 0, k = 0; i < d.length; i++, k = (k + 1) % (n + 1)) {
        const now = loop[k], next = loop[(k + 1) % (n + 1)], value = now + (next - now) * (1 - part);
        d[i] = value;
        loop[k] = (value * (1 - dulls) + before * dulls) * keeps;
        before = value;
      }
    });
  }

  private struck(name: Struck, midi: number) {
    return this.make(`${name} ${midi}`, name === 'chimes' ? 5 : name === 'bells' ? STRUCK_LASTS : 1.6, (d, rate) => {
      for (const [ratio, loud, fades] of OVERTONES[name]) {
        const f = hertz(midi) * ratio;
        if (f > rate * 0.45) continue;
        // Turning a point round a circle gives a sine without working one out for each sample.
        const turn = (2 * Math.PI * f) / rate, c = Math.cos(turn), s = Math.sin(turn), fade = Math.exp(-1 / (fades * rate));
        for (let i = 0, x = 0, y = loud; i < d.length && y * y + x * x > 1e-10; i++) { d[i] += x; [x, y] = [(x * c + y * s) * fade, (y * c - x * s) * fade]; }
      }
      for (let i = 0, n = Math.round(rate * 0.002); i < n; i++) d[i] *= i / n;
    });
  }

  private drum(name: Drum) {
    const { from, to, falls, rings, skin, noise, bright, lasts } = DRUMS[name];
    return this.make(name, Math.max(rings, lasts) * 7, (d, rate) => {
      let turn = 0, low = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / rate, raw = this.random() * 2 - 1;
        turn += (2 * Math.PI * (to + (from - to) * Math.exp(-t / falls))) / rate;
        low += (raw - low) * bright;
        const hit = name === 'shaker' ? (raw - low * 0.2) * Math.min(1, t / 0.012) : low;
        d[i] = (Math.sin(turn) + Math.sin(turn * 1.59) * 0.3 * Math.exp(-t / (rings * 0.4))) * skin * Math.exp(-t / rings) + hit * noise * Math.exp(-t / lasts);
      }
      if (name !== 'shaker') return;
      for (let i = d.length - 1; i > 0; i--) d[i] -= d[i - 1]; // only its top
    });
  }

  /** Swells to `level`, stays, and fades once the note is over. Gives back when it is silent. */
  private swell(g: AudioParam, level: number, when: number, seconds: number, rise: number, fade: number, stays = 1): number {
    const top = when + Math.min(rise, seconds * 0.6), end = Math.max(top, when + seconds);
    g.setValueAtTime(0, when);
    g.linearRampToValueAtTime(level, top);
    if (stays < 1) g.setTargetAtTime(level * stays, top, 0.16);
    g.setTargetAtTime(0, end, fade / 4);
    return end + fade * 1.5;
  }

  private sing(name: Sung, f: number, when: number, seconds: number, level: number, gain: GainNode) {
    const { context } = this, g = gain.gain, sources: AudioScheduledSourceNode[] = [];
    let end: number;
    const wave = (type: OscillatorType, high: number, loud: number, to: AudioNode, off = 0) => {
      const o = context.createOscillator(), mix = context.createGain();
      o.type = type;
      o.frequency.value = f * high;
      o.detune.value = off;
      mix.gain.value = loud;
      o.connect(mix).connect(to);
      sources.push(o);
      return o;
    };
    const filter = (type: BiquadFilterType, at: number, q: number, to: AudioNode) => {
      const b = context.createBiquadFilter();
      b.type = type;
      b.frequency.value = Math.min(at, 12_000);
      b.Q.value = q;
      b.connect(to);
      return b;
    };
    /** Makes the pitch waver once the note has settled. */
    const waver = (cents: number, speed: number, from: number, ...on: OscillatorNode[]) => {
      const o = context.createOscillator(), depth = context.createGain();
      o.frequency.value = speed * (0.95 + this.random() * 0.1);
      depth.gain.setValueAtTime(0, when);
      depth.gain.linearRampToValueAtTime(cents, when + from);
      o.connect(depth);
      for (const each of on) depth.connect(each.detune);
      sources.push(o);
    };
    switch (name) {
      case 'flute': {
        end = this.swell(g, level, when, seconds, 0.07, 0.16);
        const breath = context.createBufferSource(), air = context.createGain();
        breath.buffer = noiseFor(context);
        breath.loop = true;
        air.gain.setValueAtTime(0.5, when);
        air.gain.setTargetAtTime(0.12, when + 0.03, 0.06);
        breath.connect(filter('bandpass', f * 2, 1.5, air));
        air.connect(gain);
        sources.push(breath);
        waver(9, 5.1, 0.45, wave('triangle', 1, 0.8, gain), wave('sine', 2, 0.16, gain));
        break;
      }
      case 'reed': {
        end = this.swell(g, level, when, seconds, 0.09, 0.2);
        const tone = filter('lowpass', Math.min(f * 5, 3200), 0.8, gain);
        waver(12, 5.4, 0.5, wave('sawtooth', 1, 0.6, tone, -3), wave('sawtooth', 1, 0.4, tone, 4));
        break;
      }
      case 'horn': {
        end = this.swell(g, level, when, seconds, 0.07, 0.22);
        const tone = filter('lowpass', 300, 0.7, gain), bell = tone.frequency;
        bell.setValueAtTime(f * 1.2, when);
        bell.linearRampToValueAtTime(Math.min(f * 5, 3400), when + 0.09);
        bell.setTargetAtTime(Math.min(f * 4, 2600), when + 0.12, 0.2);
        waver(5, 4.6, 0.7, wave('sawtooth', 1, 0.55, tone, -4), wave('sawtooth', 1, 0.55, tone, 5));
        break;
      }
      case 'strings': {
        end = this.swell(g, level, when, seconds, Math.min(0.9, seconds * 0.35), 1.1);
        const tone = filter('lowpass', Math.min(f * 7, 2800), 0.5, gain);
        waver(5, 4.8, 1, wave('sawtooth', 1, 0.45, tone, -8), wave('sawtooth', 1, 0.45, tone, 7));
        break;
      }
      case 'bows': {
        end = this.swell(g, level, when, Math.min(seconds * 0.7, 0.2), 0.014, 0.12, 0.6);
        const tone = filter('lowpass', 2600, 0.9, gain);
        tone.frequency.setValueAtTime(Math.min(f * 14, 5200), when);
        tone.frequency.setTargetAtTime(Math.min(f * 5, 1900), when, 0.07);
        wave('sawtooth', 1, 0.5, tone, -5);
        wave('sawtooth', 1, 0.5, tone, 6);
        break;
      }
      case 'choir': {
        end = this.swell(g, level, when, seconds, Math.min(0.5, seconds * 0.35), 0.9);
        const mouths = ([[620, 4, 1], [1080, 5, 1.1], [2650, 6, 0.5]] as const).map(([at, q, loud]) => { const m = context.createGain(); m.gain.value = loud; m.connect(gain); return filter('bandpass', at, q, m); });
        const all = context.createGain();
        for (const m of mouths) all.connect(m);
        all.connect(filter('lowpass', 420, 0.5, gain)); // the chest
        waver(14, 5, 0.6, wave('sawtooth', 1, 0.4, all, -9));
        waver(12, 4.6, 0.8, wave('sawtooth', 1, 0.4, all, 8));
        break;
      }
      case 'squeeze': {
        end = this.swell(g, level, when, seconds * 0.8, 0.03, 0.1);
        const tone = filter('lowpass', 2100, 0.6, gain);
        wave('square', 1, 0.35, tone, -6);
        wave('sawtooth', 1, 0.45, tone, 7);
        wave('square', 2, 0.12, tone);
        break;
      }
      case 'bass': {
        end = this.swell(g, level, when, seconds * 0.9, 0.012, 0.12, 0.55);
        const tone = filter('lowpass', 760, 0.8, gain);
        wave('triangle', 1, 0.6, tone);
        wave('sawtooth', 1, 0.5, tone, 3); // its overtones are what small speakers can play
        break;
      }
    }
    for (const s of sources) { s.start(when); s.stop(end); }
  }
}
