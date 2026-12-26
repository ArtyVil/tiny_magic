import * as THREE from 'three';
import type { Land } from '../../game/places';
import type { GameEvent, World } from '../../game/world';
import { Clay, clamp, hue, lit, shining, step, type Drawing, type Paint, type Put, type Spot } from '../bosses/clay';
import { SHINE } from '../shine';
import type { SpellView } from '../spell-view';
import type { Air } from './air';
import { NOISE, STROKES, WIND, floored, shared } from './ground';
import { foliage, type Card } from './leaves';

export { shared };

/** What a place needs to draw one frame. */
export interface Seen { land: Land; w: World; dt: number; clock: number; spells: SpellView }
/** A place on the screen. It never changes the state of the game. */
export interface PlaceView {
  readonly root: THREE.Group;
  readonly air: Air;
  draw?(seen: Seen): void;
  react?(events: GameEvent[], spells: SpellView): void;
  /** How much of what isn't needed to play is drawn, from 0 to 1. */
  dense?(share: number): void;
}

/** Changes one of Three.js's own surfaces a little. `name` tells it apart from the plain one. */
function adjust<M extends THREE.Material>(material: M, name: string, change: (shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) => void): M {
  material.onBeforeCompile = change;
  material.customProgramCacheKey = () => name;
  return material;
}
/** Things that can stand between the camera and the wizard. Where they do, they turn to a grid of dots that can be seen through. */
const cutting = (fragment: string) => fragment.replace('void main() {', `uniform vec3 who;
  void main() {
    vec3 look = -vViewPosition;
    float along = dot(look, who) / dot(who, who), grain = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
    if (along < 0.93 && smoothstep(0.7, 1.7, length(look - who * along)) < grain) discard;
    if (smoothstep(1.2, 2.6, length(look)) < grain) discard;`);
/** Lets a surface show the strokes it was painted with. */
const brushed = (s: { vertexShader: string; fragmentShader: string }, size: number, much: number) => {
  s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 spot;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = position;');
  s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 spot; ${NOISE}\nvoid main() {`).replace('#include <color_fragment>', `#include <color_fragment>\n${STROKES(size, much)}`);
};
const standing = () => adjust(lit(), 'place-standing', s => { s.uniforms.who = shared.who; brushed(s, 0.9, 0.09); s.fragmentShader = cutting(s.fragmentShader); });
/** What is far away is painted with a broader brush. */
const distant = () => adjust(lit(), 'place-far', s => brushed(s, 0.34, 0.11));
/** Lamps and such, which shine by themselves and still can be seen through. */
export const lampLight = (color: number): THREE.MeshLambertMaterial => { const m = standing(); m.emissive.setHex(color); return m; };
/** Runes, crystals and fire, which no light or shadow changes. `move` is put into the shader that places their corners. */
export const glowing = (name = 'place-glowing', move = ''): THREE.MeshBasicMaterial => adjust(shining(), name, s => {
  Object.assign(s.uniforms, { who: shared.who, time: shared.time });
  s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float time; varying vec3 vViewPosition;\nvoid main() {')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`).replace('#include <project_vertex>', '#include <project_vertex>\nvViewPosition = -mvPosition.xyz;');
  s.fragmentShader = `varying vec3 vViewPosition;\n${cutting(s.fragmentShader)}`.replace('#include <opaque_fragment>', `vec3 c = outgoingLight; ${SHINE(0.6)} outgoingLight = c;\n#include <opaque_fragment>`);
});
/** Leaves, cloth and weed, which move in the wind or the water. */
const swaying = () => adjust(Object.assign(lit(), { side: THREE.DoubleSide, flatShading: false }), 'place-swaying', s => {
  Object.assign(s.uniforms, { who: shared.who, time: shared.time, gust: shared.gust });
  s.vertexShader = s.vertexShader.replace('void main() {', `attribute float swing; varying float curved; uniform float time; uniform vec4 gust; ${WIND}\nvoid main() {`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      curved = step(swing, -0.0001); float swing = abs(swing);
      transformed.xz += swing * vec2(sin(time * 1.3 + position.x * 0.31 + position.y * 0.4), cos(time * 1.1 + position.z * 0.37 + position.y * 0.3));
      { vec2 lean = breeze(position.xz + position.y * 0.6) - 0.2 + blown(position.xz) * 2.0; transformed.xz += min(swing, 0.4) * lean * 1.6; transformed.y -= min(swing, 0.4) * abs(sin(time * 5.1 + position.x * 2.3 + position.z * 1.7)) * length(lean) * 0.5; }`);
  // The leaves of a crown are lit as if it were one round shape. Light comes through them, so both sides are the same.
  s.fragmentShader = cutting(s.fragmentShader).replace('uniform vec3 who;', 'uniform vec3 who; varying float curved;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (curved > 0.5) normal *= faceDirection;');
});

const flooring = () => adjust(lit(), 'place-floor', floored);
/** Paints of ground that feet sink into. */
const SOFT = new WeakSet<Paint>();
export const soft = (paint: Paint): Paint => { SOFT.add(paint); return paint; };

/** `floor` takes shadows, `tall` casts them too, `far` does neither, `glow` shines by itself, and `leaf` moves in the wind. */
export type Layer = 'floor' | 'tall' | 'far' | 'glow' | 'leaf';
const LAYERS: Layer[] = ['floor', 'tall', 'far', 'glow', 'leaf'];

/** Collects the painted shapes of a place and joins them, so that all of it takes only a few draws. */
export class Site {
  readonly root = new THREE.Group();
  triangles = 0;
  private readonly clay = new Map<Layer, Clay>();
  private readonly swings: number[] = [];
  private readonly softs: number[] = [];
  private readonly cards: Card[] = [];
  /** Added to everything that is put down, so a group of things can be made round its own middle. */
  private readonly base = new THREE.Matrix4();

  /** Puts a shape down and gives it back where it stands, to draw on. */
  add(layer: Layer, shape: THREE.BufferGeometry, paint: Paint, put: Put = {}, swing = 0.12): THREE.BufferGeometry {
    let clay = this.clay.get(layer);
    if (!clay) this.clay.set(layer, clay = new Clay({}));
    const { at, turn, size } = this.placed(put);
    const yields = SOFT.has(paint) ? 1 : 0;
    return clay.add('', shape, layer === 'leaf' ? (p, to) => { paint(p, to); this.swings.push(swing * p.t); } : layer === 'floor' ? (p, to) => { paint(p, to); this.softs.push(yields); } : paint, { at, turn, size });
  }
  /** Puts down leaves, blossoms or ivy. */
  leaves(cards: Card[]): void {
    const size = this.base.getMaxScaleOnAxis(), move = (s: Spot): Spot => new THREE.Vector3(...s).applyMatrix4(this.base).toArray();
    for (const c of cards) this.cards.push({ ...c, at: move(c.at), heart: move(c.heart), out: new THREE.Vector3(...c.out).transformDirection(this.base).toArray(), size: c.size * size, round: c.round * size });
  }
  /** Lays lines on shapes that stand already. */
  carve(layer: Layer, drawing: Drawing, paint: Paint): void {
    if (!this.clay.has(layer)) this.clay.set(layer, new Clay({}));
    const turned = (s: Spot): Spot => new THREE.Vector3(...s).transformDirection(this.base).toArray(), { at, out, up = [0, 1, 0], size = 1 } = drawing;
    this.clay.get(layer)!.draw('', { ...drawing, at: new THREE.Vector3(...at).applyMatrix4(this.base).toArray(), out: turned(out), up: turned(up), size: size * this.base.getMaxScaleOnAxis() }, paint);
  }
  /** Everything that `make` puts down is moved together. */
  group({ at = [0, 0, 0], turn = [0, 0, 0], size = 1 }: { at?: Spot; turn?: Spot; size?: number }, make: () => void): void {
    const before = this.base.clone();
    this.base.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(size, size, size)));
    make();
    this.base.copy(before);
  }
  private placed({ at = [0, 0, 0], turn = [0, 0, 0], to, size = 1 }: Put): { at: Spot; turn: Spot; size: number | Spot } {
    const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn));
    if (to) spin.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...to).normalize()));
    const spot = new THREE.Vector3(...at).applyMatrix4(this.base), q = new THREE.Quaternion(), s = new THREE.Vector3();
    this.base.decompose(new THREE.Vector3(), q, s);
    const { x, y, z } = new THREE.Euler().setFromQuaternion(spin.premultiply(q)), k = s.x;
    return { at: spot.toArray(), turn: [x, y, z], size: typeof size === 'number' ? size * k : [size[0] * k, size[1] * k, size[2] * k] };
  }

  /** Joins everything. Nothing can be added after this. */
  build(): THREE.Group {
    for (const layer of LAYERS) {
      const clay = this.clay.get(layer);
      if (!clay) continue;
      const shape = clay.cast(), material = layer === 'glow' ? glowing() : layer === 'tall' ? standing() : layer === 'leaf' ? swaying() : layer === 'floor' ? flooring() : distant();
      if (layer === 'leaf') shape.setAttribute('swing', new THREE.Float32BufferAttribute(this.swings, 1));
      if (layer === 'floor') shape.setAttribute('soft', new THREE.BufferAttribute(Uint8Array.from(this.softs), 1));
      const mesh = new THREE.Mesh(shape, material);
      mesh.name = layer;
      mesh.castShadow = layer === 'tall';
      mesh.receiveShadow = layer === 'tall' || layer === 'floor';
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      this.triangles += shape.attributes.position.count / 3;
    }
    this.clay.clear();
    if (this.cards.length) { this.root.add(foliage(this.cards)); this.triangles += this.cards.length * 2; }
    return this.root;
  }
}

/** Something of a place that moves or changes, made of the same painted shapes. */
export function thing(make: (clay: Clay) => void, material: THREE.Material = standing()): THREE.Mesh {
  const clay = new Clay({});
  make(clay);
  const mesh = new THREE.Mesh(clay.cast(), material);
  mesh.castShadow = mesh.receiveShadow = !(material instanceof THREE.MeshBasicMaterial);
  return mesh;
}
/** Several of them, in one draw. */
export function things(count: number, make: (clay: Clay) => void, material: THREE.Material = standing()): THREE.InstancedMesh {
  const clay = new Clay({});
  make(clay);
  const mesh = new THREE.InstancedMesh(clay.cast(), material, count);
  mesh.castShadow = mesh.receiveShadow = !(material instanceof THREE.MeshBasicMaterial);
  mesh.frustumCulled = false;
  return mesh;
}
export { standing };
const holder = new THREE.Object3D();
/** Puts one of several things somewhere. */
export function lay(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, size: number | Spot = 1, turn: Spot = [0, 0, 0]): void {
  holder.position.set(x, y, z);
  holder.rotation.set(turn[0], turn[1], turn[2], 'YXZ');
  if (typeof size === 'number') holder.scale.setScalar(size); else holder.scale.set(...size);
  holder.updateMatrix();
  mesh.setMatrixAt(i, holder.matrix);
  mesh.instanceMatrix.needsUpdate = true;
}

// ---- Paint ----

export interface Lamp { at: Spot; color: number; reach: number; power?: number }
const way = new THREE.Vector3(), warm = new THREE.Color();
/** The light of lava, lamps and crystals, painted on, so that it costs nothing. */
export const near = (paint: Paint, lamps: Lamp[]): Paint => (SOFT.has(paint) ? soft : (same: Paint) => same)((p, to) => {
  paint(p, to);
  for (const { at, color, reach, power = 1 } of lamps) {
    way.set(at[0] - p.at.x, at[1] - p.at.y, at[2] - p.at.z);
    const far = way.length();
    if (far >= reach) continue;
    const k = power * (1 - far / reach) ** 2 * (0.25 + 0.75 * Math.max(0, way.dot(p.out) / (far || 1)));
    to.add(warm.copy(hue(color)).multiplyScalar(k));
  }
});
/** Darker towards the ground, as if less light got there. */
export const rising = (paint: Paint, from: number, to: number, dark = 0.45): Paint => (p, c) => { paint(p, c); c.multiplyScalar(dark + (1 - dark) * step(from, to, p.at.y)); };
/** Towards another colour with height, such as glow from below or snow on top. */
export const toward = (paint: Paint, color: number, from: number, to: number, most = 1): Paint => (p, c) => { paint(p, c); c.lerp(hue(color), step(from, to, p.at.y) * most); };
/** One of several colours for each piece. */
export const picked = (colors: number[], vary = 0.12): Paint => (p, to) => { to.copy(hue(colors[Math.min(colors.length - 1, Math.floor(p.chance * colors.length))])).multiplyScalar(1 - vary / 2 + clamp(p.chance * colors.length % 1) * vary); };
/** Rings of different colour with height, each up to a share of the shape. */
export const banded = (bands: [upto: number, color: number][], vary = 0.12): Paint => (p, to) => {
  const [, color] = bands.find(([t]) => p.t <= t + 1e-3) ?? bands[bands.length - 1];
  to.copy(hue(color)).multiplyScalar(1 - vary / 2 + p.chance * vary);
};
