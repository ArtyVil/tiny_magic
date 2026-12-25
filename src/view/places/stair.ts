import * as THREE from 'three';
import { isReady, thingsOf } from '../../game/places';
import type { GameEvent } from '../../game/world';
import type { RuneId } from '../../spells';
import { crack, curve, dice, horn, hue, plain, rock, shaded, tube, type Paint, type Spot } from '../bosses/clay';
import type { SpellView } from '../spell-view';
import type { Air } from './air';
import { arch, flatLine, isle, paved, rubble, rune } from './builders';
import { drift, Glows, under } from './flow';
import { glowing, near, Site, thing, things, toward, type Lamp, type PlaceView, type Seen } from './kit';
import { brick, cutout, disc, hills, sector, slab, turned, type Flat } from './shapes';

const { PI, sin, cos, hypot, abs, min } = Math;
const AIR: Air = {
  top: 0x120d30, middle: 0x4a3790, horizon: 0xd7a0e0, below: 0x1c1440, sun: 0xffeec0, sunAt: [0.05, 0.42, -1], sunSize: 0.09,
  cloud: 0x7a64b8, clouds: 0.8, cloudSize: 1.5, swirl: 2.4, fog: 0x6a559c, near: 30, far: 150, light: 0xeadfff, bright: 2.3, fill: 0xffd8a0, filling: 0.85, sky: 0x9488dc, ground: 0x66508c, around: 1.75,
  grade: { shade: 0x3f2ac0, tint: 0.55, rich: 1.1, glow: 0.85, ring: 0xc08aff },
};
const BOLT = 0xb48aff, GOLD = 0xffcf5c, RODS = thingsOf({ place: 'roc', seats: 1 }), HEX = 1.36, BALL = 2.78;
const ROCK: [number, number, number] = [0x2e264c, 0x5d5088, 0xa598cc];
/** The six-sided stones that the whole place is made of. */
const grid = (far: number): Flat[] => { const out: Flat[] = [], n = Math.ceil(far / HEX); for (let q = -n; q <= n; q++) for (let r = -n; r <= n; r++) { const x = HEX * Math.sqrt(3) * (q + r / 2), z = HEX * 1.5 * r; if (hypot(x, z) < far) out.push([x, z]); } return out; };

/**
 * The Broken Stair, for the storm roc: the top of a tower that was climbed to speak with the sky. The stair still goes
 * round the empty throne, though most of the tower under it is gone, and the roc has made its nest on the seat. Four brass
 * rods are left on the open floor to take the lightning.
 */
export class Stair implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly balls: THREE.InstancedMesh;
  private readonly charge = new Glows(RODS.map(({ x, z, r }) => ({ x, z, r })), 0xffc83c, 0.5);
  private readonly bolts: THREE.Mesh[];
  private readonly full = RODS.map(() => 1);

  constructor() {
    const site = new Site(), lamps: Lamp[] = RODS.map(({ x, z }) => ({ at: [x, 1.6, z], color: GOLD, reach: 3.2, power: 0.3 }));
    this.floor(site, lamps);
    this.throne(site);
    this.beyond(site);
    this.root = site.build();
    this.balls = things(RODS.length, clay => {
      clay.add('', rock(0.3, 0.3, 0.3, 4, 26, 2), shaded(0xffc040, 0xffe68a, 0xfffbe0, 0.2));
    }, glowing());
    RODS.forEach(({ x, z }, i) => { this.balls.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, BALL, z)); this.balls.setColorAt(i, new THREE.Color(1, 1, 1)); });
    // Lightning far away, a different one each time.
    this.bolts = [1, 2, 3].map(seed => {
      const roll = dice(seed * 13), line: Spot[] = Array.from({ length: 9 }, (_, i): Spot => [(roll() - 0.5) * 7 + (i - 4) * (roll() - 0.3), 34 - i * 7, (roll() - 0.5) * 4]);
      const bolt = thing(clay => {
        const way = (spots: Spot[], thick: number) => { for (let i = 1; i < spots.length; i++) clay.add('', tube(curve(spots[i - 1], spots[i]), { radius: () => thick, sides: 4, rings: 1 }), plain(0xe8dcff, 0.1)); };
        way(line, 0.34);
        for (const i of [2, 4]) way([line[i], [line[i][0] + 5 * (roll() - 0.5) * 2, line[i][1] - 6, 0], [line[i][0] + 9 * (roll() - 0.5) * 2, line[i][1] - 10, 0]], 0.18);
      }, glowing());
      bolt.visible = false;
      return bolt;
    });
    this.root.add(under('storm', [0x1a1040, 0x4a2c9c, 0xd9c0ff], -0.2, 16.4), this.charge.mesh, this.balls, ...this.bolts,
      drift({ kind: 'mote', count: 150, colors: [0xc8a8ff, 0xffe28a, 0xffffff], high: 12, wide: 44, size: 0.7 }), drift({ kind: 'leaf', count: 46, colors: [0xffd97a, 0xc8b8ff, 0x8f7fd0], high: 14, wide: 48, speed: 2.1, size: 1.1 }));
  }

  private floor(site: Site, lamps: Lamp[]) {
    const tile = near(paved([0x5a4f80, 0x655a8c, 0x4f4573, 0x716699], { vary: 0.14, glow: BOLT, edge: 1.26, dim: 15 }), lamps), pale = near(paved([0x8d80ae, 0x9a8dba], { vary: 0.12, glow: BOLT, edge: 1.2, dim: 15 }), lamps), dark = near(paved([0x3a3160, 0x443a6c], { glow: BOLT, edge: 1.4, dim: 15 }), lamps);
    const side: Paint = toward(shaded(...ROCK, 0.2), 0x8a54f0, -0.6, -4.5, 0.85), roll = dice(4), brass = shaded(0x6a4420, 0xc08c3c, 0xffe098, 0.18), gold = plain(GOLD, 0.12);
    for (const [x, z] of grid(27)) {
      const r = hypot(x, z), steps = Math.round(r / (HEX * Math.sqrt(3))), line: Flat[] = disc(HEX, 6).map(([a, b]) => [a + x, b + z]);
      if (r < 15.4) { site.add('floor', slab(line, { top: -roll() * 0.022, gap: 0.055 + (roll() < 0.2 ? 0.06 : 0), cut: 0.07, deep: 0.5 }), steps === 3 && r < 7.2 ? pale : steps === 0 ? dark : roll() < 0.08 ? dark : tile); continue; }
      // Past the edge the stones have slipped, and further out they stand as columns.
      if (roll() < (r - 16.6) / 11) continue;
      const n = hills(x * 0.95, z * 0.95, 5) + 0.2, ahead = z < 0 && abs(x) < 10, high = r < 17.4 || ahead ? -0.12 - roll() * (r - 15) * 0.4 : n > 0 ? min(r < 20.5 ? 1.5 : 11, n * 15 * min(1, (r - 16) / 6)) + roll() * 0.5 : -0.4 - roll() * 1.8;
      const k = HEX - 0.05;
      const stone = site.add(r < 19 ? 'tall' : 'far', turned([[k * 0.5, min(-9, high - 12) - roll() * 6], [k * 0.98, min(-4, high - 5)], [k, high - 0.12], [k * 0.9, high], [0, high]], 6), side, { at: [x, 0, z] });
      if (high > 4.2 && roll() < 0.45) site.carve('glow', { on: [stone], lines: crack(0, 0, -PI / 2, high * 0.8, Math.floor(roll() * 99), 2), width: 0.13, at: [x, high - 0.5, z], out: [-x, 0, -z], lift: 0.04 }, gold);
    }
    // The middle of the tower: wings in gold, and the marks of the wind round them.
    site.add('floor', flatLine(rune('wings', 1.5), 0.13), gold, { at: [0, 0.012, 0] });
    for (const [i, r] of [1.62, 1.8].entries()) site.add('floor', turned([[r, 0.004], [r - 0.07, 0.014 - i * 0.004]], 6), gold);
    (['spiral', 'zigzag', 'loops', 'spiral', 'zigzag', 'loops'] as RuneId[]).forEach((id, i) => { const a = (i / 6) * PI * 2 + PI / 6, r = HEX * Math.sqrt(3) * 2.6; site.add('glow', flatLine(rune(id, 1.05), 0.11), plain(0xd8c2ff, 0.1), { at: [sin(a) * r, 0.014, cos(a) * r], turn: [0, a + PI, 0] }); });
    // The rods: a brass claw on a pole, on a stone of its own.
    RODS.forEach(({ x, z }, n) => site.group({ at: [x, 0, z], turn: [0, n, 0] }, () => {
      site.add('tall', turned([[0.7, -0.05], [0.68, 0.18], [0.5, 0.26], [0.44, 0.5], [0.24, 0.6]], 6), near(shaded(...ROCK, 0.18), []));
      site.add('tall', turned([[0.14, 0.5], [0.09, 0.8], [0.09, 1.2], [0.17, 1.26], [0.17, 1.36], [0.08, 1.42], [0.07, 2.0], [0.15, 2.06], [0.19, 2.2], [0.1, 2.34]], 7), brass);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; site.add('tall', horn(curve([sin(a) * 0.1, 2.22, cos(a) * 0.1], [sin(a) * 0.46, 2.42, cos(a) * 0.46], [sin(a) * 0.5, 2.82, cos(a) * 0.5], [sin(a) * 0.26, 3.2, cos(a) * 0.26]), 0.07, { sides: 5, rings: 7 }), brass); }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.4; site.add('floor', tube(curve([sin(a) * 0.4, 0.34, cos(a) * 0.4], [sin(a) * 0.74, 0.12, cos(a) * 0.74], [sin(a) * 1.5, 0.02, cos(a) * 1.5]), { radius: t => 0.05 * (1 - t * 0.5), sides: 4, rings: 5 }), brass); }
    }));
    // Feathers as long as a person, where it has shaken itself.
    ([[0.5, 14.9, 0.5], [-0.9, 15.3, -0.4], [1.9, 15.1, 0.3], [-2.2, 15.0, 0.6], [2.8, 15.4, -0.5], [-1.6, 15.6, 0.2]] as [number, number, number][]).forEach(([a, r, lean], i) => site.group({ at: [sin(a) * r, 0, -cos(a) * r], turn: [lean, a * 2, lean * 0.8] }, () => {
      const long = 1.9 + (i % 3) * 0.4;
      for (const s of [-1, 1]) site.add('tall', cutout(([[0, 0.35], [0.3, 0.6], [0.36, 1.1], [0.28, 1.16], [0.36, 1.5], [0.2, 1.86], [0, 2]] as [number, number][]).map(([x, y]) => [x * s, (y * long) / 2]), 0.05, 0.015), (p, to) => { to.copy(hue(0x6a5bb0)).lerp(hue(0xffe08a), p.t > 0.66 ? 1 : 0).multiplyScalar(0.86 + p.chance * 0.2); });
      site.add('tall', horn(curve([0, -0.2, 0], [0, long * 0.5, 0.02], [0, long, 0]), 0.05, { sides: 4, rings: 3 }), plain(0xf4ead0));
    }));
  }

  /** The throne on its own piece of the tower, the nest on it, and the stair that goes round it. */
  private throne(site: Site) {
    const stone: Paint = shaded(...ROCK, 0.2), trim = shaded(0x3c3260, 0x73669c, 0xb4a6d4, 0.16), gold = plain(GOLD, 0.2), under: Paint = toward(shaded(...ROCK, 0.24), 0x8a54f0, -4, -16, 0.7), roll = dice(12);
    isle(site, [0, 0.2, -33], 9.4, paved([0x5a4f80, 0x655a8c, 0x4f4573], { dim: 999 }), under, 31, () => {
      for (const [w, h, d, y] of [[10.4, 0.8, 9.4, 0], [8.8, 0.8, 7.8, 0.8], [7.2, 0.8, 6.2, 1.6]]) site.add('far', brick(w, h, d, 0.12), stone, { at: [0, y, 0] });
      site.add('far', brick(5.4, 2.2, 4.2, 0.16), trim, { at: [0, 2.4, 0] });
      for (const s of [-1, 1]) {
        const arm = site.add('far', brick(1.5, 3.9, 4.8, 0.2), stone, { at: [s * 3.1, 2.4, 0.2] });
        site.add('far', brick(1.9, 0.5, 5.2, 0.14), trim, { at: [s * 3.1, 6.2, 0.2] });
        site.add('glow', rock(0.5, 0.5, 0.5, 6, 18, 2), shaded(0xc08a2c, 0xffd870, 0xfff6cc), { at: [s * 3.1, 7.2, 2.1] });
        site.carve('glow', { on: [arm], lines: crack(0, 0.6, -PI / 2, 2.6, 5 + s, 3), width: 0.13, at: [s * 3.1, 4.2, 2.6], out: [0, 0, 1], lift: 0.03 }, gold);
        for (const [x, y, h] of [[4.6, 2, 7], [5.6, 1, 4.6]]) site.add('far', turned([[0.72, 0], [0.68, h - 0.2], [0.58, h], [0, h]], 6), stone, { at: [s * x, y - 1, -1.6] });
      }
      const back = site.add('far', cutout([[-3.1, 0], [-3.7, 6.4], [-3.0, 10.4], [-1.9, 8.8], [-1.2, 11.4], [0, 14.2], [1.2, 11.4], [1.9, 8.8], [3.0, 10.4], [3.7, 6.4], [3.1, 0]], 1.5, 0.28), stone, { at: [0, 2.4, -2.5] });
      site.carve('glow', { on: [back], lines: [...crack(-0.4, -2.4, PI / 2, 6.6, 3, 4), ...crack(1.6, -1, PI / 2 + 0.3, 5, 8, 3), ...crack(-2.2, 0.4, PI / 2 - 0.4, 4.4, 15, 2)], width: 0.17, at: [0, 8, -1.75], out: [0, 0, 1], lift: 0.04 }, gold);
      site.carve('glow', { on: [back], lines: [rune('wings', 2.7)], width: 0.24, at: [0, 11.4, -1.75], out: [0, 0, 1], lift: 0.05 }, plain(0xfff0b4));
      // The nest, of whole trees and masts, with eggs.
      const twig = shaded(0x3a2a3c, 0x725a5c, 0xa88c7c, 0.3);
      for (let i = 0; i < 54; i++) { const a = roll() * PI * 2, r = 2.5 + roll() * 0.9, b = a + 0.7 + roll() * 0.7, y = 4.6 + roll() * 1.5; site.add('far', tube(curve([sin(a) * r, y, cos(a) * r * 0.9 + 0.3], [sin((a + b) / 2) * (r + 0.5), y + 0.2, cos((a + b) / 2) * (r + 0.5) * 0.9 + 0.3], [sin(b) * (r + 0.7), y + (roll() - 0.3) * 1.2, cos(b) * (r + 0.7) * 0.9 + 0.3]), { radius: t => 0.13 * (1 - t * 0.6), sides: 4, rings: 3 }), twig); }
      for (let i = 0; i < 3; i++) site.add('far', rock(0.85, 1.15, 0.85, i + 3, 28, 2), shaded(0x8f7fc0, 0xd8ccf0, 0xffffff, 0.3), { at: [(i - 1) * 1.4, 6, 0.4 + (i % 2) * 0.5], turn: [0.2, i, (i - 1) * 0.3] });
    });
    // The stair starts at the edge of the floor and goes round once, with whole flights missing.
    const many = 52;
    for (let i = 0; i < many; i++) {
      if ([7, 8, 9, 19, 20, 21, 22, 34, 35, 43, 44, 45].includes(i)) continue;
      const loose = [6, 10, 18, 23, 33, 36, 42, 46, 50, 51].includes(i), a = -0.62 + i * 0.112, y = -1.6 + i * 0.36 + (loose ? (roll() - 0.5) * 1.4 : 0), far = 13.6 + (loose ? roll() * 1.2 : 0);
      site.group({ at: [0, y, -33], turn: loose ? [(roll() - 0.5) * 0.02, 0, (roll() - 0.5) * 0.02] : [0, 0, 0] }, () => {
        site.add('far', slab(sector(far - 3.5, far, a, a + 0.108, 1), { top: 0, gap: 0.02, cut: 0.1, deep: 0.62 }), trim);
        if (i % 6 === 2) { site.add('far', brick(0.44, 1.5, 0.44, 0.08), stone, { at: [sin(a + 0.05) * (far - 0.3), 0, cos(a + 0.05) * (far - 0.3)], turn: [0, a, 0] }); site.add('glow', rock(0.26, 0.34, 0.26, i, 12, 2), plain(0xffe08a), { at: [sin(a + 0.05) * (far - 0.3), 1.8, cos(a + 0.05) * (far - 0.3)] }); }
      });
    }
  }

  private beyond(site: Site) {
    const stone: Paint = shaded(...ROCK, 0.24), under: Paint = toward(shaded(...ROCK, 0.24), 0x8a54f0, -3, -14, 0.7), top = paved([0x5a4f80, 0x655a8c, 0x4f4573], { dim: 999 }), roll = dice(41);
    // Other pieces of the tower, each with something left on it.
    ([[-0.72, 46, 5.4, 5], [0.78, 42, 5, 8], [-1.35, 40, 6.4, 1], [1.4, 48, 7, 3], [2.1, 42, 5.6, 6], [-2.1, 46, 6.4, 7], [2.85, 40, 6, 0], [-2.75, 50, 7, 9], [0.34, 78, 9, 16], [-0.36, 84, 11, 11]] as [number, number, number, number][]).forEach(([a, far, size, y], i) => isle(site, [sin(a) * far, y - 3, -cos(a) * far], size, top, under, 60 + i, () => {
      const turn = -a + PI;
      if (i % 3 === 0) site.group({ turn: [0, turn, 0] }, () => { arch(site, 'far', { wide: size * 0.5, high: size * 0.62, thick: size * 0.18, deep: size * 0.24, stones: 7, courses: 3 }, { at: [0, 0, 0] }, stone, { broken: i % 2 ? [5] : [] }); });
      else for (let k = 0; k < 7; k++) { const b = roll() * PI * 2, r = size * 0.62 * roll(), h = size * (0.3 + roll() * 1.1); site.add('far', turned([[size * 0.15, -0.4], [size * 0.15, h - 0.1], [size * 0.13, h], [0, h]], 6), stone, { at: [sin(b) * r, 0, cos(b) * r] }); }
      rubble(site, 'far', [0, 0, 0], size * 0.7, 6, size * 0.12, stone, i + 90);
    }));
    // Loose blocks between them, on their way up.
    for (let i = 0; i < 26; i++) { const a = roll() * PI * 2, r = 24 + roll() * 22, y = -4 + roll() * 22, k = 0.5 + roll() * 1.1; if (abs(a) < 0.3 && y < 14) continue; site.add('far', roll() < 0.5 ? turned([[0, -k], [k * 0.8, -k], [k, -k * 0.7], [k, k * 0.6], [k * 0.86, k * 0.8], [0, k * 0.8]], 6) : brick(k * 1.7, k, k * 1.3), stone, { at: [sin(a) * r, y, -cos(a) * r], turn: [roll(), roll() * 6, roll()] }); }
  }

  react(events: GameEvent[], spells: SpellView): void {
    for (const e of events) {
      if (e.type === 'grounded') spells.scatter(e.x as number, BALL, e.z as number, 80, { colors: [0xfff2b0, 0xffd24a, 0xe8d8ff], width: 0.5, speed: 7, size: 0.2, life: 0.6, pull: -3 });
      if (e.type === 'woken') spells.scatter(e.x as number, BALL, e.z as number, 34, { colors: [0xffe68a, 0xffffff], width: 0.6, speed: 2.6, size: 0.18, life: 0.8, pull: 0.5 });
    }
  }

  draw({ land, w, dt, clock, spells }: Seen): void {
    const ready = (i: number) => isReady({ land, time: w.time }, i), tint = new THREE.Color();
    this.charge.draw(i => (ready(i) ? 1 : 0), dt);
    RODS.forEach(({ x, z }, i) => {
      this.full[i] += ((ready(i) ? 1 : 0) - this.full[i]) * (1 - Math.exp(-6 * dt));
      this.balls.setColorAt(i, tint.setRGB(0.2 + 0.8 * this.full[i], 0.17 + 0.83 * this.full[i], 0.3 + 0.7 * this.full[i]).multiplyScalar(1 + 0.12 * this.full[i] * sin(clock * 9 + i * 2)));
      if (this.full[i] > 0.9 && Math.random() < dt * 1.4) spells.scatter(x, BALL, z, 3, { colors: [0xfff2b0, 0xffd24a], width: 0.3, speed: 1.6, size: 0.1, life: 0.35, pull: -1 });
    });
    this.balls.instanceColor!.needsUpdate = true;
    // One bolt every few seconds, always far off and never the whole sky.
    const beat = clock / 3.7, n = Math.floor(beat), on = (beat % 1) * 3.7, luck = abs(sin(n * 91.7));
    this.bolts.forEach((bolt, i) => {
      bolt.visible = n % 3 === i && on < 0.3 && (on < 0.1 || on > 0.16);
      if (bolt.visible) { const a = (luck - 0.5) * 2.6 + (n % 5 === 4 ? PI : 0); bolt.position.set(sin(a) * 84, 0, -cos(a) * 84); bolt.rotation.y = -a; }
    });
  }
}
