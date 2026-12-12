export type Quality = 0 | 1 | 2 | 3;

const WATCH_SECONDS = 3, SLOW_FPS = 50, SETTLE_SECONDS = 5;
/** One hitch, such as a tab switch, says nothing about the graphics card. */
const LONGEST_MS = 250;

/** Lowers the graphics quality when the picture stays slow. It never raises it, so it can't go back and forth. */
export class QualityControl {
  private frames: number[] = [];
  private total = 0;
  private sinceChange = Infinity;

  constructor(private level: Quality) {}

  /** Takes the length of one frame and gives the quality to use now. */
  sample(frameMs: number): Quality {
    if (frameMs > LONGEST_MS) return this.level;
    this.sinceChange += frameMs / 1000;
    this.frames.push(frameMs);
    this.total += frameMs;
    if (this.total < WATCH_SECONDS * 1000) return this.level;
    const slow = (this.frames.length * 1000) / this.total < SLOW_FPS;
    while (this.total >= WATCH_SECONDS * 1000) this.total -= this.frames.shift()!;
    if (slow && this.level > 0 && this.sinceChange >= SETTLE_SECONDS) {
      this.level--;
      this.frames = [];
      this.total = this.sinceChange = 0;
    }
    return this.level;
  }
}
