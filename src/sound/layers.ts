/** One layer of a sound: a tone or filtered noise that slides from one pitch to another. Times are in seconds. */
export interface Layer { wave: OscillatorType | 'noise'; from: number; to?: number; time: number; at?: number; loud?: number; rise?: number }
export const tone = (wave: OscillatorType, from: number, to: number, time: number, at = 0, loud = 0.3, rise = 0.01): Layer => ({ wave, from, to, time, at, loud, rise });
export const hiss = (from: number, to: number, time: number, at = 0, loud = 0.5, rise = 0.01): Layer => ({ wave: 'noise', from, to, time, at, loud, rise });

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** Seven seconds of plain noise, long enough that nobody hears it start again. */
export function noiseFor(context: BaseAudioContext): AudioBuffer {
  let noise = noises.get(context);
  if (!noise) {
    noise = context.createBuffer(1, context.sampleRate * 7, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noises.set(context, noise);
  }
  return noise;
}

/** Plays layers from a moment on, all of them higher or lower by `pitch`. */
export function playLayers(context: BaseAudioContext, out: AudioNode, layers: readonly Layer[], when = context.currentTime, pitch = 1): void {
  for (const { wave, from, to = from, time, at = 0, loud = 0.3, rise = 0.01 } of layers) {
    const start = when + at, end = start + time, gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud, start + rise);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(out);
    let source: AudioScheduledSourceNode, height: AudioParam;
    if (wave === 'noise') {
      const s = context.createBufferSource(), filter = context.createBiquadFilter();
      s.buffer = noiseFor(context);
      s.loop = true;
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      s.connect(filter).connect(gain);
      source = s;
      height = filter.frequency;
    } else {
      const s = context.createOscillator();
      s.type = wave;
      s.connect(gain);
      source = s;
      height = s.frequency;
    }
    height.setValueAtTime(from * pitch, start);
    height.exponentialRampToValueAtTime(to * pitch, end);
    source.start(start);
    source.stop(end);
  }
}
