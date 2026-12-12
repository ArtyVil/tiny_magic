import type { SpellKind } from '../spells';
import type { World } from './world';

export interface Effect { id: number; kind: SpellKind; x: number; z: number; angle: number; age: number; life: number; power: number; size: number }

export function addEffect(w: World, e: Pick<Effect, 'kind' | 'x' | 'z' | 'angle' | 'power' | 'size'>): Effect {
  const effect = { id: w.nextId++, age: 0, life: 1, ...e };
  w.effects.push(effect);
  return effect;
}

/** Sends the ready spell out along `aim`. */
export function release(w: World, aim: number): void {
  if (!w.ready) return;
  const { kind, power, size } = w.ready;
  addEffect(w, { kind, power, size, x: w.player.x, z: w.player.z, angle: aim });
  w.ready = null;
}
