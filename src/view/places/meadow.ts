import * as THREE from 'three';
import { clamp, dice, hue, step, type Paint, type Place } from '../bosses/clay';
import { REACH, WIND, shared } from './ground';
import { hills } from './shapes';

/** How fine the map of what is stone and what is soil is: steps for the whole width. */
const CELLS = 440;

/** Finds out where the stones of a floor lie, so that nothing grows through them. Those buried under the soil don't count. */
function stony(floor: THREE.BufferGeometry, wide: number, high: Growing['high']): (x: number, z: number) => boolean {
  const map = new Uint8Array(CELLS * CELLS), { position, soft } = floor.attributes, cell = (v: number) => ((v + wide / 2) / wide) * CELLS;
  for (let i = 0; i < position.count; i += 3) {
    if (soft.getX(i)) continue;
    const [ax, az, bx, bz, cx, cz] = [0, 1, 2].flatMap(k => [cell(position.getX(i + k)), cell(position.getZ(i + k))]), turn = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (Math.abs(turn) < 1e-6) continue;
    const mid = (a: 'getX' | 'getY' | 'getZ') => (position[a](i) + position[a](i + 1) + position[a](i + 2)) / 3;
    if (mid('getY') < high(mid('getX'), mid('getZ')) - 0.005) continue;
    for (let z = Math.max(0, Math.floor(Math.min(az, bz, cz))); z <= Math.min(CELLS - 1, Math.max(az, bz, cz)); z++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(CELLS - 1, Math.max(ax, bx, cx)); x++) {
      const px = x + 0.5, pz = z + 0.5, u = ((bx - ax) * (pz - az) - (bz - az) * (px - ax)) / turn, v = ((cx - bx) * (pz - bz) - (cz - bz) * (px - bx)) / turn, w = ((ax - cx) * (pz - cz) - (az - cz) * (px - cx)) / turn;
      if (u >= -0.02 && v >= -0.02 && w >= -0.02) map[z * CELLS + x] = 1;
    }
  }
  return (x, z) => { const i = Math.floor(cell(z)) * CELLS + Math.floor(cell(x)); return !!map[i]; };
}

export interface Growing { /** Blades at full quality. */ count: number; near?: number; far: number; /** How high the ground is. */ high(x: number, z: number): number; /** Where nothing may grow, such as a pool. */ bare: { x: number; z: number; r: number }[]; /** The colours of the ground, and of the tips. */ soil: Paint; tips: number[]; /** How high the grass is where they fight, and round that. */ low: number; tall: number }

/** The grass is cut into so many patches each way, so that those behind the camera cost nothing. */
const PATCHES = 5;

/**
 * Grass: one triangle for each blade. The blades always face the camera, take the colour of the ground they grow from, bend
 * in the wind and before feet, and lie down, burn or freeze where the ground remembers it.
 */
export class Meadow {
  readonly root = new THREE.Group();

  constructor(root: THREE.Object3D, { count, near = 0, far, high, bare, soil, tips, low, tall }: Growing) {
    const floor = root.getObjectByName('floor') as THREE.Mesh, stone = stony(floor.geometry, far * 2 + 1, high), roll = dice(count);
    const patches = Array.from({ length: PATCHES * PATCHES }, () => ({ at: [] as number[], blade: [] as number[], color: [] as number[] })), place: Place = { local: new THREE.Vector3(), at: new THREE.Vector3(), out: new THREE.Vector3(0, 1, 0), chance: 0.5, t: 0.4 }, c = new THREE.Color(), cell = (v: number) => Math.min(PATCHES - 1, Math.floor(((v + far) / (far * 2)) * PATCHES));
    let n = 0;
    for (let tries = 0; n < count && tries < count * 6; tries++) {
      const a = roll() * Math.PI * 2, r = Math.sqrt(near * near + roll() * (far * far - near * near)), x = Math.sin(a) * r, z = Math.cos(a) * r, thick = hills(x * 3.4, z * 3.4, 9) * 0.5 + 0.55;
      if (roll() > 0.4 + thick || stone(x, z) || bare.some(b => Math.hypot(b.x - x, b.z - z) < b.r)) continue;
      const wild = step(13.6, 16.5, r), size = (low + (tall - low) * wild) * (0.55 + 0.55 * clamp(thick) + roll() * 0.4), luck = roll(), { at, blade, color } = patches[cell(z) * PATCHES + cell(x)];
      place.at.set(x, high(x, z), z);
      place.chance = luck;
      soil(place, c);
      const tip = hue(tips[Math.floor(roll() * tips.length)]);
      for (let k = 0; k < 3; k++) {
        at.push(x, place.at.y - 0.01, z);
        blade.push(k === 2 ? 0 : k * 2 - 1, size, luck);
        if (k === 2) color.push(c.r * 0.35 + tip.r * 0.65, c.g * 0.35 + tip.g * 0.65, c.b * 0.35 + tip.b * 0.65); else color.push(c.r * 0.8, c.g * 0.8, c.b * 0.8);
      }
      n++;
    }
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite: false });
    material.customProgramCacheKey = () => 'place-meadow';
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, { marks: shared.marks, feet: shared.feet, time: shared.time, gust: shared.gust });
      s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec3 blade; uniform sampler2D marks; uniform vec3 feet[4]; uniform vec4 gust; uniform float time; varying vec3 left; ${WIND}
      void main() {`).replace('#include <begin_vertex>', `
        vec2 root = position.xz, side = normalize(vec2(cameraPosition.z - position.z, position.x - cameraPosition.x));
        vec4 past = max(abs(root.x), abs(root.y)) < ${(REACH / 2).toFixed(1)} ? texture2D(marks, root / ${REACH.toFixed(1)} + 0.5) : vec4(0.0);
        float tip = 1.0 - abs(blade.x), high = blade.y * (1.0 - 0.8 * min(1.0, past.r * 1.3)) * (1.0 - 0.55 * smoothstep(0.1, 0.7, past.g));
        vec2 lean = breeze(root) * (0.6 + blade.z * 0.6) + blown(root) * 1.2 + (vec2(fract(blade.z * 7.3), fract(blade.z * 13.7)) - 0.5) * 0.8;
        for (int i = 0; i < 4; i++) { vec2 d = root - feet[i].xy; float r = length(d) + 0.001; lean += d / r * smoothstep(feet[i].z * 2.2, feet[i].z * 0.7, r) * step(0.001, feet[i].z) * 1.5; }
        float bend = min(1.0, length(lean)); lean *= bend / (length(lean) + 0.001);
        vec3 transformed = position;
        transformed.xz += side * blade.x * (0.036 + 0.024 * blade.z + 0.0016 * distance(cameraPosition.xz, root)) + tip * lean * high * 0.85;
        transformed.y += tip * high * (1.0 - 0.45 * bend * bend);
        left = past.gba;`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 left;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.2, 0.15, 0.15), smoothstep(0.1, 0.7, left.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.86, 1.0), smoothstep(0.1, 0.7, left.y) * 0.75);`)
        // Light comes through a blade as much as onto it, so both sides are as bright.
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    };
    for (const { at, blade, color } of patches) {
      if (!at.length) continue;
      const shape = new THREE.BufferGeometry(), up = new Int8Array(at.length);
      for (let i = 1; i < up.length; i += 3) up[i] = 127;
      for (const [name, list] of [['position', at], ['blade', blade], ['color', color]] as const) shape.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
      shape.setAttribute('normal', new THREE.BufferAttribute(up, 3, true));
      shape.computeBoundingSphere();
      shape.boundingSphere!.radius += tall;
      const mesh = new THREE.Mesh(shape, material);
      mesh.name = 'meadow';
      mesh.receiveShadow = true;
      // Last of what is solid. It leaves no trace in the depth, so every mark that warns of something is drawn over it.
      mesh.renderOrder = 1;
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
    }
  }

  /** `dense` is the share of the blades to draw. */
  set dense(share: number) { for (const { geometry } of this.root.children as THREE.Mesh[]) geometry.setDrawRange(0, Math.floor((geometry.attributes.position.count / 3) * share) * 3); }
}
