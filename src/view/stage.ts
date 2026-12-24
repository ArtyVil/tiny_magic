import * as THREE from 'three';
import { CHARACTERS } from '../game/characters';
import { newPlayer } from '../game/world';
import type { CharacterId, ElementId } from '../spells';
import { part, type Part } from './look';
import { colorOf } from './spell-colors';
import { WizardView } from './wizard-view';

/** A character to show while the player is choosing. `place` is the part of the screen to stand in, in pixels. */
export interface Showing { character: CharacterId; elements: readonly ElementId[]; presses: number; place: { left: number; top: number; width: number; height: number } }

/** What must fit into the place: a wizard with their staff, and the elements going round them. */
const TALL = 2.4, WIDE = 2.1, MIDDLE = 1.08, FOV = 32, FAR_ROUND = 0.92;

/** One character on their own, facing the camera, with their three elements circling them. */
export class Stage {
  readonly root = new THREE.Group();
  private readonly player = { ...newPlayer({ id: 0, slot: 0, name: '' }), z: 0 };
  private view: WizardView | null = null;
  private who: CharacterId | null = null;
  private readonly orbs: { ball: Part; halo: Part }[];
  private presses = 0;

  constructor() {
    const ball = new THREE.IcosahedronGeometry(0.085, 1), halo = new THREE.IcosahedronGeometry(0.16, 1);
    this.orbs = Array.from({ length: 3 }, () => ({ ball: part(ball, 0xffffff), halo: part(halo, 0xffffff, 0.3) }));
    this.root.add(...this.orbs.flatMap(o => [o.ball, o.halo]));
    this.root.visible = false;
  }

  draw({ character, elements, presses, place }: Showing, camera: THREE.PerspectiveCamera, screen: { width: number; height: number }, dt: number, clock: number): void {
    if (this.who !== character) {
      if (this.view) { this.root.remove(this.view.root); this.view.dispose(); }
      const color = parseInt(CHARACTERS[character].color.slice(1), 16);
      this.view = new WizardView({ who: character, accent: color, band: color });
      this.root.add(this.view.root);
      this.view.swing(); // a greeting
    } else if (presses !== this.presses) this.view!.swing();
    Object.assign(this, { who: character, presses });
    this.player.aim = Math.PI + 0.3 + Math.sin(clock * 0.45) * 0.3;
    this.view!.draw(this.player, dt, clock);
    this.orbs.forEach(({ ball, halo }, i) => {
      const element = elements[i], angle = clock * 0.8 + (i * Math.PI * 2) / 3;
      ball.visible = halo.visible = element !== undefined;
      if (!element) return;
      ball.position.set(Math.sin(angle) * FAR_ROUND, 1.05 + Math.sin(clock * 1.3 + i * 2) * 0.12, Math.cos(angle) * FAR_ROUND);
      halo.position.copy(ball.position);
      ball.material.color.setHex(colorOf(element));
      halo.material.color.setHex(colorOf(element));
    });
    this.aim(camera, screen, place);
  }

  /** Points the camera so that the figure fills its place, wherever that is on the screen. */
  private aim(camera: THREE.PerspectiveCamera, { width, height }: { width: number; height: number }, place: Showing['place']) {
    const pixels = Math.max(20, Math.min(place.height / TALL, place.width / WIDE)); // for each step in the world
    const far = height / pixels / (2 * Math.tan((FOV * Math.PI) / 360));
    camera.fov = FOV;
    camera.position.set(0, MIDDLE + far * 0.05, far);
    camera.rotation.set(-0.05, 0, 0, 'YXZ');
    camera.setViewOffset(width, height, width / 2 - (place.left + place.width / 2), height / 2 - (place.top + place.height / 2), width, height);
  }
}
