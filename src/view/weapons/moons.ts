import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Player } from '../../game/world';
import type { ElementId } from '../../spells';
import { CLOTH, lock, part, rod, type Three } from '../figure';
import { boulder, mesh } from '../models';
import type { Point } from '../motion';
import { SpellGlow, SpellLights, light, shade, smooth, swell, vertexPaint, type HeldWeapon, type Stance } from './held';

const ORB = 0.115;
const round = (n: number, from = 0) => Array.from({ length: n }, (_, i) => from + (i / n) * Math.PI * 2);
const at = (a: number, far: number, y: number): Three => [Math.sin(a) * far, y, Math.cos(a) * far];
const puff = (size: number, seed: number) => boulder(size, 0.3, seed, new THREE.IcosahedronGeometry(size, 1));

/** What each element grows around its orb. The front stays open, so the orb can be seen from all sides but from below. */
const SETTING: Record<ElementId, () => THREE.BufferGeometry[]> = {
  fire: () => round(6).flatMap((a, i) => [
    lock(at(a, 0.1, -0.08), at(a, 0.2, 0.06), 0.055, 0xff8a3a, 0xc8321e), lock(at(a, 0.19, 0.02), at(a + 0.35, i % 2 ? 0.12 : 0.17, i % 2 ? 0.3 : 0.22), 0.05, 0xffd36a, 0xf2622a),
  ]),
  water: () => [-1, 1].flatMap(s => [ // two fins that curve up around it
    rod([s * 0.05, -0.15, 0], [s * 0.19, -0.02, 0], 0.045, 0x2f6fd0, 0.055), rod([s * 0.19, -0.03, 0], [s * 0.21, 0.15, 0], 0.055, 0x3f8ee6, 0.042), lock([s * 0.21, 0.13, 0], [s * 0.1, 0.36, 0], 0.048, 0xc8f1ff, 0x5cb4f5),
    lock([s * 0.19, 0, 0], [s * 0.33, 0.1, 0], 0.035, 0xc8f1ff, 0x3f8ee6), ...[0, 1, 2].map(i => part(new THREE.IcosahedronGeometry(0.024 - i * 0.005, 0), 0xbfeaff, [s * (0.06 + i * 0.05), 0.25 + i * 0.06, 0.05])),
  ]),
  frost: () => round(7, 0.4).map((a, i) => part(new THREE.OctahedronGeometry(0.06), i % 2 ? 0x7fb8f2 : 0xb5e2ff, at(a, 0.17, 0.02 + (i % 3) * 0.05), [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35], [0.7, 2.6 + (i % 3) * 0.7, 0.7], 0xf2fbff)),
  wind: () => [
    ...round(5).map((a, i) => part(puff(0.065, i + 3), i % 2 ? 0xd7f7ea : 0xa9dccb, at(a, 0.13, -0.09))),
    ...[-1, 1].flatMap(s => [part(new THREE.TorusGeometry(0.08, 0.02, 4, 12, 4.6), 0xbdf3df, [s * 0.2, 0.1, 0], [0, s > 0 ? 0 : Math.PI, -0.5]), part(new THREE.TorusGeometry(0.045, 0.016, 4, 10, 4.4), 0xe9fff7, [s * 0.17, 0.26, 0], [0, s > 0 ? 0 : Math.PI, 0.6])]),
  ],
  storm: () => [
    ...round(6).map((a, i) => part(puff(0.08, i + 11), i % 2 ? 0x4b4a78 : 0x35355c, at(a, 0.14, -0.08 + (i % 2) * 0.03))),
    ...[-1, 1].flatMap(s => [rod([s * 0.2, 0.3, 0], [s * 0.13, 0.17, 0.02], 0.018, 0xfff2a0), rod([s * 0.13, 0.17, 0.02], [s * 0.23, 0.13, 0.02], 0.018, 0xffe45c), rod([s * 0.23, 0.13, 0.02], [s * 0.16, -0.02, 0], 0.018, 0xffe45c, 0.004)]),
  ],
  stone: () => round(6, 0.2).map((a, i) => part(boulder(0.085, 0.5, i + 21), i % 2 ? 0xc79a58 : 0x9a7446, at(a, 0.17, -0.06 + (i % 3) * 0.06), [i, i * 2, 0], [0.8, 1 + (i % 2) * 0.5, 0.8])),
  nature: () => [
    ...round(5).flatMap((a, i) => [rod(at(a, 0.05, -0.17), at(a, 0.17, -0.02), 0.022, 0x5f6b30, 0.018), rod(at(a, 0.17, -0.02), at(a + 0.4, 0.15, 0.15), 0.018, 0x6f8a3a, 0.01), part(new THREE.OctahedronGeometry(0.06), i % 2 ? 0x9bdc5c : 0x6fb547, at(a + 0.4, 0.17, 0.18), [0.6, a, 0], [0.8, 0.3, 1.3])]),
    ...round(3, 0.6).map((a, i) => part(puff(0.055, i + 31), 0x7cc04e, at(a, 0.15, -0.07))),
  ],
};
/** Every orb rests in a bronze crescent, with a bead under it in the colour of the seat. */
const crescent = (band: number) => [
  part(new THREE.TorusGeometry(ORB + 0.035, 0.02, 5, 16, Math.PI).rotateZ(Math.PI), CLOTH.bronze), ...[-1, 1].map(s => lock([s * (ORB + 0.035), -0.005, 0], [s * (ORB + 0.02), 0.1, 0], 0.02, 0xffdf9a, CLOTH.bronze)),
  rod([0, -ORB - 0.04, 0], [0, -ORB - 0.12, 0], 0.007, CLOTH.bronze), part(new THREE.OctahedronGeometry(0.034), band, [0, -ORB - 0.16, 0], [0, 0, 0], [0.75, 1.3, 0.75]), part(new THREE.OctahedronGeometry(0.014), CLOTH.bronze, [0, -ORB - 0.22, 0]),
];

export interface Moon { root: THREE.Group; core: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }
const settings = new Map<string, THREE.BufferGeometry>();
/** The metal and the ornament, which are made once for each element and seat and then kept. */
function setting(element: ElementId | undefined, band: number): THREE.BufferGeometry {
  const name = `${element} ${band}`, made = settings.get(name) ?? mergeGeometries([...crescent(band), ...(element ? SETTING[element]() : [])]);
  made.userData.kept = true;
  settings.set(name, made);
  return made;
}
/** One of Sable's orbs, dressed as its element. */
export function makeMoon(element: ElementId | undefined, band: number): Moon {
  const root = new THREE.Group(), core = new THREE.Mesh(new THREE.IcosahedronGeometry(ORB, 2), light(shade(element))), halo = new THREE.Mesh(new THREE.IcosahedronGeometry(ORB * 1.5, 2), light(shade(element), 0.28));
  core.material.color.lerp(new THREE.Color(0xffffff), 0.35);
  root.add(mesh(setting(element, band), vertexPaint()), core, halo);
  return { root, core, halo };
}
export function dropMoon(m: Moon): void {
  m.root.removeFromParent();
  m.root.traverse(o => { const { geometry, material } = o as THREE.Mesh; if (geometry && !geometry.userData.kept) geometry.dispose(); (material as THREE.Material | undefined)?.dispose(); });
}

/** Three orbs that circle Sable, one for each element. */
export class Moons implements HeldWeapon {
  readonly root = new THREE.Group();
  private moons: { made: Moon; element: ElementId | undefined; size: number }[] = [];
  private readonly lights = new SpellLights();
  private readonly glow = new SpellGlow();
  private turn = 0;

  constructor(private readonly band: number) {
    this.moons = [0, 1, 2].map(() => this.hang(undefined));
    this.root.add(...this.lights.balls.map(b => b.ball), this.glow.lamp);
  }

  private hang(element: ElementId | undefined) {
    const made = makeMoon(element, this.band);
    this.root.add(made.root);
    return { made, element, size: 1 };
  }

  draw(p: Player, s: Stance): { left: Point; right: Point } {
    const { clock, dt, cast } = s, throwing = s.strike < 1 ? swell(Math.min(1, s.strike * 1.4)) : 0, holding = p.staff.length > 0 ? 1 : 0;
    this.turn += dt * (0.85 + cast * 5 + holding * 0.5);
    this.moons.forEach((m, i) => {
      if (m.element !== s.elements[i]) { dropMoon(m.made); m = this.moons[i] = this.hang(s.elements[i]); }
      const { root, halo } = m.made, away = s.out.includes(i), rested = p.weapon.back[i] <= s.time, a = this.turn + (i * Math.PI * 2) / 3, far = 1 - cast * 0.35;
      m.size = away ? 0 : smooth(m.size, rested ? 1 : 0.6, 7, dt); // it is somewhere else, or just back and tired
      root.visible = m.size > 0.05;
      root.position.set(Math.sin(a) * 0.82 * far - s.right * 0.1, 0.33 + Math.sin(clock * 1.5 + i * 2.1) * 0.09 + cast * 0.25 - s.fallen * 0.25, Math.cos(a) * 0.66 * far - cast * 0.45 + s.ahead * 0.12);
      root.rotation.set(s.ahead * 0.2, -clock * 0.6 + i, s.right * 0.25);
      root.scale.setScalar(m.size * (1 + cast * 0.2));
      halo.scale.setScalar(1 + Math.sin(clock * 3 + i) * 0.08 + (rested ? 0.1 : -0.3) + (s.time - p.weapon.hit[i] < 4 ? 0.45 : 0)); // brighter while its hit still counts
      halo.material.opacity = rested ? 0.32 : 0.12;
    });
    // Both palms are up, and hold what has been cast.
    const reach = Math.max(cast, throwing * 0.9), right = { x: 0.36 - cast * 0.1, y: 0.1 + s.breath * 0.012 + holding * 0.06 + reach * 0.34 + s.fallen * 0.1, z: -0.24 - reach * 0.24 };
    const left = { x: -0.36 + cast * 0.1, y: 0.1 - s.breath * 0.012 + holding * 0.06 + cast * 0.34 + s.fallen * 0.3, z: -0.24 - cast * 0.24 };
    this.lights.draw(p, clock, [{ x: right.x, y: right.y + 0.2, z: right.z - 0.02 }, { x: left.x, y: left.y + 0.2, z: left.z - 0.02 }]);
    this.glow.lamp.position.set(0, 0.55, -0.5);
    this.glow.draw(p);
    return { left, right };
  }
}
