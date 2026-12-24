import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RUNE_SHAPES } from '../../casting/rune';
import type { RuneId } from '../../spells';
import { canvas, CLOTH, diamond, eye, lock, LOWER, mix, part, ring, type Outfit } from '../figure';
import { boulder, COLORS } from '../models';

function headShape(accent: number): THREE.BufferGeometry {
  const hair = CLOTH.hair, parts = [
    part(new THREE.IcosahedronGeometry(0.19, 2), COLORS.skin, [0, 0, 0], [0, 0, 0], [0.96, 1.02, 0.96]),
    part(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 7), COLORS.skin, [0, -0.2, 0.02]),
    part(boulder(0.225, 0.12, 4, new THREE.IcosahedronGeometry(0.225, 1)), hair, [0, 0.055, 0.045]),
    part(new THREE.BoxGeometry(0.036, 0.007, 0.01), 0x8f4f45, [0.008, -0.098, -0.167], [0, 0, 0.12]),
  ];
  for (const x of [-1, 1]) parts.push(
    ...eye(x, CLOTH.eye),
    part(new THREE.OctahedronGeometry(0.03), CLOTH.bronze, [x * 0.19, -0.1, 0.01], [0, 0, 0], [0.5, 1.3, 0.5]),
    lock([x * 0.15, 0.1, -0.1], [x * 0.215, -0.1, -0.13], 0.055, accent),
    lock([x * 0.17, 0.08, -0.01], [x * 0.285, -0.05, -0.03], 0.07),
  );
  // The fringe falls to one side.
  parts.push(lock([-0.1, 0.17, -0.12], [-0.13, -0.005, -0.2], 0.06), lock([-0.03, 0.19, -0.13], [-0.045, -0.02, -0.215], 0.062, accent),
    lock([0.04, 0.19, -0.13], [0.03, 0.03, -0.215], 0.06), lock([0.1, 0.17, -0.12], [0.12, 0.01, -0.2], 0.06, accent));
  // Untidy behind.
  for (const [a, y, out, down] of [[-1.35, 0.03, 0.3, -0.09], [-0.85, 0, 0.3, -0.13], [-0.3, -0.02, 0.27, -0.17], [0.3, -0.02, 0.27, -0.17], [0.85, 0, 0.3, -0.13], [1.35, 0.03, 0.3, -0.09],
    [-1.1, 0.13, 0.31, 0.05], [-0.5, 0.13, 0.31, 0], [0.05, 0.14, 0.32, 0.03], [0.6, 0.13, 0.31, 0.01], [1.15, 0.13, 0.31, 0.06]])
    parts.push(lock([Math.sin(a) * 0.15, y, 0.03 + Math.cos(a) * 0.15], [Math.sin(a) * out, down, 0.03 + Math.cos(a) * out], 0.078));
  parts.push(lock([-0.02, 0.24, 0.02], [0.07, 0.36, 0.06], 0.035), lock([0.02, 0.24, 0.03], [-0.08, 0.33, 0.1], 0.035));
  return mergeGeometries(parts);
}

function torsoShape(accent: number): THREE.BufferGeometry {
  const { cream, fold, brown, dark, bronze } = CLOTH, parts = [
    part(new THREE.CylinderGeometry(0.17, 0.16, 0.34, 8), dark, [0, 0.17, 0], [0, 0, 0], [1, 1, 0.75]),
    // The short cloak over the shoulders.
    part(new THREE.CylinderGeometry(0.11, 0.285, 0.35, 10), cream, [0, 0.335, 0], [0, 0, 0], [1, 1, 0.74]),
    part(new THREE.CylinderGeometry(0.285, 0.295, 0.035, 10), bronze, [0, 0.15, 0], [0, 0, 0], [1, 1, 0.74]),
    // The big loose scarf, higher at the back.
    part(boulder(0.155, 0.16, 9, new THREE.TorusGeometry(0.155, 0.07, 5, 11).rotateX(Math.PI / 2)), cream, [0, 0.515, 0.005], [0.2, 0, 0], [1.08, 1.1, 1]),
    part(boulder(0.13, 0.16, 5, new THREE.TorusGeometry(0.13, 0.055, 5, 10).rotateX(Math.PI / 2)), fold, [0, 0.575, 0.015], [0.28, 0.3, 0], [1.05, 1, 1]),
    // Belt, knot and tassels.
    part(new THREE.CylinderGeometry(0.185, 0.2, 0.09, 9), bronze, [0, 0.05, 0], [0, 0, 0], [1, 1, 0.8]),
    part(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 9), dark, [0, 0.105, 0], [0, 0, 0], [1, 1, 0.8]),
    part(new THREE.OctahedronGeometry(0.065), bronze, [-0.07, 0.045, -0.165], [0, 0, 0.4], [1.2, 0.9, 0.5]),
    part(new THREE.OctahedronGeometry(0.035), accent, [-0.07, 0.045, -0.192], [0, 0, 0.4], [1.2, 0.9, 0.5]),
    part(new THREE.CylinderGeometry(0.012, 0.024, 0.15, 5), accent, [-0.045, -0.09, -0.19]),
    part(new THREE.CylinderGeometry(0.012, 0.024, 0.13, 5), accent, [0.19, -0.1, -0.1]),
    // Cloth hanging from the belt in front.
    part(new THREE.ConeGeometry(0.1, 0.3, 4).rotateX(Math.PI), cream, [0.105, -0.12, -0.135], [0.1, 0, 0.08], [0.95, 1, 0.3]),
    part(new THREE.ConeGeometry(0.1, 0.26, 4).rotateX(Math.PI), brown, [-0.12, -0.1, -0.13], [0.1, 0, -0.1], [0.95, 1, 0.3]),
    // A short blade on the left hip.
    part(new THREE.BoxGeometry(0.035, 0.32, 0.05), brown, [-0.235, -0.06, 0.05], [0.85, 0, -0.1]),
    part(new THREE.BoxGeometry(0.05, 0.03, 0.1), bronze, [-0.225, 0.045, -0.075], [0.85, 0, -0.1]),
    part(new THREE.CylinderGeometry(0.014, 0.018, 0.1, 5), dark, [-0.22, 0.085, -0.12], [0.85, 0, -0.1]),
    // Leather over the left shoulder, with its strap across the chest.
    part(new THREE.SphereGeometry(0.125, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), brown, [-0.185, 0.385, 0], [0, 0, 0.5], [1, 0.95, 1.12]),
    part(ring(0.122, 0.014), bronze, [-0.187, 0.383, 0], [0, 0, 0.5], [1, 1, 1.12]),
    part(new THREE.BoxGeometry(0.055, 0.02, 0.27), brown, [-0.115, 0.455, 0], [0, 0, 0.75]),
    ...diamond(accent, 0.05, [-0.02, 0.385, -0.142]), ...diamond(accent, 0.036, [-0.02, 0.295, -0.183]),
  ];
  return mergeGeometries(parts);
}

const thighShape = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.09, 0.125, 0.25, 7), CLOTH.brown, [0, -0.115, 0]),
  part(new THREE.CylinderGeometry(0.125, 0.075, 0.07, 7), CLOTH.brown, [0, -0.275, 0]),
]);
const shinShape = (accent: number) => mergeGeometries([
  part(new THREE.CylinderGeometry(0.08, 0.06, 0.25, 7), CLOTH.dark, [0, -0.135, 0]),
  part(ring(0.078, 0.014), CLOTH.bronze, [0, -0.03, 0]),
  part(ring(0.07, 0.012), CLOTH.bronze, [0, -0.19, 0], [0.35, 0, 0]),
  ...diamond(accent, 0.042, [0, -0.07, -0.08]),
  part(new THREE.BoxGeometry(0.115, 0.075, 0.2), CLOTH.brown, [0, -0.255, -0.035]),
  part(new THREE.BoxGeometry(0.125, 0.03, 0.225), CLOTH.bronze, [0, -0.305, -0.04]),
]);
const upperShape = (accent: number) => mergeGeometries([
  part(new THREE.CylinderGeometry(0.075, 0.135, 0.2, 8), CLOTH.cream, [0, -0.1, 0]),
  part(new THREE.CylinderGeometry(0.135, 0.142, 0.03, 8), CLOTH.bronze, [0, -0.205, 0]),
  part(new THREE.CylinderGeometry(0.12, 0.06, 0.02, 8), accent, [0, -0.222, 0]), // the lining
  part(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 6), CLOTH.dark, [0, -0.22, 0]),
]);
const lowerShape = () => mergeGeometries([
  part(new THREE.CylinderGeometry(0.046, 0.054, 0.19, 7), CLOTH.brown, [0, -0.1, 0]),
  part(ring(0.052, 0.01), CLOTH.bronze, [0, -0.06, 0]), part(ring(0.055, 0.012), CLOTH.bronze, [0, -0.185, 0]),
  part(new THREE.IcosahedronGeometry(0.056, 1), COLORS.skin, [0, -LOWER, 0]),
]);

/** Paints the cape: plain cloth that turns to the team's colour, with runes from the spell book inside diamonds. The left half is for the left tail. */
function capeCloth(accent: number): THREE.CanvasTexture {
  const W = 160, H = 512, tails: { runes: RuneId[]; hills: number[] }[] = [{ runes: ['star', 'triangle'], hills: [0.52, 0.45, 0.55, 0.49, 0.57] }, { runes: ['spiral', 'zigzag'], hills: [0.56, 0.48, 0.54, 0.44, 0.51] }];
  return canvas(W * 2, H, c => tails.forEach(({ runes, hills }, side) => {
    c.save();
    c.beginPath(); c.rect(side * W, 0, W, H); c.clip();
    c.translate(side * W, 0);
    c.fillStyle = mix(CLOTH.cream); c.fillRect(0, 0, W, H);
    c.fillStyle = mix(CLOTH.cream, CLOTH.fold, 0.6);
    for (const x of [0.2, 0.62]) { c.beginPath(); c.moveTo(W * x, 0); c.lineTo(W * (x + 0.05), H * 0.5); c.lineTo(W * (x + 0.12), H * 0.5); c.fill(); }
    const hill = (drop: number, color: string) => {
      c.beginPath(); c.moveTo(0, H);
      hills.forEach((y, i) => c.lineTo((i / (hills.length - 1)) * W, (y + drop) * H));
      c.lineTo(W, H); c.fillStyle = color; c.fill();
    };
    hill(0, mix(CLOTH.bronze, CLOTH.cream, 0.25));
    hill(0.05, mix(accent));
    hill(0.27, mix(accent, CLOTH.dark, 0.45));
    hill(0.37, mix(CLOTH.slate));
    const badge = (rune: RuneId, y: number, size: number, line: number) => {
      const x = W / 2, box = (k: number) => { c.beginPath(); c.moveTo(x, y - size * 1.35 * k); c.lineTo(x + size * k, y); c.lineTo(x, y + size * 1.35 * k); c.lineTo(x - size * k, y); c.closePath(); };
      box(1); c.fillStyle = mix(CLOTH.cream); c.fill();
      box(0.8); c.fillStyle = mix(accent, CLOTH.dark, 0.3); c.fill();
      const points = RUNE_SHAPES[rune], xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], wide = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      c.beginPath();
      for (const [px, py] of points) c.lineTo(x + ((px - mid[0]) / wide) * size * 0.85, y + ((py - mid[1]) / wide) * size * 0.85);
      c.strokeStyle = mix(CLOTH.cream); c.lineWidth = line; c.lineJoin = 'round'; c.stroke();
    };
    badge(runes[0], H * 0.67, W * 0.36, 5);
    badge(runes[1], H * 0.885, W * 0.2, 4);
    c.fillStyle = mix(CLOTH.bronze);
    c.fillRect(0, H * 0.965, W, H); c.fillRect(0, H * 0.42, 9, H); c.fillRect(W - 9, H * 0.42, 9, H);
    c.restore();
  }));
}

/** One of the cape's two tails, on the left or the right. They part below the clasp. */
const tail = (side: number) => ({
  across: (u: number, t: number) => { const out = side < 0 ? 1 - u : u; return side * (Math.max(0, t - 0.28) * 0.09 + out * (0.17 + 0.19 * t)); },
  hem: (u: number) => 1 - Math.abs((side < 0 ? 1 - u : u) - 0.55) * 0.24,
});

/** Arlo, a young traveller with a big scarf and a cape in two tails. */
export const arlo: Outfit = {
  head: headShape, torso: torsoShape, thigh: thighShape, shin: shinShape, upper: upperShape, lower: lowerShape,
  cloth: {
    top: { x: 0, y: 0.5, z: 0.155 }, length: 1.06, strips: [tail(-1), tail(1)], bend: t => 1.7 - 1.1 * t, paint: capeCloth,
    clasp: accent => mergeGeometries([...diamond(accent, 0.07, [0, 0, 0], 1), part(new THREE.OctahedronGeometry(0.018), CLOTH.bronze, [0, -0.11, 0]), part(new THREE.OctahedronGeometry(0.026), CLOTH.bronze, [0, -0.16, 0], [0, 0, 0], [0.7, 1.2, 0.5])]),
  },
  braids: [{ at: [0.05, -0.12, 0.2], beads: 4, size: 0.042, color: CLOTH.hair, tip: accent => accent }],
};
