import * as THREE from 'three';
import { ahead } from '../game/combat';
import type { GameEvent, World } from '../game/world';
import type { BossId } from '../game/elements';
import { BREATH_HALF_ANGLE, BREATH_RANGE, GOLEM_BODY, WARNING, slamRadius } from '../game/golem';
import { COLORS, boulder, flat, makeDragon, makeDummy, makeGolem, makeIsland, makeSky } from './models';
import type { Quality } from './quality';
import { SpellView } from './spell-view';
import { WizardView } from './wizard-view';

/** Behind the player and a little to the right, turned so that the middle of the screen is where spells go. */
const CAMERA_BACK = 5.6, CAMERA_UP = 3.3, CAMERA_RIGHT = 1.1, CAMERA_TURN = Math.atan(CAMERA_RIGHT / 15);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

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
  private readonly sky = makeSky();
  private readonly hellglow = new THREE.PointLight(0xff4a1a, 0, 26, 1.2);
  private readonly breathMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private mood: BossId | null = null;
  private markBoss: BossId = 'golem';
  private dragonPose = { neck: 0.1, jaw: 0.05, wing: 0.35, lean: 0, drop: 0, twist: 0, roll: 0 };
  private readonly rocks = new THREE.InstancedMesh(boulder(0.55, 0.35, 21), flat(COLORS.rock), 8);
  private readonly fireballs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshBasicMaterial({ color: 0xff7a1a }), 12);
  private readonly slamMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly chargeMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly place = new THREE.Object3D();
  private pose: Pose = structuredClone(STANDING);
  private trauma = 0;
  private flinch = 0;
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
    this.breathMark.geometry = new THREE.CircleGeometry(BREATH_RANGE, 24, Math.PI / 2 - BREATH_HALF_ANGLE, BREATH_HALF_ANGLE * 2).rotateX(-Math.PI / 2);
    this.dragon.body.scale.setScalar(1.45);
    this.dragon.body.visible = false;
    this.chargeMark = mark();
    this.chargeMark.geometry = new THREE.PlaneGeometry(GOLEM_BODY * 2, 14).rotateX(-Math.PI / 2).translate(0, 0, -7);

    this.rocks.frustumCulled = this.fireballs.frustumCulled = false;
    this.rocks.castShadow = true;
    const fill = new THREE.DirectionalLight(0xc9b8ff, 1.1); // lights the side facing the player, away from the sunset
    fill.position.set(-6, 9, 14);
    this.scene.add(this.sky, makeIsland(), this.sun, fill, new THREE.HemisphereLight(0xb9a5e8, 0x6b5a66, 1.9),
      this.golem.body, this.dragon.body, this.dummy, this.rocks, this.fireballs, this.slamMark, this.chargeMark, this.breathMark, this.hellglow, this.spells.root);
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
      if (e.type === 'golem-hit' && !e.steady) this.flinch = this.wobble = 1;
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
    const g = w.golem!, { body, torso, left, right, legs, held, skin, eyes } = this.golem;
    this.setMood(g.boss);
    const dragon = g.boss === 'dragon' && !g.dummy;
    this.dummy.visible = g.dummy;
    body.visible = !g.dummy && !dragon;
    this.dragon.body.visible = dragon;
    this.hellglow.intensity = dragon ? 9 + Math.sin(this.clock * 9) * 2 + Math.sin(this.clock * 23) * 1.5 : 0;
    this.hellglow.position.set(g.x, 1.2, g.z);
    if (this.markBoss !== g.boss) {
      this.markBoss = g.boss;
      this.slamMark.geometry.dispose();
      this.slamMark.geometry = new THREE.RingGeometry(slamRadius(g.boss) - 0.25, slamRadius(g.boss), 48).rotateX(-Math.PI / 2);
    }
    this.breathMark.visible = false;
    if (dragon) { this.drawDragon(w, dt); return; }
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
    skin.emissive.setHex(g.slowLeft > 0 ? 0x3f7fd0 : g.burnLeft > 0 ? 0xb04010 : 0xffffff);
    skin.emissiveIntensity = Math.max(this.flinch * 0.7, g.slowLeft > 0 || g.burnLeft > 0 ? 0.45 : 0);
    eyes.emissiveIntensity = w.phase === 'won' ? 0 : 1 + warned * 2;

    this.slamMark.visible = g.attack === 'slam' && g.state === 'warn';
    this.slamMark.position.set(g.x, 0.07, g.z);
    this.slamMark.material.opacity = 0.35 + warned * 0.6;
    this.chargeMark.visible = g.attack === 'charge' && g.state === 'warn';
    this.chargeMark.position.set(g.x, 0.06, g.z);
    this.chargeMark.rotation.y = -g.angle;
    this.chargeMark.material.opacity = 0.12 + warned * 0.3;
  }

  /** Reddens the sky and the light for the dragon, and puts them back for the golem. */
  private setMood(boss: BossId) {
    if (this.mood === boss) return;
    this.mood = boss;
    const dragon = boss === 'dragon', u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.top.value.setHex(dragon ? 0x1c0610 : COLORS.skyTop);
    u.middle.value.setHex(dragon ? 0x6a1c24 : COLORS.skyMiddle);
    u.horizon.value.setHex(dragon ? 0xff4a1a : COLORS.horizon);
    u.sun.value.setHex(dragon ? 0xff7a3a : COLORS.sun);
    (this.scene.fog as THREE.Fog).color.setHex(dragon ? 0x5a1a22 : 0xb0718f);
    this.sun.color.setHex(dragon ? 0xff5a2a : 0xffc08f);
  }

  private drawDragon(w: World, dt: number) {
    const g = w.golem!, d = this.dragon, p = this.dragonPose, warned = g.attack && g.state === 'warn' ? 1 - Math.max(0, g.timer) / WARNING[g.attack] : 0;
    const speed = Math.hypot(g.x - this.last.gx, g.z - this.last.gz) / Math.max(dt, 1e-3);
    this.last.gx = g.x;
    this.last.gz = g.z;
    const stride = Math.min(1, speed / 3) * Math.sin(this.clock * (speed > 6 ? 14 : 5)), flap = Math.sin(this.clock * 1.7) * 0.12;
    const to = { neck: 0.12 + Math.sin(this.clock * 1.1) * 0.05, jaw: 0.06, wing: 0.35 + flap, lean: 0, drop: 0, twist: 0, roll: 0 };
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
    d.torso.position.y = 1.7 - p.drop + Math.sin(this.clock * 2.2) * 0.04;
    d.torso.rotation.set(p.lean + this.flinch * 0.2, p.twist, 0);
    d.neck.rotation.x = p.neck;
    d.jaw.rotation.x = -p.jaw;
    d.wings.forEach((wing, i) => { wing.rotation.z = (i ? 1 : -1) * p.wing; });
    d.tail.forEach((link, i) => { link.rotation.y = Math.sin(this.clock * 2 - i * 0.6) * (0.1 + Math.abs(stride) * 0.2 + Math.abs(p.twist) * 0.25) * (striking && g.attack === 'slam' ? 2 : 1); });
    d.legs.forEach((leg, i) => { leg.rotation.x = stride * 0.6 * (i % 2 ? -1 : 1) * (i > 1 ? -1 : 1); });

    const angry = g.enraged ? 0.5 + Math.sin(this.clock * 12) * 0.25 : 0;
    d.skin.emissive.setHex(g.soakLeft > 0 ? 0x2a7fc0 : g.slowLeft > 0 ? 0x3f7fd0 : g.enraged ? 0xa01010 : 0xffffff);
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
      if (g.attack === 'breath' && striking) { const mouth = ahead(g, g.angle, 3.6); this.spells.flame(mouth.x, mouth.z, g.angle, dt); }
      this.spells.embers(g.x, g.z, dt);
    }
  }

  private drawRocks(w: World) {
    const stones = w.rocks.filter(r => !r.fire).slice(0, 8), balls = w.rocks.filter(r => r.fire).slice(0, 12);
    for (const [mesh, list] of [[this.rocks, stones], [this.fireballs, balls]] as const) {
      mesh.count = list.length;
      list.forEach((rock, i) => {
        this.place.position.set(rock.x, 1.1, rock.z);
        this.place.rotation.set(this.clock * 7, this.clock * 5, 0);
        this.place.scale.setScalar(rock.fire ? 1 + Math.sin(this.clock * 30 + i) * 0.15 : 1);
        this.place.updateMatrix();
        mesh.setMatrixAt(i, this.place.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.place.scale.setScalar(1);
    for (const ball of balls) this.spells.embers(ball.x, ball.z, 0.03);
  }
}
