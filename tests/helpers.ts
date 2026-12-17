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

import { receive, stateOf } from '../src/game/remote';
import { createWorld, step, type GameEvent, type Input, type World } from '../src/game/world';

export const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };

/** Two started online worlds, as the host's and the friend's computers would hold them. */
export function pair(mode: 'coop' | 'duel'): { host: World; guest: World } {
  const host = createWorld('fight', { mode, host: true }), guest = createWorld('fight', { mode, host: false });
  host.started = guest.started = true;
  for (const w of [host, guest]) if (w.duel) Object.assign(w.duel, { state: 'fight', left: 120 }); // straight into a round
  return { host, guest };
}

/** Hands each world's messages to the other. */
export function exchange(a: World, b: World): void {
  const fromA = a.outbox, fromB = b.outbox;
  a.outbox = [];
  b.outbox = [];
  for (const m of fromA) receive(b, m);
  for (const m of fromB) receive(a, m);
}

/** Runs both worlds in 0.02 s frames, each telling the other where its wizard is every frame. Aim stays where it is unless given. */
export function runBoth(a: World, b: World, seconds: number, inA: Partial<Input> = {}, inB: Partial<Input> = {}, random = () => 0.5) {
  const events: { a: GameEvent[]; b: GameEvent[] } = { a: [], b: [] };
  for (let t = 0; t < seconds - 1e-6; t += 0.02) {
    events.a.push(...step(a, 0.02, { ...still, aim: a.player.aim, ...inA }, random));
    events.b.push(...step(b, 0.02, { ...still, aim: b.player.aim, ...inB }, random));
    a.outbox.push(stateOf(a));
    b.outbox.push(stateOf(b));
    exchange(a, b);
  }
  return { a: events.a.map(e => e.type), b: events.b.map(e => e.type), all: events };
}
