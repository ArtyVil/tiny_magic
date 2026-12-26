import * as THREE from 'three';
import type { BossId } from '../game/elements';

/**
 * What a boss paints on the ground before it strikes. Danger is one hot colour in every place, because the places are bright
 * and full of colour. Only the titan's is violet: the rings of its safe fires are red already.
 */
export const DANGER: Record<BossId, number> = { golem: 0xff3a14, dragon: 0xff2408, titan: 0x5c1ef4, roc: 0xff5208, tree: 0xff5208, kraken: 0xff4a18 };

/** Makes the border of a grid of points solid and leaves the middle thinner. A shape from Three.js has its points in rows of `across + 1`. */
export function edged(shape: THREE.BufferGeometry, across: number, along: number, middle = 0.5): THREE.BufferGeometry {
  const much = new Float32Array((across + 1) * (along + 1) * 4).fill(1);
  for (let row = 0; row <= along; row++) for (let i = 0; i <= across; i++) if (i > 0 && i < across && row > 0 && row < along) much[(row * (across + 1) + i) * 4 + 3] = middle;
  return shape.setAttribute('color', new THREE.BufferAttribute(much, 4));
}
/** A ring with ink on both sides, which stands out on any ground. */
export function inkRing(far: number, wide = 0.42): THREE.BufferGeometry {
  const rows = 6, round = 64, shape = new THREE.RingGeometry(far - wide, far, round, rows), much = new Float32Array((round + 1) * (rows + 1) * 4).fill(1);
  for (let i = 0; i <= round; i++) for (const row of [0, rows]) much.set([0.06, 0.05, 0.2, 0.9], (row * (round + 1) + i) * 4);
  return shape.setAttribute('color', new THREE.BufferAttribute(much, 4)).rotateX(-Math.PI / 2);
}
export type Warning = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
/** One of the shapes above, on the ground. */
export const warning = (shape: THREE.BufferGeometry, color: number, opacity = 0): Warning =>
  new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, depthWrite: false }));
