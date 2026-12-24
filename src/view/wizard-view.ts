import * as THREE from 'three';
import { loadout } from '../game/loadout';
import { HELP_RANGE, type Player } from '../game/world';
import type { CharacterId } from '../spells';
import { ROBES } from './models';
import { gait } from './motion';
import { colorOf } from './spell-colors';
import { Wizard } from './wizard';

const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

export interface WizardLook { who: CharacterId; /** The colour of their cloth. */ accent: number; /** The colour on their staff, which in a team is the seat's. */ band: number }
/** What a wizard looks like next to these others. A second friend with the same character wears the colour of their seat. */
export function lookOf(p: Pick<Player, 'kit' | 'slot'>, players: Pick<Player, 'kit' | 'slot'>[]): WizardLook {
  const who = loadout(p.kit)?.character, seat = ROBES[p.slot];
  if (!who) return { who: 'arlo', accent: seat, band: seat };
  const own = parseInt(who.color.slice(1), 16), twin = players.some(q => q.slot < p.slot && loadout(q.kit)?.character === who);
  return { who: who.id, accent: twin ? seat : own, band: players.length > 1 ? seat : own };
}

/** Draws one wizard: walking, dodging, casting, holding spells, and lying down. */
export class WizardView {
  readonly root = new THREE.Group();
  private readonly wizard: Wizard;
  /** Shows how close a friend must stand to help. */
  private readonly circle = new THREE.Mesh(new THREE.RingGeometry(HELP_RANGE - 0.12, HELP_RANGE, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x9ad3a4, transparent: true, opacity: 0.8, depthWrite: false }));
  /** The colour of the wizard's seat, on the ground, when there are friends to tell apart. */
  private readonly mark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly tint = new THREE.Color();
  private castSwing = 0;
  private stride = 0;
  private fallen = 0;
  /** Smoothed speed ahead and to the right, so steps, leaning and the cape never jump. */
  private ahead = 0;
  private right = 0;
  private turn = 0;
  private dash = 0;
  private last: { x: number; z: number } | null = null;

  constructor(readonly look: WizardLook) {
    this.wizard = new Wizard(look.who, look.accent, look.band);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: look.band, transparent: true, opacity: 0.85, depthWrite: false }));
    this.root.add(this.wizard.body, this.circle, this.mark);
  }

  swing(): void { this.castSwing = 1; }

  /** `team` shows the colour of the seat on the ground, and `hidden` leaves only the spells. */
  draw(p: Player, dt: number, clock: number, { team = false, hidden = false } = {}): void {
    const { body, hips, torso, head, staff, legs, orbs, glow } = this.wizard;
    const vx = (p.x - (this.last ?? p).x) / Math.max(dt, 1e-3), vz = (p.z - (this.last ?? p).z) / Math.max(dt, 1e-3);
    this.last = { x: p.x, z: p.z };
    const cap = Math.min(1, 8 / Math.max(8, Math.hypot(vx, vz))); // being put somewhere else is not running
    this.ahead = ease(this.ahead, (vx * Math.sin(p.aim) - vz * Math.cos(p.aim)) * cap, 14, dt);
    this.right = ease(this.right, (vx * Math.cos(p.aim) + vz * Math.sin(p.aim)) * cap, 14, dt);
    const speed = Math.hypot(this.ahead, this.right), run = Math.min(1, speed / 4.5), step = gait(this.ahead, this.right);
    this.turn = ease(this.turn, step.turn, 12, dt);
    this.stride += speed * dt * 2.9 * step.way;
    this.fallen = ease(this.fallen, p.down ? 1 : 0, 9, dt);
    this.dash = ease(this.dash, p.dodge.left > 0 ? 1 : 0, 22, dt);
    this.castSwing = Math.max(0, this.castSwing - dt * 3.5);
    const up = 1 - this.fallen, wave = Math.sin(this.stride), cast = Math.sin(this.castSwing * Math.PI), breath = Math.sin(clock * 2.1);
    const leanAhead = Math.max(-1, Math.min(1, this.ahead / 5)), leanRight = Math.max(-1, Math.min(1, this.right / 5));

    body.position.set(p.x, (Math.abs(Math.cos(this.stride)) * 0.055 * run - this.dash * 0.12) * up + this.fallen * 0.2, p.z);
    body.rotation.set(-(0.09 + this.dash * 0.4) * leanAhead * up - this.fallen * 1.5, -p.aim, -(0.05 + this.dash * 0.4) * leanRight * up, 'YXZ');
    hips.rotation.y = -this.turn * up;
    torso.rotation.set(-0.05 * run - cast * 0.12, (wave * 0.09 * run - this.turn * 0.25) * up + cast * 0.22, 0);
    torso.position.y = 0.62 + breath * 0.006 * (1 - run);
    head.rotation.set(this.fallen * 0.25, this.turn * 0.25 * up - cast * 0.2 + this.fallen * 0.9, 0);
    legs.forEach(({ thigh, shin }, i) => {
      const phase = this.stride + i * Math.PI, tuck = this.dash * (i ? 0.75 : -0.35);
      thigh.rotation.set((Math.sin(phase) * 0.8 * run + 0.08 * run + tuck) * up, 0, (i ? 0.07 : -0.07) * (1 - run * 0.7) + (i ? 0.12 : -0.12) * this.fallen);
      shin.rotation.x = -(0.05 + (0.25 + Math.max(0, Math.cos(phase)) * 1.05) * run + this.dash * 0.7) * up;
    });
    this.circle.visible = p.down;
    this.circle.position.set(p.x, 0.08, p.z);
    this.mark.visible = team && !p.down;
    this.mark.position.set(p.x, 0.07, p.z);
    body.visible = !hidden;

    // The staff leads the right hand, and thrusts up and forward to cast.
    staff.position.set(0.42 - cast * 0.1, 0.13 + cast * 0.24 + wave * 0.02 * run, -0.2 - cast * 0.2 - wave * 0.05 * run + this.fallen * 0.14);
    staff.rotation.set(-0.15 - cast * 0.75 - this.fallen * 0.05, 0, -0.04 - this.fallen * 0.5);
    this.wizard.hand(1, staff.position);
    this.wizard.hand(0, { x: -0.35 - cast * 0.06, y: -0.03 + run * 0.09 + cast * 0.22 + breath * 0.006 + this.fallen * 0.5, z: -0.06 + wave * 0.24 * run - cast * 0.2 });
    this.wizard.blow({ stream: Math.min(1, Math.max(0, leanAhead) * 0.62 + Math.abs(leanRight) * 0.2 + this.dash * 0.3) * up, side: -leanRight * 0.45 * up, flap: Math.min(1, run * 0.7 + this.dash * 0.3) * up, clock });

    let light = 0;
    glow.color.setHex(0);
    orbs.forEach((orb, i) => {
      const spell = p.staff[i], color = spell ? colorOf(spell.kind) : 0x9d93b8, charged = spell ? 1 - spell.readyIn * 0.6 : 0;
      orb.visible = i === 0 || !!spell; // an empty staff still has its crystal
      orb.position.y = 1 + (spell ? p.staff.length - 1 - i : 0) * 0.36; // the first to go is on top, as in the list
      orb.material.color.setHex(color);
      orb.scale.setScalar(spell ? (1 + Math.sin(clock * 8 + i * 2) * 0.12) * (0.8 + 0.5 * spell.power) * (0.6 + 0.4 * charged) : 0.8);
      if (spell) glow.color.add(this.tint.setHex(color).multiplyScalar(1 / p.staff.length)); // two spells light the wizard in a blend
      light = Math.max(light, charged);
    });
    glow.intensity = light * 9;
  }

  dispose(): void {
    this.wizard.dispose();
    for (const ring of [this.circle, this.mark]) { ring.geometry.dispose(); ring.material.dispose(); }
  }
}
