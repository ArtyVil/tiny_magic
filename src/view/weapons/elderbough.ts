import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Player } from '../../game/world';
import { CLOTH, lock, part, ring, rod, type Three } from '../figure';
import { mesh } from '../models';
import type { Point } from '../motion';
import { SpellGlow, light, shade, swell, swollen, vertexPaint, type HeldWeapon, type Stance } from './held';
import { colorOf } from '../spell-colors';

const BARK = 0x7a5236, DEEP = 0x5a3b29, PALE = 0xa67c50, LEAF = 0x8fd05a, MOSS = 0x5f9a44;
/** The line the wood follows: up the shaft, then round in a hook that opens to the front. */
const SHAFT: [number, number, number, number][] = [[0, -0.86, 0, 0.026], [0.025, -0.52, 0.01, 0.036], [-0.022, -0.14, -0.012, 0.034], [0.02, 0.22, 0.012, 0.04], [-0.012, 0.56, 0, 0.05]];
const HOOK: [number, number, number, number][] = [[-0.012, 0.56, 0, 0.05], [-0.12, 0.74, 0, 0.05], [-0.21, 0.95, 0, 0.046], [-0.18, 1.18, 0, 0.042], [-0.01, 1.33, 0, 0.036], [0.18, 1.3, 0, 0.028], [0.28, 1.15, 0, 0.018], [0.24, 1.01, 0, 0.004]];
const MIDDLE: Three = [0.02, 1.0, 0];

function grown(): THREE.BufferGeometry[] {
  const along = (line: typeof SHAFT, color: number, second: number) => line.slice(1).flatMap(([x, y, z, thick], i) => {
    const [a, b, c, was] = line[i];
    return [rod([a, b, c], [x, y, z], was, i % 2 ? color : second, thick), part(new THREE.IcosahedronGeometry(thick * 1.12, 0), color, [x, y, z])];
  });
  const leaf = (x: number, y: number, z: number, turn: number, size = 1) => part(new THREE.OctahedronGeometry(0.06 * size), turn % 2 > 1 ? LEAF : MOSS, [x, y, z], [0.5, turn, 0.6], [0.7, 0.22, 1.4]);
  return [
    ...along(SHAFT, BARK, DEEP), ...along(HOOK, BARK, PALE),
    // A second, thinner arm on the other side, and thorns like antlers.
    rod([-0.005, 0.56, 0], [0.12, 0.7, 0.02], 0.036, BARK, 0.026), rod([0.12, 0.7, 0.02], [0.21, 0.68, 0.02], 0.026, PALE, 0.016), lock([0.21, 0.67, 0.02], [0.3, 0.8, 0.02], 0.018, PALE, BARK),
    lock([-0.2, 0.93, 0], [-0.37, 1.04, 0], 0.026, PALE, BARK), lock([-0.19, 1.15, 0], [-0.33, 1.32, 0], 0.024, PALE, BARK), lock([-0.05, 1.31, 0], [-0.12, 1.5, 0], 0.024, PALE, BARK), lock([0.13, 1.31, 0], [0.2, 1.46, 0], 0.02, PALE, BARK),
    // Leaves and moss, because it is still alive.
    leaf(-0.36, 1.05, 0.02, 0.4), leaf(-0.32, 1.31, 0, 1.6), leaf(-0.25, 1.24, 0.05, 2.7, 0.8), leaf(-0.12, 1.49, 0, 1.2), leaf(0.05, 1.4, 0.04, 0.3, 0.9), leaf(0.2, 1.45, 0, 1.8, 0.8), leaf(0.3, 0.8, 0.03, 0.8), leaf(0.17, 0.75, 0.05, 1.5, 0.7), leaf(-0.17, 0.8, 0.06, 1.9, 0.8), leaf(0.06, 0.32, 0.05, 1.1, 0.7),
    ...[0, 1, 2, 3, 4].map(i => part(ring(0.05 - i * 0.002, 0.011), i % 2 ? MOSS : LEAF, [0.005, 0.02 + i * 0.075, 0], [0.45 * (i % 2 ? 1 : -1), 0, 0.25])), // a vine wound round it
    part(new THREE.OctahedronGeometry(0.055), CLOTH.bronze, [0, -0.87, 0], [0, 0, 0], [0.8, 1.7, 0.8]), part(ring(0.04, 0.012), CLOTH.bronze, [0, -0.79, 0]),
  ];
}

/** Linden's staff: a branch that never stopped growing, with three crystals afloat in its crook. */
export class Elderbough implements HeldWeapon {
  readonly root = new THREE.Group();
  private readonly wood = new THREE.Group();
  private readonly crystals = [0, 1, 2].map(() => {
    const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.074).scale(0.75, 1.5, 0.75), light(0xffffff)), halo = new THREE.Mesh(new THREE.OctahedronGeometry(0.108).scale(0.75, 1.5, 0.75), light(0xffffff, 0.28));
    stone.add(halo);
    return { stone, halo };
  });
  private readonly held = [0, 1].map(() => new THREE.Mesh(new THREE.IcosahedronGeometry(0.105, 1), light(0xffffff)));
  private readonly ribbon: THREE.Mesh;
  private readonly glow = new SpellGlow();

  constructor(band: number) {
    const paint = vertexPaint();
    this.ribbon = mesh(mergeGeometries([part(new THREE.CylinderGeometry(0.056, 0.056, 0.07, 7), band), part(new THREE.BoxGeometry(0.04, 0.3, 0.01), band, [0.05, -0.16, 0.05], [0.12, 0, 0.14]), part(new THREE.BoxGeometry(0.034, 0.22, 0.01), band, [-0.02, -0.13, 0.065], [0.16, 0, -0.1])]), paint);
    this.ribbon.position.set(0, 0.47, 0);
    this.wood.add(mesh(mergeGeometries(grown()), paint), this.ribbon, ...this.crystals.map(c => c.stone), ...this.held, this.glow.lamp);
    this.glow.lamp.position.set(...MIDDLE);
    this.root.add(this.wood);
  }

  draw(p: Player, s: Stance): { left: Point; right: Point } {
    const { cast, clock, wave, run, fallen } = s, { wood } = this, t = s.strike, pounding = t < 1 && s.kind === 'pound', sweeping = t < 1 && !pounding;
    wood.position.set(0.42 - cast * 0.1, 0.13 + cast * 0.24 + wave * 0.02 * run, -0.2 - cast * 0.2 - wave * 0.05 * run + fallen * 0.14);
    wood.rotation.set(-0.15 - cast * 0.75 - fallen * 0.05, 0, -0.04 - fallen * 0.5, 'YXZ');
    if (sweeping) { // from one side to the other, and back with the next
      const side = s.slot % 2 ? -1 : 1, go = 1 - (1 - Math.min(1, t * 1.35)) ** 3, in_ = swell(t);
      wood.position.x += (side * (0.5 - go) * 0.7 - 0.2) * in_;
      wood.position.z -= 0.22 * in_;
      wood.position.y += 0.06 * in_;
      wood.rotation.set(-0.15 - 1.3 * in_, side * (go * 2.7 - 1.35) * in_, -0.04);
    } else if (pounding) { // high over the head, then down on the ground
      const lift = t < 0.34 ? Math.sin((t / 0.34) * (Math.PI / 2)) : Math.max(0, 1 - (t - 0.34) * 7), down = t < 0.34 ? 0 : 1 - ((t - 0.34) / 0.66) ** 3;
      wood.position.x -= 0.24 * Math.max(lift, down);
      wood.position.y += 0.42 * lift - 0.16 * down;
      wood.position.z -= 0.24 * down;
      wood.rotation.x = -0.15 + 0.35 * lift - 0.25 * down;
    }
    const close = swell(t);
    this.crystals.forEach(({ stone, halo }, i) => {
      const a = clock * 1.3 + (i * Math.PI * 2) / 3, next = p.weapon.turn === i, filled = i < p.weapon.count || p.weapon.charged > s.time; // all three light up when the next swing is a slam
      stone.position.set(MIDDLE[0] + Math.sin(a) * 0.125, MIDDLE[1] + 0.02 + Math.sin(clock * 2 + i * 2) * 0.05, MIDDLE[2] + Math.cos(a) * 0.1);
      stone.rotation.y = clock * 2 + i;
      stone.scale.setScalar(next ? 1.12 : 0.9);
      stone.material.color.setHex(shade(s.elements[i]));
      halo.material.color.setHex(shade(s.elements[i]));
      halo.scale.setScalar(filled ? 1.7 + Math.sin(clock * 9) * 0.15 : 1 + close * 0.6);
      halo.material.opacity = filled ? 0.45 : 0.22;
    });
    this.held.forEach((ball, i) => { // the first to go sits in the crook, and the second waits above it
      const spell = p.staff[i];
      ball.visible = !!spell;
      if (!spell) return;
      ball.material.color.setHex(colorOf(spell.kind));
      ball.position.set(MIDDLE[0], MIDDLE[1] + 0.02 + i * 0.62, MIDDLE[2]);
      ball.scale.setScalar(swollen(p, i, clock));
    });
    this.ribbon.rotation.set(s.ahead * 0.25 + Math.sin(clock * 2.3) * 0.05, 0, -s.right * 0.3);
    this.glow.draw(p);
    const grip = (y: number): Point => { const v = new THREE.Vector3(0, y, 0).applyQuaternion(wood.quaternion).add(wood.position); return { x: v.x, y: v.y, z: v.z }; };
    const loose = { x: -0.35 - cast * 0.06, y: -0.03 + run * 0.09 + cast * 0.22 + s.breath * 0.006 + fallen * 0.5, z: -0.06 + wave * 0.24 * run - cast * 0.2 };
    return { right: grip(0), left: t < 1 ? grip(-0.3) : loose }; // both hands on it to strike
  }
}
