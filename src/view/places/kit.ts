import * as THREE from 'three';
import type { Land } from '../../game/places';
import type { GameEvent, World } from '../../game/world';
import { Clay, clamp, hue, lit, shining, step, type Drawing, type Paint, type Put, type Spot } from '../bosses/clay';
import type { SpellView } from '../spell-view';
import type { Air } from './air';

/** What a place needs to draw one frame. */
export interface Seen { land: Land; w: World; dt: number; clock: number; spells: SpellView }
/** A place on the screen. It never changes the state of the game. */
export interface PlaceView {
  readonly root: THREE.Group;
  readonly air: Air;
  draw?(seen: Seen): void;
  react?(events: GameEvent[], spells: SpellView): void;
}

/** Numbers that every surface of a place reads: the time, and where the wizard is as the camera sees them. */
export const shared = { time: { value: 0 }, who: { value: new THREE.Vector3(0, 0, -6) } };

/** Changes one of Three.js's own surfaces a little. `name` tells it apart from the plain one. */
function adjust<M extends THREE.Material>(material: M, name: string, change: (shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) => void): M {
  material.onBeforeCompile = change;
  material.customProgramCacheKey = () => name;
  return material;
}
/** Things that can stand between the camera and the wizard. Where they do, they turn to a grid of dots that can be seen through. */
const cutting = (fragment: string) => fragment.replace('void main() {', `uniform vec3 who;
  void main() {
    vec3 spot = -vViewPosition;
    float along = dot(spot, who) / dot(who, who), grain = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
    if (along < 0.93 && smoothstep(0.7, 1.7, length(spot - who * along)) < grain) discard;
    if (smoothstep(1.2, 2.6, length(spot)) < grain) discard;`);
const standing = () => adjust(lit(), 'place-standing', s => { s.uniforms.who = shared.who; s.fragmentShader = cutting(s.fragmentShader); });
/** Lamps and such, which shine by themselves and still can be seen through. */
export const lampLight = (color: number): THREE.MeshLambertMaterial => { const m = standing(); m.emissive.setHex(color); return m; };
/** Runes, crystals and fire, which no light or shadow changes. `move` is put into the shader that places their corners. */
export const glowing = (name = 'place-glowing', move = ''): THREE.MeshBasicMaterial => adjust(shining(), name, s => {
  Object.assign(s.uniforms, { who: shared.who, time: shared.time });
  s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float time; varying vec3 vViewPosition;\nvoid main() {')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`).replace('#include <project_vertex>', '#include <project_vertex>\nvViewPosition = -mvPosition.xyz;');
  s.fragmentShader = `varying vec3 vViewPosition;\n${cutting(s.fragmentShader)}`;
});
/** Leaves, cloth and weed, which move in the wind or the water. */
const swaying = () => adjust(Object.assign(lit(), { side: THREE.DoubleSide }), 'place-swaying', s => {
  Object.assign(s.uniforms, { who: shared.who, time: shared.time });
  s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float swing; uniform float time;\nvoid main() {')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.xz += swing * vec2(sin(time * 1.3 + position.x * 0.31 + position.y * 0.4), cos(time * 1.1 + position.z * 0.37 + position.y * 0.3));`);
  s.fragmentShader = cutting(s.fragmentShader);
});

/** `floor` takes shadows, `tall` casts them too, `far` does neither, `glow` shines by itself, and `leaf` moves in the wind. */
export type Layer = 'floor' | 'tall' | 'far' | 'glow' | 'leaf';
const LAYERS: Layer[] = ['floor', 'tall', 'far', 'glow', 'leaf'];

/** Collects the painted shapes of a place and joins them, so that all of it takes only a few draws. */
export class Site {
  readonly root = new THREE.Group();
  triangles = 0;
  private readonly clay = new Map<Layer, Clay>();
  private readonly swings: number[] = [];
  /** Added to everything that is put down, so a group of things can be made round its own middle. */
  private readonly base = new THREE.Matrix4();

  /** Puts a shape down and gives it back where it stands, to draw on. */
  add(layer: Layer, shape: THREE.BufferGeometry, paint: Paint, put: Put = {}, swing = 0.12): THREE.BufferGeometry {
    let clay = this.clay.get(layer);
    if (!clay) this.clay.set(layer, clay = new Clay({}));
    const { at, turn, size } = this.placed(put);
    return clay.add('', shape, layer === 'leaf' ? (p, to) => { paint(p, to); this.swings.push(swing * p.t); } : paint, { at, turn, size });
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
      const shape = clay.cast(), material = layer === 'glow' ? glowing() : layer === 'tall' ? standing() : layer === 'leaf' ? swaying() : lit();
      if (layer === 'leaf') shape.setAttribute('swing', new THREE.Float32BufferAttribute(this.swings, 1));
      const mesh = new THREE.Mesh(shape, material);
      mesh.name = layer;
      mesh.castShadow = layer === 'tall';
      mesh.receiveShadow = layer === 'tall' || layer === 'floor';
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      this.triangles += shape.attributes.position.count / 3;
    }
    this.clay.clear();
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
export const near = (paint: Paint, lamps: Lamp[]): Paint => (p, to) => {
  paint(p, to);
  for (const { at, color, reach, power = 1 } of lamps) {
    way.set(at[0] - p.at.x, at[1] - p.at.y, at[2] - p.at.z);
    const far = way.length();
    if (far >= reach) continue;
    const k = power * (1 - far / reach) ** 2 * (0.25 + 0.75 * Math.max(0, way.dot(p.out) / (far || 1)));
    to.add(warm.copy(hue(color)).multiplyScalar(k));
  }
};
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
