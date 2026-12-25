import * as THREE from 'three';
import { LAMPS } from '../../game/lanterns';
import { DRILLS, PLATE_SECONDS, thingsOf, type Drill } from '../../game/places';
import type { RuneId } from '../../spells';
import { curve, dice, hue, plain, rock, shaded, topped, tube, type Paint, type Spot } from '../bosses/clay';
import type { Air } from './air';
import { birch, clump, cloth, crag, flatLine, isle, lampPost, mesa, paved, ringOf, rubble, rune, soil, stoneRing, tuft } from './builders';
import { drift, flowing, Pools } from './flow';
import { Meadow } from './meadow';
import { lampLight, lay, picked, rising, Site, things, toward, type PlaceView, type Seen } from './kit';
import { brick, cutout, disc, ground, hills, inset, loft, sector, slab, turned, type Flat } from './shapes';

const { PI, sin, cos, hypot, max } = Math;
const AIR: Air = {
  top: 0x3f4f9c, middle: 0x8f93cf, horizon: 0xffdcae, below: 0x9aa0cc, sun: 0xfff2cc, sunAt: [-0.5, 0.22, -1], sunSize: 0.11,
  cloud: 0xfff0e4, clouds: 0.56, cloudSize: 1.1, fog: 0xc7b8c4, near: 34, far: 165, light: 0xffe0a8, bright: 2.6, fill: 0xe8dcd8, filling: 1.25, sky: 0xc0c4f0, ground: 0x7d8a5c, around: 1.8,
  grade: { shade: 0x3a3fa0, tint: 0.5, rich: 1.03, glow: 0.65, ring: 0xffd070 },
};
const GOLD: [number, number, number] = [0xb96a1e, 0xeca02c, 0xffd860], RUST: [number, number, number] = [0x8f3420, 0xd9622a, 0xf6a04a], RED: [number, number, number] = [0x7d2431, 0xc4413a, 0xee7d55], OLIVE: [number, number, number] = [0x5a6a28, 0x98a238, 0xd4cf60];
const PALE = [0xd9d0ba, 0xcfc5ae, 0xe2dac6, 0xc6bda8], BLUE = 0x4fc4ff;
const EDGE = 21;
const GRASS = soil(0x4f7a38, 0x8fae4a, { size: 1.6, dim: 13, steep: 0x7b6a48 });
const rise = (x: number, z: number) => { const r = hypot(x, z); return r < 14.4 ? -0.02 : (r - 14.4) * 0.1 * (0.6 + hills(x * 2, z * 2, 4)) - 0.02; };

/**
 * The Rune Garden, for practice: a clearing among birches in autumn. The target stands on a dial of old stone, and rings on
 * the ground show how far 4, 8 and 12 steps are. The great rings behind it carry the first rune of every element.
 */
export class Garden implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  /** Which lamps burn. Without a run all of them do. */
  lit: (i: number) => boolean = () => true;
  private readonly plates: THREE.InstancedMesh;
  private readonly signs: Record<Drill, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>;
  private readonly lamps: THREE.InstancedMesh;
  private readonly glows = LAMPS.map(() => 1);
  private readonly pools: Pools;
  private readonly ship: THREE.Group;
  private readonly meadow: Meadow;

  constructor() {
    const site = new Site();
    this.floor(site);
    this.edge(site);
    this.beyond(site);
    this.root = site.build();
    this.meadow = new Meadow(this.root, { count: 40000, near: 2.4, far: EDGE - 0.6, high: rise, bare: thingsOf({ place: 'training', seats: 1 }).map(({ x, z, r }) => ({ x, z, r: r * 1.15 })), soil: GRASS, tips: [0xa4c452, 0x8fb84a, 0xc6d66a, 0xb2cc58], low: 0.2, tall: 0.55 });
    this.root.add(this.meadow.root);

    const all = thingsOf({ place: 'training', seats: 1 }), stone = paved(PALE);
    const plates = DRILLS.map(d => all.find(s => s.use === d)!);
    this.plates = things(3, clay => { clay.add('', turned([[1.12, -0.1], [1.12, 0.03], [1.04, 0.07], [0.9, 0.07], [0.86, 0.045], [0, 0.045]], 12), stone); });
    this.plates.castShadow = false;
    plates.forEach((p, i) => lay(this.plates, i, p.x, 0, p.z));
    this.signs = Object.fromEntries(DRILLS.map((d, i) => {
      const sign = new THREE.Mesh(flatLine(rune(({ still: 'circle', moving: 'wave', sparring: 'zigzag' } as const)[d], 0.95), 0.1), new THREE.MeshBasicMaterial({ color: BLUE }));
      sign.position.set(plates[i].x, 0.055, plates[i].z);
      sign.rotation.y = -PI / 2;
      this.root.add(sign);
      return [d, sign];
    })) as Garden['signs'];
    this.pools = new Pools(all.filter(s => s.use === 'pool'), flowing('stars', 0x0c1c5a, 0x2566c0, 0xbfe8ff), 0.04);
    this.lamps = things(LAMPS.length, clay => { clay.add('', turned([[0.1, 0], [0.19, 0.12], [0.19, 0.34], [0.12, 0.46]], 6), plain(0xffd27a, 0.2)); }, lampLight(0xc07a24));
    this.ship = airship();
    this.root.add(this.plates, this.pools.mesh, this.lamps, this.ship, drift({ kind: 'leaf', count: 110, colors: [0xf2b632, 0xe8792c, 0xd2503a, 0xf6cf6a], high: 13, wide: 48 }), drift({ kind: 'mote', count: 90, colors: [0x9fe8ff, 0xfff0b0], high: 5, wide: 40, size: 0.7 }));
  }

  private floor(site: Site) {
    site.add('floor', ground(0, EDGE, rise, 11, 60), GRASS);
    const stone = paved(PALE, { dim: 11 }), mossy: Paint = topped(stone, 0xa3a878, 0xb9b98c, 0.9, 0.2), dark = paved([0xa59a86, 0x998f7d]), inlay = plain(0x5b83b8, 0.2);
    site.group({ at: [0, 0, -1] }, () => {
      // The dial.
      ringOf(site, 0, 0.62, 1, dark, 1, { loose: 0, bumps: 0, top: 0.05 });
      ringOf(site, 0.66, 2.1, 10, stone, 2, { loose: 0, top: 0.03 });
      ringOf(site, 2.12, 2.3, 20, dark, 3, { loose: 0, top: 0.02, gap: 0.015, cut: 0.02 });
      ringOf(site, 2.32, 3.3, 14, mossy, 4, { loose: 0.2, top: 0.03 });
      (['triangle', 'circle', 'wave', 'star', 'zigzag', 'spiral', 'snake'] as RuneId[]).forEach((id, i) => { const a = (i / 7) * PI * 2; site.group({ at: [sin(a) * 2.8, 0.045, cos(a) * 2.8], turn: [0, a, 0] }, () => site.add('floor', flatLine(rune(id, 0.52), 0.06), inlay)); });
      // How far 4, 8 and 12 steps are, with as many dots on a stone towards where you start.
      [4, 8, 12].forEach((far, n) => {
        ringOf(site, far - 0.13, far + 0.13, 16 + n * 14, mossy, 8 + n, { loose: 0.25, gap: 0.03, cut: 0.03, top: 0.02, skip: 0.07 });
        for (const turn of [0.42, -0.42]) site.group({ turn: [0, turn, 0], at: [sin(turn) * far, 0, cos(turn) * far] }, () => {
          site.add('floor', slab([[-0.62, 0.3], [0.62, 0.3], [0.62, -0.3], [-0.62, -0.3]], { top: 0.045, gap: 0, cut: 0.05 }), stone);
          for (let i = 0; i <= n; i++) site.add('floor', turned([[0.1, 0.05], [0.08, 0.062], [0, 0.062]], 8), inlay, { at: [(i - n / 2) * 0.34, 0, 0] });
        });
      });
    });
    // Paths of old slabs from the dial to the four gates.
    const roll = dice(12);
    for (let i = 0; i < 4; i++) for (let far = i === 0 ? 2.9 : i === 2 ? 4.9 : 3.9; far < 16; far += 1.35) {
      const out = [sin((i * PI) / 2), cos((i * PI) / 2)], long = 1.25;
      for (const s of [-1, 1]) {
        if (roll() < 0.13) continue;
        const w = 0.8 + roll() * 0.12, x = out[0] * far, z = out[1] * far, corner = (u: number, v: number): Flat => [x + out[0] * u + out[1] * v * s, z + out[1] * u - out[0] * v * s], line: Flat[] = [corner(0, 0.03), corner(long, 0.03), corner(long - roll() * 0.12, w), corner(roll() * 0.12, w)];
        site.add('floor', slab(turnsUp(line), { top: 0.012 + roll() * 0.02, gap: 0.03, cut: 0.05, deep: 0.2 }), mossy);
      }
    }
    // Roots and stones round the pools.
    for (const [i, { x, z, r }] of thingsOf({ place: 'training', seats: 1 }).filter(s => s.use === 'pool').entries()) {
      const bark = shaded(0x6d6660, 0xb5aca0, 0xe6ddd0, 0.2);
      site.add('floor', ringShape(r * 0.93, r * 1.2, 0.02, 0.09), stone, { at: [x, 0, z] });
      for (let k = 0; k < 7; k++) { const a = k * 0.9 + i, b = a + 0.7 + (k % 3) * 0.25, spot = (t: number, far: number, y: number): Spot => [x + sin(t) * far, y, z + cos(t) * far]; site.add('tall', tube(curve(spot(a, r * 1.55, -0.05), spot(a + 0.2, r * 1.2, 0.17), spot((a + b) / 2, r * 1.0, 0.2), spot(b, r * 1.16, 0.12), spot(b + 0.2, r * 1.5, -0.06)), { radius: t => 0.1 * (0.5 + sin(t * PI) * 0.7), sides: 5, rings: 8 }), bark); }
      site.group({ at: [x, 0, z] }, () => { for (let k = 0; k < 5; k++) { const a = k * 1.3 + 0.4; tuft(site, [sin(a) * r * 1.35, 0, cos(a) * r * 1.35], 0.5, 7, [0x5f8a3c, 0x86ad4a], k + i * 9); } });
    }
    // Grass and small flowers, low enough not to hide any mark on the ground.
    for (let i = 0; i < 128; i++) {
      const a = i * 2.39996, r = 4.6 + Math.sqrt(i / 128) * 15.4, x = sin(a) * r, z = cos(a) * r;
      if (Math.abs(x) < 1.6 || Math.abs(z) < 1.6) continue;
      tuft(site, [x, max(0, (r - 14.4) * 0.05), z], r < 13.5 ? 0.24 + roll() * 0.12 : 0.55 + roll() * 0.4, 7, [0x5c8a38, 0x7fa744, 0xa8bf58], i + 3);
      if (i % 3 === 0) for (let k = 0; k < 4; k++) site.add('leaf', rock(0.06, 0.05, 0.06, k + i, 8, 2), picked([0xfff2d8, 0xffc05a, 0xc9a0f0]), { at: [x + (roll() - 0.5) * 1.1, 0.16 + roll() * 0.12 + max(0, (r - 14.4) * 0.08), z + (roll() - 0.5) * 1.1] }, 0.02);
    }
  }

  private edge(site: Site) {
    const stone = topped(shaded(0x776d60, 0xb9ae98, 0xe6dcc4, 0.2), 0x7f9640, 0xb4c060, 0.7, 0.5), wood = shaded(0x3f2d27, 0x6f4e3a, 0x98704f);
    // A low wall of single stones, with gaps where the paths go through.
    for (let i = 0; i < 44; i++) {
      const a = ((i + 0.5) / 44) * PI * 2, k = 0.42 + ((i * 37) % 10) * 0.035;
      if (Math.abs(sin(a)) < 0.13 || Math.abs(cos(a)) < 0.13) continue;
      site.add('tall', rock(k * 1.25, k * 0.75, k, i + 1, 14, 3.4), stone, { at: [sin(a) * 14.9, 0.05, cos(a) * 14.9], turn: [0, i * 1.7, 0] });
    }
    LAMPS.forEach(({ x, z }) => lampPost(site, [x * 1.115, -0.05, z * 1.115], 3.1, Math.atan2(-z, x) + PI, wood));
    // Six-sided gates at the ends of the two side paths and behind you.
    for (const [i, a] of [PI / 2, -PI / 2, 0].entries()) site.group({ at: [sin(a) * 18.2, 0.1, cos(a) * 18.2], turn: [0, a, 0] }, () => stoneRing(site, 'tall', { far: 3.5, thick: 1.05, deep: 1.2, stones: 6, runes: ([['heart', 'eight', 'cup'], ['arrow', 'hook', 'loops'], ['six', 'spear', 'wings']] as RuneId[][])[i], glow: BLUE }, { at: [0, 2.1, 0], turn: [0, 0, PI / 6] }, stone));
    // Birches all round, with room to look between them.
    const spots: [number, number, number, [number, number, number]][] = [[0.38, 17.6, 9.5, GOLD], [0.72, 19.4, 10.5, RUST], [1.12, 17.3, 8.4, GOLD], [1.95, 18.2, 9.8, OLIVE], [2.25, 17.4, 8.6, GOLD], [2.62, 19.6, 11, RED], [-0.42, 17.8, 9, RUST], [-0.8, 19.2, 10.8, GOLD], [-1.2, 17.2, 8.2, OLIVE], [-1.98, 17.9, 9.4, RED], [-2.3, 19.5, 10.6, GOLD], [-2.66, 18.4, 9, RUST]];
    spots.forEach(([a, r, high, leaves], i) => birch(site, [sin(a) * r, 0.3, cos(a) * r], { high, leaves, seed: i + 5, lean: [sin(a + i) * 1.3 + sin(a) * 0.9, cos(a + i) * 1.3 + cos(a) * 0.9] }));
    for (const [i, [a, r]] of ([[1.4, 17.2], [-1.45, 17.6], [2.95, 18.6], [-2.95, 17.8], [0.2, 19.8], [-0.18, 19.6]] as Flat[]).entries()) clump(site, [sin(a) * r, 0.55, cos(a) * r], 1.0 + (i % 3) * 0.2, i % 2 ? [0x3e5c2c, 0x6d8a3c, 0xa4b85a] : RUST, i + 70, { leaves: 16 });
    rubble(site, 'tall', [15.8, 0, -9], 1.4, 5, 0.5, stone, 5);
    rubble(site, 'tall', [-15.4, 0, 10], 1.4, 5, 0.5, stone, 6);
    site.add('far', crag(EDGE * 0.99, 20, 14, { rows: 8, sides: 28, top: -0.3 }), toward(shaded(0x4c4458, 0x7c7084, 0xa89c98, 0.22), 0x6d7a45, -4, 0, 0.8));
    // A few roots hang over the edge.
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, r = EDGE * 0.96; site.add('far', tube(curve([sin(a) * r, 0, cos(a) * r], [sin(a) * (r + 1), -1.4, cos(a) * (r + 1)], [sin(a + 0.05) * (r + 0.3), -3.6 - (i % 3), cos(a + 0.05) * (r + 0.3)]), { radius: t => 0.24 * (1 - t) + 0.03, sides: 4, rings: 5 }), wood); }
  }

  private beyond(site: Site) {
    const stone = topped(shaded(0x6f665c, 0xb5aa95, 0xeadfc8, 0.2), 0x7f9640, 0xb4c060, 0.62, 0.6), grass = soil(0x5b8040, 0x97b352, { size: 2, dim: 999 }), under = shaded(0x574e66, 0x857a90, 0xb0a4a4, 0.22);
    // The great rings that lean into each other. Every stone carries a rune.
    const first: RuneId[] = ['triangle', 'circle', 'wave', 'star', 'zigzag', 'spiral', 'snake'];
    stoneRing(site, 'far', { far: 8.2, thick: 1.9, deep: 2.1, stones: 16, runes: first, glow: BLUE, missing: [2] }, { at: [-3.6, 3.7, -26], turn: [-0.32, 0.34, 0.12] }, stone);
    stoneRing(site, 'far', { far: 7.4, thick: 1.7, deep: 1.9, stones: 14, runes: [...first].reverse(), glow: BLUE }, { at: [4.6, 3.1, -27.5], turn: [0.3, -0.42, -0.1] }, stone);
    isle(site, [0, -0.2, -28], 13.5, grass, under, 3, () => {
      ringOf2(site, 2.6, stone);
      site.add('glow', turned([[0.62, 0], [0.62, 0.06], [0, 0.06]], 14), plain(0x8fdcff), { at: [0, 0.92, 0] });
      for (const [i, [x, z]] of ([[-9, 3], [9.4, 1.5], [-6.5, -6], [7, -6.4], [0.5, -9]] as Flat[]).entries()) birch(site, [x, 0, z], { high: 10 + (i % 3) * 1.4, leaves: [GOLD, RED, RUST, GOLD, OLIVE][i], seed: i + 90, layer: 'far', rich: 1.25, lean: [x * 0.12, z * 0.1] });
    });
    // The round house, on its own piece of land.
    isle(site, [24, -1.4, -17], 8, grass, under, 5, () => this.house(site));
    for (let i = 0; i < 5; i++) site.add('far', brick(1.5, 0.12, 0.62, 0.03), shaded(0x4b362b, 0x7f5b42, 0xa9805c), { at: [16.4 + i * 0.75, 0.05 - i * 0.18, -11.6 - i * 0.5], turn: [0, 0.58, -0.18 + (i % 2) * 0.05] });
    // Green cliffs with waterfalls, far away in the haze.
    ([[-0.95, 78, 17, 34], [0.35, 96, 24, 46], [1.35, 84, 20, 30], [2.5, 90, 22, 36], [-2.1, 82, 19, 40], [-0.25, 120, 26, 62]] as [number, number, number, number][]).forEach(([a, far, wide, high], i) => {
      const x = sin(a) * far, z = -cos(a) * far, side = topped(shaded(0x5d6a72, 0x8a9a86, 0xa9b88e, 0.24), 0x7da05a, 0xb4c878, 0.35, 0.75);
      site.group({ at: [x, -24, z] }, () => {
        site.add('far', mesa(wide, high * 0.85, i + 30, { steep: 0.5 }), side, { at: [0, 6, 0] });
        site.add('far', mesa(wide * 0.6, high * 1.15, i + 50, { steep: 0.42, sides: 10 }), side, { at: [wide * 0.3 * (i % 2 ? 1 : -1), 6, wide * 0.2] });
        site.add('far', crag(wide * 0.98, 22, i + 40, { rows: 4, sides: 13, top: 6 }), under);
      });
    });
    for (const [x, y, z, size] of [[-30, -4, -34, 4], [36, 3, -40, 3.4], [-40, 6, -14, 3], [34, -3, 20, 5], [-32, -2, 26, 5.5], [10, -5, 46, 6]] as [number, number, number, number][]) isle(site, [x, y, z], size, grass, under, x + 90, () => birch(site, [0, 0, 0], { high: size * 1.7, leaves: x > 0 ? RUST : GOLD, seed: size * 7, layer: 'far', rich: 1.4 }));
  }

  private house(site: Site) {
    const plaster = rising(shaded(0xb8a890, 0xe6dac0, 0xfff4dc, 0.12), 0, 1.6, 0.7), wood = shaded(0x4a3227, 0x7c573e, 0xa87e56, 0.2), moss = soil(0x55702f, 0x94a745, { dim: 999, size: 1.3 });
    site.group({ at: [-0.6, 0, 0], turn: [0, -0.95, 0], size: 1.25 }, () => {
      site.add('far', turned([[3.3, -0.2], [3.4, 0.6], [3.25, 2.2], [3.0, 2.5]], 14), plaster);
      site.add('far', turned([[4.1, 2.15], [4.25, 2.35], [3.4, 3.2], [2.1, 4.0], [0.7, 4.35], [0, 4.4]], 14), moss);
      for (let i = 0; i < 14; i++) { const a = (i / 14) * PI * 2; site.add('far', tube(curve([sin(a) * 3.2, 2.5, cos(a) * 3.2], [sin(a) * 4.4, 2.05, cos(a) * 4.4]), { radius: () => 0.09, sides: 4, rings: 1 }), wood); }
      // The round door and windows look towards the garden.
      const face = (a: number, make: () => void) => site.group({ at: [sin(a) * 3.36, 0, cos(a) * 3.36], turn: [0, a, 0] }, make), round = (r: number, thick: number) => cutout(disc(r, 14), thick, 0.03);
      face(0, () => { site.add('far', round(1.12, 0.3), stoneRim, { at: [0, 1.05, 0] }); site.add('far', round(0.88, 0.36), wood, { at: [0, 1.05, 0.02] }); site.add('glow', rock(0.07, 0.07, 0.07, 1, 8), plain(0xffd27a), { at: [0.5, 1.05, 0.24] }); });
      for (const a of [-0.95, 0.95]) face(a, () => { site.add('far', round(0.72, 0.24), wood, { at: [0, 1.4, 0] }); site.add('glow', round(0.55, 0.3), plain(0xffd98a), { at: [0, 1.4, 0.01] }); for (const t of [0, PI / 2]) site.add('far', brick(1.1, 0.07, 0.08, 0), wood, { at: [0, 1.4, 0.17], turn: [0, 0, t] }); });
      site.add('far', turned([[0.42, 2.9], [0.4, 4.7], [0.52, 4.75], [0.52, 5], [0.36, 5]], 7), shaded(0x7a6d62, 0xa8998a, 0xd0c2b0), { at: [-1.7, 0, -1.1] });
      for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; if (i !== 3) { site.add('far', brick(0.14, 0.9, 0.14, 0.02), wood, { at: [sin(a) * 5.6, -0.05, cos(a) * 5.6] }); if (i !== 2 && i < 6) site.add('far', brick(1.72, 0.1, 0.07, 0.01), wood, { at: [sin(a + 0.15) * 5.5, 0.55, cos(a + 0.15) * 5.5], turn: [0, a + 0.15, 0.03] }); } }
    });
    birch(site, [-3.4, 0, -4.2], { high: 12, leaves: GOLD, seed: 61, layer: 'far', rich: 1.7, lean: [2.6, 1] });
    birch(site, [4.6, 0, 1.8], { high: 7, leaves: RUST, seed: 62, layer: 'far', rich: 1.4 });
  }

  dense(share: number): void { this.meadow.dense = share; }

  draw({ land, dt, clock }: Seen): void {
    this.pools.draw(() => true, dt);
    for (const d of DRILLS) {
      const { color } = this.signs[d].material, on = land.drill === d, press = (land.press[d] ?? 0) / PLATE_SECONDS;
      color.copy(hue(on ? 0xffd27a : 0x3f86b8)).lerp(hue(0xffffff), on ? 0.15 + 0.15 * sin(clock * 3) : press);
      this.signs[d].scale.setScalar(1 + (on ? 0 : press * 0.18));
    }
    LAMPS.forEach(({ x, z }, i) => {
      this.glows[i] += ((this.lit(i) ? 1 : 0.02) - this.glows[i]) * (1 - Math.exp(-10 * dt));
      const a = Math.atan2(-z, x) + PI;
      lay(this.lamps, i, x * 1.115 + cos(a) * 0.62, 3.1 * 0.9 - 0.86, z * 1.115 - sin(a) * 0.62, this.glows[i] * (1 + 0.04 * sin(clock * 5 + i)));
    });
    this.ship.position.y = 11.5 + sin(clock * 0.5) * 0.45;
    this.ship.rotation.z = sin(clock * 0.37) * 0.025;
  }
}

const stoneRim: Paint = (p, to) => { shaded(0x8b8070, 0xb7ab96, 0xe0d4bc)(p, to); };
/** A round well edge, from one distance to another and from one height to another. */
const ringShape = (near: number, far: number, low: number, high: number) => turned([[far, low - 0.1], [far * 0.97, high], [near * 1.05, high], [near, low - 0.02]], 22);
/** Turns an outline round if its top would look down. */
const turnsUp = (line: Flat[]): Flat[] => (line.reduce((s, p, i) => { const q = line[(i + 1) % line.length]; return s + p[1] * q[0] - p[0] * q[1]; }, 0) > 0 ? line : [...line].reverse());
/** Two round steps with a basin on top. */
function ringOf2(site: Site, far: number, paint: Paint): void {
  for (const [r, y, h] of [[far, 0, 0.34], [far * 0.66, 0.34, 0.3], [far * 0.34, 0.64, 0.34]]) site.add('far', turned([[r, y], [r, y + h - 0.06], [r - 0.06, y + h], [0, y + h]], 14), paint);
  site.add('far', slab(inset(sector(0, 0.8, 0, PI * 2, 10).slice(0, -2), 0), { top: 0.99, deep: 0.1 }), paint);
}

/** A ship under a balloon that vines have grown over since it was moored here. It has its own group, because it sways. */
function airship(): THREE.Group {
  const site = new Site(), wood = shaded(0x4a2f24, 0x8a5a3a, 0xb98556, 0.2), dark = shaded(0x33221f, 0x5d3f31, 0x7d5a42), rope = plain(0x8d7355), vine = shaded(0x2f5426, 0x5a8a34, 0x8fb84a, 0.2), roll = dice(44);
  // The hull, from its nose at -x to its square end.
  const row = (x: number, wide: number, keel: number, rail: number): Spot[] => [-1, -0.92, -0.62, 0, 0.62, 0.92, 1].map((s, i): Spot => [x, [rail, rail * 0.45 + keel * 0.35, keel * 0.78, keel, keel * 0.78, rail * 0.45 + keel * 0.35, rail][i], s * wide]);
  const hull = [row(-5.2, 0.12, 0.35, 1.05), row(-4.2, 0.85, -0.55, 0.72), row(-2.4, 1.4, -1.0, 0.45), row(0, 1.6, -1.15, 0.4), row(2.4, 1.55, -1.0, 0.55), row(4.2, 1.3, -0.5, 0.95)];
  site.add('far', loft(hull), (p, to) => { (Math.floor((p.at.y + 3) * 2.6) % 2 ? wood : shaded(0x3e281f, 0x774c32, 0xa67448, 0.2))(p, to); });
  site.add('far', loft([[...hull[5]], hull[5].map((): Spot => [4.2, 0.3, 0])]), dark);
  site.add('far', loft(hull.map(r => [[r[0][0], r[0][1] - 0.28, r[0][2]], [r[6][0], r[6][1] - 0.28, r[6][2]]] as Spot[])), shaded(0x5a3d2c, 0x9a7048, 0xc79a68)); // the deck
  for (const s of [0, 6]) site.add('far', tube(curve(...hull.map(r => r[s])), { radius: () => 0.11, sides: 4, rings: 9 }), dark);
  site.add('far', brick(1.7, 0.9, 1.9, 0.08), wood, { at: [3.1, 0.55, 0] });
  site.add('far', tube(curve([-4.6, 0.75, 0], [-7.4, 1.5, 0]), { radius: t => 0.13 - t * 0.06, sides: 5, rings: 2 }), wood);
  // The balloon: pale cloth in panels between wooden hoops.
  const skin: Paint = (p, to) => { const t = p.t; (t < 0.05 || t > 0.95 ? dark : t < 0.12 || t > 0.86 ? shaded(0x7e5328, 0xb98240, 0xe0b066) : shaded(0x9d8d92, 0xe2d4b8, 0xfff3d6, 0.14))(p, to); };
  const line: [number, number][] = [[0, -6.4], [0.5, -6.0], [1.35, -5.0], [2.05, -3.4], [2.35, -1.2], [2.35, 1.2], [2.0, 3.4], [1.35, 4.9], [0.7, 5.8], [0, 6.1]];
  site.add('far', turned(line, 12), skin, { at: [0, 5.2, 0], turn: [0, 0, PI / 2] });
  for (const [r, x] of [[1.42, 4.95], [2.12, 3.3], [2.42, 1.1], [2.42, -1.2], [2.08, -3.4]]) site.add('far', turned([[r, -0.09], [r + 0.07, 0], [r, 0.09]], 12), dark, { at: [-x, 5.2, 0], turn: [0, 0, PI / 2] });
  for (const a of [0, PI / 2, -PI / 2]) site.add('far', cutout([[4.0, 1.2], [5.0, 2.5], [6.3, 2.7], [6.2, 0.6]], 0.12, 0.02), a ? wood : shaded(0x7e3a2c, 0xb85a3c, 0xe08a5a), { at: [0, 5.2, 0], turn: [a, 0, 0] });
  for (let i = 0; i < 4; i++) site.add('far', rock(0.12, 1.0, 0.34, i, 12, 2), dark, { at: [6.75, 5.2 + cos((i * PI) / 2) * 0.95, sin((i * PI) / 2) * 0.95], turn: [(i * PI) / 2, 0.5, 0] });
  for (const s of [-1, 1]) for (const [x, y] of [[-4.0, 0.7], [-2.2, 0.45], [-0.4, 0.4], [1.4, 0.5], [3.0, 0.75]]) site.add('far', tube(curve([x, y, s * 1.4], [x * 0.92, 3.4, s * 1.85]), { radius: () => 0.035, sides: 3, rings: 1 }), rope);
  // Vines wind up from the deck and along the balloon.
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1, x = -2.6 + i * 1.15, path = curve([x, 0.2, s * 0.5], [x + 0.6, 1.4, s * 1.7], [x - 0.3, 2.6, s * 1.5], [x + 0.8, 3.9, s * 2.2], [x + 0.2, 5.6, s * 2.5], [x + 1.6, 7.0, s * 1.6], [x + 2.4, 7.5, s * 0.4]);
    site.add('far', tube(path, { radius: t => 0.17 * (1 - t * 0.7), sides: 5, rings: 12 }), vine);
    for (let k = 0; k < 9; k++) { const p = path.getPointAt(0.08 + k * 0.1), size = 0.3 + roll() * 0.42; site.add('far', cutout([[0, 0], [size * 0.5, size * 0.55], [size * 0.32, size * 1.1], [0, size * 1.5], [-size * 0.32, size * 1.1], [-size * 0.5, size * 0.55]], 0.05), picked([0x4f8030, 0x6fa03c, 0x93bd4e]), { at: p.toArray() as Spot, turn: [roll() * 2 - 1, roll() * 6, roll() * 2 - 1 + s * 0.6] }); }
  }
  clump(site, [2.4, -1.5, 0.4], 0.9, [0x2f5426, 0x5a8a34, 0x8fb84a], 7, { layer: 'far' });
  clump(site, [4.4, 0.9, -0.9], 0.6, [0x5b2a78, 0x8c4bb0, 0xc58ae0], 8, { layer: 'far' });
  for (let i = 0; i < 8; i++) { const x = -3.4 + i * 0.95, y = 2.55 + sin(i * 1.7) * 0.35; site.add('far', tube(curve([x, y + 0.5, 1.5 * (i % 2 ? 1 : -1)], [x, y, 1.4 * (i % 2 ? 1 : -1)]), { radius: () => 0.02, sides: 3, rings: 1 }), rope); site.add('glow', rock(0.17, 0.2, 0.17, i, 10, 2), plain(0xffc35a), { at: [x, y - 0.12, 1.4 * (i % 2 ? 1 : -1)] }); }
  cloth(site, 1.2, 2.2, { at: [6.3, 8.2, 0], turn: [0, PI / 2, 0] }, plain(0xc4413a, 0.2), { swing: 0.3 });
  // The line it is moored by.
  site.add('far', tube(curve([-5, 0.6, 0.2], [-3, -5.5, 5], [2, -11, 9.5]), { radius: () => 0.05, sides: 3, rings: 8 }), rope);
  const root = site.build();
  root.position.set(-21, 11.5, -22);
  root.rotation.y = 0.55;
  return root;
}
