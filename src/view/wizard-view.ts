import * as THREE from 'three';
import { HELP_RANGE, type Player } from '../game/world';
import { makeWizard } from './models';
import { colorOf } from './spell-colors';

/** Draws one wizard: walking, dodging, casting, holding spells, and lying down. */
export class WizardView {
  readonly root = new THREE.Group();
  private readonly parts;
  /** Shows how close a friend must stand to help. */
  private readonly circle = new THREE.Mesh(new THREE.RingGeometry(HELP_RANGE - 0.12, HELP_RANGE, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x9ad3a4, transparent: true, opacity: 0.8, depthWrite: false }));
  private readonly tint = new THREE.Color();
  private castSwing = 0;
  private stride = 0;
  private fallen = 0;
  private last = { x: 0, z: 0 };

  constructor(readonly slot: number) {
    this.parts = makeWizard(slot);
    this.root.add(this.parts.body, this.circle);
  }

  swing(): void { this.castSwing = 1; }

  draw(p: Player, dt: number, clock: number): void {
    const { body, staff, orbs, glow } = this.parts;
    const speed = Math.hypot(p.x - this.last.x, p.z - this.last.z) / Math.max(dt, 1e-3);
    this.stride += Math.min(speed, 8) * dt * 2.2;
    this.last = { x: p.x, z: p.z };
    this.fallen += ((p.down ? 1 : 0) - this.fallen) * (1 - Math.exp(-9 * dt));
    body.position.set(p.x, Math.abs(Math.sin(this.stride)) * (speed > 0.5 ? 0.09 : 0) + this.fallen * 0.35, p.z);
    body.rotation.set(p.dodge.left > 0 ? -0.35 : this.fallen * 1.4, -p.aim, Math.sin(this.stride) * (speed > 0.5 ? 0.05 : 0), 'YXZ');
    this.circle.visible = p.down;
    this.circle.position.set(p.x, 0.08, p.z);

    this.castSwing = Math.max(0, this.castSwing - dt * 3.5);
    staff.rotation.x = -0.15 - Math.sin(this.castSwing * Math.PI) * 0.9;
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
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
  }
}
