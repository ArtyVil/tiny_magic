import * as THREE from 'three';

/** The marks on the ground cover a square this wide round the middle: the arena, and a bit of what lies round it. */
export const REACH = 36;

/** Numbers that every surface of a place reads. */
export const shared = {
  time: { value: 0 },
  /** Where the wizard is as the camera sees them. */
  who: { value: new THREE.Vector3(0, 0, -6) },
  /** What the ground remembers, from above: pressed, scorched, frosted, and still hot. */
  marks: { value: null as THREE.Texture | null },
  /** Where wizards and the boss stand, and how wide they are. Zero wide is nobody. */
  feet: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
  /** The last blast: where, how far its front has got, and how strong it still is. */
  gust: { value: new THREE.Vector4(0, 0, 0, 0) },
};

/** One wind for everything that bends: which way it leans at a spot. It comes in broad gusts that move over the land. */
export const WIND = `
  vec2 breeze(vec2 p) {
    float gusts = sin(dot(p, vec2(0.21, 0.13)) - time * 1.15 + sin(p.y * 0.17 + time * 0.31) * 1.4), flutter = sin(time * 4.3 + p.x * 1.9 + p.y * 1.3);
    return vec2(0.85, 0.42) * (0.16 + 0.3 * max(0.0, gusts) * max(0.0, gusts) + 0.05 * flutter);
  }
  /** A blast runs outwards as a ring. */
  vec2 blown(vec2 p) {
    vec2 d = p - gust.xy; float far = length(d) + 0.001;
    return d / far * gust.w * smoothstep(2.6, 0.0, abs(far - gust.z));
  }`;
export const NOISE = `
  float grain(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
  float cloudy(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + 1.0), f.x), f.y); }`;

/** Broad brush strokes, for a surface that knows its `spot`: patches a little lighter or darker, with an edge you can see. `size` is how many there are to a step. */
export const STROKES = (size: number, much: number): string => `{
    vec2 p = vec2(spot.x + spot.z * 0.7, spot.y * 1.5 + spot.z * 0.6 - spot.x * 0.5) * ${size.toFixed(2)};
    p += 0.5 * vec2(cloudy(p * 1.7), cloudy(p * 1.7 + 9.0));
    float a = cloudy(p * vec2(0.8, 2.1)), b = cloudy(p * vec2(2.3, 1.1) + 5.0);
    diffuseColor.rgb *= 1.0 + ${much.toFixed(2)} * (smoothstep(0.56, 0.62, a) - smoothstep(0.42, 0.36, b) * 1.1);
  }`;

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
/** Makes a lit surface into ground that shows marks. `soft` is 1 where feet sink in, such as grass or snow. */
export function floored(s: Shader): void {
  Object.assign(s.uniforms, { marks: shared.marks, feet: shared.feet, time: shared.time });
  s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float soft; varying float yields; varying vec3 spot;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nyields = soft; spot = position;');
  s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D marks; uniform vec3 feet[4]; uniform float time; varying float yields; varying vec3 spot; ${NOISE}
  void main() {
    vec2 at = spot.xz / ${REACH.toFixed(1)} + 0.5; vec4 left = max(abs(at.x - 0.5), abs(at.y - 0.5)) < 0.5 ? texture2D(marks, at) : vec4(0.0);
    float rough = cloudy(spot.xz * 2.7), fine = grain(floor(spot.xz * 22.0));`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      // Tiny differences, so that a large flat face isn't one colour.
      diffuseColor.rgb *= 0.95 + 0.06 * rough + 0.05 * yields * (fine - 0.5);
      ${STROKES(0.55, 0.055)}
      if (left.r + left.g + left.b > 0.003) {
        // The side of a print that looks at the sun is lighter, and the other darker.
        float slope = left.r - texture2D(marks, at + vec2(0.0022, -0.003)).r;
        diffuseColor.rgb *= 1.0 - left.r * mix(0.1, 0.3, yields) + clamp(slope, -0.5, 0.5) * mix(0.15, 0.7, yields);
        float char = smoothstep(0.1, 0.75, left.g * (0.75 + 0.5 * rough)), white = smoothstep(0.08, 0.7, left.b * (0.6 + 0.8 * rough)) * (1.0 - left.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.17, 0.13, 0.15), char * 0.9);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.84, 1.0) * (0.86 + 0.2 * step(0.86, fine)), white * 0.78);
      }
      // Whoever stands here takes away some of the light round their feet.
      float dim = 0.0;
      for (int i = 0; i < 4; i++) dim = max(dim, feet[i].z > 0.0 ? smoothstep(feet[i].z * 1.7, feet[i].z * 0.35, length(spot.xz - feet[i].xy)) : 0.0);
      diffuseColor.rgb *= 1.0 - 0.42 * dim * step(-0.5, spot.y);`)
    .replace('#include <opaque_fragment>', `if (left.a > 0.01) {
        float seams = 1.0 - smoothstep(0.0, 0.2, abs(cloudy(spot.xz * 4.6 + time * 0.12) - 0.5));
        outgoingLight += vec3(1.7, 0.42, 0.08) * left.a * left.g * (0.12 + seams * (0.8 + 0.2 * sin(time * 9.0 + spot.x * 3.0)));
      }
      #include <opaque_fragment>`);
}
