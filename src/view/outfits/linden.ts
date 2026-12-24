import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blush, canvas, eye, lock, LOWER, mix, part, ring, rod, type Outfit, type Three } from '../figure';
import { boulder } from '../models';

const SKIN = 0xffdcc6, HAIR = 0xf7f1e8, SHADE = 0xd6cad0, HORN = 0x7d5842, HORN_TIP = 0xc49a72, LEAF = 0x6fa03f, DARK_GREEN = 0x4d5f30, CREAM = 0xf5e7cc, SPOT = 0xc0ab88, BROWN = 0x6b4632, BARK = 0x8a6244, BRONZE = 0xd0a050;

const leaf = (at: Three, turn: Three, color = LEAF, size = 0.05) => part(new THREE.OctahedronGeometry(size), color, at, turn, [0.55, 1.2, 0.2]);

/** One antler, with its points and a few leaves. */
function antler(side: number): THREE.BufferGeometry[] {
  const s = (x: number) => x * side, base: Three = [s(0.1), 0.17, 0.0], bend: Three = [s(0.27), 0.33, 0.05], top: Three = [s(0.34), 0.52, 0.0];
  return [
    rod(base, bend, 0.034, HORN, 0.027), rod(bend, top, 0.027, HORN, 0.018), rod(top, [s(0.29), 0.68, -0.06], 0.018, HORN, 0.004, HORN_TIP),
    rod(top, [s(0.42), 0.63, 0.02], 0.015, HORN, 0.004, HORN_TIP), rod(bend, [s(0.42), 0.4, 0.02], 0.02, HORN, 0.004, HORN_TIP),
    rod([s(0.2), 0.265, 0.03], [s(0.21), 0.42, -0.09], 0.018, HORN, 0.004, HORN_TIP),
    leaf([s(0.13), 0.21, -0.05], [0.4, 0, s(0.9)]), leaf([s(0.19), 0.2, -0.02], [0.2, 0, s(-0.9)], 0x89b552), leaf([s(0.285), 0.38, 0.0], [0, 0, s(-0.7)], LEAF, 0.036),
  ];
}

function head(accent: number): THREE.BufferGeometry {
  const parts = [
    part(new THREE.IcosahedronGeometry(0.19, 2), SKIN, [0, 0, 0], [0, 0, 0], [0.96, 1, 0.96]), part(new THREE.CylinderGeometry(0.062, 0.07, 0.14, 7), 0x3d3a34, [0, -0.2, 0.02]),
    part(boulder(0.232, 0.06, 6, new THREE.IcosahedronGeometry(0.232, 2)), HAIR, [0, 0.05, 0.045], [0, 0, 0], [1, 1, 1.02]),
    part(new THREE.BoxGeometry(0.03, 0.007, 0.01), 0xb5655a, [0, -0.1, -0.167]),
    ...eye(-1, 0xf0b63a, 0x6a4b3c), ...eye(1, 0xf0b63a, 0x6a4b3c),
    ...antler(-1), ...antler(1),
  ];
  for (const x of [-1, 1]) parts.push(
    blush([x * 0.6, -0.42, -0.8], 0.034, 0xffb3a4, 0.6),
    // A deer's ears, out to the sides.
    part(new THREE.ConeGeometry(0.062, 0.22, 5), HAIR, [x * 0.27, 0.0, 0.0], [0, 0, x * -1.95], [1, 1, 0.5]), part(new THREE.ConeGeometry(0.036, 0.16, 5), 0xf2a99a, [x * 0.262, -0.004, -0.018], [0, 0, x * -1.95], [1, 1, 0.5]),
    lock([x * 0.15, 0.1, -0.1], [x * 0.2, -0.12, -0.15], 0.058, SHADE, HAIR), lock([x * 0.18, 0.06, 0.02], [x * 0.27, -0.16, 0], 0.075, SHADE, HAIR),
    part(new THREE.OctahedronGeometry(0.02), accent, [x * 0.19, -0.12, -0.12]),
  );
  parts.push(lock([-0.11, 0.18, -0.12], [-0.14, 0, -0.2], 0.062, SHADE, HAIR), lock([-0.05, 0.2, -0.13], [-0.06, 0.01, -0.215], 0.062, HAIR, HAIR), lock([0.02, 0.2, -0.14], [0.05, -0.04, -0.22], 0.066, SHADE, HAIR), lock([0.09, 0.18, -0.12], [0.125, -0.02, -0.205], 0.062, HAIR, HAIR));
  parts.push(lock([0, 0.26, 0], [0.1, 0.37, -0.05], 0.026, HAIR, HAIR), lock([0.01, 0.26, 0.02], [-0.08, 0.34, 0.03], 0.024, HAIR, HAIR));
  return mergeGeometries(parts);
}

function torso(accent: number): THREE.BufferGeometry {
  const cape = new THREE.Color(accent).multiplyScalar(0.92).getHex(), fringe = Array.from({ length: 15 }, (_, i) => {
    const a = (i / 15) * Math.PI * 2;
    return part(new THREE.ConeGeometry(0.052, 0.09 + (i % 3) * 0.035, 3).rotateX(Math.PI), BARK, [Math.sin(a) * 0.292, 0.17 - (i % 3) * 0.015, Math.cos(a) * 0.216], [0, a, 0], [1.25, 1, 0.5]);
  });
  return mergeGeometries([
    part(new THREE.CylinderGeometry(0.17, 0.155, 0.34, 9), DARK_GREEN, [0, 0.17, 0], [0, 0, 0], [1, 1, 0.76]),
    // A short cloak with a torn edge, and a high collar.
    part(new THREE.CylinderGeometry(0.105, 0.292, 0.31, 11), cape, [0, 0.35, 0], [0, 0, 0], [1, 1, 0.74]), part(new THREE.CylinderGeometry(0.292, 0.298, 0.04, 11), BARK, [0, 0.19, 0], [0, 0, 0], [1, 1, 0.74]), ...fringe,
    part(new THREE.CylinderGeometry(0.09, 0.15, 0.09, 9), BARK, [0, 0.51, 0], [0, 0, 0], [1, 1, 0.85]), part(new THREE.CylinderGeometry(0.075, 0.09, 0.09, 8), 0x3d3a34, [0, 0.545, 0]),
    part(new THREE.TorusGeometry(0.1, 0.012, 4, 12).rotateX(Math.PI / 2), BRONZE, [0, 0.45, -0.06], [0.7, 0, 0], [1.1, 1, 1.2]), part(new THREE.OctahedronGeometry(0.03), BRONZE, [0, 0.355, -0.175], [0, 0, 0], [0.7, 1.5, 0.5]),
    leaf([-0.13, 0.42, -0.13], [0.4, 0, 0.8]), leaf([0.14, 0.4, -0.13], [0.4, 0, -0.9], 0x89b552),
    // Two belts, with small finds from the wood.
    part(new THREE.CylinderGeometry(0.182, 0.19, 0.05, 10), BROWN, [0, 0.115, 0], [0.05, 0, 0.05], [1, 1, 0.8]), part(new THREE.CylinderGeometry(0.195, 0.205, 0.05, 10), BROWN, [0, 0.03, 0], [-0.04, 0, -0.08], [1, 1, 0.8]),
    part(ring(0.036, 0.011).rotateX(Math.PI / 2), BRONZE, [0.03, 0.115, -0.158]), part(new THREE.BoxGeometry(0.085, 0.08, 0.05), BARK, [-0.115, 0.02, -0.15], [0, 0.5, 0]), part(new THREE.OctahedronGeometry(0.018), BRONZE, [-0.13, 0.02, -0.178]),
    rod([0.0, 0.02, -0.175], [0.01, -0.12, -0.215], 0.007, BROWN), part(new THREE.CylinderGeometry(0.02, 0.026, 0.07, 6), 0xe8702f, [0.01, -0.15, -0.222]), part(new THREE.OctahedronGeometry(0.02), BRONZE, [0.01, -0.2, -0.226], [0, 0, 0], [0.7, 1.4, 0.7]),
    rod([0.09, 0.02, -0.165], [0.1, -0.07, -0.2], 0.006, BROWN), leaf([0.1, -0.1, -0.205], [0, 0, 3.1], LEAF, 0.036),
    // A bag on a strap across the chest.
    part(new THREE.BoxGeometry(0.035, 0.5, 0.02), BROWN, [0.02, 0.27, -0.196], [0.2, 0, -0.62]), part(new THREE.BoxGeometry(0.075, 0.13, 0.15), BROWN, [0.235, -0.03, 0.02], [0, 0, 0.08]), part(new THREE.BoxGeometry(0.08, 0.05, 0.155), BARK, [0.238, 0.015, 0.02], [0, 0, 0.08]),
  ]);
}

const thigh = () => part(new THREE.CylinderGeometry(0.075, 0.062, 0.3, 7), BROWN, [0, -0.15, 0]);
const shin = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.062, 0.05, 0.22, 7), BROWN, [0, -0.11, 0]), part(new THREE.OctahedronGeometry(0.03), SPOT, [0, -0.08, -0.055], [0, 0, 0], [0.7, 1.2, 0.4]), part(ring(0.064, 0.011), BRONZE, [0, -0.03, 0]),
  part(new THREE.CylinderGeometry(0.062, 0.058, 0.13, 7), 0x4c3227, [0, -0.2, 0]), part(ring(0.066, 0.014), BARK, [0, -0.145, 0]), part(new THREE.BoxGeometry(0.095, 0.075, 0.2), 0x4c3227, [0, -0.268, -0.04]), part(new THREE.BoxGeometry(0.1, 0.02, 0.21), 0x33221c, [0, -0.312, -0.04]),
]);
const upper = () => {
  const puff = boulder(0.13, 0.12, 3, new THREE.IcosahedronGeometry(0.13, 1)), spots = Array.from({ length: 7 }, (_, i) => part(new THREE.IcosahedronGeometry(0.024, 0), SPOT, [Math.sin(i * 2.4) * 0.118, -0.16 + ((i * 0.37) % 1) * 0.12, Math.cos(i * 2.4) * 0.118]));
  return mergeGeometries([part(new THREE.CylinderGeometry(0.075, 0.11, 0.12, 8), CREAM, [0, -0.05, 0]), part(puff, CREAM, [0, -0.14, 0], [0, 0, 0], [1, 1.15, 1]), ...spots]);
};
const lower = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.12, 0.13, 0.09, 8), CREAM, [0, -0.03, 0]), part(new THREE.CylinderGeometry(0.13, 0.05, 0.07, 8), CREAM, [0, -0.11, 0]),
  part(new THREE.CylinderGeometry(0.05, 0.046, 0.11, 7), BROWN, [0, -0.17, 0]), part(ring(0.056, 0.012), LEAF, [0, -0.135, 0], [0.2, 0, 0.2]), part(new THREE.IcosahedronGeometry(0.055, 1), BROWN, [0, -LOWER, 0]),
]);

/** Long pale hair: strands that wave from side to side, darker between them. */
const hair = () => canvas(256, 512, c => {
  c.fillStyle = mix(SHADE); c.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 17; i++) {
    const x0 = (i / 16) * 256, wide = 11 + (i % 3) * 4;
    c.beginPath();
    for (let y = 0; y <= 512; y += 16) c.lineTo(x0 + Math.sin(y * 0.026 + i * 1.7) * (2 + (y / 512) * 11), y);
    c.strokeStyle = mix(HAIR, SHADE, i % 4 === 1 ? 0.45 : i % 4 === 3 ? 0.2 : 0); c.lineWidth = wide; c.stroke();
  }
});

/** Linden, who keeps the old wood and has antlers of their own. */
export const linden: Outfit = {
  head, torso, thigh, shin, upper, lower,
  cloth: {
    top: { x: 0, y: 0.9, z: 0.16 }, length: 0.98, loose: 0.75, paint: hair, bend: t => 1.5 - 1.1 * t,
    strips: [{ across: (u, t) => (u - 0.5) * (0.3 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.72) * 0.42), hem: u => 1 - Math.abs(u - 0.5) * 0.2 + Math.sin(u * 19) * 0.05 }],
  },
  skirts: [
    { top: 0.03, length: 0.56, from: 0.17, to: 0.4, flat: 0.9, hem: r => 0.98 + 0.04 * Math.cos(r * Math.PI * 16), rows: () => [[0, CREAM], [0.45, CREAM], [0.7, CREAM], [0.88, CREAM], [1, 0xe6d3b2]], fleck: SPOT },
    { top: 0.05, length: 0.5, from: 0.185, to: 0.425, flat: 0.92, open: 0.7, hem: r => 0.96 - 0.22 * Math.max(0, 1 - Math.abs(r - 0.5) * 5), rows: accent => { const deep = new THREE.Color(accent).multiplyScalar(0.72).getHex(); return [[0, deep], [0.5, accent], [0.78, accent], [0.78, BRONZE], [0.83, BRONZE], [0.83, accent], [0.93, deep], [0.93, BRONZE], [1, BRONZE]]; } },
  ],
  braids: [-1, 1].map(x => ({ at: [x * 0.155, -0.1, -0.13] as Three, beads: 5, size: 0.04, color: HAIR, tip: () => DARK_GREEN })),
};
