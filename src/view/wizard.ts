import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STAFF_SLOTS } from '../game/world';
import type { CharacterId } from '../spells';
import { CLOTH, LOWER, part, ring, UPPER, type Cloth, type Outfits, type Skirt } from './figure';
import { COLORS, flat, mesh } from './models';
import { drape, reach, type Point } from './motion';
import { arlo } from './outfits/arlo';
import { linden } from './outfits/linden';
import { sable } from './outfits/sable';
import { wick } from './outfits/wick';

const OUTFITS: Outfits = { arlo, sable, linden, wick };
const HIP = 0.62, KNEE = 0.3, SHOULDER: Point = { x: 0.2, y: 0.42, z: 0 };
/** How finely a cape and a skirt are divided. */
const ROWS = 10, COLUMNS = 4, ROUND = 20;
/** Room a leg takes up inside a skirt. */
const LEG = 0.135;

/** One sheet of cloth for each strip of a cape, all in one shape. */
function clothShape(strips: number): THREE.BufferGeometry {
  const uv: number[] = [], index: number[] = [];
  for (let s = 0; s < strips; s++) for (let r = 0; r <= ROWS; r++) for (let k = 0; k <= COLUMNS; k++) {
    uv.push((s + k / COLUMNS) / strips, 1 - r / ROWS);
    if (r === ROWS || k === COLUMNS) continue;
    const a = s * (ROWS + 1) * (COLUMNS + 1) + r * (COLUMNS + 1) + k, b = a + COLUMNS + 1;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array((uv.length / 2) * 3), 3).setUsage(THREE.DynamicDrawUsage));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  return shape;
}

/** Every spot on a skirt when it hangs still, with how far down it is. */
interface Hang { x: number; z: number; down: number; t: number; round: number }
function skirtShape(skirts: Skirt[], accent: number): { shape: THREE.BufferGeometry; hang: Hang[] } {
  const hang: Hang[] = [], paint: number[] = [], index: number[] = [], tint = new THREE.Color();
  skirts.forEach((s, layer) => {
    const rows = s.rows(accent), first = hang.length, gap = (s.open ?? 0) / 2;
    rows.forEach(([t, color], r) => {
      for (let k = 0; k <= ROUND; k++) {
        // From the front, round the back, and to the front again.
        const a = gap + (k / ROUND) * (Math.PI * 2 - gap * 2), wide = s.from + (s.to - s.from) * t ** 0.8, round = ((k / ROUND) + 0.5) % 1;
        hang.push({ x: Math.sin(a) * wide, z: -Math.cos(a) * wide * s.flat, down: t * s.length * (1 - t + t * (s.hem?.(round) ?? 1)) - s.top, t, round: a });
        const speck = s.fleck !== undefined && r > 0 && (k * 7 + r * 5 + layer) % 6 === 0;
        paint.push(...tint.setHex(speck ? s.fleck! : color).toArray());
        if (r === rows.length - 1 || k === ROUND) continue;
        const i = first + r * (ROUND + 1) + k, j = i + ROUND + 1;
        index.push(i, i + 1, j, i + 1, j + 1, j);
      }
    });
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hang.length * 3), 3).setUsage(THREE.DynamicDrawUsage));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  shape.setIndex(index);
  return { shape, hang };
}

export type Orb = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
export interface Leg { thigh: THREE.Group; shin: THREE.Group }
export interface Wind { stream: number; side: number; flap: number; clock: number }
const DOWN = new THREE.Vector3(0, -1, 0);

/** The wizard you play as, about 1.7 units tall and facing -z. Limbs turn at their joints. `band` is the colour on the staff, which tells friends apart. */
export class Wizard {
  readonly body = new THREE.Group();
  /** Turns the legs towards where the wizard is walking. */
  readonly hips = new THREE.Group();
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  /** Held in the right hand, which is at its middle. */
  readonly staff = new THREE.Group();
  readonly legs: [Leg, Leg];
  /** One light for each spell the staff can hold. */
  readonly orbs: Orb[];
  readonly glow = new THREE.PointLight(0xffffff, 0, 7, 1.6);
  private readonly arms: { upper: THREE.Group; lower: THREE.Group; side: number }[];
  private readonly braids: THREE.Group[][];
  private readonly cloth: { look: Cloth; sheet: THREE.Mesh; clasp: THREE.Mesh | null } | null = null;
  private readonly skirt: { hang: Hang[]; sheet: THREE.Mesh } | null = null;
  private readonly charm: THREE.Group | null = null;
  private readonly way = new THREE.Vector3();

  constructor(who: CharacterId, accent: number, band = accent) {
    const o = OUTFITS[who], paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x2c1e12 }); // the player mostly sees the side away from the sun
    const joint = (parent: THREE.Object3D, shape: THREE.BufferGeometry, x = 0, y = 0, z = 0) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      group.add(mesh(shape, paint));
      parent.add(group);
      return group;
    };
    this.hips.position.y = this.torso.position.y = HIP;
    this.legs = [-0.095, 0.095].map(x => {
      const thigh = joint(this.hips, o.thigh(accent), x);
      return { thigh, shin: joint(thigh, o.shin(accent), 0, -KNEE) };
    }) as [Leg, Leg];
    this.torso.add(mesh(o.torso(accent), paint));
    this.head.position.set(0, 0.76, -0.01);
    this.head.add(mesh(o.head(accent), paint));
    this.braids = o.braids.map(({ at, beads, size, color, tip }) => {
      const string: THREE.Group[] = [];
      let from: THREE.Object3D = this.head;
      for (let i = 0; i < beads; i++) {
        const k = 1 - (i / beads) * 0.48, shape = part(new THREE.OctahedronGeometry(size * k), i === beads - 1 ? tip(accent) : color, [0, size * -0.7, 0], [0, 0, 0], [0.9, 1.1, 0.9]);
        string.push(from = joint(from, shape, i ? 0 : at[0], i ? size * -1.48 : at[1], i ? 0 : at[2]));
      }
      return string;
    });
    this.arms = [-1, 1].map(side => ({ side, upper: joint(this.torso, o.upper(accent)), lower: joint(this.torso, o.lower(accent)) }));

    this.staff.add(mesh(new THREE.CylinderGeometry(0.03, 0.042, 1.6, 5), flat(COLORS.wood), 0, 0.05), mesh(mergeGeometries([
      part(ring(0.045, 0.014), CLOTH.bronze, [0, 0.74, 0]), part(ring(0.045, 0.012), CLOTH.bronze, [0, 0.64, 0]), part(new THREE.CylinderGeometry(0.036, 0.036, 0.09, 6), band, [0, 0.69, 0]),
      part(new THREE.ConeGeometry(0.05, 0.12, 5).rotateX(Math.PI), CLOTH.bronze, [0, -0.76, 0]),
    ]), paint));
    this.orbs = Array.from({ length: STAFF_SLOTS }, () => new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(new THREE.IcosahedronGeometry(0.15, 1), new THREE.MeshBasicMaterial({ color: 0x9d93b8 })));
    this.glow.position.y = 1;
    this.staff.add(...this.orbs, this.glow);
    this.torso.add(this.head, this.staff);

    if (o.cloth) {
      const picture = o.cloth.paint(accent), sheet = mesh(clothShape(o.cloth.strips.length), new THREE.MeshLambertMaterial({ map: picture, emissive: 0xffffff, emissiveMap: picture, emissiveIntensity: 0.2, flatShading: true, side: THREE.DoubleSide }));
      const clasp = o.cloth.clasp ? mesh(o.cloth.clasp(accent), paint) : null;
      sheet.frustumCulled = false; // its shape changes all the time
      this.cloth = { look: o.cloth, sheet, clasp };
      this.torso.add(sheet);
      if (clasp) this.torso.add(clasp);
    }
    if (o.skirts) {
      const { shape, hang } = skirtShape(o.skirts, accent), sheet = mesh(shape, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x2c1e12, side: THREE.DoubleSide }));
      sheet.frustumCulled = false;
      this.skirt = { hang, sheet };
      this.hips.add(sheet);
    }
    if (o.charm) this.charm = joint(this.torso, o.charm(accent));
    this.body.add(this.hips, this.torso);
  }

  /** Bends an arm so its hand is at a place measured from the middle of the hips: 0 is the left arm, 1 the right. */
  hand(which: 0 | 1, to: Point): void {
    const { upper, lower, side } = this.arms[which], from = { ...SHOULDER, x: SHOULDER.x * side };
    const { elbow, hand } = reach(from, to, UPPER, LOWER, { x: side * 0.9, y: -0.7, z: 0.55 });
    this.aim(upper, from, elbow);
    this.aim(lower, elbow, hand);
    if (!which) this.charm?.position.copy(hand);
  }

  private aim(limb: THREE.Group, from: Point, to: Point): void {
    limb.position.copy(from);
    limb.quaternion.setFromUnitVectors(DOWN, this.way.copy(to).sub(from).normalize());
  }

  /** Moves everything that hangs: the cape, the skirt, braids, and what the left hand carries. Bend the legs first. */
  blow(wind: Wind): void {
    if (this.cloth) this.blowCloth(this.cloth, wind);
    if (this.skirt) this.blowSkirt(this.skirt, wind);
    this.braids.forEach((string, b) => string.forEach((bead, i) =>
      bead.rotation.set(-(i || this.braids.length > 1 ? 0.05 : 0.45) - wind.stream * 0.3 - Math.sin(wind.clock * 3 - i + b) * 0.08, 0, wind.side * 0.3 + Math.sin(wind.clock * 2.2 - i * 0.8 + b) * 0.09)));
    this.charm?.rotation.set(-wind.stream * 0.5 + Math.sin(wind.clock * 2.6) * (0.06 + wind.flap * 0.18), 0, wind.side * 0.5 + Math.cos(wind.clock * 2.1) * 0.05);
  }

  private blowCloth({ look: { top, length, strips, bend, loose = 1 }, sheet, clasp }: NonNullable<Wizard['cloth']>, wind: Wind): void {
    const spots = sheet.geometry.attributes.position as THREE.BufferAttribute;
    strips.forEach(({ across, hem }, s) => {
      const line = drape(ROWS, length, { stream: wind.stream * loose, side: wind.side * loose, flap: wind.flap * loose, clock: wind.clock + s * 0.9 });
      for (let r = 0; r <= ROWS; r++) for (let k = 0; k <= COLUMNS; k++) {
        const t = r / ROWS, u = k / COLUMNS, down = t * hem(u) * ROWS, i = Math.min(ROWS - 1, Math.floor(down)), f = down - i, out = across(u, t);
        spots.setXYZ(s * (ROWS + 1) * (COLUMNS + 1) + r * (COLUMNS + 1) + k,
          top.x + out + line[i].x + (line[i + 1].x - line[i].x) * f,
          top.y + line[i].y + (line[i + 1].y - line[i].y) * f - out * out * (1 - t),
          top.z + line[i].z + (line[i + 1].z - line[i].z) * f - bend(t) * out * out + Math.sin(u * 5 + s * 2) * 0.022 * t);
      }
      if (!s) clasp?.position.set(top.x, top.y + line[1].y - 0.02, top.z + line[1].z + 0.035);
    });
    spots.needsUpdate = true;
  }

  /** A skirt hangs from the belt, and each leg that swings out pushes the cloth in front of it or behind it. */
  private blowSkirt({ hang, sheet }: NonNullable<Wizard['skirt']>, wind: Wind): void {
    const spots = sheet.geometry.attributes.position as THREE.BufferAttribute;
    const bends = this.legs.map(({ thigh, shin }) => [thigh.rotation.x, thigh.rotation.x + shin.rotation.x]);
    hang.forEach((h, i) => {
      let { x, z } = h;
      if (h.down > 0) for (const [leg, [hip, knee]] of bends.entries()) {
        const at = -(Math.sin(hip) * Math.min(h.down, KNEE) + Math.sin(knee) * Math.max(0, h.down - KNEE)), near = Math.max(0, 1 - Math.abs(h.x - (leg ? 0.095 : -0.095)) / 0.3);
        if (h.z <= 0) z = Math.min(z, h.z + (Math.min(h.z, at - LEG) - h.z) * near);
        else z = Math.max(z, h.z + (Math.max(h.z, at + LEG) - h.z) * near);
      }
      const ripple = Math.sin(wind.clock * (2.4 + wind.flap * 5) + h.round * 3) * h.t * (0.008 + wind.flap * 0.03);
      x += (wind.side * 0.18 * h.t + Math.sin(h.round) * ripple);
      z += wind.stream * 0.16 * h.t * h.t - Math.cos(h.round) * ripple;
      spots.setXYZ(i, x, -h.down + wind.stream * 0.04 * h.t, z);
    });
    spots.needsUpdate = true;
  }

  dispose(): void {
    this.body.traverse(o => {
      const { geometry, material } = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
      geometry?.dispose();
      material?.map?.dispose();
      material?.dispose();
    });
  }
}
