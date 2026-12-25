/** Nothing is heard from further away than this, or when it is softer than `FAINT`. */
const FAR = 24, FAINT = 0.04;
/** Seconds between knocks, so that a shelf of falling jars doesn't sound like an engine. A knock this much louder is heard at once. */
const APART = 0.07, LOUDER = 2.5;

/** Decides which knocks of loose things are heard, and how. `hard` runs from 0 to 1. */
export class Knocks {
  private last = -1;
  private loudest = 0;

  hear(far: number, hard: number, now: number): { loud: number; pitch: number } | null {
    const loud = Math.min(1, hard) ** 1.3 * Math.max(0, 1 - far / FAR) ** 1.6;
    if (loud < FAINT || (now - this.last < APART && loud < this.loudest * LOUDER)) return null;
    this.last = now;
    this.loudest = loud;
    return { loud, pitch: 1.25 - Math.min(1, hard) * 0.35 };
  }
}
