import * as THREE from 'three';
import { dice } from '../bosses/clay';

const { PI, sqrt, max, min } = Math;
/** The sheet goes half way round the sky, and then again. Its lower half holds the heaps on the horizon, and its upper half the clouds above them. */
export const SHEET = { wide: 3072, high: 1536, /** How far up each half reaches, and where it starts, in turns of the head. */ tall: 0.66, bank: -0.1, loose: 0.13 };

/** Each puff: where it is in half turns and in the height of its half, how large, how light, and how far away. */
function puffs(): number[] {
  const roll = dice(77), out: number[] = [], k = PI / SHEET.tall; // how much wider half a turn is than the sheet is high
  const heap = (x: number, low: number, wide: number, high: number, away: number, half: number, many: number) => {
    // A few round towers make its outline. Behind and above comes first, and what is lower lies in front of it.
    const towers = Array.from({ length: 3 + Math.floor(roll() * 3) }, (_, i) => ({ x: (roll() - 0.5) * 0.72 * (i ? 1 : 0.3), w: 0.24 + roll() * 0.2, h: i ? 0.4 + roll() * 0.45 : 1 }));
    const top = (u: number) => max(0.12 * (1 - (2 * u) ** 2), ...towers.map(t => { const d = (u - t.x) / t.w; return d * d < 1 ? t.h * sqrt(1 - d * d) : 0; }));
    const mine: { u: number; v: number; r: number }[] = [];
    for (let i = 0; i < many; i++) {
      const u = (roll() - 0.5) * 1.02, h = top(u), v = h * roll() ** 0.6, rim = h > 0 ? v / h : 0;
      mine.push({ u, v, r: (0.052 + 0.075 * roll() * roll()) * (1.25 - rim * 0.55) * (0.55 + 0.45 * min(1, h * 1.6)) });
    }
    mine.sort((a, b) => b.v - a.v + (b.r - a.r) * 0.6);
    for (const { u, v, r } of mine) {
      const size = r * wide * 1.25, light = min(1, 0.18 + 0.62 * (v / (top(u) || 1)) + 0.24 * v + (roll() - 0.5) * 0.16);
      for (const lap of [-1, 0, 1]) { const at = (x + u * wide) / k + lap; if (at > -0.1 && at < 1.1) out.push(at, half + (low + v * high) / 2, size / k, size / 2, light, away, roll() * 6.28); }
    }
  };
  const row = (count: number, make: (x: number, i: number) => void) => { for (let i = 0; i < count; i++) make(((i + 0.2 + roll() * 0.6) / count) * k, i); };
  row(13, x => heap(x, 0.1, 0.5 + roll() * 0.3, 0.14 + roll() * 0.12, 1, 0, 170)); // the far bank
  row(9, (x, i) => heap(x, 0.06, 0.62 + roll() * 0.4, [0.62, 0.26, 0.4, 0.78, 0.3, 0.5, 0.24, 0.56, 0.34][i], 0.42, 0, 420)); // great heaps
  row(11, x => heap(x, 0.02, 0.6 + roll() * 0.4, 0.12 + roll() * 0.12, 0.1, 0, 200)); // low ones in front of them
  row(6, (x, i) => heap(x, [0.18, 0.5, 0.3, 0.66, 0.2, 0.44][i], 0.42 + roll() * 0.4, 0.14 + roll() * 0.12, 0.2, 0.5, 230)); // and those that drift above
  row(7, (x, i) => heap(x, [0.4, 0.1, 0.7, 0.34, 0.6, 0.08, 0.5][i], 0.16 + roll() * 0.16, 0.05 + roll() * 0.04, 0.3, 0.5, 60));
  return out;
}

/** Paints the clouds onto one sheet, puff by puff. Red is how light it is, green how far away. It is done once, on the graphics card. */
export function paintClouds(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const list = new Float32Array(puffs()), many = list.length / 7, sheet = new THREE.WebGLRenderTarget(SHEET.wide, SHEET.high, { depthBuffer: false, generateMipmaps: false });
  Object.assign(sheet.texture, { wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const shape = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(list, 7);
  shape.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setAttribute('spot', new THREE.InterleavedBufferAttribute(data, 4, 0)).setAttribute('look', new THREE.InterleavedBufferAttribute(data, 3, 4));
  shape.instanceCount = many;
  const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 spot; attribute vec3 look; varying vec2 q; varying vec3 l; varying float half1, high; void main() { q = position.xy * 1.15; l = look; vec2 p = spot.xy + q * spot.zw; half1 = step(0.5, spot.y); high = p.y * 2.0 - half1; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }',
    fragmentShader: `varying vec2 q; varying vec3 l; varying float half1, high;
      void main() {
        // Round, with a few bumps. Light comes from above and a bit from the side.
        float a = atan(q.y, q.x), r = length(q) / (0.9 + 0.07 * sin(a * 5.0 + l.z) + 0.05 * sin(a * 9.0 - l.z * 3.0) + 0.03 * sin(a * 17.0 + l.z * 5.0));
        if (r > 1.0 || high < 0.0 || high > 1.0) discard;
        vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
        float lit = dot(n, normalize(vec3(0.35, 0.9, 0.35))) * 0.5 + 0.5, solid = smoothstep(1.0, 0.86, r) * smoothstep(0.0, 0.09, high);
        gl_FragColor = vec4(clamp(l.x * 0.62 + lit * 0.6 - 0.16, 0.0, 1.0), l.y, 0.0, 1.0) * solid;
      }`,
  }));
  mesh.frustumCulled = false;
  const scene = new THREE.Scene(), was = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  scene.add(mesh);
  renderer.setRenderTarget(sheet);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(was);
  renderer.setClearColor(color, alpha);
  shape.dispose();
  (mesh.material as THREE.Material).dispose();
  return sheet;
}
