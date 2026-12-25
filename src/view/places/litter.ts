import * as THREE from 'three';
import { dice, hue } from '../bosses/clay';
import type { Felt } from '../forces';
import { things } from './kit';
import { shape } from './shapes';

/** What lies about in a place: leaves, feathers, ash or snow. */
export interface Lying { count: number; colors: number[]; size: number; /** How long for its width: a feather is long and thin. */ long?: number; near: number; far: number; /** How fast it sinks, and how easily it is moved. */ sinks?: number; light?: number }

const WALL = 15.5, SUNK = 0.03;
/** Something light that lies on the ground until a push lifts it, and then drifts down again. Only what moves costs anything. */
export class Litter {
  readonly mesh: THREE.InstancedMesh;
  private readonly at: Float32Array;
  private readonly v: Float32Array;
  private readonly turn: Float32Array;
  private readonly spin: Float32Array;
  private readonly awake: Uint8Array;
  private readonly count: number;
  private readonly holder = new THREE.Object3D();
  private clock = 0;

  constructor(private readonly how: Lying) {
    const { count, colors, size, long = 1.5, near, far } = how, roll = dice(count * 7), w = 0.42;
    this.count = count;
    this.mesh = things(count, clay => {
      // Two halves with a fold between them.
      clay.add('', shape([0, 0, -long / 2, -w, 0.12, 0.05, 0, 0, long / 2, 0, 0, -long / 2, 0, 0, long / 2, w, 0.12, 0.05]), (p, to) => { to.setScalar(0.86 + 0.14 * p.chance); });
    }, Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), { name: 'litter' }));
    this.mesh.castShadow = false;
    this.at = new Float32Array(count * 3); this.v = new Float32Array(count * 3); this.turn = new Float32Array(count * 3); this.spin = new Float32Array(count * 3); this.awake = new Uint8Array(count);
    const tone = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = roll() * Math.PI * 2, r = Math.sqrt(near * near + roll() * (far * far - near * near)) + Math.sin(a * 3) * 0.8;
      this.at.set([Math.sin(a) * r, SUNK, Math.cos(a) * r], i * 3);
      this.turn.set([(roll() - 0.5) * 0.3, roll() * 6.3, (roll() - 0.5) * 0.3], i * 3);
      this.mesh.setColorAt(i, tone.copy(hue(colors[Math.floor(roll() * colors.length)])).multiplyScalar(0.85 + roll() * 0.3));
      this.put(i, size * (0.7 + ((i * 0.618) % 1) * 0.6));
    }
  }

  private put(i: number, size = this.how.size * (0.7 + ((i * 0.618) % 1) * 0.6)) {
    const { holder, at, turn } = this, j = i * 3;
    holder.position.set(at[j], at[j + 1], at[j + 2]);
    holder.rotation.set(turn[j], turn[j + 1], turn[j + 2]);
    holder.scale.setScalar(size);
    holder.updateMatrix();
    this.mesh.setMatrixAt(i, holder.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private lift(i: number, vx: number, vy: number, vz: number) {
    const j = i * 3, odd = Math.sin(i * 12.9 + this.clock * 3);
    this.v[j] += vx; this.v[j + 1] += vy * (0.7 + 0.6 * Math.abs(odd)); this.v[j + 2] += vz;
    if (!this.awake[i]) this.spin.set([odd * 7, Math.cos(i * 3.1) * 6, Math.sin(i * 5.3) * 7], j);
    this.awake[i] = 1;
  }

  draw({ pushes, blasts, swirls }: Felt, dt: number): void {
    if (!this.mesh.count || !dt) return;
    this.clock += dt;
    const { at, v, turn, spin, awake } = this, { sinks = 0.9, light = 1 } = this.how, h = Math.min(dt, 1 / 30);
    for (let i = 0; i < this.mesh.count; i++) {
      const j = i * 3, x = at[j], z = at[j + 2];
      for (const p of pushes) {
        const fast = Math.hypot(p.vx, p.vz);
        if (fast < 1.5) continue;
        const dx = x - p.x, dz = z - p.z, far = Math.hypot(dx, dz), wide = p.r + 0.35;
        if (far < wide && at[j + 1] < 0.7) { const k = light * (1 - far / wide) * fast * 6 * h; this.lift(i, (dx / (far || 1)) * k * 1.2 + p.vx * k * 0.12, k * 1.6, (dz / (far || 1)) * k * 1.2 + p.vz * k * 0.12); }
      }
      for (const b of blasts) {
        const dx = x - b.x, dz = z - b.z, far = Math.hypot(dx, dz) || 0.01, r = b.r * 1.3;
        if (far > r || (b.angle !== undefined && (dx * Math.sin(b.angle) - dz * Math.cos(b.angle)) / far < Math.cos(b.half ?? Math.PI))) continue;
        const k = light * b.power * (1 - (far / r) * 0.7) * 0.75;
        this.lift(i, (dx / far) * k, k * (0.35 + b.lift * 0.4), (dz / far) * k);
      }
      for (const s of swirls) {
        const dx = x - s.x, dz = z - s.z, far = Math.hypot(dx, dz) || 0.01;
        if (far > s.r) continue;
        const k = light * Math.min(1, 5 * h);
        this.lift(i, ((-dz / far) * s.spin - (dx / far) * s.pull - v[j]) * k, (Math.max(0.6, s.lift) - v[j + 1]) * k, ((dx / far) * s.spin - (dz / far) * s.pull - v[j + 2]) * k);
      }
      if (!awake[i]) continue;
      // It falls slowly, and sways from side to side as it does.
      const sway = Math.sin(this.clock * 3.1 + i * 1.7) * 1.3, drag = Math.exp(-2.1 * h);
      v[j] = v[j] * drag + (0.35 + sway) * h; v[j + 1] = v[j + 1] * drag - sinks * 2.6 * h; v[j + 2] = v[j + 2] * drag + Math.cos(this.clock * 2.7 + i) * 1.1 * h;
      for (let k = 0; k < 3; k++) { at[j + k] += v[j + k] * h; turn[j + k] += spin[j + k] * h; }
      const out = Math.hypot(at[j], at[j + 2]);
      if (out > WALL) { at[j] *= WALL / out; at[j + 2] *= WALL / out; v[j] *= -0.2; v[j + 2] *= -0.2; }
      if (at[j + 1] < SUNK) {
        at[j + 1] = SUNK;
        v[j] *= 0.8; v[j + 2] *= 0.8; v[j + 1] = 0;
        for (const k of [0, 2]) { spin[j + k] = 0; turn[j + k] = Math.atan2(Math.sin(turn[j + k]), Math.cos(turn[j + k])) * 0.7; }
        spin[j + 1] *= 0.9;
        if (Math.hypot(v[j], v[j + 2]) < 0.12) awake[i] = 0;
      }
      this.put(i);
    }
  }

  set dense(share: number) { this.mesh.count = Math.floor(this.count * share); }
}
