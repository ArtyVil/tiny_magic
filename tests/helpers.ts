import type { Input } from '../src/game/world';

/** A repeatable source of random numbers in [0, 1). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Someone who does nothing. */
export const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
