// Runs on the audio thread. Passes on the microphone's sound in slices, and only while a chant is being held.
declare const registerProcessor: (name: string, processor: unknown) => void;
declare class AudioWorkletProcessor { readonly port: MessagePort }

const SLICE = 4096;

registerProcessor('capture', class extends AudioWorkletProcessor {
  private on = false;
  private slice = new Float32Array(SLICE);
  private filled = 0;

  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      this.on = data === 'start';
      if (!this.on) {
        this.port.postMessage(this.slice.slice(0, this.filled)); // the last, shorter slice
        this.port.postMessage('end');
      }
      this.filled = 0;
    };
  }

  process([input]: Float32Array[][]) {
    const sound = input[0];
    if (this.on && sound) {
      this.slice.set(sound, this.filled);
      this.filled += sound.length;
      if (this.filled === SLICE) {
        this.port.postMessage(this.slice.slice());
        this.filled = 0;
      }
    }
    return true;
  }
});

export {};
