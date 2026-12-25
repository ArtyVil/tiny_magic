import * as THREE from 'three';
import { RUNE_SHAPES } from '../../casting/rune';
import type { RuneId } from '../../spells';

/** Magic circles, drawn here out of the game's own runes. Lines are white, so that any colour can be laid over them. */

const SIZE = 384, HALF = SIZE / 2, FULL = Math.PI * 2;
type Pen = CanvasRenderingContext2D;

function ring(c: Pen, radius: number, thick: number) { c.lineWidth = thick; c.beginPath(); c.arc(0, 0, radius, 0, FULL); c.stroke(); }
/** A star or a polygon. `skip` 2 joins every second corner. */
function star(c: Pen, corners: number, skip: number, radius: number, thick: number, turn = 0) {
  c.lineWidth = thick;
  for (let first = 0; first < (corners % skip ? 1 : skip); first++) {
    c.beginPath();
    for (let i = 0; i <= corners; i++) { const a = turn - Math.PI / 2 + ((first + i * skip) * FULL) / corners; c.lineTo(Math.cos(a) * radius, Math.sin(a) * radius); }
    c.stroke();
  }
}
function rune(c: Pen, id: RuneId, x: number, y: number, size: number, thick: number, turn = 0) {
  const points = RUNE_SHAPES[id], xs = points.map(p => p[0]), ys = points.map(p => p[1]), low = [Math.min(...xs), Math.min(...ys)], high = [Math.max(...xs), Math.max(...ys)];
  const k = size / Math.max(high[0] - low[0], high[1] - low[1]);
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.lineWidth = thick;
  c.beginPath();
  for (const [px, py] of points) c.lineTo((px - (low[0] + high[0]) / 2) * k, (py - (low[1] + high[1]) / 2) * k);
  c.stroke();
  c.restore();
}
/** A line of runes that runs round. */
function script(c: Pen, ids: RuneId[], count: number, radius: number, size: number) {
  for (let i = 0; i < count; i++) { const a = (i / count) * FULL; rune(c, ids[i % ids.length], Math.cos(a) * radius, Math.sin(a) * radius, size, 1.8, a + Math.PI / 2); }
}
function ticks(c: Pen, count: number, from: number, to: number, thick: number) {
  c.lineWidth = thick;
  c.beginPath();
  for (let i = 0; i < count; i++) { const a = (i / count) * FULL; c.moveTo(Math.cos(a) * from, Math.sin(a) * from); c.lineTo(Math.cos(a) * to, Math.sin(a) * to); }
  c.stroke();
}
/** Long diamonds that point outwards. */
function points(c: Pen, count: number, from: number, to: number, wide: number, turn = 0) {
  for (let i = 0; i < count; i++) {
    c.save();
    c.rotate(turn + (i / count) * FULL);
    c.beginPath();
    c.moveTo(0, -to); c.lineTo(wide, -(from * 0.7 + to * 0.3)); c.lineTo(0, -from); c.lineTo(-wide, -(from * 0.7 + to * 0.3));
    c.closePath();
    c.fill();
    c.restore();
  }
}

const LETTERS: RuneId[] = ['zigzag', 'loop', 'arrow', 'wave', 'triangle', 'spear', 'infinity', 'boomerang', 'spiral', 'snake'];
const DRAWN: ((c: Pen) => void)[] = [
  c => { // the seal: a five-pointed star, to stand in front of a hand
    ring(c, 168, 5); ring(c, 156, 2); script(c, LETTERS, 20, 138, 19); ring(c, 120, 3);
    star(c, 5, 2, 118, 4); ring(c, 62, 2.5); star(c, 5, 1, 60, 2, Math.PI); rune(c, 'spiral', 0, 0, 44, 4);
    points(c, 5, 168, 186, 7);
  },
  c => { // the compass: two squares and four long points, to lie on the ground
    points(c, 4, 128, 190, 13); points(c, 4, 134, 168, 8, Math.PI / 4);
    ring(c, 148, 4); ring(c, 139, 1.6); script(c, LETTERS, 24, 126, 15); ring(c, 113, 2.6);
    star(c, 8, 2, 111, 3); ring(c, 76, 2); ticks(c, 32, 68, 76, 2); ring(c, 66, 3); star(c, 4, 1, 64, 2.4); rune(c, 'star', 0, 0, 56, 3);
  },
  c => { // the orrery: three small circles on a large one
    ring(c, 150, 4); ticks(c, 60, 142, 150, 1.6); ring(c, 141, 1.6); star(c, 3, 1, 139, 3.4); star(c, 3, 1, 139, 1.8, Math.PI);
    ring(c, 70, 2.4); script(c, LETTERS, 12, 56, 15); ring(c, 42, 2.4); rune(c, 'eight', 0, 0, 46, 3);
    (['triangle', 'wave', 'zigzag'] as const).forEach((id, i) => {
      const a = -Math.PI / 2 + (i * FULL) / 3, x = Math.cos(a) * 150, y = Math.sin(a) * 150;
      c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(x, y, 32, 0, FULL); c.fill(); c.restore();
      c.save(); c.translate(x, y); ring(c, 31, 3.6); ring(c, 24, 1.6); c.restore(); rune(c, id, x, y, 24, 3);
    });
  },
  c => { ring(c, 176, 6); ring(c, 150, 3); script(c, LETTERS, 22, 163, 17); ring(c, 118, 2); ticks(c, 48, 118, 128, 2); points(c, 3, 92, 118, 8); }, // a plain band of script, to stack
];
export type Seal = 'star' | 'compass' | 'orrery' | 'band';
const SEALS: Seal[] = ['star', 'compass', 'orrery', 'band'], sheets = new Map<Seal, THREE.CanvasTexture>();

function sheet(seal: Seal): THREE.CanvasTexture {
  const made = sheets.get(seal);
  if (made) return made;
  const page = document.createElement('canvas'), draw = DRAWN[SEALS.indexOf(seal)];
  page.width = page.height = SIZE;
  const c = page.getContext('2d')!;
  c.translate(HALF, HALF);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = '#fff';
  c.shadowColor = '#fff';
  c.shadowBlur = 9;
  draw(c);
  c.shadowBlur = 0;
  draw(c); // once more without the glow, so the lines stay sharp
  const cloth = new THREE.CanvasTexture(page);
  cloth.colorSpace = THREE.SRGBColorSpace;
  cloth.anisotropy = 4;
  cloth.userData.kept = true;
  sheets.set(seal, cloth);
  return cloth;
}

export type Circle = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
const PALE = new THREE.Color(0xfff6e2);
/** Colours a circle, a touch paler than the spell so that it reads as light. */
export const paint = (m: Circle, color: number) => m.material.color.setHex(color).lerp(PALE, 0.12);
/** A magic circle of this radius that stands facing -z, or lies on the ground. */
export function magicCircle(seal: Seal, color: number, radius: number, lying = false): Circle {
  const shape = new THREE.PlaneGeometry(radius * 2, radius * 2);
  if (lying) shape.rotateX(-Math.PI / 2);
  const m: Circle = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map: sheet(seal), transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  paint(m, color);
  return m;
}
