import * as THREE from 'three';
import { shine } from './shine';

const MOST = 4000;

/** Up to 4,000 dabs of paint drawn in one go, each with a bright middle and a deeper edge. Those alive are kept together at the front, so the rest cost nothing. When they run out, others are replaced in turn. */
export class Particles {
  readonly points: THREE.Points;
  /** Share of the particles to show, from 0 to 1. Lower is faster. */
  density = 1;

  private readonly at = new Float32Array(MOST * 3);
  private readonly tint = new Float32Array(MOST * 3);
  private readonly look = new Float32Array(MOST * 2); // size and opacity
  private readonly speed = new Float32Array(MOST * 3);
  private readonly life = new Float32Array(MOST * 3); // seconds left, whole life, pull
  private readonly color = new THREE.Color();
  private count = 0;
  private next = 0;
  private owed = 0;

  constructor() {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    shape.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    shape.setAttribute('look', new THREE.BufferAttribute(this.look, 2).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(shape, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 tint; attribute vec2 look; varying vec4 paint;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          paint = vec4(tint, look.y);
          gl_PointSize = look.y <= 0.0 ? 0.0 : min(64.0, look.x * 900.0 / -p.z);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `varying vec4 paint;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float wide = 0.34 + 0.44 * min(1.0, paint.a * 1.4), out1 = 1.0 - smoothstep(wide - 0.1, wide, d), core = 1.0 - smoothstep(wide * 0.58, wide * 0.68, d);
          gl_FragColor = vec4(mix(paint.rgb * mix(paint.rgb, vec3(0.62, 0.76, 1.0), 0.35) * 0.9, paint.rgb, core), out1 * min(0.88, paint.a * 1.7));
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
  }

  get alive(): number { return this.count; }

  /** Turns a rate such as 0.4 per frame into whole particles, carrying the rest over. */
  howMany(n: number): number {
    this.owed += n * this.density;
    const whole = Math.floor(this.owed);
    this.owed -= whole;
    return whole;
  }

  /** `scatter` is random speed, `pull` is upward (or, when negative, downward) force. */
  add(x: number, y: number, z: number, color: number, scatter: number, size: number, life: number, pull: number, vx = 0, vy = 0, vz = 0): void {
    const i = this.count < MOST ? this.count++ : (this.next = (this.next + 1) % MOST), j = i * 3, { at, tint, look, speed, life: left } = this;
    const { r, g, b } = shine(this.color.setHex(color), 1.1), seconds = life * (0.6 + Math.random() * 0.6);
    at[j] = x; at[j + 1] = y; at[j + 2] = z;
    tint[j] = r; tint[j + 1] = g; tint[j + 2] = b;
    look[i * 2] = size * (0.6 + Math.random() * 0.8); look[i * 2 + 1] = 1;
    speed[j] = vx + (Math.random() - 0.5) * scatter; speed[j + 1] = vy + Math.random() * scatter * 0.5; speed[j + 2] = vz + (Math.random() - 0.5) * scatter;
    left[j] = left[j + 1] = seconds; left[j + 2] = pull;
  }

  step(dt: number): void {
    const { at, look, speed, life } = this;
    for (let i = 0; i < this.count; i++) {
      const j = i * 3;
      if ((life[j] -= dt) <= 0) { this.fill(i--); continue; }
      speed[j + 1] += life[j + 2] * dt;
      at[j] += speed[j] * dt;
      at[j + 1] = Math.max(0.05, at[j + 1] + speed[j + 1] * dt);
      at[j + 2] += speed[j + 2] * dt;
      look[i * 2 + 1] = life[j] / life[j + 1];
    }
    const { geometry } = this.points;
    geometry.setDrawRange(0, this.count);
    if (!this.count) return;
    for (const name of ['position', 'tint', 'look']) {
      const a = geometry.attributes[name] as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }

  /** Puts the last one in the place of one that has gone out. */
  private fill(i: number) {
    const last = --this.count;
    for (const list of [this.at, this.tint, this.speed, this.life]) list.copyWithin(i * 3, last * 3, last * 3 + 3);
    this.look.copyWithin(i * 2, last * 2, last * 2 + 2);
  }
}
