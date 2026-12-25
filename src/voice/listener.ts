import { clarityOf } from '../casting/clarity';
import type { HeardWord } from '../casting/chant';
import { VOCAB } from '../spells';
import captureUrl from './capture.worklet.ts?worker&url';
import { downloadVoice } from './download';

export type VoiceState = 'loading' | 'ready' | 'failed' | 'blocked' | 'unplugged';

/** The parts of vosk-browser this game uses. */
interface Recognizer {
  on(event: 'result' | 'partialresult' | 'error', fn: (m: { result?: { partial?: string; result?: HeardWord[] } }) => void): void;
  setWords(on: boolean): void;
  acceptWaveformFloat(sound: Float32Array, sampleRate: number): void;
  retrieveFinalResult(): void;
  remove(): void;
}
interface Model {
  KaldiRecognizer: new (sampleRate: number, grammar: string) => Recognizer;
  on(event: 'load' | 'error', fn: (m: { result?: boolean; error?: string }) => void): void;
  terminate(): void;
}
declare global { interface Window { Vosk?: { Model: new (url: string, logLevel?: number) => Model } } }

const START_LIMIT_MS = 60_000;
/** People often let go of the key while finishing the last word. */
const TAIL_MS = 350;
const FINAL_LIMIT_MS = 3000;

const wait = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
const within = <T>(work: Promise<T>, ms: number, message: string) => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([work, new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(message)), ms); })])
    .finally(() => clearTimeout(timer));
};

/** Turns held-down speech into spell words, on this computer only. Sound is dropped as soon as it has been read. */
export class Listener {
  state: VoiceState = 'loading';
  /** Whether the player has allowed the microphone and it is still connected. */
  microphone = false;
  onState: (s: VoiceState, detail: string) => void = () => {};
  onPartial: (text: string) => void = () => {};

  private model: Model | null = null;
  private recognizer: Recognizer | null = null;
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private port: MessagePort | null = null;
  private opening: Promise<boolean> | null = null;

  private holding = false;
  /** Set while stop() is still working out the last chant. */
  private stopping = false;
  /** Set once the last chant's sound has all arrived. */
  private sealed = false;
  /** Sound of the next chant, kept while the last one is still being worked out. */
  private early: Float32Array[] | null = null;
  private endTail = () => {};
  private stopSent = false;
  /** The words to listen for. */
  private words = VOCAB;
  /** The ones that the recogniser has. */
  private listening = VOCAB;
  private heard: HeardWord[] = [];
  private levels: number[] = [];
  /** Slices sent to the recogniser that it has not answered yet. */
  private unanswered = 0;
  private onAnswer = () => {};
  private onEnd = () => {};

  async load(onProgress: (got: number, total: number) => void): Promise<void> {
    this.set('loading', 'Loading voice');
    try {
      const cache = await globalThis.caches?.open('tiny-magic-voice').catch(() => null);
      const [engine, ...model] = await downloadVoice({ base: new URL('voice/', document.baseURI).href, onProgress, cache });
      this.set('loading', 'Preparing voice');
      await this.startEngine(engine);
      const url = URL.createObjectURL(new Blob(model));
      try {
        this.model = await within(this.startModel(url), START_LIMIT_MS, 'Voice took too long to start.');
      } finally {
        URL.revokeObjectURL(url);
      }
      this.set('ready', 'Voice is ready');
    } catch (e) {
      this.set('failed', e instanceof Error ? e.message : String(e));
      throw e;
    }
  }

  /** Listens only for these words. The fewer there are, the harder they are to mix up. */
  listenFor(words: string[]): void {
    if (words.length === this.words.length && words.every((w, i) => w === this.words[i])) return;
    this.words = words;
    if (this.recognizer && !this.holding) this.dropRecognizer();
  }

  /** Asks for the microphone, so the first chant isn't cut short by the browser's question. */
  async prepare(): Promise<boolean> {
    return this.model !== null && this.openMicrophone();
  }

  /** Begins listening. The first call asks for the microphone. Does nothing until voice has loaded. */
  async start(): Promise<void> {
    if (!this.model || this.holding) return;
    const early = this.early;
    this.early = null;
    this.sealed = false;
    this.holding = true;
    this.heard = [];
    this.levels = [];
    if (!(await this.openMicrophone())) {
      this.holding = false;
      return;
    }
    if (!this.holding) return;
    if (early) for (const sound of early) this.take(sound); // already recording
    else this.port!.postMessage('start');
  }

  /** Call this as soon as a new chant begins, before start(). If the last chant is still being worked out, recording starts now, so no word is lost. */
  hurry(): void {
    if (!this.stopping || this.early) return;
    this.early = [];
    this.endTail();
    if (this.stopSent) this.port?.postMessage('start');
  }

  /** Ends listening and gives back the words. Safe to call at any time. */
  async stop(): Promise<{ heard: HeardWord[]; clarity: number }> {
    const nothing = { heard: [], clarity: Infinity };
    if (!this.holding) return nothing;
    if (!this.stream || this.opening) { // let go before the microphone was ready
      this.holding = false;
      return nothing;
    }
    this.stopping = true;
    this.stopSent = false;
    await Promise.race([wait(TAIL_MS), new Promise<void>(done => { this.endTail = done; })]);
    if (!this.holding) { // unplugged meanwhile
      this.stopping = false;
      return nothing;
    }
    const ended = new Promise<void>(done => { this.onEnd = done; });
    this.port?.postMessage('stop');
    this.stopSent = true;
    if (this.early) this.port?.postMessage('start'); // E is already held again
    try {
      await within(ended.then(() => this.finish()), FINAL_LIMIT_MS, 'late');
    } catch {
      this.dropRecognizer(); // a late answer must not leak into the next chant
    }
    this.holding = this.stopping = false;
    if (this.listening !== this.words) this.dropRecognizer(); // they changed during the chant
    return { heard: this.heard, clarity: clarityOf(this.levels) };
  }

  private set(state: VoiceState, detail: string) {
    this.state = state;
    this.onState(state, detail);
  }

  private async startEngine(engine: Blob) {
    if (window.Vosk) return;
    const code = await new Response(engine.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    await new Promise<void>((done, no) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = () => done();
      script.onerror = () => no(new Error('The voice engine could not start.'));
      document.head.append(script);
    }).finally(() => URL.revokeObjectURL(url));
  }

  private startModel(url: string) {
    return new Promise<Model>((done, no) => {
      const model = new window.Vosk!.Model(url, -1);
      model.on('load', m => (m.result ? done(model) : no(new Error('The voice files could not be read.'))));
      model.on('error', m => no(new Error(m.error ?? 'The voice files could not be read.')));
    });
  }

  private async openMicrophone(): Promise<boolean> {
    if (this.stream) return true;
    this.opening ??= this.askForMicrophone().finally(() => { this.opening = null; });
    return this.opening;
  }

  private async askForMicrophone(): Promise<boolean> {
    let stream: MediaStream | null = null, made: AudioContext | null = null;
    try {
      const got = stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!this.context) {
        made = new AudioContext();
        await made.audioWorklet.addModule(captureUrl);
        this.context = made;
      }
      await this.context.resume();
      const capture = new AudioWorkletNode(this.context, 'capture', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
      const source = this.context.createMediaStreamSource(got);
      source.connect(capture);
      capture.port.onmessage = ({ data }) => {
        if (data !== 'end') return this.take(data as Float32Array);
        this.sealed = true;
        this.onEnd();
      };
      this.port = capture.port;
      this.prepareRecognizer();
      this.stream = got;
      this.microphone = true;
      got.getTracks()[0].addEventListener('ended', () => {
        if (this.stream !== got) return;
        source.disconnect();
        this.stream = null;
        this.microphone = false;
        this.port = null;
        // Half a chant is not the player's mistake, so it is dropped, not judged.
        this.holding = this.sealed = false;
        this.early = null;
        this.heard = [];
        this.dropRecognizer();
        this.onEnd();
        this.set('unplugged', 'The microphone was disconnected. Plug it in and chant again, or draw your spells.');
      });
      this.set('ready', 'Voice is ready');
      return true;
    } catch (e) {
      stream?.getTracks().forEach(t => t.stop()); // don't leave the microphone on
      if (made && made !== this.context) void made.close();
      const missing = e instanceof DOMException && e.name === 'NotFoundError';
      const refused = e instanceof DOMException && e.name === 'NotAllowedError';
      this.set('blocked', missing ? 'No microphone was found. Plug one in and chant again, or draw your spells.'
        : refused ? 'The microphone is blocked. Allow it in the address bar and chant again, or draw your spells.'
        : 'The microphone could not be used. Another program may be using it. You can still draw your spells.');
      return false;
    }
  }

  private prepareRecognizer() {
    if (this.recognizer) return;
    const r = new this.model!.KaldiRecognizer(this.context!.sampleRate, JSON.stringify([...this.words, '[unk]']));
    r.setWords(true);
    this.listening = this.words;
    const answered = () => {
      this.unanswered--;
      this.onAnswer();
    };
    r.on('partialresult', m => {
      if (r !== this.recognizer) return;
      const text = [...this.heard.map(h => h.word), m.result?.partial ?? ''].join(' ').trim();
      if (this.holding && text) this.onPartial(text);
      answered();
    });
    r.on('result', m => {
      if (r !== this.recognizer) return;
      for (const { word, conf } of m.result?.result ?? []) this.heard.push({ word, conf });
      answered();
    });
    r.on('error', () => { if (r === this.recognizer) answered(); });
    this.recognizer = r;
    this.unanswered = 0;
  }

  private dropRecognizer() {
    this.recognizer?.remove();
    this.recognizer = null;
    if (this.stream) this.prepareRecognizer();
  }

  private take(sound: Float32Array) {
    if (this.sealed) return void this.early?.push(sound);
    if (!this.holding || !sound.length) return;
    let sum = 0;
    for (const v of sound) sum += v * v;
    this.levels.push(Math.sqrt(sum / sound.length));
    this.prepareRecognizer();
    this.unanswered++;
    this.recognizer!.acceptWaveformFloat(sound, this.context!.sampleRate);
  }

  /** Waits for every slice to be answered, then for the closing result, which is always the last answer. */
  private async finish() {
    const answers = () => new Promise<void>(done => {
      this.onAnswer = () => { if (this.unanswered <= 0) done(); };
      this.onAnswer();
    });
    await answers();
    this.unanswered++;
    this.recognizer!.retrieveFinalResult();
    await answers();
  }
}
