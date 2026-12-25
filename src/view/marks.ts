import * as THREE from 'three';
import type { Stamp } from './forces';
import { REACH, shared } from './places/ground';

/** How many marks can be made in one frame. The rest wait for nothing: they are dropped, and nobody can tell. */
const MOST = 96, SIZE = 512, FADES_EVERY = 0.1;
/** Seconds until a full mark is gone: pressed, scorched, frosted, and still hot. */
const LASTS = [9, 16, 11, 1.5];

const VERTEX = `attribute vec4 spot, much; attribute float shape; varying vec2 p; varying vec4 paint; varying float kind;
  void main() { p = position.xy; paint = much; kind = shape; float c = cos(spot.w), s = sin(spot.w);
    vec2 q = shape > 1.5 ? position.xy * vec2(0.42, 1.0) : position.xy;
    // Seen from above. A foot points the way it goes, and angle 0 is towards -z.
    gl_Position = vec4((spot.xy + mat2(c, s, -s, c) * vec2(q.x, -q.y) * spot.z) / ${(REACH / 2).toFixed(1)}, 0.0, 1.0); }`;
const FRAGMENT = `varying vec2 p; varying vec4 paint; varying float kind;
  float grain(vec2 q) { return fract(sin(dot(q, vec2(12.99, 78.23))) * 43758.55); }
  float soft(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + 1.0), f.x), f.y); }
  void main() {
    float d = length(p), k = smoothstep(1.0, 0.35, d);
    if (kind > 1.5) k = smoothstep(1.0, 0.7, d) * (1.0 - 0.8 * smoothstep(0.16, 0.05, abs(p.y + 0.22))); // the sole and the heel
    else if (kind > 0.5) { float turn = atan(p.y, p.x); k = smoothstep(0.0, 0.45, 1.0 - d * (0.95 + 0.4 * soft(vec2(turn * 2.6 + paint.x * 9.0, 3.0)) + 0.25 * soft(p * 5.0 + 7.0))); }
    gl_FragColor = paint * k;
  }`;

/** What the ground remembers: a picture of it from above that spells and feet draw in, and that fades by itself. */
export class Marks {
  private readonly picture = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  private readonly stamps: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly wipe: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly table = new THREE.Scene();
  private readonly cloth = new THREE.Scene();
  private readonly lens = new THREE.Camera();
  private readonly spot = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly much = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly shape = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
  private sinceFade = 0;
  /** How long until there is nothing left to fade. */
  private busy = 0;
  private blank = false;

  constructor() {
    const add = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } as const;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    for (const [name, a] of [['spot', this.spot], ['much', this.much], ['shape', this.shape]] as const) g.setAttribute(name, a.setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    this.stamps = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, blendEquation: THREE.AddEquation, ...add }));
    this.wipe = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
      new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform vec4 less; void main() { gl_FragColor = less; }', uniforms: { less: { value: new THREE.Vector4() } }, ...add, blendEquation: THREE.ReverseSubtractEquation }));
    this.stamps.frustumCulled = this.wipe.frustumCulled = false;
    this.table.add(this.stamps);
    this.cloth.add(this.wipe);
    shared.marks.value = this.picture.texture;
  }

  /** Forgets everything, for another place. */
  clear(): void { this.blank = true; }

  draw(renderer: THREE.WebGLRenderer, stamps: Stamp[], dt: number): void {
    this.sinceFade += dt;
    if (stamps.length) this.busy = Math.max(...LASTS);
    const fades = this.sinceFade >= FADES_EVERY && this.busy > 0;
    if (!stamps.length && !fades && !this.blank) return;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.picture);
    if (this.blank) {
      renderer.setClearColor(0, 0);
      renderer.clear(true, false, false);
      this.blank = false;
      // Both are drawn once with nothing in them, so that the first footprint of a fight doesn't have to wait for its program.
      this.wipe.material.uniforms.less.value.set(0, 0, 0, 0);
      this.stamps.geometry.instanceCount = 0;
      renderer.render(this.cloth, this.lens);
      renderer.render(this.table, this.lens);
    }
    if (fades) {
      // The picture holds whole steps of 1/255, so that is the least that can be taken away.
      const steps = LASTS.map(s => Math.max(1, Math.round((255 * this.sinceFade) / s)) / 255);
      this.wipe.material.uniforms.less.value.set(...steps as [number, number, number, number]);
      renderer.render(this.cloth, this.lens);
      this.busy -= this.sinceFade;
      this.sinceFade = 0;
    }
    if (stamps.length) {
      const some = stamps.slice(-MOST);
      some.forEach((s, i) => {
        this.spot.setXYZW(i, s.x, s.z, s.r, s.angle);
        this.much.setXYZW(i, s.press, s.scorch, s.frost, s.heat);
        this.shape.setX(i, s.shape === 'foot' ? 2 : s.shape === 'rough' ? 1 : 0);
      });
      for (const a of [this.spot, this.much, this.shape]) a.needsUpdate = true;
      this.stamps.geometry.instanceCount = some.length;
      renderer.render(this.table, this.lens);
    }
    renderer.autoClear = autoClear;
  }
}
