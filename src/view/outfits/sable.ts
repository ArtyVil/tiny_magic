import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, diamond, eye, lock, LOWER, mix, part, ring, rod, type Outfit, type Three } from '../figure';

const SKIN = 0x5d6780, HAIR = 0xa8c7c0, HAIR_TIP = 0xd3e4dc, ROBE = 0xfff3da, FOLD = 0xe6d8bd, BRONZE = 0xc78d4e, DEEP = 0x8f5f3a, DARK = 0x2c2a38, GOLD = 0xffcf4a;

/** The opening of the hood: a pointed arch that closes under the chin. */
const EDGE = new THREE.CatmullRomCurve3([[0, 0.36, -0.17], [0.115, 0.255, -0.155], [0.188, 0.1, -0.14], [0.2, -0.06, -0.13], [0.15, -0.21, -0.12], [0, -0.265, -0.115], [-0.15, -0.21, -0.12], [-0.2, -0.06, -0.13], [-0.188, 0.1, -0.14], [-0.115, 0.255, -0.155]]
  .map(p => new THREE.Vector3(...p as Three)), true, 'catmullrom', 0.5);
/** The hood: from its edge it swells over the head and runs back to a soft point. */
function hood(): THREE.BufferGeometry {
  const AROUND = 18, STEPS = [0, 0.14, 0.32, 0.52, 0.7, 0.85, 0.95, 1], spots: number[] = [], index: number[] = [];
  STEPS.forEach((s, r) => {
    const k = (1 - s ** 2.6) ** 0.5 * (1 + 0.3 * Math.sin(Math.min(1, s * 1.7) * Math.PI)), up = 0.03 + 0.15 * s ** 1.5, back = 0.5 * s;
    for (let i = 0; i < AROUND; i++) {
      const p = EDGE.getPointAt(i / AROUND);
      spots.push(p.x * k, up + (p.y - 0.03) * (k - 0.12 * Math.sin(s * Math.PI)), p.z * (1 - s) + back - 0.13 * s);
      if (r === STEPS.length - 1) continue;
      const a = r * AROUND + i, b = r * AROUND + ((i + 1) % AROUND);
      index.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
    }
  });
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  shell.setIndex(index);
  shell.computeVertexNormals();
  return shell;
}

function head(accent: number): THREE.BufferGeometry {
  const parts = [
    part(new THREE.IcosahedronGeometry(0.182, 2), SKIN, [0, -0.01, -0.02], [0, 0, 0], [0.94, 1.02, 0.96]),
    part(new THREE.CylinderGeometry(0.066, 0.075, 0.16, 7), SKIN, [0, -0.2, 0.02]),
    part(new THREE.BoxGeometry(0.034, 0.006, 0.01), 0x39405a, [0.004, -0.105, -0.183]),
    ...eye(1, GOLD, 0x171624).map(e => e.translate(0, 0, -0.018)),
    // A dark band hides the other eye.
    part(new THREE.BoxGeometry(0.17, 0.078, 0.03), 0x15131f, [-0.062, -0.012, -0.176], [0, 0.32, -0.16]),
    // Shade inside the hood, and the hood itself with its bronze edge.
    part(hood(), ROBE),
    part(new THREE.ShapeGeometry(new THREE.Shape(EDGE.getSpacedPoints(22).map(({ x, y }) => new THREE.Vector2(x, y)))).rotateY(Math.PI), 0x2f2a3d, [0, 0, -0.1]),
    part(new THREE.TubeGeometry(EDGE, 34, 0.026, 5, true), BRONZE), part(new THREE.TubeGeometry(EDGE, 34, 0.01, 4, true), DEEP, [0, 0, -0.024]),
  ];
  for (let i = 0; i < 9; i++) { // stones set in the edge
    const { x, y, z } = EDGE.getPointAt(((i - 4) / 13 + 1) % 1);
    parts.push(part(new THREE.OctahedronGeometry(0.023), accent, [x, y, z - 0.026], [0, 0, -Math.atan2(x, 0.24)], [0.8, 1.35, 0.5]));
  }
  // Hair to the chin, parted over the open eye.
  for (const [x, y, to, drop, wide] of [[0.1, 0.13, 0.165, -0.2, 0.055], [0.125, 0.08, 0.215, -0.17, 0.045], [-0.1, 0.13, -0.165, -0.2, 0.055], [-0.125, 0.08, -0.215, -0.15, 0.045]])
    parts.push(lock([x, y, -0.12], [to, drop, -0.16], wide, HAIR_TIP, HAIR));
  for (const [x, to, low] of [[-0.09, -0.15, 0], [-0.03, -0.085, -0.005], [0.03, 0.07, 0.03], [0.09, 0.14, 0.01]])
    parts.push(lock([x, 0.18, -0.125], [to, low, -0.215], 0.052, HAIR_TIP, HAIR));
  return mergeGeometries(parts);
}

function torso(accent: number): THREE.BufferGeometry {
  const bell = (x: number, y: number, z: number) => [rod([x, y + 0.13, z], [x, y, z], 0.008, DEEP), part(new THREE.CylinderGeometry(0.018, 0.042, 0.075, 6), BRONZE, [x, y - 0.03, z]), part(new THREE.IcosahedronGeometry(0.016, 0), GOLD, [x, y - 0.078, z])];
  return mergeGeometries([
    part(new THREE.CylinderGeometry(0.175, 0.16, 0.36, 9), ROBE, [0, 0.18, 0], [0, 0, 0], [1, 1, 0.76]),
    part(new THREE.CylinderGeometry(0.105, 0.265, 0.24, 10), ROBE, [0, 0.38, 0], [0, 0, 0], [1, 1, 0.76]),
    // Bare chest in the open neck, with its folded edges.
    part(new THREE.ConeGeometry(0.1, 0.25, 3).rotateX(Math.PI).rotateY(Math.PI), SKIN, [0, 0.375, -0.118], [0.28, 0, 0], [0.95, 1, 0.45]),
    part(new THREE.BoxGeometry(0.035, 0.2, 0.03), FOLD, [-0.066, 0.385, -0.14], [0.36, 0, 0.36]), part(new THREE.BoxGeometry(0.035, 0.2, 0.03), FOLD, [0.066, 0.385, -0.14], [0.36, 0, -0.36]),
    // The end of the hood over the shoulders.
    part(new THREE.CylinderGeometry(0.17, 0.245, 0.13, 12, 1, true, Math.PI + 0.6, Math.PI * 2 - 1.2), ROBE, [0, 0.5, 0.02], [0, 0, 0], [1, 1, 0.82]),
    // A heavy necklace with a stone.
    part(new THREE.TorusGeometry(0.125, 0.02, 4, 14).rotateX(Math.PI / 2), BRONZE, [0, 0.435, -0.045], [0.55, 0, 0], [1.05, 1, 1.05]),
    ...diamond(accent, 0.052, [0, 0.335, -0.185]), ...diamond(accent, 0.03, [-0.12, 0.38, -0.155]), ...diamond(accent, 0.03, [0.12, 0.38, -0.155]),
    // The belt: a lattice of bronze with a round medallion.
    part(new THREE.CylinderGeometry(0.187, 0.2, 0.1, 10), BRONZE, [0, 0.06, 0], [0, 0, 0], [1, 1, 0.8]),
    part(new THREE.CylinderGeometry(0.193, 0.203, 0.025, 10), DEEP, [0, 0.06, 0], [0, 0, 0], [1, 1, 0.8]),
    ...[-2.2, -1.5, -0.85, 0.85, 1.5, 2.2].map(a => part(new THREE.OctahedronGeometry(0.03), accent, [Math.sin(a) * 0.2, 0.06, -Math.cos(a) * 0.162], [0, -a, 0], [0.8, 1.2, 0.5])),
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12).rotateX(Math.PI / 2), BRONZE, [0, 0.02, -0.19]), part(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 12).rotateX(Math.PI / 2), accent, [0, 0.02, -0.2]), part(new THREE.OctahedronGeometry(0.024), GOLD, [0, 0.02, -0.218]),
    // A pointed cloth hangs in front, and bells at the sides.
    part(new THREE.ConeGeometry(0.135, 0.34, 4).rotateX(Math.PI), ROBE, [0, -0.17, -0.2], [0.24, 0, 0], [0.95, 1, 0.2]), part(new THREE.ConeGeometry(0.075, 0.18, 4).rotateX(Math.PI), BRONZE, [0, -0.2, -0.222], [0.24, 0, 0], [0.95, 1, 0.2]),
    ...bell(0.235, -0.12, 0.03), ...bell(0.225, -0.18, 0.1), ...bell(-0.235, -0.15, 0.05),
  ]);
}

const thigh = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.095, 0.135, 0.27, 8), DARK, [0, -0.125, 0]), part(new THREE.CylinderGeometry(0.135, 0.072, 0.07, 8), DARK, [0, -0.29, 0]),
]);
const shin = (accent: number) => mergeGeometries([
  part(new THREE.CylinderGeometry(0.066, 0.092, 0.035, 9), 0x3d3a4c, [0, -0.045, 0]), // the frill below the knee
  part(new THREE.CylinderGeometry(0.056, 0.042, 0.23, 7), SKIN, [0, -0.15, 0]),
  part(ring(0.057, 0.011), BRONZE, [0, -0.15, 0], [0.3, 0, 0.12]), part(ring(0.053, 0.011), BRONZE, [0, -0.2, 0], [-0.3, 0, -0.12]), ...diamond(accent, 0.03, [0, -0.175, -0.055]),
  part(new THREE.BoxGeometry(0.09, 0.055, 0.19), SKIN, [0, -0.272, -0.04]), part(new THREE.BoxGeometry(0.1, 0.02, 0.21), DEEP, [0, -0.31, -0.04]), part(new THREE.BoxGeometry(0.104, 0.06, 0.03), BRONZE, [0, -0.27, -0.075]),
]);
const upper = (accent: number) => mergeGeometries([
  part(new THREE.CylinderGeometry(0.085, 0.165, 0.2, 9), ROBE, [0, -0.09, 0]),
  part(new THREE.CylinderGeometry(0.165, 0.172, 0.045, 9), BRONZE, [0, -0.205, 0]), part(new THREE.CylinderGeometry(0.15, 0.06, 0.02, 9), FOLD, [0, -0.23, 0]),
  ...[0, 1.26, 2.52, 3.78, 5.04].map(a => part(new THREE.OctahedronGeometry(0.022), accent, [Math.sin(a) * 0.168, -0.205, Math.cos(a) * 0.168], [0, a, 0], [0.8, 1.1, 0.4])),
  part(new THREE.CylinderGeometry(0.042, 0.042, 0.12, 6), SKIN, [0, -0.22, 0]),
]);
const lower = (accent: number) => mergeGeometries([
  part(new THREE.CylinderGeometry(0.042, 0.038, 0.2, 7), SKIN, [0, -0.1, 0]),
  part(new THREE.CylinderGeometry(0.05, 0.047, 0.085, 7), BRONZE, [0, -0.165, 0]), part(ring(0.051, 0.01), DEEP, [0, -0.09, 0], [0.35, 0, 0]), ...diamond(accent, 0.03, [0, -0.165, -0.045]),
  part(new THREE.IcosahedronGeometry(0.054, 1), SKIN, [0, -LOWER, 0]),
]);

/** A panel down the back: coloured glass in bronze lead, ending in a point, and then pale cloth with a great eye. */
const panel = (accent: number) => canvas(160, 512, c => {
  const W = 160, H = 512, glass = H * 0.47;
  c.fillStyle = mix(ROBE); c.fillRect(0, 0, W, H);
  c.fillStyle = mix(FOLD, ROBE, 0.3); c.fillRect(W * 0.18, glass, W * 0.07, H); c.fillRect(W * 0.72, glass, W * 0.05, H);
  c.fillStyle = mix(accent, 0xffffff, 0.22); c.fillRect(0, 0, W, glass * 0.86);
  c.beginPath(); c.moveTo(0, glass * 0.86); c.lineTo(W / 2, glass * 1.06); c.lineTo(W, glass * 0.86); c.fill();
  c.fillStyle = mix(accent, 0x10324a, 0.35);
  for (const y of [0.18, 0.44, 0.7]) { c.beginPath(); c.ellipse(W / 2, glass * y, W * 0.2, glass * 0.11, 0, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = mix(BRONZE); c.lineWidth = 9; c.lineJoin = 'round';
  c.strokeRect(0, -10, W, glass * 0.86 + 10);
  c.beginPath(); c.moveTo(0, glass * 0.86); c.lineTo(W / 2, glass * 1.06); c.lineTo(W, glass * 0.86); c.stroke();
  for (let i = 0; i < 4; i++) { const y = glass * (0.05 + i * 0.26); c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(W / 2, y + glass * 0.13, W, y); c.moveTo(0, y + glass * 0.13); c.quadraticCurveTo(W / 2, y, W, y + glass * 0.13); c.stroke(); }
  // The eye.
  const y = H * 0.77, ringOf = (r: number, line: number) => { c.lineWidth = line; c.beginPath(); c.arc(W / 2, y, r, 0, Math.PI * 2); c.stroke(); };
  ringOf(33, 9); ringOf(13, 9);
  c.lineWidth = 8;
  for (const side of [-1, 1]) { c.beginPath(); c.moveTo(W / 2 + side * 62, y - 34); c.lineTo(W / 2 + side * 46, y); c.lineTo(W / 2 + side * 62, y + 34); c.moveTo(W / 2 + side * 26, y - 62); c.lineTo(W / 2, y - 46); c.moveTo(W / 2 + side * 26, y + 62); c.lineTo(W / 2, y + 46); c.stroke(); }
  c.fillStyle = mix(BRONZE);
  c.fillRect(0, glass, 8, H); c.fillRect(W - 8, glass, 8, H); c.fillRect(0, H - 17, W, 17);
});

const LOOP: Three = [0, 0, 0];
/** Sable, a hooded watcher of the sky who keeps one eye covered. */
export const sable: Outfit = {
  head, torso, thigh, shin, upper, lower,
  cloth: {
    top: { x: 0, y: 0.84, z: 0.27 }, length: 1.34, loose: 0.5, paint: panel, bend: t => 0.5 - 0.4 * t,
    strips: [{ across: (u, t) => (u - 0.5) * (t < 0.47 ? 0.07 + t * 0.62 : 0.36 + (t - 0.47) * 0.16), hem: u => 1 - Math.abs(u - 0.5) * 0.12 }],
    clasp: () => mergeGeometries([part(new THREE.OctahedronGeometry(0.045), BRONZE, LOOP, LOOP, [0.7, 1.5, 0.6]), part(new THREE.IcosahedronGeometry(0.02, 0), GOLD, [0, 0.08, 0])]),
  },
  skirts: [{ top: 0.04, length: 0.5, from: 0.19, to: 0.4, flat: 0.86, open: 0.55, hem: r => 0.9 + 0.17 * Math.cos(r * Math.PI * 10) + (r < 0.15 || r > 0.85 ? 0.08 : 0), rows: () => [[0, ROBE], [0.5, ROBE], [0.78, ROBE], [0.78, FOLD], [0.84, FOLD], [0.84, ROBE], [1, 0xfffaf0]] }],
  braids: [],
};
