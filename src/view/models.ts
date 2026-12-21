import * as THREE from 'three';
import { ARENA_RADIUS, STAFF_SLOTS } from '../game/world';

/** Every colour in the game. Spells are bright so they stand out against the dusk. */
export const COLORS = {
  skyTop: 0x2b2257, skyMiddle: 0x8a4f8d, horizon: 0xffb37e, sun: 0xffd9a0,
  grass: 0x5d8f6d, path: 0x8fb87c, rock: 0x6f6488, rockDark: 0x4c4368,
  trim: 0xffc46b, skin: 0xf0c3a0, wood: 0x7a4d3b, straw: 0xd9ae5f,
  golem: 0xb9a9b8, golemDark: 0x84748f, golemGlow: 0xff6a3d,
} as const;
/** One robe for each place in a team. */
export const ROBES = [0x3d4fa8, 0xb5405a, 0xc9792b, 0x2f9aa0];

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
export function boulder(radius: number, rough = 0.25, seed = 1): THREE.BufferGeometry {
  const shape = new THREE.DodecahedronGeometry(radius, 0), at = shape.attributes.position;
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

export interface Wizard { body: THREE.Group; staff: THREE.Group; orbs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]; glow: THREE.PointLight }
/** The player, about 1.7 units tall, facing -z. */
export function makeWizard(slot = 0): Wizard {
  const body = new THREE.Group(), robe = flat(ROBES[slot]), trim = flat(COLORS.trim);
  body.add(mesh(new THREE.ConeGeometry(0.52, 1.15, 9), robe, 0, 0.58));
  body.add(mesh(new THREE.TorusGeometry(0.47, 0.05, 5, 12).rotateX(Math.PI / 2), trim, 0, 0.08));
  body.add(mesh(new THREE.IcosahedronGeometry(0.27, 1), flat(COLORS.skin), 0, 1.2));
  body.add(mesh(new THREE.ConeGeometry(0.2, 0.4, 6).rotateX(Math.PI), flat(0xe9e2f2), 0, 1.0, -0.17)); // beard
  const hat = new THREE.Group();
  hat.position.set(0, 1.36, 0.02);
  hat.rotation.x = 0.12;
  hat.add(mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.06, 12), robe));
  hat.add(mesh(new THREE.ConeGeometry(0.3, 0.5, 8), robe, 0, 0.27));
  const tip = mesh(new THREE.ConeGeometry(0.14, 0.42, 7), robe, 0.04, 0.58, 0.07);
  tip.rotation.set(0.5, 0, -0.3);
  hat.add(tip, mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.08, 10), trim, 0, 0.08));
  body.add(hat);

  const staff = new THREE.Group();
  staff.position.set(0.5, 0.75, -0.15);
  staff.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.6, 5), flat(COLORS.wood), 0, 0.05));
  staff.add(mesh(new THREE.SphereGeometry(0.1, 6, 5), robe, 0, 0));
  /** One light for each spell the staff can hold. */
  const orbs = Array.from({ length: STAFF_SLOTS }, () => new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(new THREE.IcosahedronGeometry(0.15, 1), new THREE.MeshBasicMaterial({ color: 0x9d93b8 })));
  const glow = new THREE.PointLight(0xffffff, 0, 7, 1.6);
  glow.position.y = 1;
  staff.add(...orbs, glow);
  body.add(staff);
  return { body, staff, orbs, glow };
}

export interface GolemModel {
  body: THREE.Group; torso: THREE.Group; left: THREE.Group; right: THREE.Group; legs: [THREE.Group, THREE.Group];
  held: THREE.Mesh; skin: THREE.MeshLambertMaterial; eyes: THREE.MeshLambertMaterial;
}
/** The stone golem, about 3 units tall, facing -z. Arms turn at the shoulders and legs at the hips. */
export function makeGolem(): GolemModel {
  const body = new THREE.Group(), torso = new THREE.Group();
  const skin = flat(COLORS.golem), dark = flat(COLORS.golemDark), eyes = flat(COLORS.golemGlow, 1);
  torso.position.y = 1.05;
  torso.add(mesh(boulder(0.95, 0.3, 3).scale(1.15, 0.95, 0.85), skin, 0, 0.75));
  torso.add(mesh(boulder(0.55, 0.3, 5), dark, 0, 0.1));
  torso.add(mesh(boulder(0.42, 0.2, 7), skin, 0, 1.62, -0.3));
  for (const x of [-0.15, 0.15]) torso.add(mesh(new THREE.BoxGeometry(0.14, 0.09, 0.1), eyes, x, 1.68, -0.68));
  torso.add(mesh(new THREE.OctahedronGeometry(0.2), eyes, 0, 0.85, -0.82)); // heart stone
  torso.add(mesh(new THREE.ConeGeometry(0.14, 0.4, 4), flat(COLORS.grass), 0.45, 1.5, 0.1));

  const arm = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 1.15, 1.15, 0);
    g.add(mesh(boulder(0.42, 0.3, side + 9), skin), mesh(boulder(0.33, 0.3, side + 4), dark, side * 0.12, -0.65), mesh(boulder(0.5, 0.3, side + 6), skin, side * 0.14, -1.3, -0.05));
    torso.add(g);
    return g;
  };
  const leg = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.5, 1, 0);
    g.add(mesh(boulder(0.4, 0.3, side + 2), dark, 0, -0.25), mesh(boulder(0.42, 0.3, side + 12).scale(1, 0.7, 1.2), skin, 0, -0.74, -0.08));
    body.add(g);
    return g;
  };
  const left = arm(-1), right = arm(1);
  const held = mesh(boulder(0.62, 0.35, 21), flat(COLORS.rock), 0.14, -2, 0);
  held.visible = false;
  right.add(held);
  body.add(torso);
  return { body, torso, left, right, legs: [leg(-1), leg(1)], held, skin, eyes };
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

export interface DragonModel {
  body: THREE.Group; torso: THREE.Group; neck: THREE.Group; jaw: THREE.Group; wings: [THREE.Group, THREE.Group];
  tail: THREE.Group[]; legs: THREE.Group[]; skin: THREE.MeshLambertMaterial; eyes: THREE.MeshLambertMaterial; mouth: THREE.PointLight; throat: THREE.MeshLambertMaterial;
}
/** The fire dragon: about 4 units tall at the head and 9 long with its tail, facing -z. It is meant to look frightening. */
export function makeDragon(): DragonModel {
  const body = new THREE.Group(), torso = new THREE.Group();
  const skin = flat(0x6e1620), dark = flat(0x2a0d14), belly = flat(0x9a4a2c), bone = flat(0xf1e6cf);
  const eyes = flat(0xffd23a, 1), throat = flat(0xff5a14, 0.6);
  torso.position.y = 1.7;

  const chest = mesh(new THREE.IcosahedronGeometry(1, 1).scale(1.15, 0.95, 1.9), skin, 0, 0.7, 0);
  torso.add(chest, mesh(new THREE.IcosahedronGeometry(0.8, 1).scale(1.0, 0.55, 1.7), belly, 0, 0.2, -0.1));
  // Spikes down the back, biggest over the shoulders.
  for (let i = 0; i < 7; i++) {
    const z = -1.3 + i * 0.5, size = 0.55 - Math.abs(i - 2) * 0.06;
    const spike = mesh(new THREE.ConeGeometry(0.16, size + 0.35, 4), dark, 0, 1.55 - Math.abs(i - 3) * 0.06, z);
    spike.rotation.x = 0.35;
    torso.add(spike);
  }

  // The neck rises from the chest and ends in a head with a hinged jaw.
  const neck = new THREE.Group();
  neck.position.set(0, 1.0, -1.5);
  neck.add(mesh(new THREE.CylinderGeometry(0.34, 0.5, 1.5, 7).rotateX(Math.PI / 2 - 0.5).translate(0, 0.4, -0.5), skin));
  const head = new THREE.Group();
  head.position.set(0, 0.95, -1.35);
  head.add(mesh(new THREE.IcosahedronGeometry(0.55, 1).scale(1, 0.85, 1.2), skin));
  head.add(mesh(new THREE.ConeGeometry(0.4, 1.35, 5).rotateX(-Math.PI / 2).translate(0, -0.05, -0.95), skin)); // upper snout
  for (const x of [-0.17, 0.17]) head.add(mesh(new THREE.ConeGeometry(0.05, 0.18, 4).rotateX(Math.PI), bone, x, -0.25, -1.3)); // fangs
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.BoxGeometry(0.2, 0.07, 0.22), eyes, side * 0.3, 0.25, -0.38);
    eye.rotation.z = side * -0.5; // slanted, so it always looks angry
    const horn = mesh(new THREE.ConeGeometry(0.13, 1.1, 5), bone, side * 0.34, 0.5, 0.35);
    horn.rotation.set(-1.0, 0, side * 0.35);
    const spur = mesh(new THREE.ConeGeometry(0.07, 0.5, 4), bone, side * 0.52, 0.0, 0.25);
    spur.rotation.set(-1.3, 0, side * 1.1);
    head.add(eye, horn, spur);
  }
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.2, -0.3);
  jaw.add(mesh(new THREE.ConeGeometry(0.3, 1.1, 5).rotateX(-Math.PI / 2).translate(0, -0.12, -0.6), dark));
  for (const x of [-0.12, 0.12]) jaw.add(mesh(new THREE.ConeGeometry(0.045, 0.16, 4), bone, x, 0.0, -1.0));
  jaw.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.8), throat, 0, 0.0, -0.55)); // glowing throat
  head.add(jaw);
  const mouth = new THREE.PointLight(0xff6a1a, 0, 12, 1.4);
  mouth.position.set(0, 0, -1.4);
  head.add(mouth);
  neck.add(head);
  torso.add(neck);

  // Wings: a bone and a torn membrane, folded up and out.
  const wing = (side: number) => {
    const g = new THREE.Group(), shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(2.6, 1.5); shape.lineTo(3.7, 0.6); shape.lineTo(3.1, -0.1); shape.lineTo(3.4, -1.1);
    shape.lineTo(2.2, -0.7); shape.lineTo(1.5, -1.5); shape.lineTo(0.7, -0.7); shape.closePath();
    // Standing upright, so the wings show their full shape from the front and the sides.
    const membrane = new THREE.Mesh(new THREE.ShapeGeometry(shape).scale(1.1, 1.25, 1), new THREE.MeshLambertMaterial({ color: 0x5a1426, emissive: 0x7a1a20, emissiveIntensity: 0.6, side: THREE.DoubleSide, flatShading: true }));
    membrane.castShadow = true;
    const arm = mesh(new THREE.CylinderGeometry(0.08, 0.14, 4.2, 5).rotateZ(Math.PI / 2 - 0.4).translate(1.9, 0.9, 0), skin);
    g.add(membrane, arm);
    g.scale.x = side;
    g.position.set(side * 0.8, 1.35, -0.3);
    torso.add(g);
    return g;
  };
  const wings: [THREE.Group, THREE.Group] = [wing(-1), wing(1)];

  // A tail of shrinking links that swings when the dragon moves.
  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = torso;
  for (let i = 0; i < 6; i++) {
    const link = new THREE.Group();
    link.position.set(0, i ? 0 : 0.5, i ? 0.95 - i * 0.04 : 1.6);
    const r = 0.5 - i * 0.07;
    link.add(mesh(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.9, 1.5), i % 2 ? skin : dark, 0, 0, 0.45));
    if (i < 5) link.add(mesh(new THREE.ConeGeometry(0.1, 0.4, 4), dark, 0, r * 0.9, 0.4));
    parent.add(link);
    tail.push(link);
    parent = link;
  }
  const blade = mesh(new THREE.ConeGeometry(0.3, 0.9, 4).rotateX(Math.PI / 2), bone, 0, 0, 1.4);
  tail[5].add(blade);

  const leg = (x: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, 1.6, z);
    g.add(mesh(boulder(0.36, 0.25, Math.abs(x) + z), skin, 0, -0.4), mesh(boulder(0.3, 0.25, z), dark, 0, -1.0, -0.12));
    for (const dx of [-0.12, 0, 0.12]) g.add(mesh(new THREE.ConeGeometry(0.05, 0.28, 4).rotateX(-Math.PI / 2), bone, dx, -1.4, -0.4));
    body.add(g);
    return g;
  };
  const legs = [leg(-0.8, -0.9), leg(0.8, -0.9), leg(-0.8, 0.9), leg(0.8, 0.9)];
  body.add(torso);
  return { body, torso, neck, jaw, wings, tail, legs, skin, eyes, mouth, throat };
}
