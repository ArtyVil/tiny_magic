import * as THREE from 'three';
import { STAR_REACH, thingsOf } from '../../game/places';
import { ARENA_RADIUS } from '../../game/world';
import type { RuneId } from '../../spells';
import { curve, dice, plain, rock, shaded, topped, tube, type Spot } from '../bosses/clay';
import type { Air } from './air';
import { arch, cloth, crag, flatLine, isle, paved, ringOf, rubble, rune, spikes, sword, tablet } from './builders';
import { drift, Flames, under } from './flow';
import { lay, near, picked, rising, Site, things, toward, type PlaceView, type Seen } from './kit';
import { brick, cells, disc, scatter, slab, trim, turned, type Flat } from './shapes';

const { PI, sin, cos, hypot, atan2 } = Math;
const AIR: Air = {
  top: 0x4a3560, middle: 0xb8654e, horizon: 0xffcf8c, below: 0x6d3a4c, sun: 0xfff0c4, sunAt: [0.16, 0.2, -1], sunSize: 0.15,
  cloud: 0xf0a878, clouds: 0.62, cloudSize: 1.3, fog: 0xd08a66, near: 30, far: 150, light: 0xffd2a0, bright: 2.5, fill: 0xb8c0ff, filling: 1.1, sky: 0xb7aee4, ground: 0x7a5a58, around: 1.85,
  grade: { shade: 0x4a3aa8, tint: 0.55, rich: 1.1, glow: 0.75, ring: 0xffa860 },
};
const STONE = [0x848ea6, 0x7a849d, 0x8e97ab, 0x737c95], DARK = [0x4f5670, 0x565d78, 0x494f68], GOLD = 0xe8b45a, EMBER = 0xff6a2a, HOT = 0xffa04a;
const IRON = { iron: 0x2b2c3c, edge: 0x474a60, hot: 0xd4532a, grip: 0x4a2f38, metal: 0x6d6a80 };
/** The sides' colours, on the banners behind where each starts. */
const BANNERS = [[0xb8442c, 0xe8b45a], [0x2f5fa8, 0xcfd9ea]];
const EDGE = 17.4, FLAMES = 46;

/**
 * The Circle of Blades, for duels: an eight-sided platform that hangs in an amber sky. Its rings of stone lead the eye to
 * the star in the middle, which is worth holding, and four tablets stand halfway out to hide behind. Swords from some older and
 * much larger fight stand all round it.
 */
export class Blades implements PlaceView {
  readonly root: THREE.Group;
  readonly air = AIR;
  private readonly tablets: THREE.InstancedMesh;
  private readonly fire = new Flames(Array.from({ length: FLAMES }, () => ({ at: [0, 0, 0] as Spot, size: 0.0001 })));
  private readonly burnt: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly star: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly blocks: THREE.InstancedMesh;
  private readonly afloat: { at: Spot; size: number; turn: number; pace: number }[];
  private laidFor = 0;
  private safe = ARENA_RADIUS;
  private held = 0;

  constructor() {
    const site = new Site();
    this.floor(site);
    this.rim(site);
    this.beyond(site);
    this.root = site.build();

    const stone = shaded(0x33384e, 0x68728c, 0x98a1b5, 0.24);
    this.tablets = things(4, clay => {
      const slabs = [clay.add('', tablet(1.62, 2.35, 0.62, 3), rising(stone, 0, 0.7), { at: [0, -0.1, 0] })];
      for (const [i, id] of (['eight', 'zigzag', 'star'] as RuneId[]).entries()) for (const out of [[0, 0, 1], [0, 0, -1]] as Spot[])
        clay.draw('', { on: slabs, lines: [rune(id, 0.44)], width: 0.055, at: [0, 0.62 + i * 0.6, 0], out, lift: 0.014 }, plain(GOLD, 0.1));
      const roll = dice(8);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2, k = 0.16 + roll() * 0.14; clay.add('', rock(k, k * 0.7, k, i + 2, 9, 4), stone, { at: [sin(a) * 0.86, k * 0.3, cos(a) * 0.5], turn: [0, roll() * 6, 0] }); }
    });
    const roll = dice(21);
    this.afloat = Array.from({ length: 11 }, (_, i) => { const a = i * 2.39 + 0.6, far = 24 + roll() * 16; return { at: [sin(a) * far, 1.5 + roll() * 11, cos(a) * far], size: 0.8 + roll() * 1.5, turn: roll() * 6, pace: 0.3 + roll() * 0.4 }; });
    this.blocks = things(this.afloat.length, clay => {
      const all = [clay.add('', brick(2, 1, 1.7, 0.12), near(shaded(0x3c4157, 0x707a94, 0xa3abbc, 0.2), [{ at: [0, -1.6, 0], color: EMBER, reach: 3, power: 0.8 }])), clay.add('', crag(0.95, 1.2, 4, { rows: 3, sides: 9, top: 0.05 }), toward(shaded(0x2c2f42, 0x4b5169, 0x6b7389), 0x9a4030, -0.5, -1.3))];
      for (const out of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]] as Spot[]) clay.draw('', { on: all.slice(0, 1), lines: [rune('spiral', 0.62)], width: 0.07, at: [0, 0.5, 0], out }, plain(0x343a50, 0.1));
    });
    this.blocks.castShadow = this.blocks.receiveShadow = false;

    const flat = (shape: THREE.BufferGeometry, color: number, opacity: number) => new THREE.Mesh(shape.rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    this.burnt = flat(new THREE.RingGeometry(1, 2, 64, 1), 0xb02a10, 0.42);
    this.burnt.position.y = 0.05;
    this.star = flat(new THREE.RingGeometry(STAR_REACH - 0.07, STAR_REACH + 0.03, 48), GOLD, 0.5);
    this.star.position.y = 0.045;
    this.root.add(under('lava', [0x7a1a10, 0xe2501a, 0xffc060]), this.tablets, this.blocks, this.fire.mesh, this.burnt, this.star, drift({ kind: 'ember', count: 240, colors: [0xffa040, 0xff7a2a, 0xffd890], speed: 0.7, high: 13 }));
    this.fire.mesh.visible = this.burnt.visible = false;
  }

  private floor(site: Site) {
    const light = paved(STONE, { glow: EMBER }), dark = paved(DARK, { glow: EMBER }), gold = plain(GOLD, 0.16);
    // The star: eight points, each cut in two so that one side is in the light.
    site.add('floor', slab(disc(2.5, 32), { top: -0.012, gap: 0, cut: 0.03 }), paved([0x3f4560], { vary: 0.04 }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2, long = i % 2 ? 1.5 : 2.32, wide = 0.42, tip: Flat = [sin(a) * long, cos(a) * long];
      for (const s of [-1, 1]) {
        const b = a + s * (PI / 8) * 1.02, elbow: Flat = [sin(b) * wide * 1.75, cos(b) * wide * 1.75], line: Flat[] = s > 0 ? [[0, 0], tip, elbow] : [[0, 0], elbow, tip];
        site.add('floor', slab(line, { top: 0.012 - (i % 2) * 0.008, gap: 0.012, cut: 0.02, deep: 0.04 }), s > 0 ? paved([0xb9bfcc], { vary: 0.05 }) : paved([0x8d95aa], { vary: 0.05 }));
      }
    }
    site.add('floor', turned([[0.3, 0.016], [0.24, 0.03], [0, 0.03]], 12), gold);
    ringOf(site, 2.52, 2.72, 16, gold, 1, { gap: 0.01, cut: 0.02, loose: 0, bumps: 0 });
    ringOf(site, 2.76, 4.5, 11, light, 2);
    ringOf(site, 4.5, 6.3, 15, light, 3, { gap: 0.045 });
    ringOf(site, 6.36, 7.7, 24, dark, 4, { loose: 0.1, bumps: 0.004 });
    ringOf(site, 7.76, 9.7, 21, light, 5, { gap: 0.05 });
    ringOf(site, 9.7, 11.8, 24, light, 6, { gap: 0.045 });
    ringOf(site, 11.8, 13.6, 30, light, 7, { gap: 0.05 });
    // Old runes on the dark band, one for each way you can come from.
    (['triangle', 'circle', 'wave', 'star', 'zigzag', 'spiral', 'snake', 'heart'] as RuneId[]).forEach((id, i) => {
      const a = (i / 8) * PI * 2 + PI / 8, at: Flat = [sin(a) * 7.03, cos(a) * 7.03];
      site.group({ at: [at[0], 0.02, at[1]], turn: [0, a, 0] }, () => site.add('floor', flatLine(rune(id, 0.8), 0.07), gold));
    });
    // Broken stones between the rings and the edge.
    const outline = disc(EDGE, 8, PI / 8);
    for (const c of cells(scatter(64, EDGE + 0.6, 5, 0.7, 13.9), outline)) {
      const [x, z] = [c.reduce((s, p) => s + p[0], 0) / c.length, c.reduce((s, p) => s + p[1], 0) / c.length], r = hypot(x, z), cut = trim(c, [(x / r) * 13.66, (z / r) * 13.66], -x / r, -z / r);
      if (cut.length > 2) site.add('floor', slab(cut, { top: -0.03 + ((x * 7.3 + z * 3.1) % 1) * 0.03, gap: 0.05, cut: 0.07 }), paved(STONE, { glow: EMBER, vary: 0.2 }));
    }
  }

  private rim(site: Site) {
    const stone = shaded(0x363b52, 0x707a94, 0xa2aabb, 0.22), roll = dice(4);
    // A low kerb shows where you can go no further.
    for (let i = 0; i < 40; i++) {
      const a = ((i + 0.5) / 40) * PI * 2;
      if (roll() < 0.14) continue;
      site.add('tall', brick(1.7 + roll() * 0.4, 0.26 + roll() * 0.14, 0.42, 0.06), stone, { at: [sin(a) * 14.75, -0.04, cos(a) * 14.75], turn: [0, a + (roll() - 0.5) * 0.05, 0] });
    }
    // Along the eight edges, blocks in two heights, and a post with a glowing stone at each corner.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2, side = [cos(a), -sin(a)], out = [sin(a), cos(a)], far = EDGE * cos(PI / 8) - 0.35;
      for (let k = -3; k <= 3; k++) {
        if (roll() < 0.16) continue;
        site.add('tall', brick(1.72, 0.55 + roll() * 0.3, 1.0, 0.1), stone, { at: [out[0] * far + side[0] * k * 1.8, -0.1, out[1] * far + side[1] * k * 1.8], turn: [(roll() - 0.5) * 0.05, a + (roll() - 0.5) * 0.06, 0] });
      }
      const b = a + PI / 8, x = sin(b) * (EDGE - 0.4), z = cos(b) * (EDGE - 0.4);
      site.add('tall', brick(1.5, 1.35, 1.5, 0.14), stone, { at: [x, -0.1, z], turn: [0, b, 0] });
      site.add('tall', brick(1.0, 0.3, 1.0, 0.08), stone, { at: [x, 1.25, z], turn: [0, b, 0] });
      site.add('glow', rock(0.3, 0.4, 0.3, i + 3, 12, 2), picked([HOT, 0xffc070, EMBER]), { at: [x, 1.85, z], turn: [0, b, 0] });
    }
    // Cut points of rock grow out from under the corners, still hot at the root.
    const hot = near(shaded(0x1f2233, 0x3f465e, 0x6e7890, 0.26), []);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + PI / 8 + (i % 2 ? 0.12 : -0.1), x = sin(a) * 20.6, z = cos(a) * 20.6;
      spikes(site, 'tall', [x, -2.6, z], i % 2 ? 6.8 : 8.6, 5, toward(hot, 0xb8401e, 1.4, -2.2, 0.9), i + 5, { away: [sin(a) * 0.28, cos(a) * 0.28], wide: 0.13, sides: 5 });
      for (let k = 0; k < 4; k++) { const b = a + (k - 1.5) * 0.07; site.add('glow', rock(0.22, 0.34, 0.22, k + i, 12, 2), picked([EMBER, 0xff8a3a, 0xd83a1a]), { at: [sin(b) * 19.3, 0.05 + (k % 2) * 0.3, cos(b) * 19.3] }); }
    }
    const below = toward(shaded(0x2a2436, 0x4d4860, 0x6d6c84, 0.24), 0x9c3c28, -5, -19, 0.8);
    site.add('far', slab(disc(EDGE, 8, PI / 8), { top: -0.34, gap: 0, cut: 0.02, deep: 1.7 }), below);
    site.add('far', crag(EDGE * 0.97, 19, 9, { rows: 8, sides: 24, top: -1.8 }), below);
    // Banners of the two sides, behind where each of them starts.
    for (const [i, [cloth_, trimmed]] of BANNERS.entries()) for (const s of [-1, 1]) {
      const a = i * PI + s * 0.3, x = sin(a) * 18.6, z = cos(a) * 18.6, wood = shaded(0x2a2230, 0x4d3c44, 0x705a58);
      site.add('tall', tube(curve([x, -2, z], [x, 3, z], [x, 7.4, z]), { radius: t => 0.13 - t * 0.04, sides: 5, rings: 3 }), wood);
      site.add('tall', tube(curve([x - cos(a) * 1.1, 6.9, z + sin(a) * 1.1], [x, 7.02, z], [x + cos(a) * 1.1, 6.9, z - sin(a) * 1.1]), { radius: () => 0.07, sides: 5, rings: 3 }), wood);
      site.add('glow', rock(0.16, 0.3, 0.16, 3, 10, 2), plain(GOLD), { at: [x, 7.65, z] });
      cloth(site, 1.7, 4.2, { at: [x, 6.85, z], turn: [0, a, 0] }, (p, to) => (Math.abs(p.local.x) > 0.72 || (p.t > 0.3 && p.t < 0.36) ? plain(trimmed) : plain(cloth_, 0.2))(p, to), { swing: 0.3 });
    }
  }

  private beyond(site: Site) {
    const stone = shaded(0x2b2f44, 0x555d78, 0x868fa6, 0.24), land = topped(paved(STONE), 0x7d6a58, 0x9a8468, 0.9, 0.4), low = toward(shaded(0x2a2436, 0x55506a, 0x77768e), 0x9c3c28, -3, -11, 0.7);
    // The greatest of the swords, straight ahead, with a broken ring of stone behind it like a second sun.
    isle(site, [0, -5, -44], 11, land, low, 31, () => {
      sword(site, 'far', 33, { at: [0, 27.5, 0], turn: [0.03, 0.12, 0.06] }, IRON, { runes: ['triangle', 'star', 'zigzag', 'spiral', 'heart'], seed: 2 });
      spikes(site, 'far', [1.5, -1, 2.5], 6, 6, toward(stone, 0xb8401e, 2, -1, 0.8), 12, { wide: 0.17 });
      rubble(site, 'far', [0, 0, 3], 7, 14, 1.3, stone, 6);
    });
    for (let i = 0; i < 15; i++) if (![3, 4, 9].includes(i)) { const a = (i / 15) * PI * 2, r = 19 + (i % 3) * 0.3; site.group({ at: [sin(a) * r, 14 + cos(a) * r, -62], turn: [0, 0, -a] }, () => { const b = site.add('far', brick(6.6, 3, 2.6, 0.3), stone, { at: [0, -1.5, 0] }); site.carve('glow', { on: [b], lines: [rune((['circle', 'wave', 'heart', 'snake', 'up'] as RuneId[])[i % 5], 1.6)], width: 0.18, at: [0, 0, 1.3], out: [0, 0, 1], lift: 0.05 }, plain(HOT)); }); }
    // Smaller ones, each in its own piece of land, leaning every way.
    const others: [number, number, number, number, number][] = [[-0.55, 27, 15, 0.2, -0.24], [0.62, 26, 13, -0.24, 0.2], [-1.15, 30, 17, 0.1, 0.22], [1.25, 29, 14, 0.18, -0.2], [2.1, 27, 13, -0.2, -0.14], [-2.0, 28, 15, 0.22, 0.12], [2.75, 32, 18, -0.12, 0.2], [-2.7, 33, 14, 0.24, -0.2]];
    others.forEach(([a, far, long, x, z], i) => {
      const at: Spot = [sin(a) * far, -2.4 - (i % 3) * 0.9, -cos(a) * far];
      isle(site, at, 3.2 + (i % 3) * 0.7, land, low, 40 + i, () => {
        sword(site, 'far', long, { at: [0, long * 0.8, 0], turn: [x, a + 0.4 * (i % 2 ? 1 : -1), z] }, IRON, { runes: i % 2 ? ['wave', 'circle'] : ['zigzag', 'eight', 'up'], seed: i + 3 });
        spikes(site, 'far', [1.4, -0.3, 0.6], 2.6, 4, toward(stone, 0xb8401e, 0.6, -0.4, 0.8), i + 60);
        rubble(site, 'far', [0, 0, 0], 2.4, 6, 0.6, stone, i + 70);
      });
    });
    // Standing tablets between them, close enough to read.
    ([[-0.3, 23.5, 5.4, 'triangle'], [0.34, 23.2, 4.8, 'star'], [-0.86, 23.6, 4.4, 'zigzag'], [0.95, 23.8, 5.2, 'spiral'], [1.75, 24, 4.6, 'wave'], [-1.6, 24, 5, 'circle'], [2.45, 24, 4.4, 'heart'], [-2.35, 23.8, 4.8, 'loops']] as [number, number, number, RuneId][]).forEach(([a, far, high, id], i) => {
      const x = sin(a) * far, z = -cos(a) * far;
      site.group({ at: [x, -1.3, z], turn: [(i % 2 ? 1 : -1) * 0.05, -a + PI, (i % 3 - 1) * 0.07] }, () => {
        const t = site.add('far', tablet(high * 0.62, high, high * 0.24, i + 11), stone);
        site.carve('glow', { on: [t], lines: [rune(id, high * 0.3)], width: 0.1, at: [0, high * 0.58, 0], out: [0, 0, 1], lift: 0.03 }, plain(HOT, 0.12));
        site.carve('glow', { on: [t], lines: [rune(id, high * 0.3)], width: 0.1, at: [0, high * 0.58, 0], out: [0, 0, -1], lift: 0.03 }, plain(HOT, 0.12));
      });
      site.add('far', crag(2.6, 4.5, i + 90, { rows: 4, sides: 9, top: -1.2 }), low, { at: [x, 0, z] });
      rubble(site, 'far', [x, 0, z], 2.6, 5, 0.6, stone, i + 80, -1.2);
    });
    // A broken bridge leads away behind the first side, to a gate on the next island.
    for (let i = 0; i < 6; i++) if (i !== 3) site.add('far', brick(4.2 - (i % 2) * 0.3, 0.7, 2.2, 0.12), stone, { at: [0.2 * (i % 2 ? 1 : -1), -1 - i * 0.12, 18.6 + i * 2.5], turn: [0.03 * (i % 3 - 1), 0.05 * (i % 2 ? 1 : -1), 0.04 * (i % 3 - 1)] });
    isle(site, [0, -2, 42], 9, land, low, 77, () => { arch(site, 'far', { wide: 5, high: 5.4, thick: 1.5, deep: 1.8, stones: 9 }, { at: [0, 0, -4] }, stone, { broken: [6] }); rubble(site, 'far', [2, 0, -2], 5, 9, 0.9, stone, 88); });
  }

  draw({ land, w, dt, clock }: Seen): void {
    if (this.laidFor !== land.seats) {
      this.laidFor = land.seats;
      const stones = thingsOf(land).filter(s => s.use === 'stone');
      this.tablets.count = stones.length;
      stones.forEach((s, i) => lay(this.tablets, i, s.x, 0, s.z, 1, [0, atan2(s.x, s.z), 0]));
    }
    this.afloat.forEach(({ at, size, turn, pace }, i) => lay(this.blocks, i, at[0], at[1] + sin(clock * pace + i * 2) * 0.5, at[2], size, [sin(clock * pace * 0.7 + i) * 0.08, turn + clock * 0.03 * (i % 2 ? 1 : -1), cos(clock * pace * 0.6 + i) * 0.08]));
    // The star burns brighter while one side has it.
    const on = w.duel ? new Set(w.players.filter(p => !p.down && hypot(p.x, p.z) <= STAR_REACH).map(p => p.side)).size : 0;
    this.held += ((on === 1 ? 1 : on > 1 ? 0.35 : 0) - this.held) * (1 - Math.exp(-6 * dt));
    this.star.material.opacity = 0.35 + this.held * 0.6;
    this.star.material.color.setHex(on > 1 ? 0xff7a4a : GOLD);
    this.star.scale.setScalar(1 + this.held * 0.02 * sin(clock * 5));
    this.closeIn(land.safe, clock);
  }

  /** The ring of fire that ends a long duel. */
  private closeIn(safe: number, clock: number) {
    const burns = safe < ARENA_RADIUS - 0.02;
    this.fire.mesh.visible = this.burnt.visible = burns;
    if (!burns) { this.safe = safe; return; }
    for (let i = 0; i < FLAMES; i++) {
      const a = (i / FLAMES) * PI * 2 + sin(clock * 0.3) * 0.02, r = safe + 0.12 + 0.18 * sin(i * 2.7);
      this.fire.put(i, sin(a) * r, cos(a) * r, 0.75 + 0.3 * sin(clock * 3 + i * 1.9));
    }
    if (Math.abs(safe - this.safe) < 0.01) return;
    this.safe = safe;
    const at = this.burnt.geometry.attributes.position, half = at.count / 2;
    for (let i = 0; i < at.count; i++) { const a = (i % half) / (half - 1) * PI * 2, r = i < half ? safe : 15; at.setXYZ(i, sin(a) * r, 0, cos(a) * r); }
    at.needsUpdate = true;
  }
}
