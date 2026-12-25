import * as THREE from 'three';
import { isReady, thingsOf } from '../../game/places';
import type { GameEvent } from '../../game/world';
import type { RuneId } from '../../spells';
import { curve, dice, horn, plain, rock, shaded, topped, tube, type Paint, type Spot } from '../bosses/clay';
import type { SpellView } from '../spell-view';
import type { Air } from './air';
import { arch, bowl, cloth, cottage, fir, flatLine, mesa, paved, ringOf, rubble, rune, soil, spikes } from './builders';
import { drift, Flames, flowing, Glows, under } from './flow';
import { near, Site, type Lamp, type PlaceView, type Seen } from './kit';
import { brick, cells, disc, ground, hills, scatter, slab, turned, type Flat } from './shapes';

const { PI, sin, cos, hypot, abs, min, max } = Math;
const AIR: Air = {
  top: 0x0a1540, middle: 0x2a5c9c, horizon: 0xb4e4f0, below: 0x23456c, sun: 0xffffff, sunAt: [0, 0.3, -1], sunSize: 0,
  cloud: 0x86b4d8, clouds: 0.4, cloudSize: 1.6, stars: 0.9, aurora: 1.15, auroraColor: 0x4af0b4, fog: 0x79a8cf, near: 26, far: 150, light: 0xdcecff, bright: 2.1, fill: 0xffcfa4, filling: 0.95, sky: 0x8ab4ea, ground: 0x6c8fb8, around: 1.65,
  grade: { shade: 0x1f4ac0, tint: 0.5, rich: 1.1, glow: 0.8, ring: 0x7fe8ff },
};
const FIRE = 0xff9438, COLD = 0x5fe8f4, BRAZIERS = thingsOf({ place: 'titan', seats: 1 });
const SNOW = [0xb4cde6, 0xf4faff], STONE: [number, number, number] = [0x2f4668, 0x587a9e, 0x93b4cf];
const river = (z: number) => -33 + 5 * sin(z * 0.075);

/**
 * The Last Hearth, for the frost titan: a holy place on a frozen lake, where the people of the village behind it kept a
 * great fire. The titan has burst its bowl with ice. Four small fires are what is left, and they still keep the cold off
 * whoever stands close.
 */
export class Hearth implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly fires = new Flames(BRAZIERS.map(({ x, z }) => ({ at: [x, 0.86, z] as Spot, size: 1.05 })));
  private readonly warm = new Glows(BRAZIERS.map(({ x, z, r }) => ({ x, z, r })), 0xff7a24, 0.62);

  constructor() {
    const site = new Site(), lamps: Lamp[] = BRAZIERS.map(({ x, z }) => ({ at: [x, 1.3, z], color: FIRE, reach: 4.4, power: 0.42 }));
    this.floor(site, lamps);
    this.altar(site);
    this.beyond(site);
    this.root = site.build();
    const stream = new THREE.Mesh(new THREE.PlaneGeometry(22, 150, 1, 1).rotateX(-PI / 2).translate(-33, -2.2, -10), flowing('water', 0x0d5f86, 0x2fc0d4, 0xe8ffff));
    stream.renderOrder = 2;
    this.root.add(under('water', [0x0a4a72, 0x27b4cc, 0xdcffff], -0.2, 18), stream, this.warm.mesh, this.fires.mesh,
      drift({ kind: 'snow', count: 620, colors: [0xffffff, 0xdcecff, 0xc4e0ff], high: 16, wide: 48, size: 1.1 }), drift({ kind: 'mote', count: 60, colors: [0x8af4ff, 0xffffff], high: 6, wide: 36, size: 0.7 }));
  }

  private floor(site: Site, lamps: Lamp[]) {
    const ice = near(paved([0x7eaccc, 0x8dbad6, 0x6f9fc4, 0x9cc8e0], { vary: 0.12, glow: COLD, edge: 1.22, dim: 15 }), lamps), stone = near(paved([0x4a6688, 0x54718f, 0x41597c, 0x5d7c9a], { vary: 0.14, edge: 1.3 }), lamps), dark = near(paved([0x2f4568, 0x374f74], { edge: 1.4 }), lamps), roll = dice(5);
    for (const c of cells(scatter(116, 17.6, 23, 0.7), disc(17.8, 28))) {
      const r = hypot(...c.reduce((s, p) => [s[0] + p[0] / c.length, s[1] + p[1] / c.length], [0, 0]));
      site.add('floor', slab(c, { top: -roll() * 0.025, gap: 0.045 + (roll() < 0.24 ? 0.05 : 0) + max(0, r - 14) * 0.012, cut: 0.06, deep: 0.5 }), ice);
    }
    // A ring of stone that joins the fires, and a way across the lake to the altar.
    ringOf(site, 8.55, 9.0, 46, dark, 1, { top: 0.03, gap: 0.02, cut: 0.03 });
    ringOf(site, 9.0, 11.0, 26, stone, 2, { top: 0.03, gap: 0.03, cut: 0.05, loose: 0.3 });
    ringOf(site, 11.0, 11.45, 54, dark, 3, { top: 0.03, gap: 0.02, cut: 0.03 });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (let k = -1; k <= 1; k++) {
      const z = s * (11.55 + (i + 0.5) * 1.22), h = 0.61, x = k * 1.62, w = k ? 0.8 : 0.81;
      site.add('floor', slab([[x - w, z + h], [x + w, z + h], [x + w, z - h], [x - w, z - h]], { top: 0.03 - roll() * 0.012, gap: 0.03, cut: 0.05, deep: 0.3 }), k || i % 2 ? stone : dark);
    }
    (['circle', 'eight', 'up', 'star', 'eight', 'circle', 'up', 'eight', 'star', 'circle', 'eight', 'up'] as RuneId[]).forEach((id, i) => {
      const a = (i / 12) * PI * 2; if (i % 3 !== 0 && BRAZIERS.some(b => hypot(b.x - sin(a) * 10, b.z - cos(a) * 10) < 1.4)) return;
      site.add('glow', flatLine(rune(id, 0.95), 0.1), plain(COLD, 0.1), { at: [sin(a) * 10, 0.045, cos(a) * 10], turn: [0, a + PI, 0] });
    });
    // Six marks in the ice make one flake.
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, at = (r: number): Spot => [sin(a) * r, 0.012, cos(a) * r]; site.add('glow', flatLine(rune('up', 2.7), 0.1), plain(0xaef2fa, 0.1), { at: at(2.1), turn: [0, a + PI, 0] }); site.add('glow', flatLine(rune('spear', 0.8), 0.08), plain(0xaef2fa, 0.1), { at: at(4.4), turn: [0, a, 0] }); }
    // Snow has blown over the edges.
    const snow = near(soil(SNOW[0], SNOW[1], { size: 2.4, dim: 24, steep: 0x86a8cc }), lamps);
    site.add('floor', ground(11.6, 18, (x, z) => { const r = hypot(x, z), open = abs(x) < 3 ? 0.14 * (1 - abs(x) / 3) : 0; return hills(x * 2.3, z * 2.3, 9) * 0.15 - 0.1 - open + max(0, r - 14.6) * 0.075; }, 7, 60), snow);
    const high = (x: number, z: number) => {
      const r = hypot(x, z), out = r - 16.4, clear = z < 0 ? 0.02 + 0.98 * smooth(8, 13, abs(x) + max(0, -z - 35) * 0.6) : 0.1 + 0.9 * smooth(2.6, 6.5, abs(x));
      const bank = (out * 0.13 + (0.35 + hills(x * 1.5, z * 1.5, 4)) * 0.75 * min(1, max(0, out) / 3)) * clear, dip = 5.4 * (1 - smooth(2.6, 6.4, abs(x - river(z)) + 0.8 * hills(x * 3, z * 3, 2)));
      return bank - 0.05 + max(0, r - 30) * 0.12 * clear - dip;
    };
    site.add('floor', ground(16.4, 48, high, 15, 76), snow);
    // The fires: a stone bowl in a ring of sharpened wood.
    const rough = near(shaded(...STONE, 0.18), lamps), wood = near(shaded(0x3a2a34, 0x6c4c44, 0x9c7458, 0.2), lamps);
    BRAZIERS.forEach(({ x, z }, n) => {
      site.add('tall', turned([[1.05, 0], [1.0, 0.14], [0.7, 0.2]], 8, n), rough, { at: [x, 0.02, z] });
      site.add('tall', bowl(0.78, 0.72, 8), rough, { at: [x, 0.16, z] });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + n * 0.3; site.add('tall', horn(curve([sin(a) * 0.62, 0.1, cos(a) * 0.62], [sin(a) * 0.9, 0.72, cos(a) * 0.9], [sin(a) * 1.02, 1.22 + (i % 2) * 0.2, cos(a) * 1.02]), 0.1, { sides: 4, rings: 3 }), wood, { at: [x, 0, z] }); }
      for (let i = 0; i < 4; i++) site.add('tall', tube(curve([-0.5, 0, 0], [0.5, 0.1, 0]), { radius: () => 0.09, sides: 5, rings: 1 }), wood, { at: [x, 0.86 + i * 0.04, z], turn: [0, i * 0.8, 0.12] });
    });
  }

  /** The great hearth, frozen over: its bowl on three round steps, half a circle of arches behind it, and ice that broke out of it. */
  private altar(site: Site) {
    const stone: Paint = topped(shaded(...STONE, 0.22), 0xc8dff2, 0xf6fbff, 0.7, 0.55), trim = shaded(0x3c5a80, 0x7396b6, 0xb4d0e4, 0.16), crystalled = shaded(0x1f9cc0, 0x62e0ee, 0xd8ffff, 0.3), roll = dice(9);
    site.group({ at: [0, 0, -25.4] }, () => {
      for (const [i, r] of [8.2, 7.0, 5.8].entries()) {
        const y = i * 0.46 - 0.1;
        for (let k = 0; k < 14; k++) site.add('far', slab(sectorOf(r - 2.2, r, k, 14), { top: y + 0.46, gap: 0.03, cut: 0.07, deep: 0.5 }), k % 3 ? stone : trim);
        site.add('glow', turned([[r - 0.02, y + 0.1], [r - 0.02, y + 0.19]], 28), plain(COLD, 0.1));
      }
      site.add('far', turned([[6, 1.28], [0, 1.28]], 16), trim);
      // The bowl, split open.
      site.add('far', bowl(2.5, 3.9, 12), shaded(0x33507a, 0x5f86ac, 0xa8cce2, 0.2), { at: [0, 1.25, 0] });
      for (const [k, id] of (['star', 'triangle', 'star', 'triangle'] as RuneId[]).entries()) { const a = (k - 1.5) * 0.42; site.add('glow', flatLine(rune(id, 0.62), 0.09), plain(COLD, 0.1), { at: [sin(a) * 3.72, 3.2, cos(a) * 3.72], turn: [PI / 2 - 0.3, 0, -a] }); }
      spikes(site, 'glow', [0, 2.6, 0], 9.4, 9, crystalled, 4, { wide: 0.14, lean: 0.5, sides: 6 });
      spikes(site, 'glow', [-2.6, 2.2, 1.2], 4.4, 5, crystalled, 14, { wide: 0.16, lean: 0.5, sides: 6, away: [-0.4, 0.3] });
      spikes(site, 'glow', [2.7, 2.2, 0.9], 5, 5, crystalled, 24, { wide: 0.16, lean: 0.5, sides: 6, away: [0.45, 0.2] });
      for (let i = 0; i < 9; i++) { const a = -1.5 + i * 0.37, r = 7.2 + roll() * 2.4; spikes(site, 'glow', [sin(a) * r, 0.1, cos(a) * r * 0.9], 0.9 + roll() * 1.1, 4, crystalled, 40 + i, { wide: 0.2, lean: 0.6, sides: 5 }); }
      // The arches, joined along their tops, with ice hanging from them.
      const many = 7, far = 11.4;
      for (let i = 0; i < many; i++) {
        const a = ((i - (many - 1) / 2) / (many - 1)) * PI * 1.12, at: Spot = [sin(a) * far, -0.1, -cos(a) * far], ruined = i === 5;
        site.group({ at, turn: [0, -a, 0] }, () => {
          const top = arch(site, 'far', { wide: 3.3, high: 5.6, thick: 1.25, deep: 1.7, stones: 7, courses: 4 }, { at: [0, 0, 0] }, stone, { key: trim, broken: ruined ? [2, 3, 4] : [] });
          if (ruined) return;
          for (let k = 0; k < 3; k++) site.add('far', brick(2.0, 0.9, 2, 0.1), stone, { at: [(k - 1) * 2.05, top - 0.1 - abs(k - 1) * 0.02, 0] });
          if (i % 2 === 0) for (const s of [-1, 0, 1]) site.add('far', brick(1.0, 0.9, 1.6, 0.1), stone, { at: [s * 2.05, top + 0.8, 0] });
          for (let k = 0; k < 7; k++) site.add('glow', horn(curve([-2.7 + k * 0.9, top - 0.1, 0.95], [-2.7 + k * 0.9, top - 0.9 - roll() * 1.1, 0.98]), 0.13, { sides: 4, rings: 1 }), crystalled);
        });
        if (i % 2 && !ruined) cloth(site, 1.7, 4.4, { at: [at[0] * 0.92, 6.2, at[2] * 0.92], turn: [0, -a, 0] }, (p, to) => { plain(p.t < 0.14 || p.t > 0.82 ? 0xe8c070 : 0x8c2f3c, 0.16)(p, to); });
      }
      rubble(site, 'far', [9.4, 0, -5], 2.4, 9, 0.9, stone, 31, 0.2);
    });
    // Posts with bells of ice line the way there, and a gate stands on either side of the lake.
    for (const s of [-1, 1]) for (const z of [-16.6, 16.8]) site.group({ at: [s * 3.5, 0, z] }, () => {
      site.add('tall', brick(1.15, 0.5, 1.15, 0.1), stone);
      site.add('tall', brick(0.8, 2.3, 0.8, 0.12), stone, { at: [0, 0.45, 0] });
      site.add('tall', brick(1.2, 0.34, 1.2, 0.1), stone, { at: [0, 2.7, 0] });
      spikes(site, 'glow', [0, 2.95, 0], 1.1, 5, shaded(0x1f9cc0, 0x62e0ee, 0xd8ffff, 0.3), 8 + s, { wide: 0.2, lean: 0.4 });
    });
    for (const s of [-1, 1]) {
      site.group({ at: [s * 20.6, 0.2, 1.6], turn: [0, -s * PI / 2 + s * 0.12, 0] }, () => {
        const top = arch(site, 'far', { wide: 4.6, high: 4.8, thick: 1.9, deep: 2.4, stones: 9, courses: 4 }, { at: [0, 0, 0] }, stone, { key: trim, broken: s > 0 ? [6, 7] : [] });
        for (let k = -2; k <= 2; k++) if (s < 0 || k < 1) site.add('far', brick(1.8, 1, 2.6, 0.12), stone, { at: [k * 1.85, top - 0.2, 0] });
        for (const x of [-4.6, 4.6]) { site.add('far', brick(1.7, 6.8 + s * 0.6, 2.2, 0.16), stone, { at: [x, -0.4, 0] }); site.add('far', brick(2.1, 0.5, 2.6, 0.1), trim, { at: [x, 6.4 + s * 0.6, 0] }); }
      });
      rubble(site, 'tall', [s * 17.8, 0, s * 5.4], 1.5, 6, 0.75, stone, 50 + s, 0.3);
    }
    // What the people left: shields and spears in the snow, stacked wood, and a sledge.
    const wood = shaded(0x3a2a34, 0x6c4c44, 0x9c7458, 0.2), iron = shaded(0x37445c, 0x7488a4, 0xc4d8ea), red = topped(shaded(0x5a2430, 0x9c3c40, 0xc8685a, 0.16), SNOW[0], SNOW[1], 0.86, 0.4);
    ([[0.62, 16.4, 0.2], [0.72, 17, -0.24], [-0.7, 16.6, 0.16], [-1.05, 16.8, -0.2], [2.2, 16.7, 0.2], [-2.35, 16.5, -0.12], [2.05, 17.1, 0.1]] as [number, number, number][]).forEach(([a, r, lean], i) => {
      const at: Spot = [sin(a) * r, 0.2, -cos(a) * r];
      site.group({ at, turn: [lean, a, lean * 0.7] }, () => {
        site.add('tall', tube(curve([0, -0.5, 0], [0, 2.3, 0]), { radius: () => 0.045, sides: 5, rings: 1 }), wood);
        site.add('tall', horn(curve([0, 2.2, 0], [0, 2.9, 0]), 0.13, { sides: 4, rings: 2, flat: 0.4 }), iron);
        if (i % 2 === 0) { site.add('tall', turned([[0.66, -0.05], [0.7, 0], [0.2, 0.14], [0, 0.16]], 12), red, { at: [0.36, 0.5, 0.2], turn: [PI / 2 - 0.3, 0, 0.2] }); site.add('tall', rock(0.16, 0.16, 0.1, 3, 9, 2), iron, { at: [0.36, 0.55, 0.36] }); }
      });
    });
    for (const [n, [x, z]] of ([[13.8, 11.6], [-14.6, 10.4]] as Flat[]).entries()) site.group({ at: [x, 0.25, z], turn: [0, n ? 0.9 : -0.8, 0] }, () => { for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) site.add('tall', turned([[0.2, -0.9], [0.2, 0.9], [0, 0.9]], 7), row === 2 || roll() < 0.25 ? topped(wood, SNOW[0], SNOW[1], 0.3, 1) : wood, { at: [(i - (3 - row) / 2) * 0.42, 0.18 + row * 0.36, 0], turn: [PI / 2, 0, 0] }); });
  }

  private beyond(site: Site) {
    const snow = soil(SNOW[0], SNOW[1], { size: 9, dim: 999, steep: 0x7fa2c8 }), needles: [number, number, number] = [0x1c3c50, 0x3f7484, 0xeaf6ff];
    // Cliffs in layers, with snow on every ledge.
    const layers: Paint = topped((p, to) => { const k = Math.floor(p.at.y / 2.7 + sin(p.at.x * 0.08) * 0.8); shaded(...(((k % 3) + 3) % 3 === 0 ? [0x2b4672, 0x4a70a0, 0x7fa8cc] : ((k % 3) + 3) % 3 === 1 ? [0x35588a, 0x5f8cbc, 0x9cc4e0] : [0x26406a, 0x406694, 0x7098c0]) as [number, number, number], 0.16)(p, to); }, SNOW[0], SNOW[1], 0.42, 1);
    site.add('far', ground(46, 175, (x, z) => 2.2 + hills(x * 0.4, z * 0.4, 3) * 4.5 * min(1, (hypot(x, z) - 46) / 24) - 6.5 * (1 - smooth(3, 9, abs(x - river(z)))) + (hypot(x, z) - 46) * 0.03, 8, 48), snow);
    ([[-1.95, 62, 15, 27], [-1.45, 58, 13, 32], [-1.05, 68, 15, 36], [-0.62, 84, 16, 40], [-0.24, 112, 22, 50], [0.24, 118, 24, 42], [0.62, 104, 20, 38], [1.02, 84, 15, 30], [1.5, 74, 14, 34], [2.0, 78, 16, 30], [2.6, 86, 18, 34], [-2.6, 80, 17, 32], [3.14, 94, 18, 30]] as [number, number, number, number][]).forEach(([a, far, wide, high], i) => {
      const x = sin(a) * far, z = -cos(a) * far, roll = dice(i + 2);
      for (let k = 0; k < 2; k++) site.add('far', mesa(wide * (1 - k * 0.3), high * (0.66 + k * 0.34), i * 3 + k, { rows: 8, sides: 13, steep: 0.5 }), layers, { at: [x + (roll() - 0.5) * wide * k, -3, z + (roll() - 0.5) * wide * k] });
    });
    // The village, with every window lit.
    const paints = { wood: shaded(0x2c2236, 0x4e3a48, 0x7a5c5c, 0.18), roof: topped(plain(0xb8d0ea), SNOW[0], SNOW[1], 0.2, 1), light: plain(0xffc468, 0.2), foot: shaded(0x33466a, 0x5c7a9c, 0x92b0ca, 0.2) };
    ([[23, -39, 5.4, 6.4, 3.4, -0.5], [32, -44, 6.4, 7, 4.2, -0.9], [31, -33, 5, 6, 3.2, -1.1], [41, -38, 6, 7, 3.8, -0.7], [38, -27, 5.4, 6.6, 3.4, -1.3], [26, -51, 5.6, 6.6, 3.6, -0.3], [44, -50, 7, 8, 5.2, -0.8], [37, -57, 6, 7, 4, -0.5]] as [number, number, number, number, number, number][]).forEach(([x, z, wide, deep, high, turn], i) => {
      const y = 1.4 + (hypot(x, z) - 40) * 0.12;
      cottage(site, 'far', { wide, deep, high }, { at: [x, y, z], turn: [0, turn + PI * (i % 3 === 2 ? 0.5 : 0), 0] }, paints, i + 3);
      site.add('glow', turned([[0.24, 0], [0.24, 0.5], [0, 0.6]], 6), plain(0xffd890), { at: [x - 3.2, y + 1.9, z + 3.4] });
      site.add('far', tube(curve([x - 3.2, y - 0.6, z + 3.4], [x - 3.2, y + 1.9, z + 3.4]), { radius: () => 0.09, sides: 4, rings: 1 }), paints.wood);
    });
    // Firs, thickest behind the gates.
    const roll = dice(77);
    for (let i = 0; i < 46; i++) {
      const a = roll() * PI * 2, r = 23 + roll() * 24, x = sin(a) * r, z = -cos(a) * r;
      if (abs(x - river(z)) < 8 || (z < -10 && abs(x) < 15) || (z < -24 && x > 17) || (z > 0 && abs(x) < 6)) continue;
      fir(site, 'far', [x, max(0, (r - 17) * 0.12 + max(0, r - 30) * 0.1) - 0.2, z], 4.5 + roll() * 5.5, needles, i, 4 + (i % 2));
    }
  }

  react(events: GameEvent[], spells: SpellView): void {
    for (const e of events) {
      if (e.type === 'doused') spells.scatter(e.x as number, 1.2, e.z as number, 60, { colors: [0xf0f8ff, 0xbcd8ee], width: 1, speed: 2.2, size: 0.6, life: 1.4, pull: 1.2 });
      if (e.type === 'woken') spells.scatter(e.x as number, 1.1, e.z as number, 46, { colors: [0xffb040, 0xff7a24, 0xffe09a], width: 0.8, speed: 3.6, size: 0.28, life: 0.9, pull: 2 });
    }
  }

  draw({ land, w, dt }: Seen): void {
    const burns = (i: number) => isReady({ land, time: w.time }, i);
    this.fires.draw(burns, dt);
    this.warm.draw(i => (burns(i) ? 1 : 0), dt);
  }
}
const smooth = (a: number, b: number, v: number) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const sectorOf = (from: number, to: number, i: number, n: number): Flat[] => { const a = (i / n) * PI * 2, b = ((i + 1) / n) * PI * 2, m = (a + b) / 2; return [[sin(a) * to, cos(a) * to], [sin(m) * to, cos(m) * to], [sin(b) * to, cos(b) * to], [sin(b) * from, cos(b) * from], [sin(a) * from, cos(a) * from]]; };
