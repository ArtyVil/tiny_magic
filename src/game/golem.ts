export const GOLEM_HEALTH = 300;
export const GOLEM_BODY = 1.2;

export type Attack = 'slam' | 'throw' | 'charge';
export interface Golem {
  x: number; z: number; angle: number; hp: number;
  state: 'walk' | 'warn' | 'attack' | 'rest' | 'held'; attack: Attack | null;
  /** Seconds left in this state. */
  timer: number;
  /** 1 normally, 0.5 while slowed. */
  speedScale: number; slowLeft: number; burnLeft: number; burnPower: number; sinceHit: number;
  /** The practice target: it never moves, attacks or falls. */
  dummy: boolean;
}
export interface Rock { id: number; x: number; z: number; dx: number; dz: number; friendly: boolean; left: number }

export function createGolem(dummy: boolean): Golem {
  return {
    x: 0, z: dummy ? -1 : -8, angle: Math.PI, hp: GOLEM_HEALTH, state: 'rest', attack: null, timer: 2,
    speedScale: 1, slowLeft: 0, burnLeft: 0, burnPower: 0, sinceHit: 99, dummy,
  };
}
