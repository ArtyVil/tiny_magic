import * as THREE from 'three';
import type { Golem } from '../../game/golem';
import type { GameEvent } from '../../game/world';
import type { SpellView } from '../spell-view';

/** What a boss needs to draw one frame. `warned` runs from 0 to 1 while it warns of an attack, and `flinch` from 1 to 0 after a hit. */
export interface BossFrame { g: Golem; dt: number; clock: number; warned: number; flinch: number; won: boolean; paused: boolean; spells: SpellView }
/** A boss on the screen. */
export interface BossView {
  readonly root: THREE.Object3D;
  /** What turns see-through when it hides the wizard. */
  readonly body: THREE.Object3D;
  /** What takes the colour of what hits it, and turns towards another colour as it is hurt. */
  readonly skin: THREE.MeshLambertMaterial;
  /** How high water stands on the ground, for anything drawn there. */
  readonly level?: number;
  draw(frame: BossFrame): void;
  react?(events: GameEvent[]): void;
}

export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Moves every number of a pose towards another pose. */
export function settle<K extends string>(pose: Record<K, number>, to: Record<K, number>, k: number): void {
  for (const key in pose) pose[key] += (to[key] - pose[key]) * k;
}
/** A see-through shape for marks on the ground. */
export const groundMark = (shape: THREE.BufferGeometry, color: number, opacity = 0) =>
  new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
/** How fast a boss walks, from where it was last. */
export class Pace {
  private x = 0;
  private z = 0;
  of(g: Golem, dt: number): number {
    const speed = Math.hypot(g.x - this.x, g.z - this.z) / Math.max(dt, 1e-3);
    this.x = g.x;
    this.z = g.z;
    return speed > 40 ? 0 : speed; // it was put there, it did not walk
  }
}

const bend = new THREE.Vector3(), knee = new THREE.Vector3(), axis = { x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() }, frame = new THREE.Matrix4();
/** Turns a joint that was made hanging down along -y, so that it reaches from one place to another with its front towards `front`. */
export function hang(bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, front: THREE.Vector3): void {
  axis.y.copy(from).sub(to).normalize();
  axis.z.copy(front).addScaledVector(axis.y, -front.dot(axis.y)).normalize().negate();
  axis.x.crossVectors(axis.y, axis.z);
  bone.position.copy(from);
  bone.quaternion.setFromRotationMatrix(frame.makeBasis(axis.x, axis.y, axis.z));
}
/** Bends a limb of two parts so that it goes from `from` to `to`, with its knee or elbow towards `way`. Gives back where it ends. */
export function limb(upper: THREE.Bone, lower: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, way: THREE.Vector3, long: [number, number], front: THREE.Vector3): THREE.Vector3 {
  const [a, b] = long, line = bend.copy(to).sub(from), far = Math.min(line.length(), (a + b) * 0.999);
  line.normalize();
  const along = (a * a - b * b + far * far) / (2 * far), out = Math.sqrt(Math.max(0, a * a - along * along));
  knee.copy(way).addScaledVector(line, -way.dot(line)).normalize().multiplyScalar(out).addScaledVector(line, along).add(from);
  to.copy(from).addScaledVector(line, far);
  hang(upper, from, knee, front);
  hang(lower, knee, to, front);
  return to;
}
/** Turns a row of joints that were made lying along +z, so that they follow a line of places. Each turns its top as near to `up` as it can. */
export function thread(bones: THREE.Bone[], at: THREE.Vector3[], up: THREE.Vector3[]): void {
  for (let i = 0; i < bones.length; i++) {
    axis.z.copy(at[Math.min(at.length - 1, i + 1)]).sub(at[Math.max(0, i - 1)]).normalize();
    axis.y.copy(up[i]).addScaledVector(axis.z, -up[i].dot(axis.z)).normalize();
    bones[i].position.copy(at[i]);
    bones[i].quaternion.setFromRotationMatrix(frame.makeBasis(axis.x.crossVectors(axis.y, axis.z), axis.y, axis.z));
  }
}
