import * as THREE from 'three';
import type { Effect } from '../game/effects';
import { DUEL_WARNING, INSTANT, isDuel } from '../game/wizard-hits';
import type { GameEvent, Player, World } from '../game/world';
import type { SpellKind } from '../spells';
import { GOLEM_BODY, SLAM_RADIUS, WARNING } from '../game/golem';
import { COLORS, boulder, flat, makeDummy, makeGolem, makeIsland, makeSky, makeWizard, type Wizard } from './models';
import type { Quality } from './quality';
import { colorOf } from './spell-colors';
import { SpellView } from './spell-view';

/** Behind the player and a little to the right, turned so that the middle of the screen is where spells go. */
const CAMERA_BACK = 5.6, CAMERA_UP = 3.3, CAMERA_RIGHT = 1.1, CAMERA_TURN = Math.atan(CAMERA_RIGHT / 15);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** Spells that land at a distance, and the size of the circle they mark. */
const AREA_RADIUS: Partial<Record<SpellKind, number>> = { blizzard: 6, hail: 4, rocks: 3, tornado: 7 };
const AREA = new Set(Object.keys(AREA_RADIUS));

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
  private readonly wizard = makeWizard();
  /** The friend's wizard, in its own colour. */
  private readonly friend = makeWizard(COLORS.friendRobe);
  /** Ground marks showing where a duel spell from the other wizard will strike. */
  private readonly marks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly markShapes = new Map<string, THREE.BufferGeometry>();
  private readonly golem = makeGolem();
  private readonly dummy = makeDummy();
  private readonly rocks = new THREE.InstancedMesh(boulder(0.55, 0.35, 21), flat(COLORS.rock), 8);
  private readonly slamMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly chargeMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly place = new THREE.Object3D();
  private pose: Pose = structuredClone(STANDING);
  private trauma = 0;
  private flinch = 0;
  private wobble = 0;
  private castSwing = 0;
  private stride = 0;
  private last = { x: 0, z: 0, gx: 0, gz: 0 };
  private friendLast = { x: 0, z: 0, stride: 0 };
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
    this.slamMark.geometry = new THREE.RingGeometry(SLAM_RADIUS - 0.25, SLAM_RADIUS, 48).rotateX(-Math.PI / 2);
    this.chargeMark = mark();
    this.chargeMark.geometry = new THREE.PlaneGeometry(GOLEM_BODY * 2, 14).rotateX(-Math.PI / 2).translate(0, 0, -7);

    this.rocks.frustumCulled = false;
    this.rocks.castShadow = true;
    const fill = new THREE.DirectionalLight(0xc9b8ff, 1.1); // lights the side facing the player, away from the sunset
    fill.position.set(-6, 9, 14);
    this.scene.add(makeSky(), makeIsland(), this.sun, fill, new THREE.HemisphereLight(0xb9a5e8, 0x6b5a66, 1.9),
      this.wizard.body, this.friend.body, this.golem.body, this.dummy, this.rocks, this.slamMark, this.chargeMark, this.spells.root);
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

  /** Reacts to things that happen in an instant. */
  react(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'player-hit') this.trauma = 1;
      if (e.type === 'slam' || e.type === 'blocked') this.trauma = Math.max(this.trauma, 0.5);
      if (e.type === 'explode') this.trauma = Math.max(this.trauma, e.kind === 'rocks' ? 0.6 : 0.3);
      if (e.type === 'golem-hit' && !e.steady) this.flinch = this.wobble = 1;
      if (e.type === 'release') this.castSwing = 1;
    }
  }

  draw(w: World, aim: number, pitch: number, dt: number): void {
    this.clock += dt;
    this.drawWizard(w, dt);
    this.drawFriend(w, dt);
    this.drawMarks(w);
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

  private readonly tint = new THREE.Color();

  private drawWizard(w: World, dt: number) {
    const { body, staff, orbs, glow } = this.wizard, p: Player = w.player;
    const speed = Math.hypot(p.x - this.last.x, p.z - this.last.z) / Math.max(dt, 1e-3);
    this.stride += Math.min(speed, 8) * dt * 2.2;
    body.position.set(p.x, Math.abs(Math.sin(this.stride)) * (speed > 0.5 ? 0.09 : 0), p.z);
    body.rotation.set(p.dodge.left > 0 ? -0.35 : 0, -p.aim, Math.sin(this.stride) * (speed > 0.5 ? 0.05 : 0));
    this.last.x = p.x;
    this.last.z = p.z;

    this.castSwing = Math.max(0, this.castSwing - dt * 3.5);
    staff.rotation.x = -0.15 - Math.sin(this.castSwing * Math.PI) * 0.9;
    body.visible = true;
    if (p.downed) body.rotation.x = -1.2;
    this.lightStaff(orbs, glow, w.staff);
  }

  /** The friend's wizard where it was last reported, with the spells on its staff, so both players can see what is ready. */
  private drawFriend(w: World, dt: number) {
    const o = w.other, { body, staff, orbs, glow } = this.friend;
    body.visible = !!o;
    if (!o) return;
    const last = this.friendLast, speed = Math.hypot(o.x - last.x, o.z - last.z) / Math.max(dt, 1e-3);
    last.stride += Math.min(speed, 8) * dt * 2.2;
    Object.assign(last, { x: o.x, z: o.z });
    body.position.set(o.x, o.downed ? -0.5 : Math.abs(Math.sin(last.stride)) * (speed > 0.5 ? 0.09 : 0), o.z);
    body.rotation.set(o.downed ? -1.2 : o.dodge.left > 0 ? -0.35 : 0, -o.aim, 0);
    staff.rotation.x = -0.15;
    this.lightStaff(orbs, glow, w.otherStaff.map(kind => ({ kind, power: 1, readyIn: 0 })));
  }

  /** Lights the orbs on a staff in the colours of the spells it holds. */
  private lightStaff(orbs: Wizard['orbs'], glow: THREE.PointLight, held: { kind: SpellKind; power: number; readyIn: number }[]) {
    let light = 0;
    glow.color.setHex(0);
    orbs.forEach((orb, i) => {
      const spell = held[i], color = spell ? colorOf(spell.kind) : 0x9d93b8, charged = spell ? 1 - spell.readyIn * 0.6 : 0;
      orb.visible = i === 0 || !!spell;
      orb.position.y = 1 + (spell ? held.length - 1 - i : 0) * 0.36;
      orb.material.color.setHex(color);
      orb.scale.setScalar(spell ? (1 + Math.sin(this.clock * 8 + i * 2) * 0.12) * (0.8 + 0.5 * spell.power) * (0.6 + 0.4 * charged) : 0.8);
      if (spell) glow.color.add(this.tint.setHex(color).multiplyScalar(1 / held.length));
      light = Math.max(light, charged);
    });
    glow.intensity = light * 9;
  }

  /** In a duel, the other wizard's spells mark the ground where they will strike, for the half second before they can hurt. */
  private drawMarks(w: World) {
    const due = isDuel(w) ? w.effects.filter(e => e.owner === 'other' && e.age < DUEL_WARNING && (INSTANT.has(e.kind) || AREA.has(e.kind))) : [];
    while (this.marks.length < due.length) {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      this.marks.push(m);
      this.scene.add(m);
    }
    this.marks.forEach((m, i) => {
      const e = due[i];
      m.visible = !!e;
      if (!e) return;
      m.geometry = this.markShape(e);
      m.material.color.setHex(colorOf(e.kind));
      m.material.opacity = 0.25 + (e.age / DUEL_WARNING) * 0.5;
      m.position.set(e.x, 0.08, e.z);
      m.rotation.y = -e.angle;
    });
  }

  private markShape(e: Effect): THREE.BufferGeometry {
    const key = `${e.kind}:${e.size.toFixed(2)}`;
    let shape = this.markShapes.get(key);
    if (!shape) {
      const s = e.size, cone = (range: number, degrees: number) => {
        const half = (degrees / 2) * (Math.PI / 180);
        return new THREE.CircleGeometry(range, 24, Math.PI / 2 - half, half * 2).rotateX(-Math.PI / 2);
      };
      shape = e.kind === 'storm' ? new THREE.PlaneGeometry(1.6 * s, 14 * s).rotateX(-Math.PI / 2).translate(0, 0, -7 * s)
        : e.kind === 'frost' ? cone(9 * s, 40) : e.kind === 'blast' ? cone(4 * s, 180) : INSTANT.has(e.kind) ? cone(8 * s, 60)
        : new THREE.RingGeometry(AREA_RADIUS[e.kind]! * s - 0.3, AREA_RADIUS[e.kind]! * s, 40).rotateX(-Math.PI / 2);
      this.markShapes.set(key, shape);
    }
    return shape;
  }

  private drawGolem(w: World, dt: number) {
    const g = w.golem, { body, torso, left, right, legs, held, skin, eyes } = this.golem;
    this.dummy.visible = !!g?.dummy;
    body.visible = !!g && !g.dummy;
    if (!g) {
      this.slamMark.visible = this.chargeMark.visible = false;
      return;
    }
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

  private drawRocks(w: World) {
    this.rocks.count = Math.min(8, w.rocks.length);
    w.rocks.slice(0, 8).forEach((rock, i) => {
      this.place.position.set(rock.x, 1.1, rock.z);
      this.place.rotation.set(this.clock * 7, this.clock * 5, 0);
      this.place.updateMatrix();
      this.rocks.setMatrixAt(i, this.place.matrix);
    });
    this.rocks.instanceMatrix.needsUpdate = true;
  }
}
