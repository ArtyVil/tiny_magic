import * as THREE from 'three';
import type { Effect } from '../game/effects';
import type { World } from '../game/world';
import { shine } from './shine';

/** How high spells fly. */
export const UP = 1.1;
export type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
/** What is on screen for one spell. `update` moves it, and `t` runs from 0 to 1 over the spell's life. */
export interface Look { root: THREE.Group; update(e: Effect, t: number, w: World): void }

/** Both sides have one colour, so drawing them in a single pass looks the same as in two and costs half. Thin mist doesn't shine, or many layers of it would hide the fight. */
const glow = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color: shine(new THREE.Color(color), opacity > 0.5 ? 0.9 : 0), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
export function part(shape: THREE.BufferGeometry, color: number, opacity = 1, x = 0, y = 0, z = 0): Part {
  const m = new THREE.Mesh(shape, glow(color, opacity));
  m.position.set(x, y, z);
  return m;
}
export const solid = (shape: THREE.BufferGeometry, color: number, shine: number) =>
  new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: shine, flatShading: true }));
/** A ring on the ground that shows how far an area spell reaches. */
export const circle = (radius: number, color: number) => part(new THREE.RingGeometry(radius - 0.14, radius, 48).rotateX(-Math.PI / 2), color, 0.75, 0, 0.08);
export const spread = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Grows quickly at first, then settles. */
export const burst = (t: number) => 1 - (1 - Math.min(1, t)) ** 3;
export const fadeEnds = (t: number) => Math.min(1, t * 8, (1 - t) * 6);
