import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blush, eye, lock, LOWER, part, ring, rod, type Outfit } from '../figure';
import { boulder } from '../models';

const SKIN = 0xb9835f, PATCH = 0xecc9a6, HAIR = 0xfbf8f1, SHADE = 0xcfcbd6, COAT = 0x93794a, COAT_DARK = 0x705a38, LINING = 0x413d4e, SHIRT = 0xf4ead6, VEST = 0x24545a, STRAP = 0x5a3a2c, METAL = 0xb9b4a8, BRASS = 0xc0904a, TROUSERS = 0xd8c5a2, SOCK = 0x34303e, BOOT = 0xcdbfa6, GLASS = 0x9fdcd2, RIBBON = 0x2fc4ae;

function head(): THREE.BufferGeometry {
  const parts = [
    part(new THREE.IcosahedronGeometry(0.19, 2), SKIN, [0, 0, 0], [0, 0, 0], [0.96, 1.02, 0.96]), part(new THREE.CylinderGeometry(0.066, 0.075, 0.14, 7), SKIN, [0, -0.2, 0.02]),
    part(boulder(0.222, 0.12, 9, new THREE.IcosahedronGeometry(0.222, 1)), HAIR, [0, 0.055, 0.045]),
    part(new THREE.BoxGeometry(0.036, 0.007, 0.01), 0x7d4a3a, [0, -0.1, -0.167], [0, 0, -0.08]),
    ...eye(-1, 0x39c6b8, 0x4a3a3a), ...eye(1, 0x39c6b8, 0x4a3a3a),
    // Paler patches of skin on one cheek and the neck.
blush([0.75, -0.32, -0.75], 0.058, PATCH, 0.8), blush([0.45, -0.68, -0.8], 0.04, PATCH, 0.7), blush([0.95, 0.05, -0.4], 0.045, PATCH), part(new THREE.CylinderGeometry(0.071, 0.078, 0.06, 7), PATCH, [0, -0.21, 0.018]),
  ];
  for (const x of [-1, 1]) parts.push(lock([x * 0.15, 0.1, -0.1], [x * 0.21, -0.14, -0.13], 0.052, SHADE, HAIR), lock([x * 0.17, 0.09, 0], [x * 0.29, -0.06, -0.02], 0.068, SHADE, HAIR));
  // Parted in the middle.
  parts.push(lock([-0.03, 0.2, -0.13], [-0.13, 0.03, -0.215], 0.062, HAIR, HAIR), lock([-0.1, 0.17, -0.12], [-0.185, -0.03, -0.175], 0.06, SHADE, HAIR), lock([0.03, 0.2, -0.13], [0.12, 0.05, -0.215], 0.062, HAIR, HAIR), lock([0.1, 0.17, -0.12], [0.18, 0, -0.18], 0.06, SHADE, HAIR), lock([0.0, 0.19, -0.14], [0.02, 0.06, -0.22], 0.03, HAIR, HAIR));
  for (const [a, y, out, down] of [[-1.35, 0.03, 0.3, -0.1], [-0.85, 0, 0.29, -0.14], [-0.3, -0.02, 0.27, -0.15], [0.3, -0.02, 0.27, -0.15], [0.85, 0, 0.29, -0.14], [1.35, 0.03, 0.3, -0.1], [-1.1, 0.13, 0.32, 0.07], [-0.4, 0.14, 0.32, 0.03], [0.4, 0.14, 0.32, 0.05], [1.1, 0.13, 0.32, 0.07]])
    parts.push(lock([Math.sin(a) * 0.15, y, 0.03 + Math.cos(a) * 0.15], [Math.sin(a) * out, down, 0.03 + Math.cos(a) * out], 0.076, SHADE, HAIR));
  parts.push(lock([0, 0.24, 0], [-0.13, 0.37, 0.03], 0.022, HAIR, HAIR), lock([0, 0.24, 0.01], [0.05, 0.35, -0.04], 0.026, HAIR, HAIR));
  // The ribbon round the braid.
  parts.push(part(new THREE.OctahedronGeometry(0.045), RIBBON, [0.225, -0.13, 0.09], [0, 0, 0.7], [1.5, 0.5, 0.4]), part(new THREE.OctahedronGeometry(0.045), RIBBON, [0.225, -0.13, 0.09], [0, 0, -0.7], [1.5, 0.5, 0.4]));
  return mergeGeometries(parts);
}

function torso(accent: number): THREE.BufferGeometry {
  const collar = new THREE.CylinderGeometry(0.255, 0.13, 0.17, 12, 1, true, Math.PI + 0.55, Math.PI * 2 - 1.1);
  return mergeGeometries([
    part(new THREE.CylinderGeometry(0.17, 0.155, 0.36, 9), VEST, [0, 0.18, 0], [0, 0, 0], [1, 1, 0.76]),
    part(new THREE.ConeGeometry(0.115, 0.32, 3).rotateX(Math.PI).rotateY(Math.PI), SHIRT, [0, 0.36, -0.1], [0.2, 0, 0], [0.9, 1, 0.5]),
    part(new THREE.BoxGeometry(0.075, 0.12, 0.03), SHIRT, [-0.075, 0.545, -0.095], [0.15, 0.5, 0.25]), part(new THREE.BoxGeometry(0.075, 0.12, 0.03), SHIRT, [0.075, 0.545, -0.095], [0.15, -0.5, -0.25]), part(new THREE.CylinderGeometry(0.105, 0.115, 0.12, 9), SHIRT, [0, 0.53, 0.02], [0, 0, 0], [1, 1, 0.9]),
    // The coat: much too big, open in front, with a wide collar.
    part(new THREE.CylinderGeometry(0.15, 0.285, 0.13, 10), COAT, [0, 0.43, 0.02], [0, 0, 0], [1, 1, 0.72]),
    part(new THREE.CylinderGeometry(0.285, 0.235, 0.4, 14, 1, true, Math.PI + 0.62, Math.PI * 2 - 1.24), COAT, [0, 0.2, 0.01], [0, 0, 0], [1, 1, 0.8]),
    part(new THREE.CylinderGeometry(0.272, 0.222, 0.4, 14, 1, true, Math.PI + 0.62, Math.PI * 2 - 1.24).scale(-1, 1, 1), LINING, [0, 0.2, 0.01], [0, 0, 0], [1, 1, 0.8]),
    part(collar, COAT_DARK, [0, 0.52, 0.02], [0, 0, 0], [1.05, 1, 0.85]), part(collar.clone().scale(-0.97, 1, 0.97), LINING, [0, 0.522, 0.02], [0, 0, 0], [1.05, 1, 0.85]),
    part(new THREE.BoxGeometry(0.1, 0.24, 0.025), LINING, [-0.17, 0.36, -0.17], [0.16, 0.35, -0.24]), part(new THREE.BoxGeometry(0.1, 0.24, 0.025), LINING, [0.17, 0.36, -0.17], [0.16, -0.35, 0.24]),
    part(new THREE.BoxGeometry(0.12, 0.028, 0.02), STRAP, [0.215, 0.41, -0.13], [0, -0.8, -0.3]), part(new THREE.BoxGeometry(0.035, 0.045, 0.02), METAL, [0.225, 0.405, -0.14], [0, -0.8, -0.3]),
    // Goggles round the neck.
    ...[-1, 1].flatMap(x => [part(new THREE.CylinderGeometry(0.052, 0.058, 0.045, 9).rotateX(Math.PI / 2), STRAP, [x * 0.06, 0.445, -0.2], [0.25, x * -0.3, 0]), part(new THREE.CylinderGeometry(0.037, 0.037, 0.05, 9).rotateX(Math.PI / 2), GLASS, [x * 0.061, 0.445, -0.205], [0.25, x * -0.3, 0]), part(new THREE.TorusGeometry(0.046, 0.008, 3, 10), BRASS, [x * 0.063, 0.44, -0.224], [0.25, x * -0.3, 0])]),
    part(new THREE.TorusGeometry(0.14, 0.017, 4, 14).rotateX(Math.PI / 2), STRAP, [0, 0.475, -0.03], [0.2, 0, 0], [1.05, 1, 1.1]),
    // Straps and belts, and a spool of wire.
    part(new THREE.BoxGeometry(0.05, 0.42, 0.022), STRAP, [0.0, 0.25, -0.158], [0.12, 0, 0.62]), part(new THREE.BoxGeometry(0.06, 0.045, 0.02), METAL, [0.05, 0.19, -0.172], [0.12, 0, 0.62]),
    part(new THREE.CylinderGeometry(0.178, 0.186, 0.075, 10), STRAP, [0, 0.055, 0], [0, 0, 0], [1, 1, 0.8]), part(new THREE.BoxGeometry(0.07, 0.065, 0.02), METAL, [0, 0.055, -0.155]), part(new THREE.BoxGeometry(0.04, 0.036, 0.024), STRAP, [0, 0.055, -0.156]),
    part(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8).rotateX(Math.PI / 2), accent, [-0.115, 0.05, -0.155], [0, 0.5, 0]), part(new THREE.CylinderGeometry(0.018, 0.018, 0.06, 8).rotateX(Math.PI / 2), BRASS, [-0.117, 0.05, -0.158], [0, 0.5, 0]),
    part(new THREE.CylinderGeometry(0.19, 0.2, 0.1, 10), VEST, [0, -0.03, 0], [0, 0, 0], [1, 1, 0.78]),
    // The pack, with a rolled blanket and tools.
    part(new THREE.BoxGeometry(0.3, 0.32, 0.15), STRAP, [0, 0.25, 0.285], [0.05, 0, 0]), part(new THREE.BoxGeometry(0.31, 0.12, 0.165), 0x74503f, [0, 0.365, 0.285], [0.05, 0, 0]), part(new THREE.BoxGeometry(0.2, 0.13, 0.05), 0x74503f, [0, 0.18, 0.375]), part(new THREE.BoxGeometry(0.04, 0.05, 0.02), BRASS, [0, 0.31, 0.375]),
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.38, 9).rotateZ(Math.PI / 2), accent, [0, 0.48, 0.28]), part(ring(0.077, 0.013).rotateZ(Math.PI / 2), STRAP, [-0.11, 0.48, 0.28]), part(ring(0.077, 0.013).rotateZ(Math.PI / 2), STRAP, [0.11, 0.48, 0.28]),
    rod([-0.17, 0.12, 0.33], [-0.19, 0.6, 0.31], 0.014, METAL), part(new THREE.TorusGeometry(0.034, 0.013, 4, 8, 4.4), METAL, [-0.192, 0.635, 0.31], [0, 0, -0.6]), rod([0.17, 0.12, 0.33], [0.185, 0.45, 0.33], 0.013, 0x8a6244), part(new THREE.BoxGeometry(0.1, 0.045, 0.045), METAL, [0.187, 0.465, 0.33]),
  ]);
}

const thigh = () => mergeGeometries([part(new THREE.CylinderGeometry(0.105, 0.14, 0.3, 8), TROUSERS, [0, -0.15, 0]), part(new THREE.IcosahedronGeometry(0.125, 1), TROUSERS, [0, -0.295, 0], [0, 0, 0], [1, 0.6, 1])]);
const shin = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.125, 0.145, 0.1, 8), TROUSERS, [0, -0.045, 0]), part(new THREE.CylinderGeometry(0.145, 0.05, 0.015, 8), 0xb29f7e, [0, -0.1, 0]),
  part(new THREE.CylinderGeometry(0.055, 0.052, 0.14, 7), SOCK, [0, -0.15, 0]), part(new THREE.CylinderGeometry(0.085, 0.066, 0.055, 7), BOOT, [0, -0.19, 0]), part(new THREE.CylinderGeometry(0.064, 0.062, 0.07, 7), BOOT, [0, -0.235, 0]),
  part(new THREE.BoxGeometry(0.11, 0.07, 0.2), BOOT, [0, -0.268, -0.04]), part(new THREE.BoxGeometry(0.115, 0.022, 0.215), 0x6b5a4a, [0, -0.312, -0.04]),
]);
const upper = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.1, 0.135, 0.24, 8), COAT, [0, -0.1, 0]), part(new THREE.IcosahedronGeometry(0.115, 1), COAT, [0, -0.01, 0]), part(new THREE.CylinderGeometry(0.137, 0.13, 0.05, 8), COAT_DARK, [0, -0.215, 0]),
]);
const lower = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.128, 0.135, 0.07, 8), 0xb3a070, [0, -0.03, 0]), part(new THREE.CylinderGeometry(0.135, 0.1, 0.035, 8), 0xb3a070, [0, -0.082, 0]), part(new THREE.CylinderGeometry(0.095, 0.045, 0.01, 8), LINING, [0, -0.1, 0]),
  part(new THREE.CylinderGeometry(0.044, 0.042, 0.15, 7), SHIRT, [0, -0.16, 0]), part(ring(0.045, 0.007), SHADE, [0, -0.15, 0], [0.4, 0, 0]), part(ring(0.044, 0.007), SHADE, [0, -0.185, 0], [-0.4, 0, 0]), part(ring(0.047, 0.009), BRASS, [0, -0.205, 0]),
  part(new THREE.IcosahedronGeometry(0.054, 1), PATCH, [0, -LOWER, 0]),
]);

/** Wick, a tinkerer in a coat much too big, who builds lights that fight by themselves. */
export const wick: Outfit = {
  head, torso, thigh, shin, upper, lower,
  skirts: [{ top: 0.06, length: 0.56, from: 0.235, to: 0.36, flat: 0.86, open: 1.25, rows: () => [[0, COAT], [0.55, COAT], [0.55, COAT_DARK], [0.6, COAT_DARK], [0.6, COAT], [0.92, COAT], [0.92, COAT_DARK], [1, COAT_DARK]] }],
  braids: [{ at: [0.2, -0.05, 0.08], beads: 5, size: 0.046, color: HAIR, tip: () => HAIR }],
  charm: () => mergeGeometries([
    part(new THREE.TorusGeometry(0.05, 0.009, 4, 10), 0x26232e, [0, -0.04, 0]), part(new THREE.ConeGeometry(0.085, 0.07, 8), 0x26232e, [0, -0.115, 0]), part(new THREE.CylinderGeometry(0.075, 0.075, 0.015, 8), 0x26232e, [0, -0.155, 0]),
    part(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 8), 0xffe28a, [0, -0.215, 0]), part(new THREE.CylinderGeometry(0.08, 0.085, 0.045, 8), 0x26232e, [0, -0.29, 0]),
    ...[0, 1, 2, 3].map(i => rod([Math.sin(i * 1.571 + 0.78) * 0.066, -0.28, Math.cos(i * 1.571 + 0.78) * 0.066], [Math.sin(i * 1.571 + 0.78) * 0.066, -0.15, Math.cos(i * 1.571 + 0.78) * 0.066], 0.007, 0x26232e)),
  ]),
};
