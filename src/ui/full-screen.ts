type Old = { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type Keys = { keyboard?: { lock?: (keys: string[]) => Promise<void>; unlock?: () => void } };

/** Fills the whole screen with the game, where the browser can. */
export class FullScreen {
  private readonly page = document as Document & Old;
  private readonly root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  /** An iPhone can't do it for web pages, and neither can a page inside another that doesn't allow it. */
  readonly possible = !!(this.page.fullscreenEnabled || this.page.webkitFullscreenEnabled);
  /** The player wants it, also while the browser has left it because Esc was pressed in the middle of the game. */
  wanted = false;
  onChange: () => void = () => {};

  /** `playing` says whether it was left in the middle of the game, where Esc also opens the menu. */
  constructor(private readonly playing: () => boolean) {
    for (const event of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(event, () => this.changed());
  }

  get on(): boolean { return !!(this.page.fullscreenElement ?? this.page.webkitFullscreenElement); }

  /** Has to be called from a click or a key press, or the browser refuses. */
  async set(on: boolean): Promise<void> {
    this.wanted = on && this.possible;
    try {
      if (on === this.on) return;
      if (on) await (this.root.requestFullscreen ? this.root.requestFullscreen({ navigationUI: 'hide' }) : this.root.webkitRequestFullscreen?.());
      else await (this.page.exitFullscreen ? this.page.exitFullscreen() : this.page.webkitExitFullscreen?.());
    } catch { if (on) this.wanted = false; /* refused, so it stays a window */ }
    this.onChange();
  }

  /** Goes back to it as the game goes on. */
  again(): void { if (this.wanted && !this.on) void this.set(true); }

  private changed() {
    const { keyboard } = navigator as Navigator & Keys;
    // Chrome and Edge then hand Esc to the game, which opens its menu and stays full screen. Holding Esc still leaves.
    if (this.on) { this.wanted = true; keyboard?.lock?.(['Escape']).catch(() => { /* then Esc leaves both */ }); }
    else { keyboard?.unlock?.(); if (!this.playing()) this.wanted = false; }
    this.onChange();
  }
}
