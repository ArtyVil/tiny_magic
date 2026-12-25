import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Player } from '../../game/world';
import { CLOTH, lock, part, ring, rod, type Three } from '../figure';
import { mesh } from '../models';
import type { Point } from '../motion';
import { SpellGlow, light, shade, smooth, swell, swollen, vertexPaint, type HeldWeapon, type Stance } from './held';
import { colorOf } from '../spell-colors';

const IRON = 0x2b2636, RIM = 0x4d4560, WING = 0xe8c48a, POLE = 0x5a3a2c;
/** The light that a caught soul gives, whatever burned there before. */
export const SOUL = 0xc9b6ff;
const LINK = 0.034;

/** A cage lantern on a chain with this many links, hanging from where it is held. Its light is made apart. */
function cage(links: number, band: number): THREE.BufferGeometry[] {
  const top = -links * LINK, y = (v: number) => top + v, bars = [0, 1, 2, 3, 4, 5].map(i => (i / 6) * Math.PI * 2);
  return [
    ...Array.from({ length: links }, (_, i) => part(new THREE.TorusGeometry(0.02, 0.0065, 4, 7).scale(0.72, 1.15, 1), i % 3 ? RIM : IRON, [0, -(i + 0.5) * LINK, 0], [0, i % 2 ? Math.PI / 2 : 0, 0])),
    part(new THREE.TorusGeometry(0.042, 0.01, 4, 10), RIM, [0, y(-0.035), 0]), part(new THREE.ConeGeometry(0.05, 0.07, 6), IRON, [0, y(-0.095), 0]), part(new THREE.ConeGeometry(0.145, 0.1, 6), IRON, [0, y(-0.16), 0], [0, 0, 0], [1, 1, 1], RIM), part(new THREE.CylinderGeometry(0.15, 0.135, 0.02, 6), RIM, [0, y(-0.215), 0]),
    // The bars bulge a little.
    ...bars.flatMap(a => { const at = (r: number, h: number): Three => [Math.sin(a) * r, y(h), Math.cos(a) * r]; return [rod(at(0.105, -0.22), at(0.132, -0.33), 0.0085, IRON), rod(at(0.132, -0.33), at(0.092, -0.45), 0.0085, IRON)]; }),
    part(ring(0.13, 0.008), RIM, [0, y(-0.33), 0]), part(new THREE.CylinderGeometry(0.105, 0.12, 0.03, 6), RIM, [0, y(-0.455), 0]), part(new THREE.CylinderGeometry(0.115, 0.05, 0.05, 6), IRON, [0, y(-0.49), 0]), part(new THREE.OctahedronGeometry(0.03), band, [0, y(-0.54), 0], [0, 0, 0], [0.8, 1.6, 0.8]),
    // A moth of brass on the roof, front and back.
    ...[-1, 1].flatMap(z => [-1, 1].map(s => part(new THREE.CircleGeometry(0.05, 3), WING, [s * 0.034, y(-0.165), z * 0.105], [-z * 0.75, z > 0 ? 0 : Math.PI, s * 0.5]))),
  ];
}
/** The middle of the light, under where a lantern with this many links is held. */
const lit = (links: number) => -links * LINK - 0.335;
const LINKS = [5, 7, 4];
/** A bent pole on the pack, which carries the third lantern over the left shoulder. */
const POLE_LINE: Three[] = [[-0.14, 0.1, 0.34], [-0.17, 0.8, 0.38], [-0.24, 1.16, 0.36], [-0.42, 1.34, 0.3], [-0.6, 1.36, 0.26]];
const HOOK = POLE_LINE[POLE_LINE.length - 1];

interface Lamp { arm: THREE.Group; flame: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; eyes: THREE.Mesh; swing: number; soul: number }

/** Wick's three lanterns: one in each hand, and one on a pole. Souls come to them like moths. */
export class Lanterns implements HeldWeapon {
  readonly root = new THREE.Group();
  private readonly lamps: Lamp[];
  private readonly moths: THREE.Group[];
  private readonly glow = new SpellGlow();

  constructor(band: number) {
    const paint = vertexPaint(), glass = new THREE.MeshBasicMaterial({ color: 0xbfb4e6, transparent: true, opacity: 0.14, depthWrite: false });
    this.lamps = LINKS.map(links => {
      const arm = new THREE.Group(), flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.058, 1).scale(0.85, 1.35, 0.85), light(0xffffff)), halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1).scale(0.95, 1.2, 0.95), light(0xffffff, 0.3));
      const eyes = new THREE.Mesh(mergeGeometries([-1, 1].flatMap(z => [-1, 1].map(x => new THREE.IcosahedronGeometry(0.017, 0).translate(x * 0.023, 0.014, z * 0.05)))), light(0x2a1f45));
      const pane = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.1, 0.22, 6, 1, true), glass);
      flame.position.y = halo.position.y = eyes.position.y = pane.position.y = lit(links);
      arm.add(mesh(mergeGeometries(cage(links, band)), paint), pane, flame, halo, eyes);
      return { arm, flame, halo, eyes, swing: 0, soul: 0 };
    });
    this.lamps[2].arm.position.set(...HOOK);
    this.moths = [0, 1, 2].map(() => {
      const g = new THREE.Group();
      for (const s of [-1, 1]) g.add(new THREE.Mesh(new THREE.CircleGeometry(0.036, 3).rotateX(-Math.PI / 2).translate(s * 0.03, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffe9c0, side: THREE.DoubleSide })));
      return g;
    });
    this.root.add(mesh(mergeGeometries([...POLE_LINE.slice(1).map((to, i) => rod(POLE_LINE[i], to, 0.022 - i * 0.003, POLE, 0.019 - i * 0.003)), part(ring(0.028, 0.008), CLOTH.bronze, [-0.17, 0.8, 0.38]), lock([-0.59, 1.36, 0.26], [-0.68, 1.44, 0.24], 0.014, CLOTH.bronze, CLOTH.bronze)]), paint),
      ...this.lamps.map(l => l.arm), ...this.moths, this.glow.lamp);
  }

  draw(p: Player, s: Stance): { left: Point; right: Point } {
    const { clock, dt, cast } = s, go = s.strike < 1 ? swell(Math.min(1, s.strike * 1.3)) : 0, all = s.kind === 'spirit', reaches = (slot: number) => Math.max(cast, all || s.slot === slot ? go : 0);
    const a = reaches(0), b = reaches(1);
    const right = { x: 0.48 - a * 0.12, y: 0.3 + s.breath * 0.01 + s.wave * 0.02 * s.run + a * 0.26 - s.fallen * 0.1, z: -0.2 - a * 0.28 };
    const left = { x: -0.48 + b * 0.12, y: 0.24 - s.breath * 0.01 - s.wave * 0.02 * s.run + b * 0.3 + s.fallen * 0.1, z: -0.16 - b * 0.3 };
    this.lamps.forEach((l, i) => {
      if (i < 2) l.arm.position.copy(i ? left : right);
      const out = reaches(i), spell = i < 2 ? p.staff[i] : undefined, caught = i < p.weapon.count;
      l.swing = smooth(l.swing, out * 1.1 - s.ahead * 0.35, 9, dt); // the chain follows a little late
      l.arm.rotation.set(l.swing + Math.sin(clock * 2.1 + i * 1.7) * (0.05 + s.run * 0.12) - s.fallen * 0.8, 0, s.right * 0.35 + Math.cos(clock * 1.7 + i) * 0.06);
      l.soul = smooth(l.soul, caught ? 1 : 0, 8, dt);
      const color = spell ? colorOf(spell.kind) : caught ? SOUL : shade(s.elements[i]);
      l.flame.material.color.setHex(color);
      l.halo.material.color.setHex(color);
      const flick = 1 + Math.sin(clock * 11 + i * 2) * 0.07 + Math.sin(clock * 17 + i) * 0.05;
      l.flame.scale.setScalar((spell ? 0.75 + swollen(p, i, clock) * 0.35 : 0.85 + l.soul * 0.35) * flick);
      l.flame.position.y = lit(LINKS[i]) + Math.sin(clock * 3 + i) * 0.01 * (1 + l.soul);
      l.halo.scale.setScalar((spell ? 1.35 : 1 + l.soul * 0.3) * flick + out * 0.5);
      l.eyes.visible = caught && !spell;
      l.eyes.position.y = l.flame.position.y;
    });
    this.moths.forEach((m, i) => {
      const { arm } = this.lamps[i], t = clock * (1.6 + i * 0.3) + i * 2, y = lit(LINKS[i]) * Math.cos(arm.rotation.x);
      m.position.set(arm.position.x + Math.sin(t) * 0.24, arm.position.y + y + Math.sin(t * 1.7) * 0.13, arm.position.z + Math.cos(t) * 0.24 + lit(LINKS[i]) * Math.sin(arm.rotation.x));
      m.rotation.y = -t + Math.PI / 2;
      m.children.forEach((wing, k) => { wing.rotation.z = (k ? 1 : -1) * (0.2 + Math.abs(Math.sin(clock * 16 + i)) * 0.95); });
    });
    this.glow.lamp.position.set(0, 0.3, -0.5);
    this.glow.draw(p);
    return { left, right };
  }
}
