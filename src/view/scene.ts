import * as THREE from 'three';
import { ahead } from '../game/combat';
import type { GameEvent, World } from '../game/world';
import type { BossId } from '../game/elements';
import { BOSSES } from '../game/bosses';
import { MARK_RADIUS, MARK_WARNING } from '../game/mechanics';
import { GOLEM_BODY, WARNING, breathOf, slamRadius, type Rock } from '../game/golem';
import { COLORS, boulder, flat, makeDragon, makeDummy, makeGolem, makeIsland, makeRoc, makeSky, makeTitan, DRAGON_HEIGHT, DRAGON_NECK } from './models';
import type { Quality } from './quality';
import { SpellView } from './spell-view';
import { colorOf } from './spell-colors';
import type { SpellKind } from '../spells';
import { WizardView } from './wizard-view';

/** Behind the player and a little to the right, turned so that the middle of the screen is where spells go. */
const CAMERA_BACK = 5.6, CAMERA_UP = 3.3, CAMERA_RIGHT = 1.1, CAMERA_TURN = Math.atan(CAMERA_RIGHT / 15);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** The colour each boss's skin turns toward as it loses health. */
const HURT_TONE: Record<BossId, THREE.Color> = {
  golem: new THREE.Color(0xe0805a), dragon: new THREE.Color(0xff7a2a), titan: new THREE.Color(0x3f7ae0), roc: new THREE.Color(0xe8c24a),
};

/** How far the roc's wings are held above flat, before they beat. */
const ROC_WINGS_UP = 0.45;

/** How far the dragon tips back to stand on its hind legs. */
const DRAGON_REAR = 0;
/** How much of the neck's lift each link takes, from the body up. */
const NECK_SHARE = [0.3, 0.25, 0.2, 0.1, 0.1, 0.05];

/** The sky and light for each boss's fight. */
const MOODS: Record<BossId, { top: number; middle: number; horizon: number; sun: number; fog: number; light: number }> = {
  golem: { top: COLORS.skyTop, middle: COLORS.skyMiddle, horizon: COLORS.horizon, sun: COLORS.sun, fog: 0xb0718f, light: 0xffc08f },
  dragon: { top: 0x1c0610, middle: 0x6a1c24, horizon: 0xff4a1a, sun: 0xff7a3a, fog: 0x5a1a22, light: 0xff5a2a },
  titan: { top: 0x0d1f3a, middle: 0x2f5f8f, horizon: 0xcfeeff, sun: 0xe8f8ff, fog: 0x7fa8c8, light: 0xcfe8ff },
  roc: { top: 0x0e1020, middle: 0x2f3a62, horizon: 0x9aa4c8, sun: 0xffe880, fog: 0x4a5272, light: 0xd8dcff },
};

/** How the golem holds itself: torso lean and twist, arm angles and leg angles. */
interface Pose { lean: number; twist: number; left: number; right: number; spread: number; legs: [number, number]; drop: number }
const STANDING: Pose = { lean: 0, twist: 0, left: 0.15, right: 0.15, spread: 0.15, legs: [0, 0], drop: 0 };

/** Draws the arena, the wizard and the golem from the state of the world. It never changes that state. */
export class SceneView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  readonly renderer: THREE.WebGLRenderer;
  readonly spells = new SpellView();
  /** How much the screen shakes, from 0 to 1. */
  shake = 1;

  private readonly sun = new THREE.DirectionalLight(0xffc08f, 2.4);
  private readonly wizards = new Map<number, WizardView>();
  private readonly spot = new THREE.Vector3();
  private readonly golem = makeGolem();
  private readonly dummy = makeDummy();
  private readonly dragon = makeDragon();
  private readonly titan = makeTitan();
  private readonly roc = makeRoc();
  private rocPose = { flap: 0.3, lean: 0, lift: 0, beak: 0.05, roll: 0 };
  private readonly sky = makeSky();
  /** A coloured light under the boss, in the colour of its element. */
  private readonly hellglow = new THREE.PointLight(0xff4a1a, 0, 26, 1.2);
  private readonly breathMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private mood: BossId | null = null;
  private markBoss: BossId = 'golem';
  private dragonPose = { neck: 0.1, jaw: 0.35, wing: 0.35, lean: 0, drop: 0, twist: 0, roll: 0 };
  private readonly rocks = new THREE.InstancedMesh(boulder(0.55, 0.35, 21), flat(COLORS.rock), 8);
  /** What each boss throws besides rocks: fireballs, shards of ice and crackling feathers. */
  private readonly shots: Record<'fire' | 'ice' | 'feather', THREE.InstancedMesh> = {
    fire: new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshBasicMaterial({ color: 0xff7a1a }), 12),
    ice: new THREE.InstancedMesh(new THREE.ConeGeometry(0.35, 1.4, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfeeff }), 12),
    feather: new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 1.5, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff27a }), 12),
  };
  private readonly slamMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly chargeMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** The roc's thunder marks: a ring that fills in until the bolt falls, and the bolt itself. */
  private readonly markViews = Array.from({ length: 8 }, () => {
    const m = (geo: THREE.BufferGeometry, color: number, opacity: number) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    const group = new THREE.Group(), ring = m(new THREE.RingGeometry(MARK_RADIUS - 0.2, MARK_RADIUS, 40).rotateX(-Math.PI / 2), 0xffe45c, 0.9);
    const fill = m(new THREE.CircleGeometry(MARK_RADIUS, 32).rotateX(-Math.PI / 2), 0xffe45c, 0.25), beam = m(new THREE.CylinderGeometry(0.5, 0.9, 18, 8, 1, true).translate(0, 9, 0), 0xfff7b0, 0.9);
    ring.position.y = fill.position.y = 0.08;
    group.add(ring, fill, beam);
    group.visible = false;
    return { group, fill, beam };
  });
  private readonly place = new THREE.Object3D();
  private pose: Pose = structuredClone(STANDING);
  private trauma = 0;
  private flinch = 0;
  /** The colour a boss flashes when hit, which is the element that hit it. */
  private hitColor = 0xffffff;
  private readonly firstColor = new Map<THREE.MeshLambertMaterial, THREE.Color>();
  private wobble = 0;
  private last = { gx: 0, gz: 0 };
  private clock = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.Fog(0xb0718f, 45, 170);
    this.sun.position.set(9, 14, -16);
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 50 });
    this.sun.shadow.bias = -0.002;

    const mark = () => {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial({ color: COLORS.golemGlow, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false;
      return m;
    };
    this.slamMark = mark();
    this.slamMark.geometry = new THREE.RingGeometry(slamRadius('golem') - 0.25, slamRadius('golem'), 48).rotateX(-Math.PI / 2);
    this.breathMark = mark();
    this.breathMark.geometry = this.fan('dragon');
    this.dragon.body.scale.setScalar(0.8);
    this.roc.body.scale.setScalar(0.5);
    this.dragon.body.visible = this.titan.body.visible = this.roc.body.visible = false;
    this.chargeMark = mark();
    this.chargeMark.geometry = new THREE.PlaneGeometry(GOLEM_BODY * 2, 14).rotateX(-Math.PI / 2).translate(0, 0, -7);

    this.rocks.frustumCulled = false;
    for (const m of Object.values(this.shots)) m.frustumCulled = false;
    this.rocks.castShadow = true;
    const fill = new THREE.DirectionalLight(0xc9b8ff, 1.1); // lights the side facing the player, away from the sunset
    fill.position.set(-6, 9, 14);
    this.scene.add(this.sky, makeIsland(), this.sun, fill, new THREE.HemisphereLight(0xb9a5e8, 0x6b5a66, 1.9),
      this.golem.body, this.dragon.body, this.titan.body, this.roc.body, this.dummy, this.rocks, ...Object.values(this.shots), ...this.markViews.map(v => v.group), this.slamMark, this.chargeMark, this.breathMark, this.hellglow, this.spells.root);
    this.resize();
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setQuality(level: Quality): void {
    this.spells.density = [0.35, 0.6, 1, 1][level];
    this.renderer.setPixelRatio([0.6, 0.75, 1, Math.min(1.5, window.devicePixelRatio)][level]);
    this.sun.castShadow = this.renderer.shadowMap.enabled = level >= 2;
    this.resize();
  }

  /** Reacts to things that happen in an instant. `me` is the wizard on this computer. */
  react(events: GameEvent[], me: number): void {
    for (const e of events) {
      if (e.type === 'player-hit' && e.who === me) this.trauma = 1;
      if (e.type === 'slam' || (e.type === 'blocked' && e.who === me)) this.trauma = Math.max(this.trauma, 0.5);
      if (e.type === 'enrage') this.trauma = 1;
      if (e.type === 'breath') this.trauma = Math.max(this.trauma, 0.7);
      if (e.type === 'warn' && e.attack === 'breath') this.trauma = Math.max(this.trauma, 0.4); // the roar shakes the screen
      if (e.type === 'explode') this.trauma = Math.max(this.trauma, e.kind === 'rocks' ? 0.6 : 0.3);
      if (e.type === 'golem-hit' && !e.steady) {
        this.flinch = this.wobble = 1;
        this.hitColor = e.kind === 'rock' ? 0xffffff : colorOf(e.kind as SpellKind); // it flashes in the colour of what hit it
      }
      if (e.type === 'release') this.wizards.get(e.who as number)?.swing();
    }
  }

  draw(w: World, aim: number, pitch: number, dt: number): void {
    this.clock += dt;
    this.drawWizards(w, dt);
    this.drawGolem(w, dt);
    this.drawRocks(w);
    this.spells.draw(w, dt);
    this.moveCamera(w, aim, pitch, dt);
    this.renderer.render(this.scene, this.camera);
  }

  private moveCamera({ player: p }: World, aim: number, pitch: number, dt: number) {
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const jolt = this.trauma ** 2 * 0.25 * this.shake, t = this.clock * 38;
    this.camera.position.set(
      p.x - Math.sin(aim) * CAMERA_BACK + Math.cos(aim) * CAMERA_RIGHT + Math.sin(t) * jolt,
      Math.max(0.6, CAMERA_UP - pitch * 4) + Math.sin(t * 1.3) * jolt,
      p.z + Math.cos(aim) * CAMERA_BACK + Math.sin(aim) * CAMERA_RIGHT + Math.cos(t * 0.9) * jolt,
    );
    this.camera.rotation.set(pitch - 0.14, -aim + CAMERA_TURN, 0, 'YXZ');
  }

  /** Where a spot in the arena is on the screen, in pixels. `seen` is false behind the camera. */
  project(x: number, y: number, z: number): { x: number; y: number; seen: boolean } {
    const p = this.spot.set(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight, seen: p.z < 1 };
  }

  private drawWizards(w: World, dt: number) {
    for (const p of w.players) {
      let look = this.wizards.get(p.id);
      if (look && look.slot !== p.slot) { this.scene.remove(look.root); look.dispose(); look = undefined; }
      if (!look) {
        look = new WizardView(p.slot);
        this.wizards.set(p.id, look);
        this.scene.add(look.root);
      }
      look.draw(p, dt, this.clock);
    }
    for (const [id, look] of this.wizards) {
      if (w.players.some(p => p.id === id)) continue;
      this.scene.remove(look.root);
      look.dispose();
      this.wizards.delete(id);
    }
  }

  private drawGolem(w: World, dt: number) {
    const g = w.golem!, model = g.boss === 'titan' ? this.titan : this.golem, { body, torso, left, right, legs, held, skin, eyes } = model;
    this.setMood(g.boss);
    const real = !g.dummy;
    this.dummy.visible = g.dummy;
    this.golem.body.visible = real && g.boss === 'golem';
    this.titan.body.visible = real && g.boss === 'titan';
    this.dragon.body.visible = real && g.boss === 'dragon';
    this.roc.body.visible = real && g.boss === 'roc';
    const glow = BOSSES[g.boss].glow;
    this.hellglow.color.setHex(glow);
    this.hellglow.intensity = real && g.boss !== 'golem' ? (g.boss === 'roc' ? 7 + Math.max(0, Math.sin(this.clock * 31)) * 9 : 9 + Math.sin(this.clock * 9) * 2 + Math.sin(this.clock * 23) * 1.5) : 0;
    this.hellglow.position.set(g.x, g.boss === 'roc' ? 2.0 : 1.2, g.z);
    if (this.markBoss !== g.boss) {
      this.markBoss = g.boss;
      this.slamMark.geometry.dispose();
      this.slamMark.geometry = new THREE.RingGeometry(slamRadius(g.boss) - 0.25, slamRadius(g.boss), 48).rotateX(-Math.PI / 2);
      this.breathMark.geometry.dispose();
      this.breathMark.geometry = this.fan(g.boss);
      this.breathMark.material.color.setHex(glow);
      this.slamMark.material.color.setHex(glow);
      this.chargeMark.material.color.setHex(glow);
    }
    this.drawMarks(g.marks ?? []);
    this.breathMark.visible = false;
    if (real && g.boss === 'dragon') { this.drawDragon(w, dt); return; }
    if (real && g.boss === 'roc') { this.drawRoc(w, dt); return; }
    this.flinch = Math.max(0, this.flinch - dt * 4);
    this.wobble = Math.max(0, this.wobble - dt * 1.1);
    if (g.dummy) {
      this.dummy.position.set(g.x, 0, g.z);
      this.dummy.rotation.set(-Math.sin(this.wobble * 22) * this.wobble * 0.28, 0, 0);
      this.slamMark.visible = this.chargeMark.visible = false;
      return;
    }
    const speed = Math.hypot(g.x - this.last.gx, g.z - this.last.gz) / Math.max(dt, 1e-3);
    this.last.gx = g.x;
    this.last.gz = g.z;
    const swing = Math.min(1, speed / 3) * Math.sin(this.clock * (speed > 5 ? 16 : 6));
    const to: Pose = { ...STANDING, left: 0.15 + swing * 0.5, right: 0.15 - swing * 0.5, legs: [swing * 0.6, -swing * 0.6] };
    const warned = g.attack && g.state === 'warn' ? 1 - Math.max(0, g.timer) / WARNING[g.attack] : 0;

    if (w.phase === 'won') Object.assign(to, { lean: -1.35, drop: 0.75, left: -0.6, right: -0.6, spread: 0.9 });
    else if (g.state === 'held') Object.assign(to, { left: 1.4, right: 1.4, spread: 1.1, lean: Math.sin(this.clock * 9) * 0.2 });
    else if (g.attack === 'slam') Object.assign(to, g.state === 'warn'
      ? { left: 2.9 + Math.sin(this.clock * 30) * 0.05, right: 2.9, spread: 0.1, lean: 0.28 } // both fists high overhead
      : { left: 0.5, right: 0.5, spread: 0, lean: -0.75, drop: 0.25 });
    else if (g.attack === 'throw') Object.assign(to, g.state === 'warn'
      ? (warned < 0.35 ? { right: 0.7, left: -0.4, lean: -0.7, drop: 0.35 } : { right: 2.75, left: 0.9, twist: -0.55, lean: 0.25 }) // bends for a rock, then winds up
      : { right: 0.9, left: -0.5, twist: 0.6, lean: -0.35 });
    else if (g.attack === 'breath') Object.assign(to, g.state === 'warn'
      ? { left: -0.5, right: -0.5, spread: 1.0, lean: 0.45, drop: -0.05 } // chest out, arms wide, drawing a breath
      : { left: 1.6, right: 1.6, spread: 0.15, lean: -0.35 });
    else if (g.attack === 'charge') {
      const scrape = g.state === 'warn' ? Math.sin(this.clock * 11) : 0; // head down, one foot scraping the ground
      Object.assign(to, { lean: -0.85, left: -0.9, right: -0.9, spread: 0.5, drop: 0.2, legs: g.state === 'warn' ? [0.2, scrape * 0.9] : to.legs });
    }

    const k = ease(g.state === 'attack' ? 22 : 9, dt), pose = this.pose;
    for (const key of ['lean', 'twist', 'left', 'right', 'spread', 'drop'] as const) pose[key] += (to[key] - pose[key]) * k;
    pose.legs = [pose.legs[0] + (to.legs[0] - pose.legs[0]) * k, pose.legs[1] + (to.legs[1] - pose.legs[1]) * k];
    body.position.set(g.x, 0, g.z);
    body.rotation.y = -g.angle;
    torso.position.y = 1.05 - pose.drop + Math.sin(this.clock * 2) * 0.03;
    torso.rotation.set(pose.lean + this.flinch * 0.25, pose.twist, 0);
    left.rotation.set(pose.left, 0, -pose.spread);
    right.rotation.set(pose.right, 0, pose.spread);
    legs[0].rotation.x = pose.legs[0];
    legs[1].rotation.x = pose.legs[1];
    held.visible = g.attack === 'throw' && g.state === 'warn' && warned > 0.25;

    // White when hit, blue while slowed, orange while burning.
    const cracked = g.boss === 'golem' && g.crackedLeft > 0; // the golem's stoneskin cracked open, glowing from inside
    skin.emissive.setHex(cracked ? 0xff7a2a : g.slowLeft > 0 ? 0x3f7fd0 : g.burnLeft > 0 ? 0xb04010 : this.hitColor);
    this.tone(skin, g);
    skin.emissiveIntensity = Math.max(this.flinch * 0.7, cracked ? 0.6 + Math.sin(this.clock * 8) * 0.2 : g.slowLeft > 0 || g.burnLeft > 0 ? 0.45 : 0);
    eyes.emissiveIntensity = w.phase === 'won' ? 0 : 1 + warned * 2;

    this.slamMark.visible = g.attack === 'slam' && g.state === 'warn';
    this.slamMark.position.set(g.x, 0.07, g.z);
    this.slamMark.material.opacity = 0.35 + warned * 0.6;
    this.chargeMark.visible = g.attack === 'charge' && g.state === 'warn';
    this.chargeMark.position.set(g.x, 0.06, g.z);
    this.chargeMark.rotation.y = -g.angle;
    this.chargeMark.material.opacity = 0.12 + warned * 0.3;
    this.breathMark.visible = g.attack === 'breath' && g.state === 'warn';
    this.breathMark.position.set(g.x, 0.06, g.z);
    this.breathMark.rotation.y = -g.angle;
    this.breathMark.material.opacity = 0.14 + warned * 0.32;
    if (g.attack === 'breath' && g.state === 'attack' && !w.paused && w.phase !== 'won') {
      const mouth = ahead(g, g.angle, 2.6);
      this.spells.flame(mouth.x, mouth.z, g.angle, dt, { colors: [0xbfeeff, 0xffffff], y: 3.2, spread: 0.9 });
    }
    skin.emissive.setHex(g.soakLeft > 0 && g.boss === 'titan' ? 0x2a7fc0 : skin.emissive.getHex());
  }

  /** The roc's marks. Each ring fills in as the bolt gets near, and the bolt flashes where it lands. */
  private drawMarks(marks: { x: number; z: number; t: number }[]) {
    this.markViews.forEach((v, i) => {
      const m = marks[i];
      v.group.visible = !!m;
      if (!m) return;
      v.group.position.set(m.x, 0, m.z);
      const warned = Math.min(1, Math.max(0, 1 - m.t / MARK_WARNING)), struck = m.t <= 0;
      v.fill.scale.setScalar(Math.max(0.05, warned));
      v.fill.visible = !struck;
      v.beam.visible = struck;
      v.beam.material.opacity = struck ? Math.max(0, 1 + m.t * 3) : 0;
    });
  }

  /** As a boss is hurt its skin shifts from its own colour toward a hotter, angrier one, so how the fight is going shows on it. */
  private tone(skin: THREE.MeshLambertMaterial, g: { boss: BossId; hp: number; maxHp: number }) {
    let first = this.firstColor.get(skin);
    if (!first) this.firstColor.set(skin, (first = skin.color.clone()));
    skin.color.copy(first).lerp(HURT_TONE[g.boss], Math.min(1, Math.max(0, 1 - g.hp / g.maxHp)) * 0.8);
  }

  /** A flat fan on the ground, as wide and long as a boss's breath. */
  private fan(boss: BossId): THREE.BufferGeometry {
    const { range, half } = breathOf(boss);
    return new THREE.CircleGeometry(Math.max(1, range), 24, Math.PI / 2 - Math.max(0.05, half), Math.max(0.1, half * 2)).rotateX(-Math.PI / 2);
  }

  /** Tints the sky, fog and sunlight to suit the boss, and puts them back for the golem. */
  private setMood(boss: BossId) {
    if (this.mood === boss) return;
    this.mood = boss;
    const m = MOODS[boss], u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.top.value.setHex(m.top);
    u.middle.value.setHex(m.middle);
    u.horizon.value.setHex(m.horizon);
    u.sun.value.setHex(m.sun);
    (this.scene.fog as THREE.Fog).color.setHex(m.fog);
    this.sun.color.setHex(m.light);
  }

  private drawDragon(w: World, dt: number) {
    const g = w.golem!, d = this.dragon, p = this.dragonPose, warned = g.attack && g.state === 'warn' ? 1 - Math.max(0, g.timer) / WARNING[g.attack] : 0;
    const speed = Math.hypot(g.x - this.last.gx, g.z - this.last.gz) / Math.max(dt, 1e-3);
    this.last.gx = g.x;
    this.last.gz = g.z;
    const stride = Math.min(1, speed / 3) * Math.sin(this.clock * (speed > 6 ? 14 : 5)), flap = Math.sin(this.clock * 1.7) * 0.12;
    const to = { neck: 0.12 + Math.sin(this.clock * 1.1) * 0.05, jaw: 0.35, wing: 0.35 + flap, lean: 0, drop: 0, twist: 0, roll: 0 };
    const striking = g.state === 'attack', warning = g.state === 'warn';
    if (w.phase === 'won') Object.assign(to, { neck: -0.5, jaw: 0.5, wing: -0.2, lean: 0.25, drop: 1.1, roll: 1.25 });
    else if (g.state === 'held') Object.assign(to, { neck: 0.3 + Math.sin(this.clock * 12) * 0.2, jaw: 0.6, wing: 1 + Math.sin(this.clock * 14) * 0.3, lean: Math.sin(this.clock * 9) * 0.2 });
    else if (g.attack === 'breath') Object.assign(to, warning
      ? { neck: 0.45, jaw: 0.35 + warned * 0.5, wing: 1.1 + Math.sin(this.clock * 30) * 0.06, lean: 0.22, drop: -0.1 } // rears up with its wings spread and its throat glowing
      : { neck: -0.08, jaw: 0.95, wing: 0.9, lean: -0.12 });
    else if (g.attack === 'slam') Object.assign(to, warning
      ? { neck: 0.3, jaw: 0.4, wing: 1.05, lean: 0.25, twist: -0.8 * warned }
      : { neck: 0.1, jaw: 0.5, wing: 0.4, lean: -0.1, twist: 1.1 });
    else if (g.attack === 'throw') Object.assign(to, warning ? { neck: 0.45, jaw: 0.3 + warned * 0.45, wing: 0.9, lean: 0.2 } : { neck: -0.2, jaw: 0.8, wing: 0.6, lean: -0.15 });
    else if (g.attack === 'charge') Object.assign(to, warning ? { neck: -0.3, jaw: 0.2, wing: 0.85, lean: -0.45, drop: 0.5 } : { neck: -0.35, jaw: 0.7, wing: 0.1, lean: -0.7, drop: 0.2 });

    const k = ease(striking ? 20 : 8, dt);
    for (const key of Object.keys(p) as (keyof typeof p)[]) p[key] += (to[key] - p[key]) * k;
    d.body.position.set(g.x, 0, g.z);
    d.body.rotation.set(0, -g.angle, p.roll * 0.0);
    d.body.rotation.z = p.roll;
    d.torso.position.y = DRAGON_HEIGHT - p.drop + Math.sin(this.clock * 2.2) * 0.04;
    d.torso.rotation.set(DRAGON_REAR + p.lean + this.flinch * 0.2, p.twist, 0); // it stands up on its hind legs
    // Every link of the neck bends by its own share, and ripples, so the neck curls and sways like a living one.
    d.neckLinks.forEach((link, i) => {
      link.rotation.x = DRAGON_NECK[i] + p.neck * NECK_SHARE[i] + Math.sin(this.clock * 1.6 - i * 0.8) * 0.06 * (1 + warned);
      link.rotation.y = Math.sin(this.clock * 0.9 - i * 0.55) * 0.09 + (striking && g.attack === 'slam' ? -p.twist * 0.12 : 0);
    });
    d.jaw.rotation.x = -p.jaw;
    d.wings.forEach((wing, i) => { wing.rotation.z = (i ? 1 : -1) * p.wing; });
    d.tail.forEach((link, i) => { link.rotation.y = Math.sin(this.clock * 2 - i * 0.6) * (0.1 + Math.abs(stride) * 0.2 + Math.abs(p.twist) * 0.25) * (striking && g.attack === 'slam' ? 2 : 1); });
    d.legs.forEach((leg, i) => { leg.rotation.x = stride * 0.6 * (i % 2 ? -1 : 1) * (i > 1 ? -1 : 1); });

    const angry = g.enraged ? 0.5 + Math.sin(this.clock * 12) * 0.25 : 0;
    d.skin.emissive.setHex(g.soakLeft > 0 ? 0x2a7fc0 : g.slowLeft > 0 ? 0x3f7fd0 : g.enraged ? 0xa01010 : this.hitColor);
    this.tone(d.skin, g);
    d.skin.emissiveIntensity = Math.max(this.flinch * 0.6, g.soakLeft > 0 || g.slowLeft > 0 ? 0.4 : angry);
    d.eyes.emissiveIntensity = w.phase === 'won' ? 0 : 1.2 + warned * 2 + angry * 2;
    d.throat.emissiveIntensity = 0.5 + (g.attack === 'breath' ? (striking ? 3 : warned * 2.5) : 0);
    d.mouth.intensity = g.attack === 'breath' ? (striking ? 14 : warned * 8) : 0;

    // A cone of red on the ground shows where the breath will land, and the fire pours out when it does.
    this.breathMark.visible = g.attack === 'breath' && warning;
    this.breathMark.position.set(g.x, 0.06, g.z);
    this.breathMark.rotation.y = -g.angle;
    this.breathMark.material.opacity = 0.14 + warned * 0.32;
    this.slamMark.visible = g.attack === 'slam' && warning;
    this.slamMark.position.set(g.x, 0.07, g.z);
    this.slamMark.material.opacity = 0.35 + warned * 0.6;
    this.chargeMark.visible = g.attack === 'charge' && warning;
    this.chargeMark.position.set(g.x, 0.06, g.z);
    this.chargeMark.rotation.y = -g.angle;
    this.chargeMark.material.opacity = 0.12 + warned * 0.3;
    if (!w.paused && w.phase !== 'won') {
      if (g.attack === 'breath' && striking) { const mouth = ahead(g, g.angle, 3.3); this.spells.flame(mouth.x, mouth.z, g.angle, dt, { y: 1.9 }); }
      this.spells.embers(g.x, g.z, dt);
    }
  }

  private drawRocks(w: World) {
    const stones = w.rocks.filter(r => !r.look).slice(0, 8);
    this.place.rotation.set(0, 0, 0);
    const put = (mesh: THREE.InstancedMesh, list: Rock[], spin: boolean) => {
      mesh.count = list.length;
      list.forEach((rock, i) => {
        this.place.position.set(rock.x, 1.1, rock.z);
        if (spin) this.place.rotation.set(this.clock * 7, this.clock * 5, 0);
        else this.place.rotation.set(0, Math.atan2(-rock.dx, -rock.dz) + Math.PI, 0); // points the way it flies
        this.place.scale.setScalar(rock.look === 'fire' ? 1 + Math.sin(this.clock * 30 + i) * 0.15 : 1);
        this.place.updateMatrix();
        mesh.setMatrixAt(i, this.place.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    put(this.rocks, stones, true);
    for (const look of ['fire', 'ice', 'feather'] as const) {
      const list = w.rocks.filter(r => r.look === look).slice(0, 12);
      put(this.shots[look], list, look === 'fire');
      if (look === 'fire') for (const ball of list) this.spells.embers(ball.x, ball.z, 0.03);
    }
    this.place.scale.setScalar(1);
    this.place.rotation.set(0, 0, 0);
  }

  /** The storm roc: it hovers, beats its wings, and crackles with light. */
  private drawRoc(w: World, dt: number) {
    const g = w.golem!, r = this.roc, p = this.rocPose, warned = g.attack && g.state === 'warn' ? 1 - Math.max(0, g.timer) / WARNING[g.attack] : 0;
    const striking = g.state === 'attack', warning = g.state === 'warn';
    const beat = Math.sin(this.clock * 3.4) * 0.14; // stiff, strong wingbeats, not a flap
    // It leans in, like it is about to dive.
    const to = { flap: 0.2 + beat, lean: -0.15, lift: Math.sin(this.clock * 2.1) * 0.15, beak: 0.05, roll: 0 };
    if (w.phase === 'won') Object.assign(to, { flap: -0.9, lean: 0.4, lift: -2.6, beak: 0.4, roll: 0.6 });
    else if (g.state === 'held') Object.assign(to, { flap: Math.sin(this.clock * 20) * 0.9, lift: 0.2, beak: 0.6 });
    else if (g.attack === 'breath') Object.assign(to, warning ? { flap: 0.9, lean: 0.3, lift: 0.5, beak: 0.3 + warned * 0.4 } : { flap: 0.5, lean: -0.15, beak: 0.9 });
    else if (g.attack === 'slam') Object.assign(to, warning ? { flap: 1.2 + Math.sin(this.clock * 24) * 0.2, lift: 1.1 * warned, lean: 0.2 } : { flap: -0.5, lift: -0.2, lean: -0.3 });
    else if (g.attack === 'throw') Object.assign(to, warning ? { flap: 1.0 + Math.sin(this.clock * 18) * 0.3, lift: 0.4, lean: 0.25, beak: 0.3 } : { flap: 0.2, lean: -0.2, beak: 0.7 });
    else if (g.attack === 'charge') Object.assign(to, warning ? { flap: 0.9, lift: 1.2, lean: 0.5 } : { flap: -0.3, lift: -0.6, lean: -0.9, beak: 0.5 });
    const k = ease(striking ? 20 : 8, dt);
    for (const key of Object.keys(p) as (keyof typeof p)[]) p[key] += (to[key] - p[key]) * k;
    r.body.position.set(g.x, 0, g.z);
    r.body.rotation.set(0, -g.angle, p.roll);
    r.torso.position.y = 4.2 + p.lift;
    r.torso.rotation.x = p.lean + this.flinch * 0.2;
    r.head.rotation.x = 0.15 + Math.sin(this.clock * 1.3) * 0.05 + p.lean * -0.5; // it glares at you
    r.wings.forEach((wing, i) => { wing.rotation.z = (i ? 1 : -1) * (p.flap + ROC_WINGS_UP); }); // held up and swept back, so they show from the ground
    r.beak.rotation.x = -p.beak;
    r.tail.rotation.x = -p.lean * 0.4;
    const angry = g.enraged ? 0.5 + Math.sin(this.clock * 14) * 0.25 : 0;
    r.skin.emissive.setHex(g.soakLeft > 0 ? 0x2a7fc0 : g.slowLeft > 0 ? 0x3f7fd0 : g.enraged ? 0x6a6a10 : this.hitColor);
    this.tone(r.skin, g);
    r.skin.emissiveIntensity = Math.max(this.flinch * 0.6, g.soakLeft > 0 || g.slowLeft > 0 ? 0.4 : angry);
    r.eyes.emissiveIntensity = w.phase === 'won' ? 0 : 1.2 + warned * 2 + angry * 2;
    r.bolt.emissiveIntensity = 0.6 + Math.max(0, Math.sin(this.clock * 27)) * (1 + warned * 2);
    r.mouth.intensity = g.attack === 'breath' ? (striking ? 14 : warned * 8) : 0;
    this.breathMark.visible = g.attack === 'breath' && warning;
    this.breathMark.position.set(g.x, 0.06, g.z);
    this.breathMark.rotation.y = -g.angle;
    this.breathMark.material.opacity = 0.14 + warned * 0.32;
    this.slamMark.visible = g.attack === 'slam' && warning;
    this.slamMark.position.set(g.x, 0.07, g.z);
    this.slamMark.material.opacity = 0.35 + warned * 0.6;
    this.chargeMark.visible = g.attack === 'charge' && warning;
    this.chargeMark.position.set(g.x, 0.06, g.z);
    this.chargeMark.rotation.y = -g.angle;
    this.chargeMark.material.opacity = 0.12 + warned * 0.3;
    if (!w.paused && w.phase !== 'won' && g.attack === 'breath' && striking) {
      const mouth = ahead(g, g.angle, 3.4);
      this.spells.flame(mouth.x, mouth.z, g.angle, dt, { colors: [0xfff27a, 0xffffff], y: 2.2, spread: 0.2 });
    }
  }
}
