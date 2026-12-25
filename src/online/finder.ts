/** Seconds that a waiting player is remembered for. Their room says again and again that they still wait. */
const FORGET = 25, MOST = 500;
/** How often a room says so. */
export const OFFER_EVERY = 10;

/**
 * Knows in which rooms someone waits for an opponent. Nothing is kept for good: a room that was forgotten
 * is offered again soon, and one that was given out in vain turns the player away, who then gets the next.
 */
export class Finder {
  private readonly waiting = new Map<string, number>();

  /** Someone waits in this room. True means that somebody waits in another as well, so the first should look again and join them. */
  offer(code: string, now: number): boolean {
    this.tidy(now);
    const others = this.waiting.size - (this.waiting.has(code) ? 1 : 0) > 0;
    if (others) this.waiting.delete(code);
    else this.waiting.set(code, now);
    return others;
  }

  /** The room of whoever waits, or null if nobody does. It is given out once. */
  take(now: number): string | null {
    this.tidy(now);
    const code = this.waiting.keys().next().value ?? null;
    if (code !== null) this.waiting.delete(code);
    return code;
  }

  private tidy(now: number) {
    for (const [code, at] of this.waiting) if (now - at > FORGET || this.waiting.size > MOST) this.waiting.delete(code);
  }
}
