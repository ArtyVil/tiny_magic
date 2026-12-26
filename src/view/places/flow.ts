import * as THREE from 'three';
import { clamp, dice, hue, type Spot } from '../bosses/clay';
import { SHINE, shine } from '../shine';
import { glowing, lay, shared, things } from './kit';
import type { Flat } from './shapes';

/** What moves by itself: glowing ground under a floor, water, flames, and whatever drifts in the air. All of it moves on the graphics card. */
export type Kind = 'lava' | 'water' | 'storm' | 'stars';
const LOOKS: Record<Kind, string> = {
  // Slow plates of crust with bright seams between them.
  lava: `vec2 q = p * 0.55; q += 0.7 * vec2(soft(q + time * 0.06), soft(q.yx - time * 0.05));
    float n = soft(q * 1.4) * 0.6 + soft(q * 3.3 + time * 0.1) * 0.4, seam = 1.0 - smoothstep(0.0, 0.17, abs(n - 0.5));
    c = mix(deep, bright, smoothstep(0.25, 0.75, n)); c = mix(c, hot, seam * (0.75 + 0.25 * sin(time * 1.7 + p.x)));`,
  // Clear water over round stones, with white foam that branches and drifts.
  water: `vec2 q = p + 0.05 * vec2(sin(p.y * 5.0 + time * 1.3), cos(p.x * 4.0 + time * 1.1)); vec3 bed = stones(q * 1.35);
    c = mix(deep, bright, 0.25 + 0.55 * bed.z + 0.3 * smoothstep(0.1, 0.5, bed.y)); c = mix(deep * 0.75, c, smoothstep(0.02, 0.09, bed.y));
    c = mix(c, deep, 0.45 * smoothstep(0.85, 0.2, rim)); c = mix(c, bright * 1.35 + 0.06, 0.35 * smoothstep(0.55, 0.62, soft(p * 0.8 + time * 0.12)));
    vec2 f = p * 0.75 + vec2(time * 0.05, -time * 0.035); f += 0.9 * vec2(soft(f * 1.6), soft(f * 1.6 + 7.0)); float n = soft(f * 1.7), wide = 0.02 + 0.035 * soft(f * 3.1 + 3.0);
    float foam = smoothstep(wide, wide * 0.45, abs(n - 0.5)) * smoothstep(0.42, 0.56, soft(p * 0.7 + time * 0.06 + 11.0));
    foam = max(foam, smoothstep(0.93, 0.95, rim + 0.09 * soft(p * 3.0 + time * 0.3)) * 0.9);
    vec2 g = p * 3.2 + vec2(time * 0.1, 0.0); foam = max(foam, step(0.93, grain(floor(g))) * smoothstep(0.2, 0.12, length((fract(g) - 0.5) * vec2(0.7, 1.5))));
    c = mix(c, hot, foam);`,
  // Dark, with veins that flicker one after another.
  storm: `vec2 q = p * 0.6 + 0.6 * vec2(soft(p * 0.9), soft(p.yx * 0.9 + 3.0)); float beat = floor(time * 5.0), n = soft(q * 1.7);
    float vein = 1.0 - smoothstep(0.0, 0.08, abs(n - 0.5)), blink = step(0.62, grain(floor(p * 0.16) + beat * 0.13)) * (0.6 + 0.4 * sin(time * 40.0));
    c = mix(deep, bright, soft(p * 0.4 + time * 0.1) * 0.8) + hot * vein * (0.22 + blink * 0.95);`,
  // A night sky lying in the ground.
  stars: `float far = length(p), turn = 2.2 / (0.6 + far) + time * 0.12; vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
    float n = soft(q * 1.1 + time * 0.03) * 0.6 + soft(q * 2.6) * 0.4; c = mix(deep, bright, smoothstep(0.3, 0.85, n));
    vec2 cell = floor(q * 4.5); float seed = grain(cell); c += hot * step(0.8, seed) * smoothstep(0.32, 0.05, length(fract(q * 4.5) - 0.5)) * (0.45 + 0.55 * sin(time * 2.4 + seed * 90.0));
    c += hot * 0.2 * smoothstep(0.5, 0.7, soft(q * 1.9 - time * 0.05));`,
};
const POWER: Record<Kind, number> = { lava: 1.5, water: 0.25, storm: 1.1, stars: 0.8 };
export type Flow = THREE.ShaderMaterial;
/** A surface that moves. `show` can fade it towards `rest`, for something that is used up. */
export function flowing(kind: Kind, deep: number, bright: number, hot: number, rest = deep): Flow {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), deep: { value: hue(deep).clone() }, bright: { value: hue(bright).clone() }, hot: { value: hue(hot).clone() }, rest: { value: hue(rest).clone() }, show: { value: 1 }, time: shared.time },
    vertexShader: `varying vec2 p;
      #include <fog_pars_vertex>
      attribute float ready; varying float full, rim;
      void main() {
        rim = min(1.0, length(position.xz));
        #ifdef USE_INSTANCING
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0); full = ready; p = position.xz * length(instanceMatrix[0].xyz);
        #else
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); full = 1.0; p = position.xz; rim = 0.0;
        #endif
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 deep, bright, hot, rest; uniform float time, show; varying vec2 p; varying float full, rim;
      #include <fog_pars_fragment>
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
      float soft(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + 1.0), f.x), f.y);
      }
      /** Round stones that touch: how near the middle of one is, how far its edge, and its own shade. */
      vec3 stones(vec2 p) {
        vec2 i = floor(p), f = fract(p); vec3 near = vec3(9.0, 9.0, 0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), h = vec2(grain(i + o), grain(i + o + 17.3)); float d = length(o + 0.15 + 0.7 * h - f); if (d < near.x) near = vec3(d, near.x, grain(i + o + 5.1)); else near.y = min(near.y, d); }
        return vec3(near.x, near.y - near.x, near.z);
      }
      void main() {
        vec3 c;
        ${LOOKS[kind]}
        ${SHINE(POWER[kind])}
        c = mix(rest * (0.8 + 0.4 * soft(p * 2.0)), c, show * full);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
/** Lies under a whole floor and shows through its gaps. */
export function under(kind: Kind, colors: [number, number, number], y = -0.16, far = 17): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(far, 40).rotateX(-Math.PI / 2).translate(0, y, 0), flowing(kind, ...colors));
  mesh.renderOrder = 2; // after the floor, so that only what shows in the gaps is painted
  return mesh;
}
/** Pools that can be full or used up, each on its own. */
export class Pools {
  readonly mesh: THREE.InstancedMesh;
  private readonly full: THREE.InstancedBufferAttribute;
  constructor(private readonly spots: { x: number; z: number; r: number }[], material: Flow, private readonly y = 0.03, outline: Flat[] = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2, r = 0.95 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 5); return [Math.sin(a) * r, Math.cos(a) * r]; })) {
    const at: number[] = [];
    outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; at.push(0, 0, 0, p[0], 0, p[1], q[0], 0, q[1]); });
    const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    this.full = new THREE.InstancedBufferAttribute(new Float32Array(spots.length).fill(1), 1);
    shape.setAttribute('ready', this.full);
    this.mesh = new THREE.InstancedMesh(shape, material, spots.length);
    this.mesh.frustumCulled = false;
    spots.forEach(({ x, z, r }, i) => lay(this.mesh, i, x, y, z, [r, 1, r]));
  }
  /** Moves each pool towards being full or used up. Its surface sinks as it empties. */
  draw(ready: (i: number) => boolean, dt: number, depth = 0.05): void {
    this.spots.forEach(({ x, z, r }, i) => {
      const was = this.full.getX(i), now = clamp(was + (ready(i) ? 1.6 : -2.6) * dt);
      if (now === was) return;
      this.full.setX(i, now);
      this.full.needsUpdate = true;
      lay(this.mesh, i, x, this.y - depth * (1 - now), z, [r, 1, r]);
    });
  }
}

/** Light on the ground round things that help whoever is near, exactly as far as they reach. It goes out when they are spent. */
export class Glows {
  readonly mesh: THREE.InstancedMesh;
  private readonly full: THREE.InstancedBufferAttribute;
  constructor(spots: { x: number; z: number; r: number }[], color: number, strong = 0.5, y = 0.055) {
    const shape = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    this.full = new THREE.InstancedBufferAttribute(new Float32Array(spots.length).fill(1), 1);
    shape.setAttribute('ready', this.full);
    this.mesh = new THREE.InstancedMesh(shape, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { color: { value: hue(color).clone() }, time: shared.time },
      vertexShader: 'attribute float ready; varying vec2 p; varying float full; void main() { p = position.xz; full = ready; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 color; uniform float time; varying vec2 p; varying float full;
        void main() { float d = length(p), rim = smoothstep(0.945, 0.965, d) * smoothstep(1.0, 0.985, d);
          gl_FragColor = vec4(color * full * ${(strong * 1.9).toFixed(2)} * (pow(max(0.0, 1.0 - d), 1.6) * (0.92 + 0.08 * sin(time * 5.0)) + rim * 0.5), 1.0);
          #include <colorspace_fragment>
        }`,
    }), spots.length);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    spots.forEach(({ x, z, r }, i) => lay(this.mesh, i, x, y, z, [r, 1, r]));
  }
  /** How bright each of them is, from 0 to 1. */
  draw(bright: (i: number) => number, dt: number): void {
    for (let i = 0; i < this.full.count; i++) {
      const was = this.full.getX(i), now = was + (bright(i) - was) * (1 - Math.exp(-5 * dt));
      if (Math.abs(now - was) < 1e-4) continue;
      this.full.setX(i, now);
      this.full.needsUpdate = true;
    }
  }
}

/** Fires that lick upwards, all in one draw. */
export class Flames {
  readonly mesh: THREE.InstancedMesh;
  private readonly big: number[];
  constructor(private readonly spots: { at: Spot; size: number }[], colors: [outer: number, inner: number, heart: number] = [0xff6a1e, 0xffb638, 0xfff2b0]) {
    const material = glowing('place-flame', `
        float at = time * 7.0 + instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7, up = max(position.y, 0.0);
        transformed.x += sin(at + position.y * 5.0) * 0.12 * up; transformed.z += cos(at * 0.83 + position.y * 4.0) * 0.12 * up; transformed.y *= 1.0 + 0.16 * sin(at * 1.7 + position.x * 9.0);`);
    this.mesh = things(spots.length, clay => {
      const tongue = (wide: number, high: number) => {
        const at: number[] = [], sides = 6, rows: [number, number][] = [[0.55, 0], [1, 0.22], [0.72, 0.5], [0.3, 0.78], [0, 1]];
        for (let n = 1; n < rows.length; n++) for (let s = 0; s < sides; s++) {
          const spot = (row: number, side: number): Spot => { const a = ((side % sides) / sides) * Math.PI * 2 + row * 0.35, r = rows[row][0] * wide * (0.85 + 0.3 * ((side * 7 + row * 3) % 5) / 5); return [Math.sin(a) * r, rows[row][1] * high, Math.cos(a) * r]; };
          at.push(...spot(n - 1, s), ...spot(n - 1, s + 1), ...spot(n, s + 1), ...spot(n - 1, s), ...spot(n, s + 1), ...spot(n, s));
        }
        return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      };
      const paint = (color: number) => (p: { local: THREE.Vector3; chance: number }, to: THREE.Color) => { to.copy(hue(color)).multiplyScalar(0.9 + p.chance * 0.2); };
      clay.add('', tongue(0.42, 1.25), paint(colors[0]), { at: [0, 0, 0] });
      clay.add('', tongue(0.2, 0.62), paint(colors[0]), { at: [0.3, 0.02, 0.1] });
      clay.add('', tongue(0.18, 0.52), paint(colors[0]), { at: [-0.26, 0.02, -0.14] });
      clay.add('', tongue(0.27, 0.85), paint(colors[1]), { at: [0, 0.02, 0.2] });
      clay.add('', tongue(0.27, 0.85), paint(colors[1]), { at: [0, 0.02, -0.2] });
      clay.add('', tongue(0.14, 0.45), paint(colors[2]), { at: [0.02, 0.04, 0.38] });
      clay.add('', tongue(0.14, 0.45), paint(colors[2]), { at: [0.02, 0.04, -0.38] });
    }, material);
    this.big = spots.map(() => 1);
    spots.forEach(({ at, size }, i) => lay(this.mesh, i, ...at, size));
  }
  /** Moves a fire somewhere else. */
  put(i: number, x: number, z: number, size = this.spots[i].size): void {
    this.spots[i] = { at: [x, this.spots[i].at[1], z], size };
    lay(this.mesh, i, x, this.spots[i].at[1], z, Math.max(0.0001, size));
  }
  /** Lights a fire or puts it out. */
  draw(burns: (i: number) => boolean, dt: number): void {
    this.spots.forEach(({ at, size }, i) => {
      const now = clamp(this.big[i] + (burns(i) ? 2.4 : -5) * dt);
      if (now === this.big[i]) return;
      this.big[i] = now;
      lay(this.mesh, i, ...at, Math.max(0.0001, size * now * (2 - now)));
    });
  }
}

export interface Drifting { kind: 'ember' | 'leaf' | 'snow' | 'mote' | 'bubble'; count: number; colors: number[]; size?: number; /** How far each second. */ speed?: number; high?: number; wide?: number }
/** Embers, leaves, snow or bubbles all round the place. One draw, and nothing to work out for each frame. */
export function drift({ kind, count, colors, size = 1, speed = 1, high = 15, wide = 46 }: Drifting): THREE.Points {
  const roll = dice(count + kind.length), tone = new THREE.Color(), at = new Float32Array(count * 3), tint = new Float32Array(count * 3), luck = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    at.set([roll(), roll(), roll()], i * 3);
    shine(tone.copy(hue(colors[Math.floor(roll() * colors.length) % colors.length])), kind === 'ember' || kind === 'mote' ? 1.6 : 0).toArray(tint, i * 3);
    luck[i] = roll();
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('tint', new THREE.BufferAttribute(tint, 3)).setAttribute('luck', new THREE.BufferAttribute(luck, 1));
  const WAYS: Record<Drifting['kind'], string> = {
    ember: 'vec3 go = vec3(sin(time * 0.7 + luck * 40.0) * 0.5, time * (0.5 + luck), cos(time * 0.6 + luck * 60.0) * 0.5);',
    bubble: 'vec3 go = vec3(sin(time * 1.4 + luck * 40.0) * 0.25, time * (0.5 + luck), cos(time * 1.2 + luck * 60.0) * 0.25);',
    leaf: 'vec3 go = vec3(time * (0.4 + luck * 0.5) + sin(time * 1.1 + luck * 40.0) * 0.9, -time * (0.45 + luck * 0.4), sin(time * 0.9 + luck * 70.0) * 0.9);',
    snow: 'vec3 go = vec3(time * (0.35 + luck * 0.3) + sin(time * 0.8 + luck * 40.0) * 0.4, -time * (0.8 + luck * 0.7), cos(time * 0.7 + luck * 50.0) * 0.4);',
    mote: 'vec3 go = vec3(sin(time * 0.21 + luck * 40.0) * 2.0, sin(time * 0.33 + luck * 90.0) * 1.2, cos(time * 0.17 + luck * 60.0) * 2.0);',
  };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { time: { value: 0 }, clock: shared.time, box: { value: new THREE.Vector3(wide, high, wide) } },
    vertexShader: `attribute vec3 tint; attribute float luck; uniform float clock; uniform vec3 box; varying vec4 paint; varying float turn;
      void main() {
        float time = clock * ${speed.toFixed(2)};
        ${WAYS[kind]}
        vec3 spot = mod(position * box + go, box) - vec3(box.x * 0.5, ${kind === 'leaf' || kind === 'snow' ? '0.1' : '0.6'}, box.z * 0.5);
        vec4 p = viewMatrix * vec4(spot, 1.0);
        float edge = smoothstep(0.0, 0.12, spot.y / box.y) * smoothstep(1.0, 0.8, spot.y / box.y);
        paint = vec4(tint, edge * smoothstep(1.0, 3.0, -p.z)${kind === 'ember' || kind === 'mote' ? ' * (0.55 + 0.45 * sin(clock * 3.0 + luck * 80.0))' : ''});
        turn = clock * (1.0 + luck * 2.0) + luck * 40.0;
        gl_PointSize = clamp(${(size * (kind === 'leaf' ? 0.16 : 0.09)).toFixed(3)} * (0.6 + luck * 0.8) * 900.0 / max(0.1, -p.z), 0.0, ${kind === 'leaf' ? 34 : 20}.0);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying vec4 paint; varying float turn;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        ${kind === 'leaf' ? 'q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q; q.y /= 0.25 + 0.75 * abs(cos(turn * 0.7)); if (abs(q.x) * 1.7 + abs(q.y) > 0.5) discard; gl_FragColor = vec4(paint.rgb * (q.y > 0.0 ? 1.0 : 0.72), paint.a);'
      : kind === 'bubble' ? 'float d = length(q) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(paint.rgb, paint.a * (0.15 + 0.85 * smoothstep(0.62, 0.95, d) + step(length(q - vec2(-0.16, -0.16)), 0.09)));'
      : 'float d = length(q) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(paint.rgb, paint.a * (1.0 - d * d));'}
        #include <colorspace_fragment>
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.name = 'drift';
  return points;
}

/** Light that falls through a hole, as a soft cone. */
export function shaft(at: Spot, to: Spot, near: number, far: number, color: number, strong = 0.2): THREE.Mesh {
  const a = new THREE.Vector3(...at), b = new THREE.Vector3(...to), long = a.distanceTo(b);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(near, far, long, 20, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { color: { value: hue(color).clone() }, time: shared.time },
    vertexShader: 'varying vec3 n, e; varying float up, a; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = p.xyz; up = uv.y; a = uv.x; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 color; uniform float time; varying vec3 n, e; varying float up, a;
      void main() { float side = abs(dot(normalize(n), normalize(e))), beams = 0.7 + 0.3 * sin(a * 56.0 + time * 0.4) * sin(a * 31.0 - time * 0.3);
        gl_FragColor = vec4(color * ${strong.toFixed(2)} * side * side * beams * smoothstep(0.0, 0.35, up), 1.0); }`,
  }));
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.sub(b).normalize());
  mesh.renderOrder = 7;
  return mesh;
}

export interface Fall { /** The middle of its upper edge. */ at: Spot; wide: number; high: number; turn?: number; /** How far its foot stands out from its edge. */ out?: number }
/** Water that falls over an edge: white threads on blue, with foam at the top, along both sides and where it lands. */
export function falls(all: Fall[]): THREE.Mesh {
  const at: number[] = [], way: number[] = [], rows = 7;
  for (const { at: [x, y, z], wide, high, turn = 0, out = high * 0.12 } of all) {
    const c = Math.cos(turn), s = Math.sin(turn), put = (u: number, t: number) => { const w = u * wide * (0.5 + 0.09 * t), f = out * (1 - (1 - t) ** 2.2); at.push(x + c * w + s * f, y - high * t ** 1.15, z - s * w + c * f); way.push(u * wide * 0.5 + x, t * high, u, t); };
    for (let i = 0; i < rows; i++) for (const [u, k] of [[-1, 0], [-1, 1], [1, 1], [-1, 0], [1, 1], [1, 0]]) put(u, (i + k) / rows);
  }
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('way', new THREE.Float32BufferAttribute(way, 4)), new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: shared.time },
    vertexShader: `varying vec4 w;
      attribute vec4 way;
      #include <fog_pars_vertex>
      void main() { w = way; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying vec4 w; uniform float time;
      #include <fog_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
      void main() {
        float down = w.y - time * 3.4, thread = soft(vec2(w.x * 3.2, down * 0.34)) * 0.62 + soft(vec2(w.x * 8.0, down * 0.6 + 7.0)) * 0.38;
        float foam = smoothstep(0.8, 1.0, abs(w.z) + 0.16 * soft(vec2(w.x * 3.0, down))) + smoothstep(0.8, 1.02, w.w + 0.2 * soft(vec2(w.x * 2.0, down * 1.4))) + smoothstep(0.1, 0.0, w.w);
        vec3 color = mix(vec3(0.03, 0.2, 0.62), vec3(0.16, 0.56, 0.95), smoothstep(0.3, 0.42, thread));
        color = mix(color, vec3(0.62, 0.86, 1.0), smoothstep(0.54, 0.6, thread));
        color = mix(color, vec3(1.0), clamp(smoothstep(0.66, 0.7, thread) + foam, 0.0, 1.0));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  mesh.matrixAutoUpdate = false;
  return mesh;
}
