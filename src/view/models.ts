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

/** A bone from one point to another in the plane of a wing, so the fingers of a wing can be placed by their ends. */
function bone(a: [number, number], b: [number, number], radius: number, material: THREE.Material): THREE.Mesh {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  const m = mesh(new THREE.CylinderGeometry(radius * 0.55, radius, length, 5), material, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
  m.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
  return m;
}

/** How high the dragon's body rides above the ground, on its legs. */
export const DRAGON_HEIGHT = 1.9;

let scaleMap: THREE.CanvasTexture | null = null;
/** A skin of overlapping scales: a grey pattern that takes on the colour it is given. */
export function scaled(color: number): THREE.MeshLambertMaterial {
  if (!scaleMap) {
    const size = 128, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#f2f2f2';
    c.fillRect(0, 0, size, size);
    const step = 16;
    for (let row = -1; row < size / step + 1; row++) for (let col = -1; col < size / step + 1; col++) {
      const x = col * step + (row % 2 ? step / 2 : 0), y = row * (step * 0.62);
      c.beginPath();
      c.arc(x, y, step * 0.62, 0, Math.PI);
      c.closePath();
      const g = c.createLinearGradient(x, y, x, y + step * 0.62);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#bdbdbd');
      c.fillStyle = g;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = '#6a6a6a';
      c.stroke();
    }
    scaleMap = new THREE.CanvasTexture(canvas);
    scaleMap.wrapS = scaleMap.wrapT = THREE.RepeatWrapping;
    scaleMap.repeat.set(3, 3);
    scaleMap.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshLambertMaterial({ color, map: scaleMap, flatShading: true });
}

export interface DragonModel {
  body: THREE.Group; torso: THREE.Group; neck: THREE.Group; neckLinks: THREE.Group[]; jaw: THREE.Group; wings: [THREE.Group, THREE.Group];
  tail: THREE.Group[]; legs: THREE.Group[]; skin: THREE.MeshLambertMaterial; eyes: THREE.MeshLambertMaterial; mouth: THREE.PointLight; throat: THREE.MeshLambertMaterial;
}
/** How each neck link bends when the dragon is at ease, from the body up: an S that rises, leans back, then brings the head forward. */
export const DRAGON_NECK = [-0.5, 0.55, 0.35, -0.2, -0.5, -0.3];
/**
 * The fire dragon: a four-legged dragon that stands tall on long legs, covered in scales. A long, bendy S-shaped neck carries a
 * horned head, with half-folded wings, a spiked back and a long tail. About 3.5 units tall and 8 long, facing -z.
 */
export function makeDragon(): DragonModel {
  const body = new THREE.Group(), torso = new THREE.Group();
  const skin = scaled(0xb82c1c), deep = scaled(0x6e1812), cream = flat(0xe8cf9a, 0.3), claw = flat(0xf0e4c8), hornMat = flat(0x2c1a14);
  const eyes = flat(0xffc83a, 1), throat = flat(0xff5a14, 0.7), glowTip = flat(0xff8a2a, 0.9);
  torso.position.y = DRAGON_HEIGHT;

  torso.add(mesh(new THREE.IcosahedronGeometry(1, 2).scale(1.0, 0.85, 1.9), skin, 0, 0, 0));
  torso.add(mesh(new THREE.IcosahedronGeometry(1, 1).scale(0.8, 0.5, 1.6), cream, 0, -0.45, -0.1));
  for (let i = 0; i < 6; i++) torso.add(mesh(new THREE.BoxGeometry(0.95 - Math.abs(i - 2.5) * 0.06, 0.04, 0.12), deep, 0, -0.76, -1.0 + i * 0.4)); // belly bands
  // Raised scale plates along the shoulders, so the skin has relief and not only a pattern.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI, plate = mesh(new THREE.ConeGeometry(0.13, 0.22, 4), i % 2 ? deep : skin, Math.cos(a) * 0.88, Math.sin(a) * 0.6 + 0.05, -0.8 + (i % 3) * 0.5);
    plate.rotation.z = -Math.cos(a) * 1.1;
    torso.add(plate);
  }

  // A long, bendy neck of seven links, each of which can move by itself, so it can curl, sway and lunge.
  const neck = new THREE.Group(), neckLinks: THREE.Group[] = [];
  neck.position.set(0, 0.4, -1.6);
  let link: THREE.Group = neck;
  for (let i = 0; i < DRAGON_NECK.length; i++) {
    const next = new THREE.Group(), r = 0.45 - i * 0.04;
    next.position.set(0, i ? 0.5 : 0, 0);
    next.rotation.x = DRAGON_NECK[i];
    next.add(mesh(new THREE.CylinderGeometry(r * 0.9, r, 0.62, 8).translate(0, 0.22, 0), i % 2 ? deep : skin));
    next.add(mesh(new THREE.IcosahedronGeometry(r * 0.7, 0).scale(1, 0.45, 1), cream, 0, 0.12, -r * 0.72));
    const spike = mesh(new THREE.ConeGeometry(0.09, 0.42, 4), glowTip, 0, 0.28, r * 0.85);
    spike.rotation.x = 0.5;
    next.add(spike);
    link.add(next);
    neckLinks.push(next);
    link = next;
  }
  // The head: a heavy skull with a long, wide muzzle, nostrils that glow, a brow that glares, cheek spikes, swept-back horns, and a
  // mouth full of teeth with a glowing throat. It is tipped down a little, so the face looks at whoever it fights.
  const head = new THREE.Group();
  head.position.set(0, 0.55, 0);
  head.rotation.x = -0.05;
  head.scale.setScalar(1.55);
  link.add(head);
  head.add(mesh(new THREE.IcosahedronGeometry(0.5, 1).scale(1.0, 0.85, 1.05), skin, 0, 0, 0)); // the skull
  head.add(mesh(new THREE.IcosahedronGeometry(0.5, 1).scale(0.62, 0.42, 1.25), skin, 0, -0.06, -0.8)); // the muzzle, long and wide
  head.add(mesh(new THREE.IcosahedronGeometry(0.2, 0).scale(1.4, 0.9, 1), deep, 0, -0.06, -1.5)); // the nose tip
  for (const side of [-1, 1]) {
    const nostril = mesh(new THREE.BoxGeometry(0.09, 0.06, 0.12), throat, side * 0.12, 0.12, -1.42); // a glowing nostril
    head.add(nostril);
    const brow = mesh(new THREE.BoxGeometry(0.4, 0.12, 0.34), deep, side * 0.26, 0.3, -0.34); // a heavy brow, slanting down to the middle
    brow.rotation.z = side * -0.5;
    head.add(brow);
    const eye = mesh(new THREE.BoxGeometry(0.22, 0.07, 0.1), eyes, side * 0.27, 0.19, -0.5); // a slit eye
    eye.rotation.z = side * -0.42;
    head.add(eye);
    for (let k = 0; k < 3; k++) { // spikes along the cheek, swept back
      const spike = mesh(new THREE.ConeGeometry(0.07 - k * 0.012, 0.5 - k * 0.1, 4), glowTip, side * 0.46, -0.02 - k * 0.12, 0.05 + k * 0.1);
      spike.rotation.set(-0.3, 0, side * (1.2 + k * 0.15));
      head.add(spike);
    }
    for (const [len, up, out, bend] of [[1.2, 0.5, 0.26, 0.35], [0.7, 0.3, 0.4, 0.7]] as const) { // two horns, a big pair and a small
      const horn = mesh(new THREE.ConeGeometry(0.11, len, 5), hornMat, side * out, up, 0.3);
      horn.rotation.set(-1.2, 0, side * bend);
      head.add(horn);
    }
    for (let k = 0; k < 4; k++) head.add(mesh(new THREE.ConeGeometry(0.035, 0.2, 4).rotateX(Math.PI), claw, side * 0.19, -0.2, -0.7 - k * 0.2)); // upper teeth
    head.add(mesh(new THREE.ConeGeometry(0.05, 0.26, 4).rotateX(Math.PI), claw, side * 0.17, -0.2, -1.38)); // the big front fang
  }
  const jaw = new THREE.Group(); // the lower jaw opens on its own hinge
  jaw.position.set(0, -0.14, -0.2);
  jaw.add(mesh(new THREE.IcosahedronGeometry(0.5, 1).scale(0.5, 0.2, 1.15), deep, 0, -0.1, -0.7));
  jaw.add(mesh(new THREE.BoxGeometry(0.3, 0.04, 1.0), throat, 0, 0.02, -0.7)); // the glowing mouth
  jaw.add(mesh(new THREE.IcosahedronGeometry(0.17, 0).scale(1, 0.7, 1.8), throat, 0, 0.1, -0.75)); // the ember in it
  for (let k = 0; k < 4; k++) for (const side of [-1, 1]) jaw.add(mesh(new THREE.ConeGeometry(0.03, 0.17, 4), claw, side * 0.14, 0.06, -0.6 - k * 0.18)); // lower teeth
  jaw.add(mesh(new THREE.ConeGeometry(0.06, 0.3, 4), deep, 0, -0.3, -1.05).rotateX(0.5)); // a chin spike
  head.add(jaw);
  const mouth = new THREE.PointLight(0xff6a1a, 0, 14, 1.4);
  mouth.position.set(0, 0, -1.6);
  head.add(mouth);
  torso.add(neck);

  for (let i = 0; i < 9; i++) {
    const spike = mesh(new THREE.ConeGeometry(0.14, 0.5 - Math.abs(i - 3) * 0.04, 4), i % 2 ? glowTip : deep, 0, 0.82 - Math.abs(i - 3) * 0.03, -1.4 + i * 0.4);
    spike.rotation.x = 0.35;
    torso.add(spike);
  }

  const wing = (side: number) => {
    const g = new THREE.Group(), tips: [number, number][] = [[3.0, 1.9], [3.7, 0.4], [3.0, -1.2], [1.9, -1.9]];
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.7, 0.9); shape.lineTo(1.6, 1.5); shape.lineTo(tips[0][0], tips[0][1]);
    shape.lineTo(3.1, 0.8); shape.lineTo(tips[1][0], tips[1][1]);
    shape.lineTo(3.3, -0.3); shape.lineTo(tips[2][0], tips[2][1]);
    shape.lineTo(2.4, -0.8); shape.lineTo(tips[3][0], tips[3][1]);
    shape.lineTo(1.2, -0.9); shape.lineTo(0.4, -0.8); shape.closePath();
    const membrane = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: 0x8a1a1a, emissive: 0xa83a18, emissiveIntensity: 0.5, side: THREE.DoubleSide, flatShading: true }));
    membrane.castShadow = true;
    g.add(membrane, bone([0, 0], [1.6, 1.5], 0.13, skin), bone([1.6, 1.5], tips[0], 0.08, skin));
    for (const tip of tips) g.add(bone([1.6, 1.5], tip, 0.055, deep));
    g.add(mesh(new THREE.ConeGeometry(0.08, 0.4, 4), claw, 1.6, 1.7, 0));
    g.scale.x = side;
    g.position.set(side * 0.55, 0.65, -0.1);
    torso.add(g);
    return g;
  };
  const wings: [THREE.Group, THREE.Group] = [wing(-1), wing(1)];

  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = torso;
  for (let i = 0; i < 8; i++) {
    const t = new THREE.Group(), r = 0.5 - i * 0.05;
    t.position.set(0, i ? 0 : -0.05, i ? 0.8 : 1.7);
    t.rotation.x = i ? 0.05 : 0.45; // it drops from the hips and trails along the ground
    t.add(mesh(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.85, 1.5), i % 2 ? skin : deep, 0, 0, 0.4));
    if (i < 7) t.add(mesh(new THREE.ConeGeometry(0.1, 0.4, 4), glowTip, 0, r * 0.9, 0.4));
    parent.add(t);
    tail.push(t);
    parent = t;
  }
  tail[7].add(mesh(new THREE.ConeGeometry(0.32, 1.0, 4).rotateX(Math.PI / 2), claw, 0, 0, 1.3));

  // Long legs that hold the body well off the ground: a thick thigh, a long shin that bends, and a big clawed foot flat on the ground.
  const leg = (side: number, front: boolean) => {
    const g = new THREE.Group();
    g.position.set(side * 0.85, -0.25, front ? -1.0 : 1.0);
    g.add(mesh(boulder(front ? 0.45 : 0.6, 0.22, side + (front ? 2 : 5)), skin, 0, -0.15, 0));
    const shin = new THREE.Group();
    shin.position.set(0, -0.65, 0);
    shin.rotation.x = front ? -0.3 : 0.5;
    shin.add(mesh(boulder(0.3, 0.18, side + 8).scale(0.9, 1.9, 0.9), deep, 0, -0.45, 0));
    const foot = new THREE.Group();
    foot.position.set(0, -1.0, 0);
    foot.rotation.x = front ? 0.3 : -0.5;
    foot.add(mesh(boulder(0.3, 0.18, side + 9).scale(1, 0.5, 1.6), skin, 0, -0.05, -0.2));
    for (const dx of [-0.17, 0, 0.17]) foot.add(mesh(new THREE.ConeGeometry(0.06, 0.36, 4).rotateX(-Math.PI / 2), claw, dx, -0.08, -0.65));
    shin.add(foot);
    g.add(shin);
    torso.add(g);
    return g;
  };
  const legs = [leg(-1, true), leg(1, true), leg(-1, false), leg(1, false)];
  body.add(torso);
  return { body, torso, neck, neckLinks, jaw, wings, tail, legs, skin, eyes, mouth, throat };
}

/** The frost titan: the golem's frame grown larger and turned to ice, with a crown of crystals. */
export function makeTitan(): GolemModel {
  const model = makeGolem();
  const swap: Record<number, number> = { [COLORS.golem]: 0xb4e2f6, [COLORS.golemDark]: 0x5f9fcf, [COLORS.rock]: 0x9fd0ee, [COLORS.grass]: 0xf2ffff, [COLORS.golemGlow]: 0x7fe0ff };
  model.body.traverse(o => {
    const m = o as THREE.Mesh;
    const material = m.material as THREE.MeshLambertMaterial | undefined;
    if (material?.color && swap[material.color.getHex()] !== undefined) {
      material.color.setHex(swap[material.color.getHex()]);
      if (material.emissiveIntensity > 0.5) material.emissive.setHex(material.color.getHex());
    }
  });
  const ice = flat(0xcdf3ff, 0.35), deep = flat(0x6fb4e0, 0.25);
  // Crystals on the shoulders and a jagged crown, so it is clearly a giant of ice.
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const c = mesh(new THREE.ConeGeometry(0.17 - i * 0.03, 1.1 - i * 0.2, 5), i % 2 ? deep : ice, side * (1.15 + i * 0.15), 2.55 + i * 0.12, -0.1 + i * 0.15);
    c.rotation.z = -side * (0.35 + i * 0.3);
    model.torso.add(c);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, c = mesh(new THREE.ConeGeometry(0.1, 0.5 + (i % 2) * 0.2, 4), i % 2 ? deep : ice, Math.sin(a) * 0.3, 2.1, -0.3 + Math.cos(a) * 0.3);
    model.torso.add(c);
  }
  model.body.scale.setScalar(1.3);
  return model;
}

export interface RocModel {
  body: THREE.Group; torso: THREE.Group; head: THREE.Group; beak: THREE.Group; wings: [THREE.Group, THREE.Group]; tail: THREE.Group;
  skin: THREE.MeshLambertMaterial; eyes: THREE.MeshLambertMaterial; mouth: THREE.PointLight; bolt: THREE.MeshLambertMaterial;
}
/**
 * The storm roc, after a flying pterosaur-like monster, and built to look fierce: a hunched, muscular, scaled body with a spiked
 * ridge down its back, a thick ribbed neck, a heavy horned head with a serrated beak and glowing eyes, stiff swept-back wings with
 * hooked claws, and big talons held forward. About 16 units across the wings, facing -z, leaning in to attack.
 */
export function makeRoc(): RocModel {
  const body = new THREE.Group(), torso = new THREE.Group();
  const skin = scaled(0x5c5850), rib = flat(0x8a806a), deep = flat(0x302e32), beakMat = flat(0xc9a24a), claw = flat(0xf2e8c8), horn = flat(0x2a2520);
  const eyes = flat(0xff5a2a, 1), bolt = flat(0xfff27a, 1), tooth = flat(0xf4ecd0);
  torso.position.y = 4.2;

  // A hunched, deep chest and heavy shoulders.
  torso.add(mesh(new THREE.IcosahedronGeometry(1, 2).scale(1.15, 1.0, 2.0), skin, 0, 0, 0.3));
  torso.add(mesh(new THREE.IcosahedronGeometry(1, 1).scale(0.8, 0.7, 1.6), rib, 0, -0.4, -0.15));
  for (const side of [-1, 1]) torso.add(mesh(new THREE.IcosahedronGeometry(0.62, 1), skin, side * 1.0, 0.45, -0.8)); // shoulders
  for (let i = 0; i < 7; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.82 - Math.abs(i - 3) * 0.07, 0.08, 5, 12, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2), i % 2 ? deep : rib, 0, -0.2, -1.2 + i * 0.38);
    torso.add(ring);
  }
  for (let i = 0; i < 9; i++) { // a ridge of sharp spikes down the spine
    const spike = mesh(new THREE.ConeGeometry(0.13, 0.7 - Math.abs(i - 3) * 0.06, 4), i % 2 ? deep : horn, 0, 0.95 - Math.abs(i - 3) * 0.04, -1.2 + i * 0.4);
    spike.rotation.x = 0.4;
    torso.add(spike);
  }
  // The neck: short, thick and armoured, dropped forward so the head hangs low like it is stalking.
  const neck = new THREE.Group();
  neck.position.set(0, 0.2, -1.6);
  let link: THREE.Group = neck;
  for (let i = 0; i < 4; i++) {
    const next = new THREE.Group(), r = 0.62 - i * 0.07;
    next.position.set(0, 0, i ? -0.55 : 0);
    next.rotation.x = [0.45, 0.25, 0.1, -0.1][i];
    next.add(mesh(new THREE.CylinderGeometry(r * 0.85, r, 0.7, 8).rotateX(Math.PI / 2).translate(0, 0, -0.25), i % 2 ? deep : skin));
    next.add(mesh(new THREE.TorusGeometry(r * 0.95, 0.06, 4, 10).translate(0, 0, -0.4), rib));
    for (const side of [-1, 1]) { // spikes at the sides of the neck
      const sp = mesh(new THREE.ConeGeometry(0.08, 0.42, 4), horn, side * r * 0.9, r * 0.3, -0.2);
      sp.rotation.z = -side * 1.2;
      next.add(sp);
    }
    link.add(next);
    link = next;
  }
  const head = new THREE.Group();
  head.position.set(0, 0.1, -0.7);
  head.scale.setScalar(1.3);
  link.add(head);
  head.add(mesh(new THREE.IcosahedronGeometry(0.52, 1).scale(1.0, 0.85, 1.25), skin, 0, 0, 0));
  head.add(mesh(new THREE.ConeGeometry(0.34, 1.5, 5).rotateX(-Math.PI / 2).translate(0, -0.02, -1.0), beakMat));
  head.add(mesh(new THREE.ConeGeometry(0.1, 0.45, 4), beakMat, 0, -0.12, -1.72).rotateX(Math.PI)); // the hooked tip
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) { // a row of teeth along each side of the beak
    const t = mesh(new THREE.ConeGeometry(0.04, 0.2, 4).rotateX(Math.PI), tooth, side * 0.16, -0.2, -0.7 - i * 0.22);
    head.add(t);
  }
  for (const side of [-1, 1]) {
    head.add(mesh(new THREE.BoxGeometry(0.34, 0.1, 0.5), deep, side * 0.28, 0.32, -0.3).rotateZ(side * -0.45)); // a heavy brow, so it glares
    const eye = mesh(new THREE.BoxGeometry(0.16, 0.07, 0.22), eyes, side * 0.34, 0.18, -0.35);
    eye.rotation.z = side * -0.6;
    head.add(eye);
    for (const [len, up, out] of [[1.7, 0.6, 0.2], [1.0, 0.35, 0.34]] as const) { // two horns each side, swept back
      const h = mesh(new THREE.ConeGeometry(0.11, len, 5), horn, side * out, up, 0.55);
      h.rotation.set(1.3, 0, side * 0.4);
      head.add(h);
    }
  }
  const beak = new THREE.Group(); // the lower beak, held open
  beak.position.set(0, -0.2, -0.35);
  beak.add(mesh(new THREE.ConeGeometry(0.22, 1.1, 5).rotateX(-Math.PI / 2).translate(0, -0.03, -0.6), beakMat));
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) beak.add(mesh(new THREE.ConeGeometry(0.035, 0.17, 4), tooth, side * 0.12, 0.08, -0.5 - i * 0.22));
  head.add(beak);
  const mouth = new THREE.PointLight(0xffe45c, 0, 16, 1.3);
  mouth.position.set(0, 0, -1.7);
  head.add(mouth);
  torso.add(neck);

  // Wings: stiff and angular, swept back to long points, with a hooked claw at the wrist and a barb at each fingertip.
  const wing = (side: number) => {
    const g = new THREE.Group(), flat2d = new THREE.Group(), shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(2.8, -1.5); shape.lineTo(6.0, -0.6);   // the leading edge: a hard angle at the wrist
    shape.lineTo(10.6, 5.6);                             // out to the point
    shape.lineTo(8.0, 4.1); shape.lineTo(7.7, 5.6);      // the trailing edge, in sharp scallops
    shape.lineTo(5.6, 3.7); shape.lineTo(5.0, 5.3);
    shape.lineTo(3.2, 3.8); shape.lineTo(2.5, 5.2);
    shape.lineTo(0.9, 4.2); shape.lineTo(0.3, 4.8);
    shape.closePath();
    const membrane = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: 0x514f5c, emissive: 0x24243a, emissiveIntensity: 0.22, side: THREE.DoubleSide, flatShading: true }));
    membrane.castShadow = true;
    flat2d.add(membrane);
    const arm = (a: [number, number], b: [number, number], r: number, m: THREE.Material) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), bone2 = mesh(new THREE.CylinderGeometry(r * 0.6, r, len, 5), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.02);
      bone2.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      return bone2;
    };
    flat2d.add(arm([0, 0], [2.8, -1.5], 0.24, deep), arm([2.8, -1.5], [6.0, -0.6], 0.17, deep), arm([6.0, -0.6], [10.6, 5.6], 0.11, deep));
    for (const tip of [[7.7, 5.6], [5.0, 5.3], [2.5, 5.2]] as const) {
      flat2d.add(arm([6.0, -0.6], [tip[0], tip[1]], 0.06, rib));
      const barb = mesh(new THREE.ConeGeometry(0.08, 0.5, 4), claw, tip[0], tip[1] + 0.2, 0);
      barb.rotation.z = Math.PI;
      flat2d.add(barb);
    }
    const hook = mesh(new THREE.ConeGeometry(0.14, 0.9, 4), claw, 6.0, -1.1, 0); // the wrist claw
    hook.rotation.z = 0.5;
    flat2d.add(hook);
    for (const [x, y, a] of [[4.2, 1.0, 0.9], [6.6, 2.4, 1.1], [8.4, 3.6, 1.2]] as const) {
      const b = mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), bolt, x, y, 0.05);
      b.rotation.z = a;
      flat2d.add(b);
    }
    flat2d.rotation.x = Math.PI / 2;
    g.add(flat2d);
    g.scale.x = side;
    g.position.set(side * 0.9, 0.5, -0.9);
    torso.add(g);
    return g;
  };
  const wings: [THREE.Group, THREE.Group] = [wing(-1), wing(1)];

  const tail = new THREE.Group();
  tail.position.set(0, 0, 2.3);
  for (let i = -1; i <= 1; i++) {
    const f = mesh(new THREE.ConeGeometry(0.22, 2.0 - Math.abs(i) * 0.35, 4).rotateX(Math.PI / 2), i ? deep : skin, i * 0.3, -0.05, 0.9);
    f.rotation.y = i * 0.25;
    tail.add(f);
  }
  torso.add(tail);
  for (const side of [-1, 1]) { // big talons, hanging forward ready to grab
    const g = new THREE.Group();
    g.position.set(side * 0.6, -0.7, -0.2);
    g.rotation.x = -0.5;
    g.add(mesh(new THREE.CylinderGeometry(0.15, 0.24, 1.1, 5), skin, 0, -0.45, 0));
    for (const dx of [-0.2, 0, 0.2]) {
      const c = mesh(new THREE.ConeGeometry(0.07, 0.65, 4), claw, dx, -1.1, -0.2);
      c.rotation.x = -0.7;
      g.add(c);
    }
    torso.add(g);
  }
  body.add(torso);
  return { body, torso, head, beak, wings, tail, skin, eyes, mouth, bolt };
}
