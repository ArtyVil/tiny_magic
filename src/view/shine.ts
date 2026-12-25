import type * as THREE from 'three';

/**
 * Makes a light colour brighter than white can be, so that it glows. Dark colours stay as they are, which keeps mud and
 * smoke from shining. Pale colours shine less than strong ones, because they are white already and would only blind.
 */
export function shine<C extends THREE.Color>(color: C, much = 0.9): C {
  const most = Math.max(color.r, color.g, color.b), strong = most && 1 - Math.min(color.r, color.g, color.b) / most;
  return color.multiplyScalar(1 + much * most * most * (0.25 + 0.75 * strong)) as C;
}
/** The same in a shader, for a colour called `c`. */
export const SHINE = (much: number): string => `c *= 1.0 + ${much.toFixed(2)} * pow(max(c.r, max(c.g, c.b)), 2.0);`;
