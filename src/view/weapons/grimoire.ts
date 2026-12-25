import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Player } from '../../game/world';
import { part, type Three } from '../figure';
import { burst } from '../look';
import { mesh } from '../models';
import type { Point } from '../motion';
import { magicCircle, paint } from './circle';
import { SpellGlow, SpellLights, shade, smooth, swell, vertexPaint, type HeldWeapon, type Stance } from './held';

const LEATHER = 0x2f3b63, INSIDE = 0x4a3a44, PAPER = 0xe2c999, EDGE = 0xc7ab78, GOLD = 0xe0a955;
const WIDE = 0.27, TALL = 0.4;

/** One half of the open book, from the spine outwards: 1 is the right side and -1 the left. */
function half(side: number, band: number): THREE.BufferGeometry[] {
  const lean = side * 0.24, out = (x: number, y: number, z: number): Three => [side * x * Math.cos(0.24), y + x * Math.sin(0.24), z], turn: Three = [0, 0, lean];
  const corner = (x: number, z: number) => part(new THREE.BoxGeometry(0.07, 0.036, 0.07), GOLD, out(x, 0, z), turn);
  return [
    part(new THREE.BoxGeometry(WIDE, 0.022, TALL), LEATHER, out(WIDE / 2, 0, 0), turn), part(new THREE.BoxGeometry(WIDE * 0.94, 0.006, TALL * 0.94), INSIDE, out(WIDE / 2, 0.013, 0), turn),
    part(new THREE.BoxGeometry(WIDE * 0.9, 0.034, TALL * 0.9), EDGE, out(WIDE * 0.46, 0.028, 0), turn), part(new THREE.BoxGeometry(WIDE * 0.88, 0.006, TALL * 0.88), PAPER, out(WIDE * 0.455, 0.048, 0), turn),
    corner(WIDE - 0.022, TALL / 2 - 0.022), corner(WIDE - 0.022, -TALL / 2 + 0.022),
    // A clasp, and a strap in the colour of the seat.
    part(new THREE.BoxGeometry(0.03, 0.03, 0.11), GOLD, out(WIDE + 0.004, 0, 0), turn), part(new THREE.BoxGeometry(0.045, 0.027, TALL * 1.01), band, out(WIDE * 0.33, -0.001, 0), turn),
  ];
}
/** A letter that was never delivered. */
const letter = (seal: number) => mergeGeometries([
  part(new THREE.BoxGeometry(0.15, 0.006, 0.1), PAPER), part(new THREE.CylinderGeometry(0.077, 0.077, 0.005, 3).scale(1, 1, 0.62), EDGE, [0, 0.005, -0.014], [0, Math.PI, 0]), part(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 7), seal, [0, 0.008, 0.012]),
]);

/** Where the circles that hits leave behind hang, seen from the hips: over the shoulders, out of the way of the aim. */
const HANGS: Point[] = [{ x: -0.98, y: 0.72, z: 0.12 }, { x: -0.6, y: 1.22, z: 0.16 }, { x: 0.02, y: 1.42, z: 0.2 }];
const LETTERS = 3;

/** Arlo's book, bound from letters nobody ever got, and the circles it draws. */
export class Grimoire implements HeldWeapon {
  readonly root = new THREE.Group();
  readonly ground = magicCircle('compass', 0xffc27a, 1.25, true);
  private readonly book = new THREE.Group();
  private readonly leaves: THREE.Group[];
  private readonly letters: THREE.Mesh[];
  /** Written on the open pages, one for each element. */
  private readonly written = [0, 1, 2].map(i => magicCircle((['orrery', 'star', 'compass'] as const)[i], 0xffffff, 0.085, true));
  private readonly hung = HANGS.map((_, i) => magicCircle((['star', 'orrery', 'compass'] as const)[i], 0xffffff, 0.34));
  private readonly seal = magicCircle('star', 0xffffff, 0.62);
  private readonly lights = new SpellLights();
  private readonly glow = new SpellGlow();
  private readonly shown = [0, 0, 0];
  private leaf = 0;
  private under = 0;

  constructor(band: number) {
    const paint = vertexPaint();
    this.book.add(mesh(mergeGeometries([...half(-1, band), ...half(1, band), part(new THREE.CylinderGeometry(0.03, 0.03, TALL * 1.02, 7).rotateX(Math.PI / 2), LEATHER, [0, -0.004, 0]),
      // A ribbon to keep the place.
      part(new THREE.BoxGeometry(0.03, 0.006, 0.2), band, [0.02, 0.05, TALL / 2 + 0.04], [0.5, 0, 0]), part(new THREE.BoxGeometry(0.03, 0.14, 0.006), band, [0.02, -0.06, TALL / 2 + 0.12], [0.2, 0, 0.1])]), paint));
    this.leaves = [0, 1].map(() => {
      const g = new THREE.Group();
      g.position.y = 0.055;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(WIDE * 0.86, 0.003, TALL * 0.86).translate(WIDE * 0.43, 0, 0), new THREE.MeshLambertMaterial({ color: PAPER, emissive: 0x2a2118, side: THREE.DoubleSide })));
      this.book.add(g);
      return g;
    });
    this.written.forEach((m, i) => { m.position.set([-0.13, 0.12, 0.13][i], [0.086, 0.084, 0.086][i], [0.02, -0.09, 0.09][i]); m.rotation.z = [-0.24, 0.24, 0.24][i]; });
    this.book.add(...this.written);
    this.book.scale.setScalar(1.22);
    this.letters = Array.from({ length: LETTERS }, () => mesh(letter(band), paint));
    this.root.add(this.book, ...this.letters, ...this.hung, this.seal, ...this.lights.balls.map(b => b.ball), this.glow.lamp);
  }

  draw(p: Player, s: Stance): { left: Point; right: Point } {
    const { clock, dt, cast, elements } = s, shot = s.strike < 1 ? swell(Math.min(1, s.strike * 1.6)) : 0, up = 1 - s.fallen, reach = Math.max(cast, shot * 0.85);
    // The book floats over the left hand, open towards its owner.
    this.book.position.set(-0.6 - s.right * 0.05, 0.27 + s.breath * 0.02 + cast * 0.12 - s.fallen * 0.5, -0.32 + s.ahead * 0.05);
    this.book.rotation.set(0.72 - cast * 0.25, 0.32, s.breath * 0.04 - s.right * 0.1, 'YXZ');
    this.leaf += dt * (0.22 + (cast + shot) * 5);
    this.leaves.forEach((g, i) => { const t = (this.leaf + i * 0.5) % 1; g.rotation.z = 0.24 + t * (Math.PI - 0.48); g.visible = t < 0.98; });
    this.written.forEach((m, i) => { m.material.color.setHex(shade(elements[i])).multiplyScalar(0.55); m.rotation.y = clock * (i % 2 ? 0.5 : -0.4); m.material.opacity = elements[i] ? 1 : 0.25; });
    this.letters.forEach((m, i) => {
      const a = clock * 0.7 + (i / LETTERS) * Math.PI * 2, far = 0.42 + (cast + shot) * 0.16;
      m.position.set(this.book.position.x + Math.sin(a) * far, this.book.position.y + 0.18 + Math.sin(clock * 1.7 + i * 2) * 0.1, this.book.position.z + Math.cos(a) * far * 0.6);
      m.rotation.set(0.5 + Math.sin(clock * 1.3 + i) * 0.5, a, Math.sin(clock * 1.9 + i * 2) * 0.5);
      m.scale.setScalar(up);
    });
    // Each hit has left a circle, and the next spell takes them all.
    this.hung.forEach((m, i) => {
      const on = i < p.weapon.count && s.fallen < 0.5;
      this.shown[i] = smooth(this.shown[i], on ? 1 : 0, on ? 14 : 9, dt);
      m.visible = this.shown[i] > 0.02;
      paint(m, shade(elements[i]));
      m.position.set(HANGS[i].x - s.right * 0.08, HANGS[i].y + Math.sin(clock * 1.6 + i) * 0.04, HANGS[i].z + s.ahead * 0.1);
      m.rotation.z = clock * (i % 2 ? -0.8 : 0.8);
      m.scale.setScalar(this.shown[i] * (on ? 1 : 1.8));
      m.material.opacity = Math.min(1, this.shown[i]);
    });
    // A spell opens a large circle in front of the hand, and one on the ground. The one on the ground also says that a beam is ready.
    this.seal.visible = cast > 0.01;
    this.seal.position.set(0.18, 0.5, -0.95);
    this.seal.rotation.set(0, 0, clock * 2.4);
    this.seal.scale.setScalar(0.35 + burst(cast) * 0.75);
    this.seal.material.opacity = cast;
    paint(this.seal, s.color);
    const beam = p.weapon.charged > s.time;
    this.under = smooth(this.under, Math.max(cast, beam ? 0.85 : 0), 12, dt);
    this.ground.visible = this.under > 0.02 && s.fallen < 0.5;
    this.ground.scale.setScalar(0.5 + this.under * 0.5);
    this.ground.rotation.y = -clock * (beam ? 1.6 : 0.7);
    this.ground.material.opacity = Math.min(1, this.under);
    paint(this.ground, cast > 0.3 ? s.color : shade(elements[p.weapon.turn]));

    const left = { x: -0.48, y: 0.1 + s.breath * 0.01 + cast * 0.1 + s.fallen * 0.4, z: -0.3 };
    const right = { x: 0.36 - reach * 0.12, y: -0.04 + s.run * 0.08 + reach * 0.44 + s.fallen * 0.2, z: -0.05 - s.wave * 0.22 * s.run * (1 - reach) - reach * 0.42 };
    this.lights.draw(p, clock, [{ x: this.book.position.x - 0.02, y: this.book.position.y + 0.36, z: this.book.position.z + 0.06 }, { x: right.x + 0.02, y: right.y + 0.16, z: right.z - 0.04 }]);
    this.glow.lamp.position.set(-0.3, 0.7, -0.4);
    this.glow.draw(p);
    return { left, right };
  }
}
