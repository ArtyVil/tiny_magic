import * as THREE from 'three';
import type { Spot } from '../bosses/clay';
import type { Grade } from '../picture';
import { shared } from './kit';

/** The sky, the light and the haze of a place. Changing them costs nothing, because it is the same lamps and the same sky every time. */
export interface Air {
  top: number; middle: number; horizon: number; /** Below the edge of the land. */ below: number;
  sun: number; /** Where it stands, which is only where it is seen: shadows always fall the same way. */ sunAt: Spot; /** 0 hides it. */ sunSize: number;
  /** Clouds: their colour, how many from 0 to 1, how large, and how much they turn round the middle of the sky. */
  cloud: number; clouds: number; cloudSize?: number; swirl?: number;
  stars?: number; /** Bands of light that wave across a cold sky. */ aurora?: number; auroraColor?: number;
  fog: number; near: number; far: number;
  /** The colour and strength of the light that casts shadows, of the one from behind the camera, and of the sky and the ground. */
  light: number; bright?: number; fill?: number; filling?: number; sky: number; ground: number; around?: number;
  grade: Grade;
}

const FRAGMENT = `
  uniform vec3 top, middle, horizon, below, sun, sunAt, cloud, auroraColor;
  uniform float sunSize, clouds, cloudSize, swirl, stars, aurora, time;
  varying vec3 way;
  float grain(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + 1.0), f.x), f.y);
  }
  void main() {
    vec3 w = normalize(way);
    vec3 c = mix(horizon, middle, smoothstep(-0.04, 0.26, w.y));
    c = mix(c, top, smoothstep(0.18, 0.75, w.y));
    c = mix(c, below, smoothstep(0.02, -0.42, w.y));
    float s = dot(w, normalize(sunAt)), day = sunSize > 0.0 ? 1.0 : 0.0, edge = 1.0 - sunSize * sunSize * 0.5;
    c = mix(c, sun * 1.5, day * smoothstep(edge - 0.0016, edge, s));
    c += sun * day * (0.3 * pow(max(s, 0.0), 22.0) + 0.16 * pow(max(s, 0.0), 5.0));
    if (stars > 0.0) {
      vec3 cell = floor(w * 70.0);
      float seed = fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 43758.5);
      c += stars * step(0.986, seed) * (0.5 + 0.5 * sin(time * 2.0 + seed * 900.0)) * smoothstep(0.12, 0.5, w.y) * smoothstep(0.18, 0.06, length(fract(w * 70.0) - 0.5));
    }
    if (aurora > 0.0 && w.y > 0.05) {
      float a = atan(w.x, -w.z), wave = 0.27 + 0.09 * sin(a * 2.3 + time * 0.07) + 0.05 * sin(a * 5.1 - time * 0.11), high = w.y - wave;
      float curtain = smoothstep(-0.02, 0.015, high) * exp(-max(high, 0.0) * 6.5) * (0.45 + 0.55 * soft(vec2(a * 26.0 + sin(time * 0.2) * 2.0, time * 0.15)));
      c += aurora * curtain * mix(auroraColor, top + 0.25, smoothstep(0.0, 0.3, high)) * smoothstep(2.6, 0.8, abs(a));
    }
    if (clouds > 0.0) {
      vec2 at = w.xz / (abs(w.y) + 0.16) * 1.25 / cloudSize;
      if (swirl != 0.0) { float turn = swirl / (0.35 + length(at)) + time * 0.05; at = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * at; }
      at += vec2(time * 0.011, time * 0.004);
      float n = soft(at * 1.1) * 0.55 + soft(at * 2.7 + 7.3) * 0.3 + soft(at * 6.1 + 2.1) * 0.15;
      float thick = smoothstep(1.0 - clouds, 1.12 - clouds * 0.75, n + (w.y < 0.0 ? 0.12 : 0.0)), lit = smoothstep(0.35, 0.75, n) * (0.65 + 0.35 * max(s, 0.0));
      vec3 paint = mix(mix(cloud, middle, 0.45), cloud + sun * day * 0.18 * pow(max(s, 0.0), 6.0), lit);
      c = mix(c, w.y < 0.0 ? mix(paint, below, smoothstep(-0.1, -0.7, w.y) * 0.8) : paint, thick * 0.8 * smoothstep(0.0, 0.1, abs(w.y + 0.02)));
    }
    c *= 1.0 + (grain(gl_FragCoord.xy * 0.37) - 0.5) * 0.03; // hides the steps between colours that are nearly the same
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

/** The sky, the haze and the lamps that every place shares. */
export class Weather {
  readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  readonly sun = new THREE.DirectionalLight(0xffc08f, 2.4);
  readonly lights: THREE.Object3D[];
  private readonly fill = new THREE.DirectionalLight(0xc9b8ff, 1.1); // lights the side that faces the player, away from the sun
  private readonly around = new THREE.HemisphereLight(0xb9a5e8, 0x6b5a66, 1.9);
  private now: Air | null = null;

  constructor(private readonly scene: THREE.Scene) {
    const color = () => ({ value: new THREE.Color() }), number = () => ({ value: 0 });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: color(), middle: color(), horizon: color(), below: color(), sun: color(), cloud: color(), auroraColor: color(), sunAt: { value: new THREE.Vector3(0, 0, -1) },
        sunSize: number(), clouds: number(), cloudSize: { value: 1 }, swirl: number(), stars: number(), aurora: number(), time: shared.time,
      },
      vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: FRAGMENT,
    }));
    this.sky.renderOrder = 5; // after everything solid, so that what is hidden is not painted
    scene.fog = new THREE.Fog(0xb0718f, 45, 170);
    this.sun.position.set(9, 14, -16);
    this.fill.position.set(-6, 9, 14);
    this.lights = [this.sun, this.fill, this.around];
  }

  set(air: Air): void {
    if (this.now === air) return;
    this.now = air;
    const u = this.sky.material.uniforms, fog = this.scene.fog as THREE.Fog;
    for (const key of ['top', 'middle', 'horizon', 'below', 'sun', 'cloud'] as const) u[key].value.setHex(air[key]);
    u.auroraColor.value.setHex(air.auroraColor ?? 0x4affb0);
    u.sunAt.value.set(...air.sunAt);
    Object.entries({ sunSize: air.sunSize, clouds: air.clouds, cloudSize: air.cloudSize ?? 1, swirl: air.swirl ?? 0, stars: air.stars ?? 0, aurora: air.aurora ?? 0 }).forEach(([key, v]) => { u[key].value = v; });
    fog.color.setHex(air.fog);
    Object.assign(fog, { near: air.near, far: air.far });
    this.sun.color.setHex(air.light);
    this.sun.intensity = air.bright ?? 2.4;
    this.fill.color.setHex(air.fill ?? 0xc9b8ff);
    this.fill.intensity = air.filling ?? 1.1;
    this.around.color.setHex(air.sky);
    this.around.groundColor.setHex(air.ground);
    this.around.intensity = air.around ?? 1.9;
  }
}
