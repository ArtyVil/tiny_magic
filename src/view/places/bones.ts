import * as THREE from 'three';
import { isReady, thingsOf } from '../../game/places';
import type { GameEvent } from '../../game/world';
import { curve, dice, horn, plain, rock, shaded, topped, tube, type Paint, type Spot } from '../bosses/clay';
import type { SpellView } from '../spell-view';
import type { Air } from './air';
import { clump, fronds, mesa, paved, rubble, soil, spikes, tuft } from './builders';
import { drift, flowing, Pools, under } from './flow';
import { near, rising, Site, toward, type Lamp, type PlaceView, type Seen } from './kit';
import { cells, disc, ground, hills, scatter, slab, trim, turned, type Flat } from './shapes';

const { PI, sin, cos, hypot, abs, min, max } = Math;
const AIR: Air = {
  top: 0x1d1030, middle: 0x6b2f52, horizon: 0xffa04a, below: 0x3a1a2a, sun: 0xffc878, sunAt: [-0.46, 0.13, -1], sunSize: 0.14,
  cloud: 0xb05a52, clouds: 0.66, cloudSize: 1.4, fog: 0x8f4a50, near: 28, far: 150, light: 0xffc48c, bright: 2.5, fill: 0xb4b0ff, filling: 1.15, sky: 0x9f86b8, ground: 0x7a4438, around: 1.8,
  grade: { shade: 0x5a1f7a, tint: 0.55, rich: 1.12, glow: 0.8, ring: 0xff6a2a },
};
const LAVA = 0xff5a1c, POOLS = thingsOf({ place: 'dragon', seats: 1 }).map(({ x, z, r }) => ({ x, z, r: r * 0.96 }));
const BONE: [number, number, number] = [0x9c7860, 0xecd4ac, 0xfff4d8];

/**
 * The Elder's Bones, for the dragon: what is left of one that was many times its size, curled round the place where it lay
 * down. Its skull lies straight ahead and its ribs close round both sides. Two springs still rise there, with green round
 * them, in ground that is cracked by lava.
 */
export class Bones implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly pools: Pools;

  constructor() {
    const site = new Site();
    this.floor(site);
    this.skeleton(site);
    this.beyond(site);
    this.root = site.build();
    this.pools = new Pools(POOLS, flowing('water', 0x0f6d7c, 0x35c4b8, 0xd8fff0, 0x4a2620), 0.02);
    this.root.add(under('lava', [0x5a100c, 0xd8420f, 0xffb84a], -0.17, 24), this.pools.mesh, drift({ kind: 'ember', count: 330, colors: [0xff8a30, 0xffc060, 0xff5a1c], high: 14, wide: 50, speed: 0.9 }), drift({ kind: 'mote', count: 70, colors: [0x6a5058, 0x8a6a68], high: 10, wide: 46, size: 1.3 }));
  }

  private floor(site: Site) {
    const dry = paved([0x5f586a, 0x686074, 0x554e62, 0x736a78], { vary: 0.18, glow: LAVA, edge: 1.24, dim: 15 }), wet = paved([0x6d6a58, 0x77745e, 0x62645a], { vary: 0.14, edge: 1.2 });
    const seeds = scatter(148, 21.4, 11, 0.62), roll = dice(3);
    for (const c of cells(seeds, disc(21.6, 26))) {
      const x = c.reduce((s, p) => s + p[0], 0) / c.length, z = c.reduce((s, p) => s + p[1], 0) / c.length, r = hypot(x, z);
      // The springs lie in the floor, so stones are cut back round them.
      let line: Flat[] = c, green = false;
      for (const p of POOLS) { const dx = p.x - x, dz = p.z - z, d = hypot(dx, dz) || 1; if (d < p.r + 1.9) green = true; if (d < p.r * 0.55) line = []; else if (d < p.r + 2) line = trim(line, [p.x - (dx / d) * p.r * 0.96, p.z - (dz / d) * p.r * 0.96], dx / d, dz / d); }
      if (line.length < 3) continue;
      const crack = 0.05 + (r > 5 && roll() < 0.3 ? 0.07 : 0) + max(0, r - 15) * 0.02;
      site.add('floor', slab(line, { top: -roll() * 0.03 + (r > 15.5 ? (roll() - 0.3) * 0.5 : 0), gap: crack, cut: 0.07, deep: 0.6 }), green ? wet : dry);
    }
    // Green round the springs, the only green there is.
    const moss = topped(shaded(0x4a4a3c, 0x7c7a5c, 0xa8a67c, 0.2), 0x5f8a3a, 0x9cc054, 0.3, 0.7);
    POOLS.forEach(({ x, z, r }, n) => {
      site.add('floor', turned([[r * 1.12, -0.12], [r * 1.09, 0.035], [r * 0.99, 0.035], [r * 0.95, -0.12]], 20), moss, { at: [x, 0, z] });
      for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2 + n, k = 0.16 + roll() * 0.18; site.add('tall', rock(k * 1.3, k * 0.6, k, i + n * 20, 10, 3), moss, { at: [x + sin(a) * r * 1.09, 0.02, z + cos(a) * r * 1.09], turn: [0, i, 0] }); }
      for (let i = 0; i < 9; i++) { const a = i * 0.71 + n * 2, far = r * (1.18 + roll() * 0.16); tuft(site, [x + sin(a) * far, 0, z + cos(a) * far], 0.55 + roll() * 0.3, 7, [0x4f7a34, 0x7da844, 0xa8c85c], i + n * 9); }
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + n + 0.6, far = r * 1.25; fronds(site, 'leaf', [x + sin(a) * far, 0.06, z + cos(a) * far], 0.75, 7, shaded(0x3d6a30, 0x6f9e40, 0xa6cc5e), i + n * 5, { up: 0.9, droop: 0.75 }); }
    });
    // Where the floor ends, ash and dark sand rise towards the bones.
    const ash = soil(0x4b3c4e, 0x85707a, { size: 2.4, dim: 24, steep: 0x3c2f40 });
    site.add('floor', ground(15, 34, (x, z) => { const r = hypot(x, z); return (r - 17.2) * 0.16 + hills(x * 2.2, z * 2.2, 6) * 0.55 - 0.24; }, 8, 56), ash);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * PI * 2, k = 0.5 + roll() * 0.7; site.add('tall', rock(k, k * 0.8, k * 0.9, i + 50, 12, 3.4), toward(shaded(0x2c1f2a, 0x5a4450, 0x876c70, 0.24), LAVA, 0.12, -0.5, 0.7), { at: [sin(a) * (15.1 + roll() * 0.8), 0.05, cos(a) * (15.1 + roll() * 0.8)], turn: [roll(), i, 0] }); }
  }

  private skeleton(site: Site) {
    const lamps: Lamp[] = [{ at: [-9, -1, -21], color: LAVA, reach: 11, power: 0.5 }, { at: [9, -1, -21], color: LAVA, reach: 11, power: 0.5 }];
    const old: Paint = near(rising(topped(shaded(...BONE, 0.18), 0xa08a78, 0xc8b49c, 0.8, 0.3), -1, 3.5, 0.6), lamps), dark = plain(0x2a1620, 0.3), roll = dice(8);
    // The spine lies in a great curve, from behind the skull round the right to the tail on the left. Under it, the ribs still stand on both sides.
    const spine = curve([-1, 8.2, -38], [9, 9.4, -36], [20, 10.2, -29], [28, 10.4, -17], [30.5, 9.8, -3], [29, 8.2, 10], [22, 5.4, 22], [10, 2.8, 30], [-5, 1.3, 33], [-19, 0.5, 28], [-28, 0.2, 17], [-31, 0.4, 5], [-29.5, 0.9, -7]);
    const bones = 62, thick = (t: number) => (t < 0.3 ? 0.9 + t * 1.2 : 1.26 - (t - 0.3) * 1.5);
    site.add('far', tube(spine, { radius: t => thick(t) * 0.78, sides: 7, rings: 70 }), old);
    for (let i = 0; i < bones; i++) {
      const t = (i + 0.5) / bones, at = spine.getPointAt(t), way = spine.getTangentAt(t), size = thick(t);
      site.group({ at: at.toArray() as Spot, turn: [0, Math.atan2(way.x, way.z), 0] }, () => {
        site.add('far', turned([[0.8 * size, -0.95 * size], [1.24 * size, -0.55 * size], [0.86 * size, 0], [1.24 * size, 0.55 * size], [0.8 * size, 0.95 * size]], 8), old, { turn: [PI / 2, 0, 0] });
        site.add('far', horn(curve([0, 0.6 * size, 0], [0, 2.3 * size, -0.3 * size], [0, 3.5 * size, -1.2 * size]), 0.5 * size, { sides: 4, rings: 4, flat: 0.5 }), old);
        for (const s of [-1, 1]) {
          const chest = t > 0.16 && t < 0.52 && i % 2 === 0, big = 1 - abs(t - 0.32) * 1.7, high = at.y;
          if (!chest) site.add('far', horn(curve([s * 0.7 * size, 0.1 * size, 0], [s * 1.9 * size, 0.2 * size, -0.3 * size]), 0.34 * size, { sides: 4, rings: 2 }), old);
          else if (!(s < 0 && i === 18)) site.add('far', horn(curve([s * 0.6, 0.1, 0], [s * 3.4 * big, 0.7, -0.3], [s * 6.3 * big, -high * 0.3, -0.5], [s * 6.7 * big, -high * 0.68, 0.1], [s * 5.0 * big, -high * 0.98, 1.0]), 0.62, { sides: 6, rings: 12, blunt: 0.55 }), old);
        }
      });
    }
    for (let i = 0; i < 5; i++) { // on the left they have broken off and stand in the ash
      const z = -13 + i * 5.6, x = -24.5 - (i % 2) * 1.4, high = [8.6, 10.4, 5.2, 9.4, 6.8][i];
      site.add('far', horn(curve([x - 1.5, -1.2, z], [x - 1.6, high * 0.45, z + 0.4], [x + 0.6, high * 0.86, z + 0.9], [x + 4.6, high, z + 1.2]), 0.86, { sides: 6, rings: 9, blunt: 0.7 }), old);
      if (i === 2) site.add('far', horn(curve([x + 5, 0.7, z - 1.5], [x + 1, 1.0, z + 0.4], [x - 3.2, 2.2, z + 2]), 0.7, { sides: 6, rings: 6 }), old);
    }
    // The skull, with its jaw on the ground, looking at whoever comes.
    site.group({ at: [-1.4, 0.4, -29.5], turn: [0.1, 0.1, 0.04], size: 2.15 }, () => {
      site.add('far', rock(2.5, 1.9, 2.9, 5, 30, 2.8), old, { at: [0, 3.9, -2.4] });
      site.add('far', rock(1.75, 1.25, 3.1, 6, 26, 3), old, { at: [0, 3.0, 1.4], turn: [0.16, 0, 0] });
      site.add('far', rock(1.35, 0.8, 1.1, 7, 18, 2.6), old, { at: [0, 2.9, 3.9] });
      for (const s of [-1, 1]) {
        site.add('far', rock(0.86, 0.72, 0.7, 8, 16, 2.4), dark, { at: [s * 1.62, 4.0, -0.35], turn: [0, s * 0.5, s * 0.3] });
        site.add('glow', rock(0.2, 0.2, 0.16, 9, 10, 2), plain(0xff7a2a), { at: [s * 1.98, 3.98, 0.32] }); // something still burns in there
        site.add('far', rock(1.05, 0.36, 0.9, 10, 14, 3), old, { at: [s * 1.7, 4.85, -0.2], turn: [0.1, s * 0.4, s * -0.36] });
        site.add('far', rock(0.34, 0.26, 0.42, 11, 10, 2), dark, { at: [s * 0.52, 3.4, 4.5] });
        site.add('far', horn(curve([s * 1.9, 5.0, -3.4], [s * 3.4, 6.5, -4.6], [s * 4.4, 8.6, -4.4], [s * 4.3, 10.6, -2.8]), 0.86, { sides: 7, rings: 12, ridges: 7 }), shaded(0x4c3438, 0x86665c, 0xc4a488));
        site.add('far', horn(curve([s * 2.3, 3.6, -3.2], [s * 3.9, 4.2, -4.4], [s * 5.2, 5.6, -4.6]), 0.55, { sides: 6, rings: 7, ridges: 4 }), shaded(0x4c3438, 0x86665c, 0xc4a488));
        for (let i = 0; i < 7; i++) site.add('far', horn(curve([s * (1.42 - i * 0.11), 2.35 - i * 0.02, 0.2 + i * 0.68], [s * (1.5 - i * 0.12), 1.55 - (i % 2) * 0.25, 0.32 + i * 0.68], [s * (1.36 - i * 0.12), 0.95 - (i % 2) * 0.4 + (i > 4 ? -0.2 : 0), 0.16 + i * 0.68]), 0.25, { sides: 5, rings: 4 }), old);
        site.add('far', tube(curve([s * 2.2, 2.2, -3], [s * 2.1, 0.4, -1.2], [s * 1.5, -0.1, 2], [s * 0.4, 0, 4.4]), { radius: t => 0.62 - t * 0.2, sides: 6, rings: 9, flat: 1.4 }), old);
        for (let i = 0; i < 5; i++) site.add('far', horn(curve([s * (1.75 - i * 0.2), 0.2, 0.4 + i * 0.8], [s * (1.8 - i * 0.2), 1.0, 0.5 + i * 0.8]), 0.2, { sides: 5, rings: 3 }), old);
      }
      for (let i = 0; i < 6; i++) site.add('far', horn(curve([(i - 2.5) * 0.36, 5.2 - abs(i - 2.5) * 0.12, -1.4 - (i % 2) * 0.5], [(i - 2.5) * 0.55, 6.5 - abs(i - 2.5) * 0.24, -2.8]), 0.26, { sides: 4, rings: 3 }), old);
    });
    // A huge hand, half in the ash.
    site.group({ at: [17.4, 0.3, -15.5], turn: [0, -0.7, 0] }, () => {
      for (let i = 0; i < 4; i++) { const a = -0.55 + i * 0.36; site.add('far', tube(curve([0, 0.6, 0], [sin(a) * 1.9, 1.35, cos(a) * 1.9], [sin(a) * 3.1, 0.5, cos(a) * 3.1]), { radius: t => 0.36 - t * 0.08 + 0.09 * cos(t * PI * 4), sides: 6, rings: 8 }), old); site.add('far', horn(curve([sin(a) * 3.0, 0.55, cos(a) * 3.0], [sin(a) * 3.9, 0.7, cos(a) * 3.9], [sin(a) * 4.5, -0.3, cos(a) * 4.5]), 0.3, { sides: 5, rings: 4 }), shaded(0x2c1c22, 0x5c4040, 0x947464)); }
      site.add('far', tube(curve([0, 0.5, 0.2], [0.8, 1.6, -3], [3, 3.4, -6.6]), { radius: t => 0.55 + 0.28 * abs(t - 0.5) * 2, sides: 7, rings: 7 }), old);
    });
    for (let i = 0; i < 9; i++) { const a = roll() * 6, r = 15.6 + roll() * 2; site.add('tall', rock(0.3 + roll() * 0.3, 0.2, 0.5, i, 10, 3), old, { at: [sin(a) * r, 0.1, cos(a) * r], turn: [0, a * 3, 0] }); }
  }

  private beyond(site: Site) {
    const cliff = toward(shaded(0x2a1826, 0x573442, 0x8a5a58, 0.24), LAVA, 1, -4.5, 0.75), ash = soil(0x4b3444, 0x8a6266, { size: 8, dim: 999 });
    site.add('far', ground(33, 170, (x, z) => 0.6 + hills(x * 0.5, z * 0.5, 3) * 4.4 * min(1, (hypot(x, z) - 32) / 20), 8, 44), ash);
    // Volcanoes. Light runs down the nearest.
    ([[-0.62, 98, 34, 46], [0.5, 120, 40, 58], [1.5, 100, 30, 38], [-1.7, 104, 32, 42], [2.6, 110, 36, 40]] as [number, number, number, number][]).forEach(([a, far, wide, high], i) => {
      const x = sin(a) * far, z = -cos(a) * far, cone = site.add('far', mesa(wide, high, i + 5, { steep: 0.2, rows: 7, sides: 15 }), shaded(0x2a1826, 0x4e2f3e, 0x7c4c50, 0.22), { at: [x, -3, z] });
      site.add('glow', turned([[wide * 0.2, 0], [wide * 0.13, 0.4], [0, 0.5]], 12), plain(0xff8a34), { at: [x, high * 0.985 - 3, z] });
      if (i < 3) for (let k = 0; k < 3; k++) { const s = (k - 1) * 0.5, long: [number, number][] = [[s * 3, high * 0.44], [s * 5 + sin(k * 5) * 2, high * 0.2], [s * 9, -high * 0.05], [s * 11 + sin(k * 3) * 3, -high * 0.3]]; site.carve('glow', { on: [cone], lines: [long], width: 1.5 - k * 0.3, at: [x, high * 0.5 - 3, z], out: [-x, 6, -z], lift: 0.5 }, plain(0xff6a24)); }
    });
    // Points of black glass, hot at the root, stand between the bones.
    ([[0.95, 21.6, 5], [-0.62, 21.8, 6.4], [-1.42, 20.4, 4.6], [2.15, 21, 5.4], [-2.35, 20.8, 6], [3.05, 21.4, 4.8]] as [number, number, number][]).forEach(([a, r, high], i) => spikes(site, 'far', [sin(a) * r, -0.8, -cos(a) * r], high, 6, toward(shaded(0x170f1c, 0x3c2a3c, 0x7a5a68, 0.3), 0xe0481a, 1.6, -0.8, 0.95), i + 20, { wide: 0.12, lean: 0.4 }));
    for (const [i, [a, r]] of ([[0.32, 20], [-0.28, 20.5], [1.3, 19.8], [-1.9, 19.6], [2.6, 20]] as Flat[]).entries()) rubble(site, 'far', [sin(a) * r, 0, -cos(a) * r], 2.4, 7, 0.8, cliff, i + 33, 0.2);
    // Two palms that found the water.
    const bark = shaded(0x4a3230, 0x7c5a48, 0xa98468);
    ([[-12.4, 15.6, 6.4, 1.1], [15.7, 5.6, 5.4, -1.0], [-16.2, 3.2, 4.8, 0.7]] as [number, number, number, number][]).forEach(([x, z, high, lean], i) => {
      const way = curve([x, -0.4, z], [x + lean * 0.3, high * 0.5, z], [x + lean, high, z - 0.4]);
      site.add('tall', tube(way, { radius: t => 0.24 - t * 0.09 + 0.03 * abs(sin(t * 34)), sides: 6, rings: 14 }), bark);
      fronds(site, 'leaf', [x + lean, high, z - 0.4], 2.5, 10, shaded(0x3a5c2c, 0x6a9440, 0xa4c45c), i + 4, { up: 0.62, droop: 0.95, wide: 0.13 });
      clump(site, [x + 0.7, 0.2, z + 0.5], 0.6, [0x3a5c2c, 0x6a9440, 0xa4c45c], i + 60, { leaves: 16 });
    });
  }

  react(events: GameEvent[], spells: SpellView): void {
    for (const e of events) if (e.type === 'boiled') spells.scatter(e.x as number, 0.5, e.z as number, 90, { colors: [0xf4f8f6, 0xd8e8e8], width: 3.4, speed: 1.4, size: 0.9, life: 1.8, pull: 1.6 });
  }

  draw({ land, w, dt }: Seen): void {
    this.pools.draw(i => isReady({ land, time: w.time }, i), dt, 0.1);
  }
}
