import * as THREE from 'three';
import { ARENA_RADIUS } from '../game/world';

/** Every colour in the game. Spells are bright so they stand out against the dusk. */
export const COLORS = {
  skyTop: 0x2b2257, skyMiddle: 0x8a4f8d, horizon: 0xffb37e, sun: 0xffd9a0,
  grass: 0x5d8f6d, path: 0x8fb87c, rock: 0x6f6488, rockDark: 0x4c4368,
  trim: 0xffc46b, skin: 0xf0c3a0, wood: 0x7a4d3b, straw: 0xd9ae5f,
  golemGlow: 0xff6a3d,
} as const;
/** What each place in a team wears on its cape, sash and gems. */
export const ROBES = [0xe0742a, 0x3f66d6, 0xc23f74, 0x2a9d8f];

export const flat = (color: number, emissive = 0) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive: emissive ? color : 0, emissiveIntensity: emissive });

export function mesh(shape: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(shape, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** A repeatable number from 0 to 1 for a place, so the island looks the same every time. */
const noise = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** A rough boulder. Corners shared between faces move together, so it has no gaps. */
export function boulder(radius: number, rough = 0.25, seed = 1, shape: THREE.BufferGeometry = new THREE.DodecahedronGeometry(radius, 0)): THREE.BufferGeometry {
  const at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)].map(v => Math.round(v * 100) / 100);
    const k = 1 - rough / 2 + rough * noise(x + seed, y, z);
    at.setXYZ(i, x * k, y * k, z * k);
  }
  shape.computeVertexNormals();
  return shape;
}

export function makeSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(COLORS.skyTop) }, middle: { value: new THREE.Color(COLORS.skyMiddle) },
      horizon: { value: new THREE.Color(COLORS.horizon) }, sun: { value: new THREE.Color(COLORS.sun) },
    },
    vertexShader: 'varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 top; uniform vec3 middle; uniform vec3 horizon; uniform vec3 sun; varying vec3 way;
      void main() {
        vec3 w = normalize(way);
        vec3 c = mix(horizon, middle, smoothstep(-0.05, 0.28, w.y));
        c = mix(c, top, smoothstep(0.2, 0.75, w.y));
        c = mix(c, middle * 0.75, smoothstep(0.0, -0.5, w.y));
        float s = dot(w, normalize(vec3(0.35, 0.1, -1.0)));
        c = mix(c, sun, smoothstep(0.985, 0.988, s));
        c += sun * 0.35 * pow(max(s, 0.0), 24.0);
        vec3 cell = floor(w * 70.0);
        float star = step(0.992, fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 43758.5)) * smoothstep(0.3, 0.7, w.y)
          * smoothstep(0.16, 0.08, length(fract(w * 70.0) - 0.5));
        gl_FragColor = vec4(c + star * 0.6, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), material);
}

export function makeIsland(): THREE.Group {
  const island = new THREE.Group(), edge = ARENA_RADIUS + 1.6;
  const top = mesh(new THREE.CylinderGeometry(edge, edge - 0.5, 1, 40), flat(COLORS.grass), 0, -0.5);
  const path = mesh(new THREE.CircleGeometry(ARENA_RADIUS - 3.5, 40).rotateX(-Math.PI / 2), flat(COLORS.path), 0, 0.02);
  const ring = mesh(new THREE.RingGeometry(ARENA_RADIUS - 4.4, ARENA_RADIUS - 4.1, 40).rotateX(-Math.PI / 2), flat(COLORS.grass), 0, 0.04);
  for (const m of [top, path, ring]) { m.receiveShadow = true; m.castShadow = false; }

  const under = new THREE.ConeGeometry(edge - 0.4, 15, 22, 5).rotateX(Math.PI), at = under.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)].map(v => Math.round(v * 10) / 10);
    if (y < 7.4) at.setXYZ(i, x * (0.75 + 0.5 * noise(x, y, z)), y + noise(z, x, y), z * (0.75 + 0.5 * noise(x, y, z)));
  }
  under.computeVertexNormals();
  const base = mesh(under, flat(COLORS.rockDark), 0, -8.4);
  base.castShadow = false;
  island.add(top, path, ring, base);

  // A low ring of stones shows where the arena ends.
  const stones = new THREE.InstancedMesh(boulder(0.75, 0.5), flat(COLORS.rock), 44), place = new THREE.Object3D();
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2, size = 0.6 + noise(i, 1, 2) * 0.7;
    place.position.set(Math.sin(a) * (ARENA_RADIUS + 0.7), 0.1, Math.cos(a) * (ARENA_RADIUS + 0.7));
    place.rotation.set(i, i * 2, i * 3);
    place.scale.set(size, size * (0.8 + noise(i, 4, 4)), size);
    place.updateMatrix();
    stones.setMatrixAt(i, place.matrix);
  }
  stones.castShadow = stones.receiveShadow = true;
  island.add(stones);

  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.45, 3), flat(0x74a87f), 220);
  for (let i = 0; i < 220; i++) {
    const a = noise(i, 2, 3) * Math.PI * 2, far = ARENA_RADIUS - 3.4 + noise(i, 7, 1) * 4;
    place.position.set(Math.sin(a) * far, 0.15, Math.cos(a) * far);
    place.rotation.set(noise(i, 0, 1) * 0.5, i, 0);
    place.scale.setScalar(0.6 + noise(i, 9, 9));
    place.updateMatrix();
    tufts.setMatrixAt(i, place.matrix);
  }
  island.add(tufts);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4, lamp = new THREE.Group();
    lamp.position.set(Math.sin(a) * (ARENA_RADIUS + 0.7), 0, Math.cos(a) * (ARENA_RADIUS + 0.7));
    lamp.add(mesh(new THREE.CylinderGeometry(0.07, 0.11, 2.4, 5), flat(COLORS.wood), 0, 1.2));
    lamp.add(mesh(new THREE.OctahedronGeometry(0.26), flat(COLORS.trim, 1), 0, 2.6));
    island.add(lamp);
  }

  // Small islands and clouds in the distance.
  for (let i = 0; i < 7; i++) {
    const a = i * 0.95 + 0.3, far = 55 + noise(i, 3, 3) * 45, size = 3 + noise(i, 5, 5) * 5, small = new THREE.Group();
    small.position.set(Math.sin(a) * far, -20 + noise(i, 8, 2) * 13, Math.cos(a) * far);
    small.add(new THREE.Mesh(new THREE.CylinderGeometry(size, size * 0.9, size * 0.2, 9), flat(0x8aa58f)));
    const rock = new THREE.Mesh(new THREE.ConeGeometry(size * 0.9, size * 1.5, 8).rotateX(Math.PI), flat(0x8d78a8));
    rock.position.y = -size * 0.8;
    small.add(rock);
    island.add(small);
  }
  const cloud = new THREE.MeshBasicMaterial({ color: 0xffc9a8, transparent: true, opacity: 0.32 });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, puff = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), cloud);
    puff.position.set(Math.sin(a) * (70 + i * 4), 6 + noise(i, 6, 6) * 26, Math.cos(a) * (70 + i * 4));
    puff.scale.set(13 + noise(i, 1, 1) * 10, 1.3, 5);
    puff.lookAt(0, puff.position.y, 0);
    island.add(puff);
  }
  return island;
}

/** The straw practice target. */
export function makeDummy(): THREE.Group {
  const g = new THREE.Group(), straw = flat(COLORS.straw), wood = flat(COLORS.wood);
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.2, 6), wood, 0, 0.6));
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.42, 1.2, 8), straw, 0, 1.5));
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 6).rotateZ(Math.PI / 2), wood, 0, 1.75));
  g.add(mesh(new THREE.IcosahedronGeometry(0.36, 1), straw, 0, 2.4));
  for (const [radius, color] of [[0.34, 0xfff1d0], [0.23, 0xd9503f], [0.1, 0xfff1d0]] as const)
    g.add(mesh(new THREE.CylinderGeometry(radius, radius, 0.06, 14).rotateX(Math.PI / 2), flat(color), 0, 1.5, 0.48 + (0.34 - radius) * 0.12));
  g.add(mesh(new THREE.ConeGeometry(0.42, 0.5, 8), wood, 0, 2.85));
  return g;
}
