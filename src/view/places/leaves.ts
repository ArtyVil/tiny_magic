import * as THREE from 'three';
import { clamp, dice, hue, lit, type Spot } from '../bosses/clay';
import { WIND, shared } from './ground';

const { PI, sin, cos, sqrt, max, min, hypot } = Math;
/** What a card shows: a handful of leaves, a handful of blossoms, long thin leaves that hang, or needles. */
export type Sprig = 'leaf' | 'bloom' | 'hang' | 'needle';
const SPRIGS: Sprig[] = ['leaf', 'bloom', 'hang', 'needle'], DOTS = 128;

/** One picture with all sprigs next to each other. Red is how far inside a leaf each dot lies, so edges stay clean from near and far, and green how light it is. */
function sheet(): THREE.DataTexture {
  const dots = new Uint8Array(DOTS * SPRIGS.length * DOTS * 2), roll = dice(9);
  SPRIGS.forEach((kind, n) => {
    // Each leaf: its middle, the way it points, half its length and width, and its shade.
    const many = { leaf: 15, bloom: 11, hang: 13, needle: 17 }[kind], leaves = Array.from({ length: many }, (_, i) => {
      const a = i * 2.4 + roll() * 0.5, r = kind === 'hang' ? 0 : 0.7 * sqrt((i + 0.35) / many), shade = 0.55 + 0.45 * roll();
      if (kind === 'hang') { const t = i / (many - 1), s = i % 2 ? 1 : -1; return { x: s * 0.2 * (1 - t * 0.4), y: 0.86 - t * 1.68, a: s * (0.55 + roll() * 0.25) + PI, long: 0.26, wide: 0.075, shade }; }
      if (kind === 'needle') { const t = i / (many - 1), b = PI + (t - 0.5) * 2.7 + (roll() - 0.5) * 0.2, q = 0.52 + (i % 2) * 0.24; return { x: sin(b) * q, y: 0.52 + cos(b) * q, a: b, long: 0.42, wide: 0.085, shade }; }
      return { x: sin(a) * r, y: cos(a) * r, a: a + (roll() - 0.5) * 1.5, long: kind === 'bloom' ? 0.17 : 0.25 + roll() * 0.05, wide: kind === 'bloom' ? 0.17 : 0.125, shade };
    });
    for (let py = 0; py < DOTS; py++) for (let px = 0; px < DOTS; px++) {
      const x = (px + 0.5) / DOTS * 2 - 1, y = (py + 0.5) / DOTS * 2 - 1;
      let best = -1, shade = 0;
      for (const l of leaves) {
        const dx = x - l.x, dy = y - l.y, u = dx * sin(l.a) + dy * cos(l.a), v = dx * cos(l.a) - dy * sin(l.a), t = u / l.long;
        if (Math.abs(t) > 1.6) continue;
        let inside: number, light = l.shade;
        if (kind === 'bloom') { const b = Math.atan2(v, u), r = hypot(u, v) / l.long; inside = 0.78 + 0.22 * Math.abs(cos(b * 2.5)) - r; if (r < 0.3) light = 0; } // five petals round a dark eye
        else { inside = (1 - t * t) * (1 - 0.35 * t) - Math.abs(v) / l.wide; light -= v > 0 ? 0.16 : 0; } // folded along its middle
        inside *= kind === 'bloom' ? l.long : l.wide;
        if (inside > 0 || inside > best) { best = inside; shade = light; } // what comes later lies on top
      }
      const i = (py * DOTS * SPRIGS.length + n * DOTS + px) * 2;
      dots[i] = 255 * clamp(0.5 + best * 4);
      dots[i + 1] = 255 * clamp(shade);
    }
  });
  const t = new THREE.DataTexture(dots, DOTS * SPRIGS.length, DOTS, THREE.RGFormat);
  Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true });
  return t;
}
let made: THREE.DataTexture | null = null;

export interface Card { at: Spot; /** The way it looks for the light. */ out: Spot; color: THREE.Color; size: number; kind?: Sprig; /** The middle and the size of what it belongs to. */ heart: Spot; round: number; /** How far the wind moves it. */ swing?: number; turn?: number }

/** Leaves on cards that always face the camera. A whole crown takes light as one round thing, and only its outline counts as an edge. */
export function foliage(cards: Card[]): THREE.Mesh {
  const n = cards.length, at = new Float32Array(n * 12), out = new Int8Array(n * 12), color = new Float32Array(n * 12), card = new Float32Array(n * 16), heart = new Float32Array(n * 16), faces = new Uint32Array(n * 6), v = new THREE.Vector3();
  cards.forEach((c, i) => {
    v.set(...c.out).normalize();
    const turn = c.turn ?? 0, kind = SPRIGS.indexOf(c.kind ?? 'leaf');
    for (let k = 0; k < 4; k++) {
      const j = i * 4 + k, x = k === 0 || k === 3 ? -1 : 1, y = k < 2 ? -1 : 1;
      at.set(c.at, j * 3);
      out.set([v.x * 127, v.y * 127, v.z * 127], j * 3);
      color.set([c.color.r, c.color.g, c.color.b], j * 3);
      card.set([kind * 2 + (x + 1) / 2, y, turn, c.swing ?? 0.06], j * 4); // which sprig and where on it
      heart.set([...c.heart, c.round * 100 > 9999 ? 9999 : Math.floor(c.round * 100) + min(0.999, c.size / 16)], j * 4);
    }
    faces.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6);
  });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('normal', new THREE.BufferAttribute(out, 3, true)).setAttribute('color', new THREE.BufferAttribute(color, 3)).setAttribute('card', new THREE.BufferAttribute(card, 4)).setAttribute('heart', new THREE.BufferAttribute(heart, 4));
  g.setIndex(new THREE.BufferAttribute(faces, 1));
  const material = Object.assign(lit(), { flatShading: false, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => 'place-leaves';
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, { time: shared.time, gust: shared.gust, who: shared.who, sprigs: { value: made ??= sheet() } });
    s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 card, heart; varying vec2 leaf; uniform float time; uniform vec4 gust; ${WIND}\nvoid main() {`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float kind = floor(card.x * 0.5), x = (card.x - kind * 2.0) * 2.0 - 1.0, size = fract(heart.w) * 16.0, round = floor(heart.w) * 0.01;
        leaf = vec2((kind + clamp(x * 0.5 + 0.5, 0.01, 0.99)) / ${SPRIGS.length}.0, card.y * 0.5 + 0.5);
        vec2 lean = breeze(position.xz + position.y * 0.5) - 0.2 + blown(position.xz) * 2.0;
        transformed.xz += card.w * lean * 1.6;
        transformed.y += card.w * 0.5 * sin(time * 1.7 + position.x * 2.1 + position.z * 1.3);`)
      .replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        float spin = card.z + (kind == 2.0 ? 0.12 * sin(time * 1.1 + position.x + position.y) : 0.1 * sin(time * 1.4 + position.x * 1.7 + position.z));
        mvPosition.xy += mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * vec2(x, card.y) * size;
        gl_Position = projectionMatrix * mvPosition;
        // For the depth, a crown is nearly flat. So its own leaves have no edges between them, and only its outline does.
        float middle = (modelViewMatrix * vec4(heart.xyz, 1.0)).z + round * 0.95, z = min(-0.11, middle + (mvPosition.z - middle) * 0.05);
        gl_Position.z = (projectionMatrix[2][2] * z + projectionMatrix[3][2]) / -z * gl_Position.w;`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D sprigs; uniform vec3 who; varying vec2 leaf;
      void main() {
        vec2 sprig = texture2D(sprigs, leaf).rg;
        if (sprig.r < 0.44) discard;
        vec3 spot = -vViewPosition;
        float along = dot(spot, who) / dot(who, who), grain = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
        if (along < 0.93 && smoothstep(0.7, 1.7, length(spot - who * along)) < grain) discard;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.5 + 0.72 * sprig.g;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'leaves';
  mesh.matrixAutoUpdate = false;
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 6;
  return mesh;
}

/** Three greens for a crown: deep in the shade, the middle, and where the sun falls. */
export type Greens = [dark: number, middle: number, light: number];
/** Blends the three by a share from 0 to 1. */
export const shades = ([dark, middle, light]: Greens, k: number, to = new THREE.Color()): THREE.Color => k < 0.5 ? to.copy(hue(dark)).lerp(hue(middle), max(0, k) * 2) : to.copy(hue(middle)).lerp(hue(light), min(1, k * 2 - 1));

/** The leaves of one round part of a crown. `of` is the whole crown, whose top is light and whose underside is dark. */
export function puff(at: Spot, size: number, greens: Greens, seed: number, { many = 60, leaf = 0, flat = 0.82, kind = 'leaf' as Sprig, of = { at, size: size * flat } as { at: Spot; size: number }, below = 0.35, swing = 0.05 } = {}): Card[] {
  const roll = dice(seed + 400), big = leaf || size * 0.42;
  return Array.from({ length: many }, (_, i) => {
    // Evenly over a ball, with few on its underside, and mostly on its skin.
    const up = 1 - (1.62 + below * 0.38) * ((i + 0.5) / many), a = i * 2.39996 + roll() * 0.8, r = sqrt(max(0, 1 - up * up)), deep = 0.62 + 0.4 * sqrt(roll());
    const out: Spot = [sin(a) * r, up, cos(a) * r], spot: Spot = [at[0] + out[0] * size * deep, at[1] + up * size * flat * deep, at[2] + out[2] * size * deep];
    const high = clamp(0.5 + (spot[1] - of.at[1]) / (of.size * 2.1)), mine = clamp(0.5 + up * 0.5), k = clamp(high * 0.5 + mine * 0.42 + (deep - 0.85) * 0.7 + (roll() - 0.5) * 0.34);
    const whole: Spot = [spot[0] - of.at[0], spot[1] - of.at[1] + of.size * 0.25, spot[2] - of.at[2]], l = hypot(...whole) || 1;
    return { at: spot, out: [out[0] * 0.6 + whole[0] / l * 0.6, out[1] * 0.6 + whole[1] / l * 0.6 + 0.12, out[2] * 0.6 + whole[2] / l * 0.6], color: shades(greens, k), size: big * (0.8 + roll() * 0.45), kind, heart: of.at, round: of.size, swing, turn: roll() * 6.28 };
  });
}
/** Leaves that hang in strands from a line, like ivy from a beam or willow from a branch. */
export function strands(from: Spot[], long: number, greens: Greens, seed: number, { leaf = 0.3, kind = 'leaf' as Sprig, out = [0, 0.3, 1] as Spot, vary = 0.6, swing = 0.08 } = {}): Card[] {
  const roll = dice(seed + 900);
  return from.flatMap(([x, y, z]) => {
    const deep = long * (1 - vary + roll() * vary), each = leaf * (kind === 'hang' ? 1.35 : 0.85), many = max(1, Math.round(deep / each)), tone = (roll() - 0.5) * 0.3, heart: Spot = [x, y - deep / 2, z];
    return Array.from({ length: many }, (_, i): Card => { const t = i / many; return { at: [x + (kind === 'hang' ? 0 : (roll() - 0.5) * leaf * 0.7), y - (i + 0.4) * each, z + (roll() - 0.5) * leaf * 0.4], out, color: shades(greens, clamp(0.78 - t * 0.5 + tone + (roll() - 0.5) * 0.24)), size: leaf * (1.1 - t * 0.35), kind, heart, round: 0.5, swing: swing * (0.3 + t * 1.6), turn: kind === 'hang' ? (roll() - 0.5) * 0.16 : roll() * 6.28 }; });
  });
}
