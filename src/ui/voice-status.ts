import { mode } from './touch';
import type { VoiceState } from '../voice/listener';
import { el } from './dom';

/** The corner that says how the voice download is going, with a retry when it fails. */
export class VoiceStatus {
  readonly root: HTMLElement;
  private readonly text = el('div', { role: 'status' });
  private readonly fill = el('i');
  private readonly bar = el('div', { class: 'bar' }, this.fill);
  private readonly retry: HTMLButtonElement;

  constructor(onRetry: () => void) {
    this.retry = el('button', { type: 'button', onclick: onRetry }, 'Try again');
    this.root = el('div', { class: 'hud hud-voice', 'data-hud': 'voice', 'data-testid': 'voice' }, this.text, this.bar, this.retry);
    this.show('loading', '');
  }

  progress(got: number, total: number): void {
    this.text.textContent = `Loading voice: ${Math.round(got / 1e6)} of ${Math.round(total / 1e6)} MB. You can draw spells now.`;
    this.fill.style.transform = `scaleX(${total ? got / total : 0})`;
  }

  show(state: VoiceState, detail: string): void {
    this.bar.hidden = state !== 'loading';
    this.retry.hidden = state !== 'failed';
    this.text.textContent = state === 'failed' ? `Voice couldn’t load. ${detail} You can still draw your spells.`
      : state === 'ready' ? (mode.touch ? 'Voice is ready. Hold Chant.' : 'Voice is ready. Hold E to chant.')
      : state === 'loading' ? `${detail || 'Loading voice'}… You can draw spells now.` : detail;
  }
}
