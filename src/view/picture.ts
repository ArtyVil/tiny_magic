import * as THREE from 'three';
import './brush';
import type { Quality } from './quality';

/** How a place colours what is seen in it: what its darks lean to, and how strong its colours and its glow are. */
export interface Grade { shade: number; /** How far the darks go towards it, from 0 to 1. */ tint?: number; rich?: number; glow?: number; /** The colour of the ring in which the place appears. */ ring: number }

const LEVELS = 5, SPREAD_SECONDS = 1.1;
/** How far the ring has to go, in its own measure: the ground up to the horizon is 1, and the sky lies above that. */
const WHOLE = 1.95;
/** The place of the ring after a share of its time. It leaves the wizard quickly and slows down as it climbs. */
export const ringAt = (t: number): number => WHOLE * (1 - (1 - Math.min(1, Math.max(0, t))) ** 1.35);

const VERTEX = 'varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fragmentShader: string, uniforms: Record<string, unknown>, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({
  vertexShader: VERTEX, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, ...more,
});

/** Only what is brighter than white glows, so that nothing merely lit by the sun ever does. */
const BRIGHT = `uniform sampler2D from; uniform vec2 dot1; varying vec2 at;
  vec3 over(vec2 p) { vec3 c = min(texture2D(from, p).rgb, 9.0); float most = max(c.r, max(c.g, c.b)), more = max(0.0, most - 0.95); return c * (more / max(most, 0.001)) / (1.0 + most * 0.22); }
  void main() { gl_FragColor = vec4((over(at + dot1 * vec2(-0.5, -0.5)) + over(at + dot1 * vec2(0.5, -0.5)) + over(at + dot1 * vec2(-0.5, 0.5)) + over(at + dot1 * vec2(0.5, 0.5))) * 0.25, 1.0); }`;
const DOWN = `uniform sampler2D from; uniform vec2 dot1; varying vec2 at;
  void main() { vec3 c = texture2D(from, at).rgb * 4.0;
    for (int i = 0; i < 4; i++) c += texture2D(from, at + dot1 * vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0)).rgb;
    gl_FragColor = vec4(c * 0.125, 1.0); }`;
const UP = `uniform sampler2D from; uniform vec2 dot1; uniform float share; varying vec2 at;
  void main() { vec3 c = vec3(0.0);
    for (int i = 0; i < 4; i++) { float s = i < 2 ? -1.0 : 1.0, u = i % 2 == 0 ? -1.0 : 1.0; c += texture2D(from, at + dot1 * vec2(s, u) * 0.75).rgb * 2.0 + texture2D(from, at + dot1 * (i % 2 == 0 ? vec2(s * 1.5, 0.0) : vec2(0.0, s * 1.5))).rgb; }
    gl_FragColor = vec4(c / 12.0 * share, 1.0); }`;
const LAST = `uniform sampler2D now, soft, was, deep; uniform vec3 ink; uniform vec2 lens, line1; uniform float inked; uniform vec3 shade, ring, eye, feet; uniform mat4 back; uniform vec2 dot1; uniform float tint, rich, glow, edge, plain, time; varying vec2 at;
  float grain(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
  float cloudy(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + 1.0), f.x), f.y); }
  /** Finds which way an edge runs through this dot, and blends along it. Bright colours count as white, or their edges would stay hard. */
  float light(vec3 c) { return sqrt(min(1.0, dot(c, vec3(0.3, 0.59, 0.11)))); }
  vec3 smoothed() {
    vec3 c = texture2D(now, at).rgb;
    float a = light(texture2D(now, at + dot1 * vec2(-1.0, -1.0)).rgb), b = light(texture2D(now, at + dot1 * vec2(1.0, -1.0)).rgb), d = light(texture2D(now, at + dot1 * vec2(-1.0, 1.0)).rgb), e = light(texture2D(now, at + dot1).rgb), m = light(c);
    float low = min(m, min(min(a, b), min(d, e))), high = max(m, max(max(a, b), max(d, e)));
    if (high - low < max(0.045, high * 0.11)) return c;
    vec2 way = vec2(d + e - a - b, a + d - b - e); // along the edge, and not across it
    way = clamp(way / (min(abs(way.x), abs(way.y)) + max((a + b + d + e) * 0.03, 0.008)), -6.0, 6.0) * dot1;
    vec3 near = 0.5 * (min(texture2D(now, at - way / 6.0).rgb, 4.0) + min(texture2D(now, at + way / 6.0).rgb, 4.0)), wide = near * 0.5 + 0.25 * (min(texture2D(now, at - way * 0.5).rgb, 4.0) + min(texture2D(now, at + way * 0.5).rgb, 4.0));
    float l = light(wide);
    return l < low || l > high ? near : wide;
  }
  /** One divided by how far away it is. That is even across a flat face, so whatever isn't even is an edge. */
  float near1(vec2 p) { return 1.0 - texture2D(deep, p).r * lens.x; }
  /** How sharply the shape bends between three dots in a row, from -1 where an edge stands out to 1 where two faces meet in a corner, and how far it falls away. */
  vec2 bent(float a, float b, float c) { float left = (b - a) * lens.y / b, right = (c - b) * lens.y / b; return vec2((right - left) / sqrt((1.0 + left * left) * (1.0 + right * right)), max(b - a, b - c) / b); }
  /** Draws a dark line round things and in deep corners, and a light one on edges that stand out. */
  vec3 drawn(vec3 c) {
    float m = near1(at);
    if (m < lens.x * 0.00001 + 1.0 - lens.x + 0.0000005) return c; // the sky
    vec2 x = bent(near1(at - vec2(line1.x, 0.0)), m, near1(at + vec2(line1.x, 0.0))), y = bent(near1(at - vec2(0.0, line1.y)), m, near1(at + vec2(0.0, line1.y)));
    float far = 0.1 / m, edge = smoothstep(0.02, 0.06, max(x.y, y.y)), corner = smoothstep(0.35, 0.8, max(x.x, y.x)), ridge = smoothstep(0.35, 0.8, max(-x.x, -y.x)) * (1.0 - edge);
    float much = inked * smoothstep(120.0, 25.0, far) * (1.0 - smoothstep(0.9, 1.4, max(c.r, max(c.g, c.b))));
    c *= 1.0 + ridge * 0.35 * much;
    return mix(c, ink + c * 0.12, max(edge * 0.85, corner * 0.5) * much);
  }
  void main() {
    vec3 c = drawn(smoothed()) + texture2D(soft, at).rgb * glow;
    if (plain < 1.0) c = mix(texture2D(was, at).rgb, c, plain);
    else if (edge < ${WHOLE.toFixed(2)}) {
      // Where the line of sight meets the ground, or how far above the horizon it goes.
      vec4 end = back * vec4(at * 2.0 - 1.0, 1.0, 1.0); vec3 way = normalize(end.xyz / end.w - eye);
      float far = way.y < -0.0005 ? length(eye.xz - way.xz * eye.y / way.y - feet.xz) : 1e5;
      float s = far / (far + 11.0) + max(way.y, 0.0) * 1.1 + (cloudy(way.y < -0.0005 ? (eye.xz - way.xz * eye.y / way.y) * 0.9 : way.xz * 9.0 + way.y * 14.0) - 0.5) * 0.045;
      float line = s - edge;
      if (line > 0.0) c = texture2D(was, at).rgb;
      c += ring * (3.2 * smoothstep(0.012, 0.0, abs(line)) + 0.5 * exp(-abs(line) * 26.0));
    }
    float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(light), c, rich);
    c += shade * tint * (1.0 - smoothstep(0.0, 0.22, light)) * 0.16;
    // Bright colours bend towards white instead of being cut off.
    float most = max(c.r, max(c.g, c.b));
    c += max(0.0, most - 1.0) * 0.07;
    c = mix(c, 0.72 + 0.28 * (1.0 - exp(-(c - 0.72) / 0.28)), step(0.72, c));
    float corner = smoothstep(0.42, 0.86, length((at - 0.5) * vec2(1.12, 1.0)));
    c *= 1.0 - 0.3 * corner;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (grain(at * 911.0 + fract(time)) - 0.5) / 255.0;
  }`;

/**
 * The way from the scene to the screen. The scene is drawn into a buffer that holds colours brighter than white.
 * From that come the glow round bright things, the colours of the place, and the ring in which a new place appears.
 */
export class Picture {
  private scene: THREE.WebGLRenderTarget;
  private was: THREE.WebGLRenderTarget | null = null;
  private readonly soft: THREE.WebGLRenderTarget[] = [];
  private readonly sheet = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
  private readonly table = new THREE.Scene();
  private readonly lens = new THREE.Camera();
  private readonly bright = pass(BRIGHT, { from: null, dot1: new THREE.Vector2() });
  private readonly down = pass(DOWN, { from: null, dot1: new THREE.Vector2() });
  private readonly up = pass(UP, { from: null, dot1: new THREE.Vector2(), share: 1 }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  private readonly copy = pass('uniform sampler2D from, soft; uniform float glow; varying vec2 at; void main() { gl_FragColor = texture2D(from, at) + texture2D(soft, at) * glow; }', { from: null, soft: null, glow: 0 });
  private readonly last = pass(LAST, {
    now: null, soft: null, was: null, deep: null, ink: new THREE.Color(0x1c1b3a), lens: new THREE.Vector2(), line1: new THREE.Vector2(), inked: 1, shade: new THREE.Color(), ring: new THREE.Color(), eye: new THREE.Vector3(), feet: new THREE.Vector3(), back: new THREE.Matrix4(), dot1: new THREE.Vector2(), tint: 0, rich: 1, glow: 0, edge: WHOLE, plain: 1, time: 0,
  });
  private readonly size = new THREE.Vector2();
  private glowing = true;
  /** Without this the card can't draw colours brighter than white. The picture is right all the same, only without a glow. */
  private readonly small: boolean;
  private clock = 0;
  /** How much of the way the ring has gone, from 0 to 1. */
  private gone = 1;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    renderer.info.autoReset = false; // one picture takes several draws
    this.small = renderer.extensions.has('EXT_color_buffer_float');
    this.sheet.frustumCulled = false;
    this.table.add(this.sheet);
    this.scene = this.buffer(4, 4, 2, true);
    this.soft = Array.from({ length: LEVELS }, () => this.buffer(2, 2));
  }

  private buffer(width: number, height: number, samples = 0, depthBuffer = false) {
    // Three small numbers for each colour. Four larger ones look the same and took a third longer for the whole picture.
    const kind = this.small ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.UnsignedByteType, format: THREE.RGBAFormat };
    return new THREE.WebGLRenderTarget(width, height, { ...kind, samples, depthBuffer, resolveDepthBuffer: depthBuffer, depthTexture: depthBuffer ? new THREE.DepthTexture(width, height, THREE.UnsignedIntType) : null, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  }

  /** Whether a new place is still spreading. */
  get spreading(): boolean { return this.gone < 1; }

  setQuality(level: Quality): void {
    this.glowing = level > 0;
    // Two samples and the smoothing at the end look like four, and take a quarter less time where there is grass.
    const samples = [0, 0, 2, 4][level];
    if (this.scene.samples === samples) return;
    this.scene.dispose();
    this.scene = this.buffer(this.scene.width, this.scene.height, samples, true);
  }

  resize(): void {
    this.renderer.getDrawingBufferSize(this.size);
    const { x, y } = this.size;
    this.scene.setSize(x, y);
    this.soft.forEach((t, i) => t.setSize(Math.max(1, x >> (i + 1)), Math.max(1, y >> (i + 1))));
    this.was?.setSize(x, y);
    if (this.was) this.gone = 1; // what was kept is gone with the old size
  }

  /** Everything is drawn into this one. Surfaces must be made ready for it too, as its colours differ from the screen's. */
  use(): void { this.renderer.setRenderTarget(this.scene); }

  /** Keeps what is on the screen, and lets the next picture spread over it from these feet. */
  spread(x: number, z: number): void {
    if (!this.was) {
      this.was = this.buffer(this.scene.width, this.scene.height); // the first time there is nothing but the dark
      this.renderer.setRenderTarget(this.was);
      this.renderer.setClearColor(0x000000, 1);
      this.renderer.clear();
    } else if (!this.spreading) {
      Object.entries({ from: this.scene.texture, soft: this.soft[0].texture, glow: this.last.uniforms.glow.value }).forEach(([k, v]) => { this.copy.uniforms[k].value = v; });
      this.lay(this.copy, this.was);
    }
    this.gone = 0;
    this.last.uniforms.feet.value.set(x, 0, z);
  }

  private lay(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.sheet.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.table, this.lens);
  }

  /** `calm` lets a new place fade in, for players who want less motion. */
  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera, grade: Grade, dt: number, calm = false): void {
    const { renderer, soft, last, bright, down, up } = this;
    this.use();
    renderer.render(scene, camera);
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    if (this.glowing) {
      const dots = (m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget) => { m.uniforms.from.value = from.texture; m.uniforms.dot1.value.set(1 / from.width, 1 / from.height); };
      dots(bright, this.scene);
      this.lay(bright, soft[0]);
      for (let i = 1; i < LEVELS; i++) { dots(down, soft[i - 1]); this.lay(down, soft[i]); }
      for (let i = LEVELS - 1; i > 0; i--) { dots(up, soft[i]); up.uniforms.share.value = 0.72; this.lay(up, soft[i - 1]); }
    }
    this.clock += dt;
    // A place takes a moment to make. The ring waits for it instead of jumping ahead.
    if (this.gone < 1) this.gone = Math.min(1, this.gone + Math.min(dt, 1 / 30) / (calm ? 0.35 : SPREAD_SECONDS));
    const u = last.uniforms;
    u.now.value = this.scene.texture;
    u.soft.value = soft[0].texture;
    u.was.value = this.was?.texture ?? null;
    u.dot1.value.set(1 / this.scene.width, 1 / this.scene.height);
    u.deep.value = this.scene.depthTexture;
    u.lens.value.set(1 - camera.near / camera.far, this.scene.height / (2 * Math.tan((camera.fov * Math.PI) / 360)));
    u.line1.value.set(1 / this.scene.width, 1 / this.scene.height);
    u.shade.value.setHex(grade.shade);
    u.ring.value.setHex(grade.ring);
    u.eye.value.copy(camera.position);
    u.back.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    Object.entries({ tint: grade.tint ?? 0.5, rich: grade.rich ?? 1.08, glow: this.glowing ? (grade.glow ?? 0.8) * 0.5 : 0, edge: this.spreading && !calm ? ringAt(this.gone) : WHOLE, plain: calm ? this.gone : 1, time: this.clock }).forEach(([k, v]) => { u[k].value = v; });
    this.lay(last, null);
    renderer.autoClear = clear;
  }
}
