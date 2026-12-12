import * as THREE from 'three';

const MOST = 4000;

/** Up to 4,000 soft dots drawn in one go. The oldest is replaced when they run out. */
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
          gl_FragColor = vec4(paint.rgb, paint.a * (1.0 - d * d));
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
  }

  get alive(): number {
    let n = 0;
    for (let i = 0; i < MOST; i++) if (this.life[i * 3] > 0) n++;
    return n;
  }

  /** Turns a rate such as 0.4 per frame into whole particles, carrying the rest over. */
  howMany(n: number): number {
    this.owed += n * this.density;
    const whole = Math.floor(this.owed);
    this.owed -= whole;
    return whole;
  }

  /** `scatter` is random speed, `pull` is upward (or, when negative, downward) force. */
  add(x: number, y: number, z: number, color: number, scatter: number, size: number, life: number, pull: number, vx = 0, vy = 0, vz = 0): void {
    const i = this.next, j = i * 3;
    this.next = (i + 1) % MOST;
    this.color.setHex(color);
    this.at.set([x, y, z], j);
    this.tint.set([this.color.r, this.color.g, this.color.b], j);
    this.look.set([size * (0.6 + Math.random() * 0.8), 1], i * 2);
    this.speed.set([vx + (Math.random() - 0.5) * scatter, vy + Math.random() * scatter * 0.5, vz + (Math.random() - 0.5) * scatter], j);
    const seconds = life * (0.6 + Math.random() * 0.6);
    this.life.set([seconds, seconds, pull], j);
  }

  step(dt: number): void {
    for (let i = 0; i < MOST; i++) {
      const j = i * 3;
      if (this.life[j] <= 0) continue;
      this.life[j] -= dt;
      this.speed[j + 1] += this.life[j + 2] * dt;
      this.at[j] += this.speed[j] * dt;
      this.at[j + 1] = Math.max(0.05, this.at[j + 1] + this.speed[j + 1] * dt);
      this.at[j + 2] += this.speed[j + 2] * dt;
      this.look[i * 2 + 1] = Math.max(0, this.life[j] / this.life[j + 1]);
    }
    for (const name of ['position', 'tint', 'look']) this.points.geometry.attributes[name].needsUpdate = true;
  }
}
