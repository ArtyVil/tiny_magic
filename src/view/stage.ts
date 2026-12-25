import * as THREE from 'three';
import { CHARACTERS } from '../game/characters';
import { newPlayer } from '../game/world';
import type { CharacterId, ElementId } from '../spells';
import { WizardView } from './wizard-view';

/** A character to show while the player is choosing. `place` is the part of the screen to stand in, in pixels. */
export interface Showing { character: CharacterId; elements: readonly ElementId[]; presses: number; place: { left: number; top: number; width: number; height: number } }

/** What must fit into the place: a wizard with everything that floats around them. */
const TALL = 2.5, WIDE = 2.3, MIDDLE = 1.12, FOV = 32;

/** One character on their own, facing the camera, with a weapon that shows the chosen elements. */
export class Stage {
  readonly root = new THREE.Group();
  private readonly player = { ...newPlayer({ id: 0, slot: 0, name: '' }), z: 0 };
  private view: WizardView | null = null;
  private who: CharacterId | null = null;
  private presses = 0;

  constructor() {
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
    this.player.weapon.count = character === 'arlo' ? elements.length : 0; // a circle for each element
    this.view!.draw(this.player, dt, clock, { elements });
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
