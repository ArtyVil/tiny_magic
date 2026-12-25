import * as THREE from 'three';
import { boulder, COLORS, flat } from '../models';
import { Pace, ease, settle, type BossFrame, type BossView } from './boss';
import { Clay, Strands, blade, blend, crack, crystal, dice, plain, plate, rock, shaded, swirl, topped, tube, woven, type Line, type Paint, type Spot } from './clay';

const { sin, cos, PI, max } = Math;
/** Old dark rock, and the pale stone it was once dressed in. */
const DARK = shaded(0x363843, 0x696b74, 0xa3a39f), DARKER = shaded(0x24252e, 0x474954, 0x777985), PALE = shaded(0x6f6758, 0xb9ad97, 0xf0e6d0, 0.12);
const MOSSY = topped(DARK, 0x4c6b2c, 0x93b84a, 0.45, 0.55), GOLD = blend([[0, 0xb9791f], [1, 0xffd873]]), CARVED = plain(0x6b5f4e), STRAP = shaded(0x7a3f16, 0xc9752b, 0xf0a552), NAVY = shaded(0x1d2540, 0x34406a, 0x55639a);
const GREEN = 0xa8ff3e, CRACKED = new THREE.Color(0xff8a34), PINK = [0xf07ab4, 0xffa9d2, 0xd9568f];

/** The stone golem: a hunched giant of dark, mossy rock with fists as big as itself, still wearing the carved stone, gold and banners of its makers. About 4.6 units tall, facing -z. */
export class GolemView implements BossView {
  readonly root = new THREE.Group();
  readonly body: THREE.Group;
  readonly skin: THREE.MeshLambertMaterial;
  private readonly made = sculpt();
  private readonly held = new THREE.Mesh(boulder(0.78, 0.35, 21), flat(COLORS.rock));
  private readonly banners: Strands;
  private readonly pose = { lean: 0, twist: 0, left: 0, right: 0, spread: 0, bend: 0, drop: 0, legL: 0, legR: 0, nod: 0 };
  private readonly pace = new Pace();
  private readonly glowing = new THREE.Color();
  private stride = 0;

  constructor() {
    this.body = this.made.root;
    this.skin = this.made.skin;
    this.held.castShadow = true;
    this.held.position.set(0.05, -1.75, -0.35);
    this.held.visible = false;
    this.made.bone.foreR.add(this.held);
    // Banners of teal cloth with gold at the edges, hanging from the shoulders and at the waist.
    const cloth = woven((across, t) => {
      const x = Math.abs(across), y = Math.abs(((t * 4) % 1) - 0.5) * 2, far = x * 0.95 + y;
      return x > 0.82 || t > 0.965 || (far > 0.5 && far < 0.68) || far < 0.22 ? 0xf0bf55 : t > 0.93 ? 0x0f4f58 : 0x1f8a8a;
    });
    this.banners = new Strands(3, 14, 8, new THREE.MeshLambertMaterial({ map: cloth, flatShading: true }), (_, t, _round, to) => { to.setScalar(1 - t * 0.35); });
    this.body.add(this.banners.mesh);
    this.root.add(this.body);
  }

  draw({ g, dt, clock, warned, flinch, won }: BossFrame): void {
    const speed = this.pace.of(g, dt), walk = Math.min(1, speed / 2.4), fast = speed > 5;
    this.stride += dt * (fast ? 15 : 5.2);
    const step = sin(this.stride) * walk, breath = sin(clock * 1.7);
    const to = { lean: 0.02 + breath * 0.02, twist: step * 0.12, left: 0.1 + step * 0.35, right: 0.1 - step * 0.35, spread: 0.1 + breath * 0.02, bend: 0.2, drop: 0, legL: -step * 0.55, legR: step * 0.55, nod: 0 };
    if (won) Object.assign(to, { lean: 0.95, drop: 1.05, left: -0.2, right: -0.1, spread: 0.75, bend: 0.1, nod: 0.5, legL: -0.7, legR: 0.6 });
    else if (g.state === 'held') Object.assign(to, { left: 1.3, right: 1.3, spread: 0.9, bend: 0.7, lean: sin(clock * 9) * 0.16, nod: -0.3 });
    else if (g.attack === 'slam') Object.assign(to, g.state === 'warn'
      ? { left: 2.75 + sin(clock * 30) * 0.04, right: 2.75, spread: 0.06, bend: 0.5, lean: -0.3, nod: 0.25 } // both fists high overhead
      : { left: 0.95, right: 0.95, spread: 0, bend: -0.1, lean: 0.75, drop: 0.35, nod: -0.4 });
    else if (g.attack === 'throw') Object.assign(to, g.state === 'warn'
      ? (warned < 0.35 ? { right: 0.75, left: -0.4, lean: 0.62, drop: 0.35, bend: 0.1 } : { right: 2.5, left: 0.8, twist: -0.6, lean: -0.22, bend: 0.75 }) // bends for a rock, then winds up
      : { right: 1.0, left: -0.6, twist: 0.65, lean: 0.35, bend: 0 });
    else if (g.attack === 'charge') {
      const scrape = g.state === 'warn' ? sin(clock * 11) : 0; // head down, one foot scraping the ground
      Object.assign(to, { lean: 0.6, left: -0.55 + step * 0.5, right: -0.55 - step * 0.5, spread: 0.35, bend: 0.9, drop: 0.2, nod: -0.55 }, g.state === 'warn' && { legL: 0.15, legR: scrape * 0.7 });
    }
    settle(this.pose, to, ease(g.state === 'attack' ? 22 : won ? 4 : 9, dt));

    const { bone, glow } = this.made, p = this.pose;
    this.body.position.set(g.x, 0, g.z);
    this.body.rotation.y = -g.angle;
    bone.hips.position.y = 1.45 - p.drop * 0.75 + Math.abs(step) * 0.08 + breath * 0.02;
    bone.torso.rotation.set(-p.lean - flinch * -0.16, p.twist, step * 0.05);
    bone.head.rotation.set(-p.nod + p.lean * 0.55 + sin(clock * 0.9) * 0.04, sin(clock * 0.6) * 0.1 - p.twist * 0.6, 0);
    bone.armL.rotation.set(p.left, 0, -p.spread);
    bone.armR.rotation.set(p.right, 0, p.spread);
    bone.foreL.rotation.x = bone.foreR.rotation.x = p.bend;
    bone.legL.rotation.x = p.legL;
    bone.legR.rotation.x = p.legR;
    this.held.visible = g.attack === 'throw' && g.state === 'warn' && warned > 0.25;

    // Its cracks and eyes burn green. When its stoneskin is cracked open they burn orange instead.
    const open = (g.crackedLeft ?? 0) > 0, power = won ? 0.12 : open ? 1 + sin(clock * 8) * 0.2 : 0.8 + sin(clock * 2.2) * 0.12 + warned * 0.5;
    this.glowing.setHex(0xffffff);
    if (open) this.glowing.copy(CRACKED).multiplyScalar(1.6);
    glow.color.lerp(this.glowing.multiplyScalar(power), ease(10, dt));
    this.hang(clock, walk);
  }

  private readonly from = new THREE.Vector3();
  private readonly back = new THREE.Vector3(0, 0, -1);
  private hang(clock: number, walk: number) {
    const { bone } = this.made;
    this.body.updateMatrixWorld(true);
    const inside = this.inverse.copy(this.body.matrixWorld).invert();
    HANGS.forEach(({ on, at, long, wide }, i) => {
      this.from.set(...at).applyMatrix4(bone[on].matrixWorld).applyMatrix4(inside);
      const { x, y, z } = this.from;
      this.banners.lay(i, (t, to) => {
        const loose = t * t, floor = 0.06;
        to.set(x + sin(clock * 1.3 + i * 2 + t * 2) * 0.1 * loose, max(floor, y - long * t), z - 0.06 * sin(t * PI) + (sin(clock * 2.1 + i - t * 4) * 0.12 + walk * 0.3) * loose);
      }, t => [wide * (1 - 0.12 * t), t > 0.97 ? 0.004 : 0.022], this.back);
    });
    this.banners.done();
  }
  private readonly inverse = new THREE.Matrix4();
}
const HANGS: { on: string; at: Spot; long: number; wide: number }[] = [
  { on: 'torso', at: [-0.78, 1.5, -1.0], long: 1.75, wide: 0.17 }, { on: 'torso', at: [0.78, 1.5, -1.0], long: 1.55, wide: 0.17 }, { on: 'hips', at: [0, 0.2, -0.78], long: 1.05, wide: 0.27 },
];

function sculpt() {
  const c = new Clay({
    hips: { at: [0, 1.45, 0] }, torso: { at: [0, 1.75, 0.05], on: 'hips' }, head: { at: [0, 3.15, -0.95], on: 'torso' },
    armL: { at: [-1.5, 3.05, -0.1], on: 'torso' }, armR: { at: [1.5, 3.05, -0.1], on: 'torso' }, foreL: { at: [-2.0, 1.95, -0.05], on: 'armL' }, foreR: { at: [2.0, 1.95, -0.05], on: 'armR' },
    legL: { at: [-0.62, 1.45, 0.05], on: 'hips' }, legR: { at: [0.62, 1.45, 0.05], on: 'hips' },
  });
  const roll = dice(11), glowing = blend([[0, 0xe6ff9a], [1, GREEN]], 0.1);

  // The trunk: a deep chest on a narrow waist, and a hump of rock behind it.
  c.add('hips', rock(0.72, 0.5, 0.58, 3, 20), DARKER, { at: [0, 1.5, 0.02] });
  c.add('torso', rock(0.68, 0.55, 0.55, 5, 20), DARKER, { at: [0, 2.0, 0] });
  const chest = c.add('torso', rock(1.28, 0.92, 0.9, 7, 30, 2.8), DARK, { at: [0, 2.72, -0.1], turn: [0.1, 0, 0] });
  const hump = c.add('torso', rock(1.42, 0.95, 1.0, 9, 34), MOSSY, { at: [0, 3.2, 0.42] });
  // A mane of broken rock over its back and shoulders, with moss and light between the pieces.
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * PI * 2 * 3.6, k = 0.2 + (i / 46) * 0.8, out: Spot = [cos(a) * k * 1.15, 0.95 - k * 0.55, sin(a) * k * 0.75 + 0.42];
    if (out[2] < -0.25 && Math.abs(out[0]) < 0.75) continue; // leaves room for the face
    const long = 0.62 + roll() * 0.75 + (1 - k) * 0.35, spot: Spot = [out[0] * 1.12, 3.05 + out[1] * 0.72, 0.42 + (out[2] - 0.3) * 0.95];
    c.add('torso', crystal(long, 0.17 + roll() * 0.13, i + 3, 5, 0.42), MOSSY, { at: spot, to: [out[0] * 0.95, 0.9 - k * 0.25, out[2] * 0.75 + roll() * 0.2], turn: [0, roll() * 6, 0] });
  }
  for (let i = 0; i < 12; i++) { // cushions of moss
    const a = i * 2.4, r = 0.45 + (i % 4) * 0.24;
    c.add('torso', rock(0.26 + roll() * 0.12, 0.16, 0.24, i + 40, 14), topped(plain(0x4c6b2c), 0x6d9238, 0xb4d95c, 0, 1), { at: [cos(a) * r * 1.3, 3.85 - r * 0.42, 0.45 + sin(a) * r * 0.75] });
  }
  for (const [x, y, way, long, seed] of [[-0.55, 0.3, 2.4, 0.9, 1], [0.6, 0.25, 0.6, 0.95, 2], [0.1, -0.5, -1.4, 0.6, 3]] as const)
    c.draw('torso', { on: [chest, hump], lines: crack(x, y, way, long, seed), width: 0.055, at: [0, 2.95, -0.3], out: [0, 0.15, -1] }, glowing, 'glow');
  c.draw('torso', { on: [hump], lines: [...crack(-0.5, 0, 2, 1.1, 7), ...crack(0.4, 0.2, 0.4, 1.2, 8), ...crack(0, -0.2, -1.5, 0.8, 9)], width: 0.07, at: [0, 3.2, 0.6], out: [0, 0.35, 1] }, glowing, 'glow');

  // What its makers gave it: a collar of gold, and their sign on its chest.
  const collar: Line[] = [[[-0.98, 0.5], [-0.45, 0.14], [0, -0.2], [0.45, 0.14], [0.98, 0.5]], [[-0.82, 0.62], [-0.38, 0.3], [0, 0.04], [0.38, 0.3], [0.82, 0.62]]];
  c.draw('torso', { on: [chest], lines: collar, width: 0.085, at: [0, 2.72, -0.6], out: [0, 0.1, -1], lift: 0.03 }, GOLD, 'trim');
  c.add('torso', plate([[0, 0.36], [0.27, 0], [0, -0.42], [-0.27, 0]], 0.12), GOLD, { at: [0, 2.6, -1.0], turn: [0.12, 0, 0] }, 'trim');
  c.add('torso', plate([[0, 0.24], [0.17, 0], [0, -0.28], [-0.17, 0]], 0.1), plain(0x1c2a30), { at: [0, 2.6, -1.09], turn: [0.12, 0, 0] }, 'trim');
  c.add('torso', new THREE.OctahedronGeometry(0.1).scale(0.8, 1.3, 0.6), plain(0xdfff9a, 0.3), { at: [0, 2.6, -1.18] }, 'glow');
  c.add('hips', plate([[-0.62, 0.12], [0.62, 0.12], [0.5, -0.14], [0, -0.24], [-0.5, -0.14]], 0.12, 0.5), STRAP, { at: [0, 1.72, -0.56] }, 'trim');
  c.add('hips', plate([[-0.16, 0.16], [0.16, 0.16], [0.16, -0.16], [-0.16, -0.16]], 0.06), GOLD, { at: [0, 1.66, -0.7], turn: [0, 0, PI / 4] }, 'trim');
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) c.add('hips', plate([[-0.15, 0], [0.15, 0], [0.11, -0.62 + i * 0.09], [-0.09, -0.7 + i * 0.09]], 0.03), shaded(0x1f3a26, 0x3d6b40, 0x5f9457), { at: [side * (0.36 + i * 0.16), 1.62, -0.5 + i * 0.2], turn: [0.08, side * (0.35 + i * 0.35), side * 0.05] });

  head(c, glowing);
  for (const side of [-1, 1] as const) { arm(c, side, glowing); leg(c, side, glowing); }

  // Flowers have grown over it.
  const bunch = (on: string, at: Spot, n: number, wide: number) => {
    for (let i = 0; i < n; i++) {
      const spot: Spot = [at[0] + (roll() - 0.5) * wide, at[1] + (roll() - 0.3) * wide * 0.45, at[2] + (roll() - 0.5) * wide * 0.7];
      c.add(on, new THREE.OctahedronGeometry(0.06 + roll() * 0.045), plain(PINK[i % 3], 0.3), { at: spot, turn: [roll() * 3, roll() * 3, 0] }, 'trim');
      if (i % 3 === 0) c.add(on, blade(0.24, 0.12, { bend: 0.1 }), blend([[0, 0x3e6b34], [1, 0x7fae4c]]), { at: spot, turn: [roll() * 2 - 1, roll() * 6, roll() * 2 - 1] }, 'trim');
    }
  };
  bunch('torso', [-0.85, 3.88, -0.1], 24, 0.75);
  bunch('torso', [0.7, 3.8, -0.15], 16, 0.55);
  bunch('foreL', [-2.2, 2.0, -0.55], 13, 0.45);
  bunch('foreR', [2.3, 1.6, -0.5], 9, 0.35);
  bunch('legR', [0.8, 0.62, -0.42], 7, 0.3);
  return c.build();
}

/** A lean, horned skull of rock, set low between the shoulders. */
function head(c: Clay, glowing: Paint) {
  const on = 'head';
  c.add('torso', rock(0.5, 0.42, 0.5, 21, 16), DARKER, { at: [0, 3.1, -0.65] });
  const skull = c.add(on, rock(0.42, 0.4, 0.5, 23, 22), DARK, { at: [0, 3.36, -1.02] });
  c.add(on, plate([[-0.24, 0.34], [0.24, 0.34], [0.19, -0.18], [0.1, -0.4], [-0.1, -0.4], [-0.19, -0.18]], 0.26, 0.3), DARK, { at: [0, 3.18, -1.38], turn: [-0.42, 0, 0] }); // the long face
  c.add(on, plate([[0, 0.5], [0.1, 0.3], [0.045, -0.3], [-0.045, -0.3], [-0.1, 0.3]], 0.1, 0.1), PALE, { at: [0, 3.32, -1.58], turn: [-0.42, 0, 0] }); // the ridge of its nose
  c.add(on, rock(0.22, 0.13, 0.24, 27, 14), DARKER, { at: [0, 2.8, -1.28] }); // the jaw
  for (const side of [-1, 1]) {
    c.add(on, plate([[-0.24, 0.02], [0.02, 0.13], [0.3, 0.2], [0.24, 0.02], [-0.02, -0.07]].map(([x, y]) => [x * side, y] as [number, number]), 0.1, 0.12), DARK, { at: [side * 0.25, 3.44, -1.46], turn: [-0.3, side * -0.35, side * 0.32] }); // a heavy brow
    c.add(on, new THREE.OctahedronGeometry(0.12).scale(1.45, 0.42, 0.5), blend([[0, GREEN], [1, 0xf4ffd0]], 0), { at: [side * 0.225, 3.31, -1.5], turn: [0, side * -0.35, side * 0.42] }, 'glow');
    for (let i = 0; i < 4; i++) // horns of rock, swept back
      c.add(on, crystal(0.95 - i * 0.16, 0.13 - i * 0.015, 31 + i, 5, 0.3), i % 2 ? MOSSY : DARK, { at: [side * (0.24 + i * 0.05), 3.62 - i * 0.19, -1.0 + i * 0.05], to: [side * (0.5 + i * 0.28), 0.75 - i * 0.24, 0.85] });
    for (let i = 0; i < 3; i++) c.add(on, crystal(0.42 - i * 0.07, 0.085, 41 + i, 5, 0.25), DARK, { at: [side * (0.33 - i * 0.02), 3.12 - i * 0.12, -1.18 - i * 0.06], to: [side * 0.8, -0.7, 0.15] }); // along the cheek
    c.add(on, crystal(0.2, 0.05, 45, 4, 0.2), PALE, { at: [side * 0.1, 2.86, -1.5], to: [side * 0.1, 1, -0.2] }); // a tusk
  }
  for (let i = 0; i < 7; i++) c.add(on, crystal(0.62 - Math.abs(i - 3) * 0.1, 0.1, 51 + i, 5, 0.3), i % 2 ? DARK : DARKER, { at: [(i - 3) * 0.1, 2.82, -1.2 + Math.abs(i - 3) * 0.06], to: [(i - 3) * 0.12, -1, -0.12] }); // a beard of stone
  c.draw(on, { on: [skull], lines: [...crack(-0.1, 0.05, 1.9, 0.4, 5, 0), ...crack(0.16, 0.1, 1.2, 0.4, 6, 0)], width: 0.035, at: [0, 3.42, -1.2], out: [0, 0.5, -1] }, glowing, 'glow');
}

/** An arm that is mostly forearm: dark rock above, then a great block of carved, pale stone, straps, and a fist. */
function arm(c: Clay, side: -1 | 1, glowing: Paint) {
  const [upper, fore] = side < 0 ? ['armL', 'foreL'] : ['armR', 'foreR'], out = (x: number, y: number, z: number): Spot => [side * x, y, z];
  // The shoulder, still in its carved stone.
  const pad = c.add(upper, rock(0.74, 0.56, 0.72, side + 60, 26, 2.8), PALE, { at: out(1.66, 3.3, -0.1), turn: [0, 0, side * -0.35] });
  c.draw(upper, { on: [pad], lines: [swirl(-0.12, 0.05, 0.32, 1.8, 0, side), swirl(0.34, -0.12, 0.2, 1.4, 2, -side), swirl(-0.38, -0.2, 0.17, 1.3, 1, side)], width: 0.05, at: out(1.75, 3.3, -0.4), out: out(0.35, 0.3, -1) }, CARVED);
  c.draw(upper, { on: [pad], lines: [swirl(0, 0, 0.36, 1.8, 1, -side), swirl(0.4, 0.05, 0.18, 1.3)], width: 0.05, at: out(1.9, 3.3, 0), out: out(1, 0.25, 0.1) }, CARVED);
  for (let i = 0; i < 4; i++) c.add(upper, crystal(0.55 + (i % 2) * 0.32, 0.15, 63 + i * side, 5, 0.4), MOSSY, { at: out(1.62 + i * 0.13, 3.6 - i * 0.08, 0.3 - i * 0.05), to: out(0.45 + i * 0.22, 0.9, 0.5) });
  const bicep = c.add(upper, rock(0.44, 0.62, 0.44, side + 70, 20), DARK, { at: out(1.88, 2.5, -0.05), turn: [0, 0, side * 0.22] });
  c.draw(upper, { on: [bicep], lines: crack(-0.1, 0.25, -1.4, 0.7, 12 + side, 1), width: 0.05, at: out(1.88, 2.5, -0.3), out: out(0.3, 0, -1) }, glowing, 'glow');
  c.add(fore, rock(0.4, 0.36, 0.4, side + 74, 16), DARKER, { at: out(2.0, 1.98, -0.05) });
  for (let i = 0; i < 3; i++) c.add(fore, crystal(0.55 - i * 0.1, 0.13, 76 + i, 5, 0.35), DARK, { at: out(2.2, 2.0 - i * 0.2, 0.2 + i * 0.06), to: out(0.6, 0.6, 1) }); // the elbow

  const block = c.add(fore, rock(0.62, 0.72, 0.62, side + 80, 30, 3.6), PALE, { at: out(2.1, 1.42, -0.18), turn: [0.18, 0, side * -0.05] });
  c.draw(fore, { on: [block], lines: [swirl(-0.12, 0.24, 0.27, 1.8, 0, side), swirl(0.26, -0.04, 0.24, 1.7, 3, -side), swirl(-0.24, -0.24, 0.2, 1.5, 1, side), [[-0.45, 0.5], [-0.1, 0.56], [0.3, 0.42], [0.48, 0.2]]], width: 0.05, at: out(2.1, 1.45, -0.6), out: out(0.15, 0.1, -1) }, CARVED);
  c.draw(fore, { on: [block], lines: [swirl(0, 0.16, 0.34, 2, 1, -side), swirl(-0.3, -0.28, 0.2, 1.4), swirl(0.32, -0.26, 0.18, 1.4)], width: 0.05, at: out(2.5, 1.45, -0.18), out: out(1, 0.1, 0) }, CARVED);
  c.draw(fore, { on: [block], lines: [swirl(0, 0.1, 0.32, 1.9, 1, side)], width: 0.05, at: out(1.7, 1.45, -0.18), out: out(-1, 0.1, -0.2) }, CARVED);
  const cuff = (y: number, r: number, paint: Paint, wide: number) => c.add(fore, tube(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * PI * 2; return new THREE.Vector3(side * 2.12 + sin(a) * r, y + cos(a) * 0.05, -0.3 + cos(a) * r); })), { rings: 14, sides: 4, up: [0, 1, 0], flat: 1, radius: (_, a) => (Math.abs(cos(a)) > 0.5 ? wide : 0.05) }), paint, {}, 'trim');
  cuff(1.9, 0.53, NAVY, 0.075);
  cuff(0.98, 0.6, STRAP, 0.1);
  // The fist: a block with four great fingers folded down and a thumb, gold at the knuckles.
  const hand = c.add(fore, rock(0.62, 0.42, 0.56, side + 90, 26, 4), DARK, { at: out(2.12, 0.78, -0.38), turn: [0.15, 0, 0] });
  c.draw(fore, { on: [hand], lines: crack(-0.2, 0.1, 0.1, 0.7, 20 + side, 1), width: 0.045, at: out(2.12, 0.85, -0.6), out: out(0, 0.55, -1) }, glowing, 'glow');
  for (let i = 0; i < 4; i++) {
    const x = 2.12 + (i - 1.5) * 0.3, long = 0.02 * (i % 2);
    c.add(fore, rock(0.155, 0.22, 0.2, 94 + i, 14, 5), DARK, { at: out(x, 0.74 + long, -0.94), turn: [0.5, 0, 0] });
    c.add(fore, rock(0.15, 0.26, 0.17, 98 + i, 14, 5), DARKER, { at: out(x, 0.36 + long, -0.98), turn: [-0.12, 0, 0] });
    c.add(fore, rock(0.165, 0.055, 0.2, 102 + i, 12, 5), GOLD, { at: out(x, 0.56 + long, -0.98), turn: [0.2, 0, 0] }, 'trim');
  }
  c.add(fore, rock(0.16, 0.34, 0.18, 106, 14, 4), DARK, { at: out(1.5, 0.6, -0.62), turn: [0.3, 0, side * -0.25] });
  c.add(fore, rock(0.3, 0.1, 0.24, 108, 12), topped(plain(0x4c6b2c), 0x6d9238, 0xb4d95c, 0, 1), { at: out(2.3, 1.16, -0.52) });
}

function leg(c: Clay, side: -1 | 1, glowing: Paint) {
  const on = side < 0 ? 'legL' : 'legR', out = (x: number, y: number, z: number): Spot => [side * x, y, z];
  const thigh = c.add(on, rock(0.42, 0.5, 0.46, side + 110, 20), DARKER, { at: out(0.7, 1.12, 0) });
  c.draw(on, { on: [thigh], lines: crack(0, 0.2, -1.5, 0.5, 30 + side, 0), width: 0.045, at: out(0.7, 1.12, -0.2), out: out(0.3, 0, -1) }, glowing, 'glow');
  const shin = c.add(on, rock(0.46, 0.44, 0.46, side + 114, 24, 3.4), PALE, { at: out(0.78, 0.58, -0.04) });
  c.draw(on, { on: [shin], lines: [swirl(0, 0.02, 0.26, 1.8, 0, side), swirl(0.28, -0.16, 0.13, 1.3)], width: 0.045, at: out(0.8, 0.6, -0.3), out: out(0.2, 0.1, -1) }, CARVED);
  c.add(on, crystal(0.4, 0.13, 118, 5, 0.35), DARK, { at: out(0.8, 0.85, -0.36), to: out(0.15, 0.8, -0.6) }); // the knee
  c.add(on, rock(0.5, 0.2, 0.58, side + 120, 20, 3.4), DARK, { at: out(0.8, 0.2, -0.14) });
  for (let i = 0; i < 3; i++) c.add(on, rock(0.15, 0.13, 0.2, 124 + i, 12, 4), DARKER, { at: out(0.8 + (i - 1) * 0.3, 0.13, -0.68) });
}
