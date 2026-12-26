import * as THREE from 'three';
import { breathOf } from '../../game/golem';
import { Pace, ease, settle, type BossFrame, type BossView } from './boss';
import { Clay, Strands, blend, crack, crystal, curve, dice, horn, icy, lit, loop, plain, plate, rock, shaded, swirl, tube, type Line, type Paint, type Spot } from './clay';

const { sin, cos, PI, max } = Math;
const STEEL = shaded(0x284684, 0x5c98cc, 0xc4eafa), DEEP = shaded(0x1c2e6c, 0x3a66a4, 0x7cb4dc), ICE = icy(0x1c68a8, 0x58bfe8, 0xe9ffff), PALE = shaded(0x4f7f9f, 0x9cc9de, 0xeafaff);
const GOLD = plain(0xe9b860, 0.3), HORN = blend([[0, 0x1c2a60], [0.6, 0x34609c], [1, 0xb4e6f8]]), IRON = shaded(0x2c3036, 0x6d747c, 0xb9c1c6), LIGHT = blend([[0, 0x9ff6ff], [1, 0xffffff]], 0);

/** The frost titan: a horned giant of dark ice in broken plates, with a crown of great crystals growing from its back, claws of ice, and gold that binds it. About 6.6 units tall, facing -z. */
export class TitanView implements BossView {
  readonly root = new THREE.Group();
  readonly body: THREE.Group;
  readonly skin: THREE.MeshLambertMaterial;
  private readonly made = sculpt();
  private readonly bands: Strands;
  private readonly pose = { lean: 0, twist: 0, left: 0, right: 0, spread: 0, bend: 0, drop: 0, legL: 0, legR: 0, nod: 0, jaw: 0, limp: 0 };
  private readonly pace = new Pace();
  private stride = 0;
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly mouth = new THREE.Vector3();

  constructor() {
    this.body = this.made.root;
    this.skin = this.made.skin;
    const gold = new THREE.Color(0xffe9b0), dark = new THREE.Color(0xe2ab50);
    this.bands = new Strands(2, 46, 4, lit(), (_, t, round, to) => { to.copy(gold).lerp(dark, 0.5 + 0.5 * sin(t * 26 + round * 3)); });
    this.body.add(this.bands.mesh);
    this.root.add(this.body);
  }

  draw({ g, dt, clock, warned, flinch, won, paused, spells }: BossFrame): void {
    const speed = this.pace.of(g, dt), walk = Math.min(1, speed / 2), fast = speed > 5;
    this.stride += dt * (fast ? 11 : 3.9);
    const step = sin(this.stride) * walk, breath = sin(clock * 1.4), striking = g.state === 'attack', warning = g.state === 'warn';
    const to = { lean: 0.05 + breath * 0.015, twist: step * 0.1, left: 0.05 + step * 0.3, right: 0.05 - step * 0.3, spread: 0.16 + breath * 0.02, bend: 0.25, drop: 0, legL: -step * 0.5, legR: step * 0.5, nod: 0.05, jaw: 0.12, limp: 0 };
    if (won) Object.assign(to, { lean: 0.85, drop: 1.75, left: 0.3, right: 0.5, spread: 0.35, bend: 0.3, nod: 0.6, legL: -1.25, legR: 0.95, jaw: 0.3, limp: 1 });
    else if (g.state === 'held') Object.assign(to, { left: 1.2, right: 1.2, spread: 0.9, bend: 0.8, lean: sin(clock * 9) * 0.14, nod: -0.4, jaw: 0.6 });
    else if (g.attack === 'slam') Object.assign(to, warning
      ? { left: 2.8 + sin(clock * 30) * 0.03, right: 2.8, spread: 0.12, bend: 0.45, lean: -0.28, nod: 0.3, jaw: 0.3 }
      : { left: 1.1, right: 1.1, spread: 0, bend: 0, lean: 0.95, drop: 0.7, nod: -0.5, jaw: 0.6, legL: -0.5, legR: 0.5 });
    else if (g.attack === 'throw') Object.assign(to, warning
      ? { right: 2.5, left: 0.7, twist: -0.6, lean: -0.15, bend: 0.9, spread: 0.5 }
      : { right: 0.9, left: -0.5, twist: 0.65, lean: 0.35, bend: 0.05, spread: 0.3, jaw: 0.5 });
    else if (g.attack === 'breath') Object.assign(to, warning
      ? { left: -0.5, right: -0.5, spread: 0.95, bend: 0.7, lean: -0.26, nod: -0.25, jaw: 0.2 + warned * 0.3 } // chest out, arms wide, drawing a breath
      : { left: 0.5, right: 0.5, spread: 0.6, bend: 0.8, lean: 0.55, nod: 0.05, jaw: 0.75 });
    else if (g.attack === 'charge') {
      const scrape = warning ? sin(clock * 9) : 0;
      Object.assign(to, { lean: 0.75, left: -0.6 + step * 0.4, right: -0.6 - step * 0.4, spread: 0.45, bend: 0.7, drop: 0.35, nod: -0.15 }, warning && { legL: 0.2, legR: scrape * 0.6 }); // horns first
    }
    settle(this.pose, to, ease(striking ? 20 : won ? 3.5 : 8, dt));

    const { bone, glow } = this.made, p = this.pose;
    this.body.position.set(g.x, 0, g.z);
    this.body.rotation.y = -g.angle;
    bone.hips.position.y = 2.75 - p.drop + Math.abs(step) * 0.1 + breath * 0.02;
    bone.torso.rotation.set(-p.lean + flinch * 0.14, p.twist, step * 0.05);
    bone.head.rotation.set(-p.nod + p.lean * 0.6 + sin(clock * 0.8) * 0.03, sin(clock * 0.55) * 0.1 - p.twist * 0.6, 0);
    bone.jaw.rotation.x = -p.jaw;
    bone.armL.rotation.set(p.left, 0, -p.spread);
    bone.armR.rotation.set(p.right, 0, p.spread);
    bone.foreL.rotation.x = bone.foreR.rotation.x = p.bend;
    bone.legL.rotation.x = p.legL;
    bone.legR.rotation.x = p.legR;
    bone.shinL.rotation.x = -max(0, p.legL * 0.6) - max(0, -p.legL) * p.limp;
    bone.shinR.rotation.x = -max(0, p.legR * 0.6);
    bone.skirt.rotation.x = p.lean * 0.35 + sin(clock * 1.6) * 0.03 + walk * 0.12;

    glow.color.setScalar(won ? 0.25 : 0.82 + sin(clock * 2.4) * 0.1 + warned * 0.25);
    this.wind(clock, p.limp);
    if (g.attack === 'breath' && striking && !paused && !won) {
      bone.head.localToWorld(this.mouth.set(0, 0, -1));
      spells.flame(this.mouth, g.angle, breathOf(g.boss).range, dt, { colors: [0x8fdcff, 0xffffff], spread: 0.9 });
    }
  }

  /** Two bands of gold that float round it. They sink to the ground once it falls. */
  private wind(clock: number, limp: number) {
    for (let i = 0; i < 2; i++) this.bands.lay(i, (t, to) => {
      const a = (i ? -1 : 1) * (t * PI * 2 * 1.35 + clock * 0.22) + i * 2, far = 1.75 + sin(t * 9 + clock * 0.8 + i) * 0.35 + (t - 0.5) ** 2 * 2.6, high = 0.7 + (i ? 1 - t : t) * 4.9 + sin(t * 11 - clock * 1.1 + i * 2) * 0.32;
      to.set(sin(a) * far, high * (1 - limp) + 0.07, cos(a) * far * 0.85);
    }, t => [0.055 * Math.min(1, t * 9, (1 - t) * 9) + 0.003, 0.012], this.up);
    this.bands.done();
  }
}

function sculpt() {
  const c = new Clay({
    hips: { at: [0, 2.75, 0] }, torso: { at: [0, 3.0, 0.05], on: 'hips' }, head: { at: [0, 5.05, -0.35], on: 'torso' }, jaw: { at: [0, 5.2, -0.72], on: 'head' }, skirt: { at: [0, 2.8, 0], on: 'hips' },
    armL: { at: [-1.35, 4.65, 0.05], on: 'torso' }, armR: { at: [1.35, 4.65, 0.05], on: 'torso' }, foreL: { at: [-1.85, 3.35, 0.05], on: 'armL' }, foreR: { at: [1.85, 3.35, 0.05], on: 'armR' },
    legL: { at: [-0.62, 2.7, 0], on: 'hips' }, legR: { at: [0.62, 2.7, 0], on: 'hips' }, shinL: { at: [-0.8, 1.4, -0.05], on: 'legL' }, shinR: { at: [0.8, 1.4, -0.05], on: 'legR' },
  });
  const roll = dice(23);

  // The trunk: a broad chest that narrows to the waist, all in plates.
  c.add('hips', rock(0.72, 0.42, 0.55, 3, 20, 3), DEEP, { at: [0, 2.75, 0] });
  const belly = c.add('torso', rock(0.68, 0.62, 0.5, 4, 22, 3), DEEP, { at: [0, 3.35, 0] });
  const chest = c.add('torso', rock(1.2, 0.72, 0.78, 6, 28, 2.7), STEEL, { at: [0, 4.35, -0.02] });
  for (const side of [-1, 1]) {
    c.add('torso', plate([[0.04, 0.42], [0.95, 0.5], [1.05, 0.05], [0.5, -0.38], [0.04, -0.3]].map(([x, y]) => [x * side, y] as [number, number]), 0.24, 0.3), STEEL, { at: [0, 4.4, -0.62], turn: [0.12, side * -0.22, 0] });
    for (let i = 0; i < 3; i++) c.add('torso', plate([[0.03, 0.14], [0.46 - i * 0.07, 0.16], [0.4 - i * 0.07, -0.08], [0.03, -0.14]].map(([x, y]) => [x * side, y] as [number, number]), 0.12, 0.2), i % 2 ? DEEP : STEEL, { at: [0, 3.72 - i * 0.3, -0.42 + i * 0.03], turn: [-0.08, side * -0.25, 0] });
  }
  const front = [chest, belly];
  c.add('torso', new THREE.OctahedronGeometry(0.26).scale(0.8, 1.45, 0.55), ICE, { at: [0, 4.38, -0.98] }, 'glow'); // the heart of ice
  c.add('torso', tube(new THREE.CatmullRomCurve3(loop(0, 0, 0.46, 4).slice(0, 4).map(([x, y]) => new THREE.Vector3(x * 0.8, y, 0)), true, 'catmullrom', 0), { rings: 24, sides: 4, radius: () => 0.035 }), GOLD, { at: [0, 4.38, -0.93] }, 'trim');

  // The gold that was drawn on it.
  const rays: Line[] = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * PI * 2; return [[sin(a) * 0.27, cos(a) * 0.27], [sin(a) * 0.36, cos(a) * 0.36]]; });
  c.draw('torso', { on: front, lines: [loop(0, 0, 0.14), loop(0, 0, 0.23), ...rays], width: 0.03, at: [0, 3.4, -0.4], out: [0, 0, -1], lift: 0.19 }, GOLD, 'glow');
  const curls = (side: number): Line[] => [swirl(side * 0.5, 0.18, 0.2, 1.5, side > 0 ? PI : 0, side), swirl(side * 0.82, 0.3, 0.13, 1.3, 1, -side), [[side * 0.26, 0.42], [side * 0.6, 0.46], [side * 0.95, 0.36]], [[side * 0.2, -0.3], [side * 0.45, -0.12], [side * 0.82, 0.02], [side * 1.0, 0.16]], swirl(side * 0.62, -0.1, 0.09, 1.2)];
  c.draw('torso', { on: [chest], lines: [...curls(1), ...curls(-1)], width: 0.03, at: [0, 4.35, -0.5], out: [0, 0.05, -1], lift: 0.27 }, GOLD, 'glow');

  // A crown of crystals from its back, each taller than a wizard.
  for (let i = 0; i < 15; i++) {
    const a = ((i - 7) / 7) * 1.25, big = 1 - Math.abs(i - 7) / 10, long = 1.5 + big * 2.0 + roll() * 0.6 - (i % 2) * 0.6;
    c.add('torso', crystal(long, 0.2 + big * 0.2, i + 5, 6, 0.6), ICE, { at: [sin(a) * 0.95, 4.3 + cos(a) * 0.35, 0.5 + (i % 2) * 0.18], to: [sin(a) * 1.15, cos(a) * 0.95 + 0.12, 0.42 + roll() * 0.2] }, i % 3 ? 'skin' : 'glow');
  }
  for (let i = 0; i < 12; i++) c.add('torso', crystal(0.5 + roll() * 0.5, 0.12, i + 31, 5), ICE, { at: [(roll() - 0.5) * 1.7, 3.7 + roll() * 0.9, 0.55], to: [(roll() - 0.5) * 1.4, roll() * 0.8, 1] });

  head(c);
  for (const side of [-1, 1] as const) { arm(c, side); leg(c, side); }

  // A torn skirt of long plates, with gold along it.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * PI * 2, wide = i === 0 ? 0.34 : 0.27, long = i === 0 ? 1.55 : 1.0 + (i % 3) * 0.28, face = Math.abs(a) < 0.01;
    const shape: [number, number][] = [[-wide, 0.1], [wide, 0.1], [wide * 1.15, -long * 0.7], [wide * 0.3, -long], [-wide * 0.2, -long * 0.86], [-wide * 1.05, -long * 0.74]];
    const piece = c.add('skirt', plate(shape, 0.1, 0.05), i % 2 ? DEEP : STEEL, { at: [sin(a) * 0.66, 2.75, -cos(a) * 0.52] });
    if (face) c.draw('skirt', { on: [piece], lines: [swirl(0, -0.3, 0.16, 1.6), swirl(0.05, -0.75, 0.13, 1.4, 1, -1), [[-0.24, 0.02], [-0.27, -1.0], [0.05, -1.4], [0.3, -1.0], [0.24, 0.02]]], width: 0.028, at: [0, 2.75, -0.6], out: [0, 0, -1] }, GOLD, 'glow');
  }

  // Swords of those who came before, still stuck in it.
  const sword = (at: Spot, to: Spot, turn: number) => {
    const part = (shape: THREE.BufferGeometry, paint: Paint, y: number) => c.add('torso', shape.translate(0, y, 0), paint, { at, to, turn: [0, turn, 0] }, 'trim');
    part(new THREE.BoxGeometry(0.16, 0.9, 0.045), IRON, 0.35);
    part(new THREE.BoxGeometry(0.62, 0.09, 0.1), IRON, 0.84);
    part(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 6), shaded(0x3a2418, 0x6d4630, 0x96694a), 1.12);
    part(new THREE.TorusGeometry(0.13, 0.04, 5, 10), IRON, 1.48);
  };
  sword([0.95, 4.75, -0.25], [0.5, 0.9, -0.42], 0.4);
  sword([-0.62, 3.5, -0.35], [-0.95, 0.25, -0.75], 0.9);
  sword([-0.75, 4.85, 0.35], [-0.55, 0.9, 0.3], 0.2);
  return c.build();
}

/** A helm of ice that ends in a point, with a crest, two long curved horns, and light behind its eyes and teeth. */
function head(c: Clay) {
  const on = 'head';
  c.add('torso', rock(0.4, 0.4, 0.4, 41, 16), DEEP, { at: [0, 4.95, -0.18] });
  const skull = c.add(on, rock(0.42, 0.44, 0.46, 43, 22), STEEL, { at: [0, 5.42, -0.45] });
  c.add(on, plate([[0, 0.62], [0.2, 0.3], [0.13, -0.12], [0, -0.42], [-0.13, -0.12], [-0.2, 0.3]], 0.2, 0.2), PALE, { at: [0, 5.48, -0.86], turn: [-0.14, 0, 0] }); // the face plate
  c.add(on, crystal(0.95, 0.17, 45, 6, 0.4), ICE, { at: [0, 5.7, -0.62], to: [0, 1, 0.12] }); // the crest
  for (const side of [-1, 1]) {
    c.add(on, plate([[0.03, 0.12], [0.44, 0.34], [0.4, 0.1], [0.12, -0.04]].map(([x, y]) => [x * side, y] as [number, number]), 0.12, 0.16), DEEP, { at: [side * 0.06, 5.5, -0.88], turn: [-0.1, side * -0.4, 0] }); // the brow
    c.add(on, new THREE.OctahedronGeometry(0.11).scale(1.5, 0.42, 0.5), LIGHT, { at: [side * 0.21, 5.46, -0.87], turn: [0, side * -0.4, side * 0.5] }, 'glow');
    c.add(on, plate([[0.02, 0.3], [0.3, 0.26], [0.34, -0.1], [0.12, -0.44]].map(([x, y]) => [x * side, y] as [number, number]), 0.12, 0.2), STEEL, { at: [side * 0.12, 5.2, -0.72], turn: [0.1, side * -0.75, 0] }); // the cheek
    const bent = horn(curve([0, 0, 0], [side * 0.42, 0.12, 0.05], [side * 0.86, 0.55, 0], [side * 0.92, 1.15, -0.12], [side * 0.62, 1.72, -0.28], [side * 0.5, 2.0, -0.36]), 0.19, { ridges: 9, rings: 26, sides: 7, blunt: 0.8 });
    c.add(on, bent, HORN, { at: [side * 0.3, 5.62, -0.4] });
    for (const [t, r] of [[0.16, 0.2], [0.34, 0.17]]) { // gold round the horns
      const at = new THREE.Vector3(side * 0.42, 0.12, 0.05).lerp(new THREE.Vector3(side * 0.88, 0.62, 0), (t - 0.16) * 3.4);
      c.add(on, new THREE.TorusGeometry(r, 0.035, 5, 10).rotateX(PI / 2), GOLD, { at: [side * 0.3 + at.x, 5.62 + at.y, -0.4 + at.z], to: t < 0.2 ? [side, 0.4, 0] : [side * 0.6, 1, 0] }, 'trim');
    }
    for (let i = 0; i < 3; i++) c.add(on, crystal(0.62 - i * 0.12, 0.1, 51 + i, 5, 0.4), i % 2 ? STEEL : ICE, { at: [side * 0.36, 5.5 - i * 0.18, -0.35], to: [side * 1, 0.25 - i * 0.35, 0.45] }); // spikes at the jaw line
  }
  c.draw(on, { on: [skull], lines: [[[0, 0.34], [0, 0.12]]], width: 0.03, at: [0, 5.5, -0.7], out: [0, 0.3, -1], lift: 0.03 }, GOLD, 'glow');
  // The jaw hangs on its own joint, with light behind the teeth.
  c.add(on, new THREE.IcosahedronGeometry(0.2, 1).scale(1.1, 0.6, 0.8), LIGHT, { at: [0, 5.1, -0.68] }, 'glow');
  c.add('jaw', plate([[-0.24, 0.12], [0.24, 0.12], [0.13, -0.16], [0, -0.32], [-0.13, -0.16]], 0.16, 0.22), DEEP, { at: [0, 4.98, -0.72], turn: [0.35, 0, 0] });
  for (let i = 0; i < 6; i++) {
    c.add(on, crystal(0.17 + (i % 2) * 0.06, 0.035, 61 + i, 4, 0.3), plain(0xf2ffff), { at: [(i - 2.5) * 0.075, 5.2, -0.9 + Math.abs(i - 2.5) * 0.03], to: [0, -1, 0] }, 'trim');
    c.add('jaw', crystal(0.14 + (i % 2) * 0.06, 0.035, 71 + i, 4, 0.3), plain(0xf2ffff), { at: [(i - 2.5) * 0.07, 5.0, -0.9 + Math.abs(i - 2.5) * 0.03], to: [0, 1, 0] }, 'trim');
  }
}

function arm(c: Clay, side: -1 | 1) {
  const [upper, fore] = side < 0 ? ['armL', 'foreL'] : ['armR', 'foreR'], out = (x: number, y: number, z: number): Spot => [side * x, y, z];
  c.add(upper, rock(0.5, 0.42, 0.48, side + 80, 20, 2.6), STEEL, { at: out(1.45, 4.62, 0) });
  for (let i = 0; i < 3; i++) c.add(upper, plate([[-0.38, 0.1], [0, 0.46], [0.42, 0.1], [0.2, -0.3], [-0.2, -0.3]], 0.3, 0.3), i % 2 ? DEEP : STEEL, { at: out(1.5 + i * 0.12, 4.98 - i * 0.24, -0.12), turn: [-0.5, side * -0.6, side * -(0.5 + i * 0.22)], size: 1.05 - i * 0.12 }); // layers of the shoulder plate
  for (let i = 0; i < 6; i++) c.add(upper, crystal(1.05 - i * 0.1 + (i % 2) * 0.25, 0.15, 83 + i * side, 5, 0.5), i % 2 ? STEEL : ICE, { at: out(1.35 + i * 0.1, 4.9 - i * 0.08, 0.12 + (i % 3) * 0.12 - 0.1), to: out(0.55 + i * 0.2, 1.0 - i * 0.16, 0.2 - (i % 3) * 0.2) });
  const bicep = c.add(upper, rock(0.34, 0.62, 0.34, side + 90, 18), DEEP, { at: out(1.68, 3.95, 0.02), turn: [0, 0, side * 0.32] });
  c.draw(upper, { on: [bicep], lines: [loop(0, 0.12, 0.13), swirl(0, -0.2, 0.12, 1.4)], width: 0.028, at: out(1.7, 3.95, -0.2), out: out(0.25, 0, -1) }, GOLD, 'glow');
  // The forearm flares into a jagged sleeve of ice.
  c.add(fore, rock(0.3, 0.28, 0.3, side + 94, 14), DEEP, { at: out(1.86, 3.34, 0.05) });
  c.add(fore, crystal(1.05, 0.16, 96, 5, 0.4), ICE, { at: out(1.95, 3.25, 0.18), to: out(0.42, 0.95, 0.75) }); // the elbow blade
  const sleeve = c.add(fore, rock(0.42, 0.72, 0.42, side + 98, 24, 2.8), STEEL, { at: out(1.98, 2.68, -0.04), turn: [0.06, 0, side * 0.08] });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; c.add(fore, crystal(0.72 + (i % 2) * 0.32, 0.15, 101 + i, 5, 0.5), i % 2 ? ICE : STEEL, { at: [side * 1.98 + sin(a) * 0.32, 2.62, -0.04 + cos(a) * 0.32], to: [sin(a) * 0.55, 0.95, cos(a) * 0.55] }); }
  c.draw(fore, { on: [sleeve], lines: [swirl(-0.05, 0.2, 0.17, 1.6, 0, side), swirl(0.06, -0.18, 0.14, 1.4, 2, -side), [[-0.2, 0.5], [0, 0.42], [0.2, 0.5]]], width: 0.028, at: out(1.98, 2.68, -0.3), out: out(0.1, 0, -1) }, GOLD, 'glow');
  // A hand with claws of clear ice as long as an arm.
  c.add(fore, rock(0.34, 0.28, 0.32, side + 110, 18, 3), DEEP, { at: out(2.04, 1.92, -0.1) });
  for (let i = 0; i < 4; i++) {
    const x = 2.04 + (i - 1.5) * 0.19;
    c.add(fore, rock(0.1, 0.2, 0.12, 112 + i, 12, 3), DEEP, { at: out(x, 1.7, -0.28), turn: [0.35, 0, 0] });
    c.add(fore, crystal(0.82 - Math.abs(i - 1.5) * 0.1, 0.1, 116 + i, 5, 0.38), ICE, { at: out(x, 1.58, -0.33), to: out((i - 1.5) * 0.12, -1, -0.18) }, i % 2 ? 'glow' : 'skin');
  }
  c.add(fore, crystal(0.6, 0.09, 121, 5, 0.38), ICE, { at: out(1.72, 1.78, -0.2), to: out(-0.45, -1, -0.35) });
}

function leg(c: Clay, side: -1 | 1) {
  const [thigh, shin] = side < 0 ? ['legL', 'shinL'] : ['legR', 'shinR'], out = (x: number, y: number, z: number): Spot => [side * x, y, z];
  const top = c.add(thigh, rock(0.44, 0.74, 0.46, side + 130, 22, 2.8), STEEL, { at: out(0.72, 2.1, 0), turn: [0, 0, side * 0.1] });
  c.draw(thigh, { on: [top], lines: [swirl(0, 0.1, 0.18, 1.6, 0, side), ...crack(0.05, -0.15, -1.4, 0.4, 7, 0)], width: 0.028, at: out(0.74, 2.05, -0.3), out: out(0.2, 0, -1) }, GOLD, 'glow');
  c.add(thigh, crystal(0.8, 0.17, 133, 5, 0.4), DEEP, { at: out(0.98, 2.1, 0.05), to: out(0.8, 0.8, 0.2) });
  const low = c.add(shin, rock(0.4, 0.72, 0.42, side + 136, 22, 2.8), STEEL, { at: out(0.84, 0.82, 0) });
  c.add(shin, plate([[0, 0.62], [0.28, 0.2], [0.2, -0.5], [-0.2, -0.5], [-0.28, 0.2]], 0.24, 0.2), PALE, { at: out(0.85, 0.98, -0.38), turn: [-0.05, side * -0.15, 0] });
  c.add(shin, crystal(0.62, 0.14, 139, 5, 0.4), ICE, { at: out(0.84, 1.35, -0.42), to: out(0.12, 1, -0.4) }); // the knee
  c.draw(shin, { on: [low], lines: [swirl(0, 0.1, 0.16, 1.6), swirl(0, -0.28, 0.12, 1.4, 1, -1)], width: 0.028, at: out(1.2, 0.85, 0), out: out(1, 0, -0.2) }, GOLD, 'glow');
  c.add(shin, rock(0.44, 0.22, 0.6, side + 142, 20, 3.4), DEEP, { at: out(0.86, 0.2, -0.16) });
  for (let i = 0; i < 3; i++) c.add(shin, crystal(0.42, 0.11, 145 + i, 5, 0.4), ICE, { at: out(0.86 + (i - 1) * 0.25, 0.16, -0.55), to: out((i - 1) * 0.25, 0.05, -1) });
}
