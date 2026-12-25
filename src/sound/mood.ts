import { RING_LEAST } from '../game/duel';
import { ARENA_RADIUS, type World } from '../game/world';
import type { Level } from './notes';
import type { Scene } from './score';

/** Calm while practising and once it is over, more in a fight, and the most when a boss is below half health, the ring of fire closes, or a lantern run is on. */
export function levelOf(w: Pick<World, 'phase' | 'land' | 'duel' | 'golem'>, running: boolean): Level {
  if (w.phase === 'won' || w.phase === 'lost') return 0;
  if (w.phase === 'practice') return running ? 2 : w.land.drill === 'sparring' ? 1 : 0;
  if (w.duel) return w.land.safe < ARENA_RADIUS ? 2 : 1;
  return w.golem && w.golem.hp <= w.golem.maxHp / 2 ? 2 : 1;
}

/** How near the ring of fire is, or whether the tide is in. */
export function stirOf(w: Pick<World, 'land' | 'duel' | 'golem'>): number {
  if (w.duel) return w.land.safe < ARENA_RADIUS ? 0.3 + 0.7 * (ARENA_RADIUS - w.land.safe) / (ARENA_RADIUS - RING_LEAST) : 0;
  return w.golem && w.golem.tide > 0 ? 1 : 0;
}

/** What the game should sound like now. `menu` is whether one is open over it, and `alone` whether that stops the game. */
export function sceneOf(w: World, running: boolean, menu: boolean, alone: boolean): Scene {
  const under = menu && (w.phase === 'fight' || (alone && w.phase === 'practice' && w.time > 0));
  return { place: w.land.place, level: levelOf(w, running), stir: stirOf(w), muffled: under };
}
