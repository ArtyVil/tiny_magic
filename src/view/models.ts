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

export interface DragonModel {
  body: THREE.Group; torso: THREE.Group; neck: THREE.Group; jaw: THREE.Group; wings: [THREE.Group, THREE.Group];
  tail: THREE.Group[]; legs: THREE.Group[]; skin: THREE.MeshLambertMaterial; eyes: THREE.MeshLambertMaterial; mouth: THREE.PointLight; throat: THREE.MeshLambertMaterial;
}
/**
 * The fire dragon, drawn after a rearing red dragon: it stands up on its hind legs with its claws raised, a long curved neck,
 * a pale banded chest, a spiked crest, long swept-back horns, big torn wings with finger bones, and a tongue of fire in its mouth.
 * About 6 units tall, facing -z. The torso leans back by `DRAGON_REAR` in the scene so that it stands up.
 */
export function makeDragon(): DragonModel {
  const body = new THREE.Group(), torso = new THREE.Group();
  const skin = flat(0xc02a1c), deep = flat(0x6e1812), cream = flat(0xf2d9a2, 0.35), claw = flat(0xf0e4c8), hornMat = flat(0x2c1a14);
  const eyes = flat(0xffc83a, 1), throat = flat(0xff5a14, 0.7), glowTip = flat(0xff8a2a, 0.9);
  torso.position.y = 2.5;

  // Chest and belly: a big red barrel with a pale underside that shows in front, banded like the picture.
  torso.add(mesh(new THREE.IcosahedronGeometry(1, 1).scale(1.4, 1.3, 1.7), skin, 0, 0.6, 0));
  torso.add(mesh(new THREE.IcosahedronGeometry(1, 1).scale(1.0, 1.15, 1.5), cream, 0, 0.45, -0.55));
  for (let i = 0; i < 6; i++) torso.add(mesh(new THREE.TorusGeometry(0.62 - i * 0.02, 0.035, 4, 14, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 1), deep, 0, 0.1 + i * 0.12, -1.0 + i * 0.1));
  torso.add(mesh(new THREE.IcosahedronGeometry(0.9, 1).scale(1.0, 0.9, 1.3), skin, 0, 0.2, 1.15)); // hips

  // A long S-shaped neck. Each link bends a little, so the head rises and curls back.
  const neck = new THREE.Group();
  neck.position.set(0, 1.3, -1.1);
  let link: THREE.Group = neck;
  for (let i = 0; i < 6; i++) {
    const next = new THREE.Group(), r = 0.64 - i * 0.06;
    next.position.set(0, i ? 0.78 : 0, 0);
    next.rotation.x = [-0.5, -0.35, -0.15, 0.05, 0.2, 0.3][i]; // up, leaning toward you, then the head curls back to roar
    next.add(mesh(new THREE.CylinderGeometry(r * 0.9, r, 0.9, 8).translate(0, 0.35, 0), i % 2 ? deep : skin));
    next.add(mesh(new THREE.IcosahedronGeometry(r * 0.75, 0).scale(1, 0.55, 1), cream, 0, 0.2, -r * 0.7)); // pale throat plates
    const crest = mesh(new THREE.ConeGeometry(0.1, 0.45, 4), i % 2 ? glowTip : deep, 0, 0.35, r * 0.85);
    crest.rotation.x = 0.5;
    next.add(crest);
    link.add(next);
    link = next;
  }
  // The head: a long snout, heavy brow, long swept-back horns, a frill of spikes, an open jaw with a tongue and fangs.
  const head = new THREE.Group();
  head.position.set(0, 0.7, 0);
  head.rotation.x = -0.05;
  head.scale.setScalar(2.1);
  link.add(head);
  head.add(mesh(new THREE.IcosahedronGeometry(0.5, 1).scale(0.9, 0.8, 1.3), skin, 0, 0, 0));
  head.add(mesh(new THREE.ConeGeometry(0.34, 1.5, 5).rotateX(-Math.PI / 2).translate(0, -0.03, -1.05), skin));
  for (const side of [-1, 1]) {
    head.add(mesh(new THREE.BoxGeometry(0.28, 0.1, 0.45), deep, side * 0.26, 0.3, -0.3).rotateZ(side * -0.4)); // brow
    const eye = mesh(new THREE.BoxGeometry(0.16, 0.06, 0.2), eyes, side * 0.3, 0.22, -0.32);
    eye.rotation.z = side * -0.45;
    head.add(eye);
    for (const [len, up, back] of [[1.25, 0.45, 0.2], [0.7, 0.15, 0.1]] as const) {
      const horn = mesh(new THREE.ConeGeometry(0.1 + len * 0.03, len, 5), hornMat, side * 0.34, up + 0.1, 0.25 + back);
      horn.rotation.set(-1.15, 0, side * (0.3 + back));
      head.add(horn);
    }
    for (let k = 0; k < 3; k++) { // a frill of spikes behind the jaw
      const spike = mesh(new THREE.ConeGeometry(0.06, 0.4 - k * 0.07, 4), glowTip, side * 0.42, -0.05 - k * 0.12, 0.3 + k * 0.1);
      spike.rotation.set(-0.5, 0, side * (1.1 + k * 0.2));
      head.add(spike);
    }
    head.add(mesh(new THREE.ConeGeometry(0.045, 0.2, 4).rotateX(Math.PI), claw, side * 0.17, -0.17, -1.35)); // fangs
  }
  const jaw = new THREE.Group(); // the glowing ember in its mouth is added below
  jaw.position.set(0, -0.12, -0.15);
  jaw.add(mesh(new THREE.ConeGeometry(0.27, 1.25, 5).rotateX(-Math.PI / 2).translate(0, -0.1, -0.7), deep));
  jaw.add(mesh(new THREE.BoxGeometry(0.28, 0.05, 1.3), throat, 0, 0.0, -0.75)); // the glow of the throat
  jaw.add(mesh(new THREE.IcosahedronGeometry(0.2, 0).scale(1, 0.7, 1.8), throat, 0, 0.12, -0.8));
  const tongue = mesh(new THREE.BoxGeometry(0.1, 0.03, 0.9), flat(0xe0382a, 0.4), 0, 0.02, -1.5);
  tongue.rotation.x = 0.2;
  jaw.add(tongue);
  for (const x of [-0.13, 0.13]) jaw.add(mesh(new THREE.ConeGeometry(0.04, 0.17, 4), claw, x, 0.05, -1.25));
  head.add(jaw);
  const mouth = new THREE.PointLight(0xff6a1a, 0, 14, 1.4);
  mouth.position.set(0, 0, -1.6);
  head.add(mouth);
  torso.add(neck);

  // Arms with raised, curled claws, on the chest.
  const arm = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.95, 0.9, -1.0);
    g.add(mesh(boulder(0.34, 0.2, side + 3), skin, 0, -0.2, -0.1));
    const fore = new THREE.Group();
    fore.position.set(0, -0.35, -0.2);
    fore.rotation.x = -0.9;
    fore.add(mesh(boulder(0.26, 0.2, side + 7), deep, 0, -0.35, 0));
    for (const dx of [-0.14, 0, 0.14]) { // three curved claws
      const c = mesh(new THREE.ConeGeometry(0.06, 0.4, 4), claw, dx, -0.8, -0.1);
      c.rotation.x = -0.6;
      fore.add(c);
    }
    g.add(fore);
    torso.add(g);
    return g;
  };
  const arms = [arm(-1), arm(1)];

  // Spikes down the back, to the tail.
  for (let i = 0; i < 8; i++) {
    const spike = mesh(new THREE.ConeGeometry(0.15, 0.55 - i * 0.03, 4), i % 2 ? glowTip : deep, 0, 1.55 - i * 0.04, -1.3 + i * 0.4);
    spike.rotation.x = 0.4;
    torso.add(spike);
  }

  // Wings: arm bone, three finger bones fanned out, and a torn leathery membrane between them.
  const wing = (side: number) => {
    const g = new THREE.Group(), tips: [number, number][] = [[3.9, 2.6], [4.9, 0.6], [4.1, -1.6], [2.6, -2.5]];
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.9, 1.2); shape.lineTo(2.2, 2.0); shape.lineTo(tips[0][0], tips[0][1]);
    shape.lineTo(4.2, 1.1); shape.lineTo(tips[1][0], tips[1][1]);
    shape.lineTo(4.4, -0.3); shape.lineTo(tips[2][0], tips[2][1]);
    shape.lineTo(3.2, -1.1); shape.lineTo(tips[3][0], tips[3][1]);
    shape.lineTo(1.6, -1.2); shape.lineTo(0.6, -1.1); shape.closePath();
    const membrane = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: 0x8a1a1a, emissive: 0xa83a18, emissiveIntensity: 0.55, side: THREE.DoubleSide, flatShading: true }));
    membrane.castShadow = true;
    g.add(membrane, bone([0, 0], [2.2, 2.0], 0.16, skin), bone([2.2, 2.0], tips[0], 0.1, skin));
    for (const tip of tips) g.add(bone([2.2, 2.0], tip, 0.07, deep));
    g.add(mesh(new THREE.ConeGeometry(0.1, 0.5, 4), claw, 2.2, 2.2, 0)); // the claw on the wing's elbow
    g.scale.set(side * 1.35, 1.35, 1.35);
    g.position.set(side * 0.9, 1.6, -0.1);
    torso.add(g);
    return g;
  };
  const wings: [THREE.Group, THREE.Group] = [wing(-1), wing(1)];

  // A long tail of links that swings, with a barbed tip. It hangs from the hips to the ground.
  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = torso;
  for (let i = 0; i < 8; i++) {
    const t = new THREE.Group(), r = 0.55 - i * 0.055;
    t.position.set(0, i ? -0.05 : 0.25, i ? 0.95 : 2.0);
    t.rotation.x = i ? 0.1 : 0.55; // it drops from the hips, then runs along the ground
    t.add(mesh(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.9, 1.6), i % 2 ? skin : deep, 0, 0, 0.5));
    if (i < 7) { const sp = mesh(new THREE.ConeGeometry(0.11, 0.45, 4), glowTip, 0, r * 0.95, 0.45); t.add(sp); }
    parent.add(t);
    tail.push(t);
    parent = t;
  }
  tail[7].add(mesh(new THREE.ConeGeometry(0.34, 1.1, 4).rotateX(Math.PI / 2), claw, 0, 0, 1.5));

  // Hind legs: thick thighs, a shin that bends back, and a big clawed foot. They stand on the ground, not on the torso.
  const leg = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.95, 1.9, 1.0);
    g.add(mesh(boulder(0.55, 0.25, side + 2), skin, 0, -0.2, 0));
    const shin = new THREE.Group();
    shin.position.set(0, -0.7, 0.1);
    shin.rotation.x = 0.5;
    shin.add(mesh(boulder(0.34, 0.2, side + 6), deep, 0, -0.35, 0));
    const foot = new THREE.Group();
    foot.position.set(0, -0.8, 0);
    foot.rotation.x = -0.5;
    foot.add(mesh(boulder(0.34, 0.2, side + 9).scale(1, 0.55, 1.5), skin, 0, 0, -0.2));
    for (const dx of [-0.2, 0, 0.2]) foot.add(mesh(new THREE.ConeGeometry(0.07, 0.42, 4).rotateX(-Math.PI / 2), claw, dx, -0.02, -0.7));
    shin.add(foot);
    g.add(shin);
    body.add(g);
    return g;
  };
  const legs = [arms[0], arms[1], leg(-1), leg(1)];
  body.add(torso);
  return { body, torso, neck, jaw, wings, tail, legs, skin, eyes, mouth, throat };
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
 * The storm roc, after a flying pterosaur-like monster: huge, pointed wings that sweep back from the shoulders to tips far behind it,
 * a ribbed neck and chest, a head with a long beak and a pair of horns swept back, tucked legs and a short tail.
 * About 16 units across the wings, facing -z. Lightning crackles along the wings.
 */
export function makeRoc(): RocModel {
  const body = new THREE.Group(), torso = new THREE.Group();
  const skin = flat(0x4d4a44), rib = flat(0x8a826c), deep = flat(0x2a2a30), beakMat = flat(0xc9a24a), claw = flat(0xe9dfc0), horn = flat(0x3a352e);
  const eyes = flat(0xffe45c, 1), bolt = flat(0xfff27a, 1);
  torso.position.y = 3.2;

  // A long body that leans forward, with a ribbed chest: rings stepping down the front, like the bands on the creature it is drawn after.
  torso.add(mesh(new THREE.IcosahedronGeometry(1, 1).scale(0.95, 0.85, 2.0), skin, 0, 0, 0.3));
  torso.add(mesh(new THREE.IcosahedronGeometry(1, 1).scale(0.7, 0.6, 1.6), rib, 0, -0.3, -0.1));
  for (let i = 0; i < 7; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.78 - Math.abs(i - 3) * 0.07, 0.07, 5, 12, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2), i % 2 ? deep : rib, 0, -0.15, -1.1 + i * 0.38);
    torso.add(ring);
  }
  // The neck: ribbed links that rise and curve forward to the head.
  const neck = new THREE.Group();
  neck.position.set(0, 0.25, -1.5);
  let link: THREE.Group = neck;
  for (let i = 0; i < 4; i++) {
    const next = new THREE.Group(), r = 0.5 - i * 0.06;
    next.position.set(0, 0, i ? -0.55 : 0);
    next.rotation.x = [0.35, 0.3, 0.1, -0.25][i];
    next.add(mesh(new THREE.CylinderGeometry(r * 0.85, r, 0.7, 8).rotateX(Math.PI / 2).translate(0, 0, -0.25), i % 2 ? rib : skin));
    next.add(mesh(new THREE.TorusGeometry(r * 0.95, 0.05, 4, 10).translate(0, 0, -0.4), deep));
    link.add(next);
    link = next;
  }
  const head = new THREE.Group();
  head.position.set(0, 0.1, -0.7);
  link.add(head);
  head.add(mesh(new THREE.IcosahedronGeometry(0.5, 1).scale(0.9, 0.9, 1.2), skin, 0, 0, 0));
  head.add(mesh(new THREE.ConeGeometry(0.3, 1.5, 5).rotateX(-Math.PI / 2).translate(0, -0.05, -1.0), beakMat)); // the long beak
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.BoxGeometry(0.14, 0.07, 0.2), eyes, side * 0.32, 0.14, -0.35);
    eye.rotation.z = side * -0.5;
    head.add(eye);
    const h = mesh(new THREE.ConeGeometry(0.1, 1.5, 5), horn, side * 0.18, 0.55, 0.5); // a horn swept back from each side of the crown
    h.rotation.set(1.25, 0, side * 0.35);
    head.add(h);
    head.add(mesh(new THREE.ConeGeometry(0.07, 0.8, 4), horn, side * 0.3, 0.3, 0.55).rotateX(1.45));
  }
  const beak = new THREE.Group(); // the lower beak, which opens
  beak.position.set(0, -0.2, -0.35);
  beak.add(mesh(new THREE.ConeGeometry(0.2, 1.1, 5).rotateX(-Math.PI / 2).translate(0, -0.03, -0.6), beakMat));
  head.add(beak);
  const mouth = new THREE.PointLight(0xffe45c, 0, 16, 1.3);
  mouth.position.set(0, 0, -1.7);
  head.add(mouth);
  torso.add(neck);

  // Wings: a big arched leading edge sweeps out and back to a long point, and the trailing edge scallops back to the tail.
  const wing = (side: number) => {
    const g = new THREE.Group(), flat2d = new THREE.Group(), shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(3, -1.4, 6.2, -0.2); // the leading edge arches forward
    shape.quadraticCurveTo(9.5, 1.2, 10.4, 5.2); // and sweeps back to the tip
    shape.quadraticCurveTo(8.2, 4.0, 7.6, 4.9);  // the trailing edge, in three scallops
    shape.quadraticCurveTo(6.0, 3.4, 5.0, 4.9);
    shape.quadraticCurveTo(3.6, 3.7, 2.6, 5.0);
    shape.quadraticCurveTo(1.2, 4.2, 0.4, 4.6);
    shape.closePath();
    const membrane = new THREE.Mesh(new THREE.ShapeGeometry(shape, 12), new THREE.MeshLambertMaterial({ color: 0x484c5a, emissive: 0x2a3a8a, emissiveIntensity: 0.3, side: THREE.DoubleSide, flatShading: true }));
    membrane.castShadow = true;
    flat2d.add(membrane);
    const arm = (a: [number, number], b: [number, number], r: number, m: THREE.Material) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), bone2 = mesh(new THREE.CylinderGeometry(r * 0.6, r, len, 5), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.02);
      bone2.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      return bone2;
    };
    flat2d.add(arm([0, 0], [3.1, -0.9], 0.2, deep), arm([3.1, -0.9], [6.2, -0.2], 0.14, deep), arm([6.2, -0.2], [10.4, 5.2], 0.09, deep));
    for (const tip of [[7.6, 4.9], [5.0, 4.9], [2.6, 5.0]] as const) flat2d.add(arm([6.2, -0.2], [tip[0], tip[1]], 0.05, rib)); // finger ribs
    for (const [x, y, a] of [[4.2, 0.9, 0.9], [6.4, 2.2, 1.1], [8.2, 3.3, 1.2]] as const) { // lightning crackling across the wing
      const b = mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), bolt, x, y, 0.05);
      b.rotation.z = a;
      flat2d.add(b);
    }
    flat2d.rotation.x = Math.PI / 2; // lay it flat, so the sweep runs backward and not up
    g.add(flat2d);
    g.scale.x = side;
    g.position.set(side * 0.8, 0.35, -0.9);
    torso.add(g);
    return g;
  };
  const wings: [THREE.Group, THREE.Group] = [wing(-1), wing(1)];

  const tail = new THREE.Group();
  tail.position.set(0, 0, 2.2);
  for (let i = -1; i <= 1; i++) {
    const f = mesh(new THREE.ConeGeometry(0.22, 1.8 - Math.abs(i) * 0.3, 4).rotateX(Math.PI / 2), i ? deep : skin, i * 0.3, -0.05, 0.8);
    f.rotation.y = i * 0.25;
    tail.add(f);
  }
  torso.add(tail);
  for (const side of [-1, 1]) { // legs tucked up and back, with big talons
    const g = new THREE.Group();
    g.position.set(side * 0.5, -0.55, 1.4);
    g.rotation.x = 0.5;
    g.add(mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.0, 5), skin, 0, -0.4, 0));
    for (const dx of [-0.16, 0, 0.16]) {
      const c = mesh(new THREE.ConeGeometry(0.06, 0.5, 4), claw, dx, -1.0, -0.15);
      c.rotation.x = -0.6;
      g.add(c);
    }
    torso.add(g);
  }
  body.add(torso);
  return { body, torso, head, beak, wings, tail, skin, eyes, mouth, bolt };
}
