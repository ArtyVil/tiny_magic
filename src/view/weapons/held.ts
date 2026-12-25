import * as THREE from 'three';
import type { Player } from '../../game/world';
import type { StrikeKind } from '../../game/weapons';
import type { ElementId } from '../../spells';
import type { Point } from '../motion';
import { colorOf } from '../spell-colors';

/** How the body stands this frame, for the weapon to go along with. All of these run from 0 to 1 unless they say otherwise. */
export interface Stance {
  /** A spell being let go: rises and falls once. */
  cast: number;
  /** An attack with the weapon: runs from 0 to 1, and stays at 1. What it was, and which of the three it used. */
  strike: number; kind: StrikeKind; slot: number;
  run: number; fallen: number; dash: number;
  /** The swing of the steps, and breathing, from -1 to 1. */
  wave: number; breath: number;
  /** Speed ahead and to the right, from -1 to 1. */
  ahead: number; right: number;
  /** The colour of the last spell let go. */
  color: number;
  clock: number; dt: number; time: number;
  /** The three chosen elements. There are fewer while someone is still choosing. */
  elements: readonly ElementId[];
  /** Which orbs are on their way. */
  out: readonly number[];
}
/** What a character fights with, as it is drawn. */
export interface HeldWeapon {
  /** Measured from the middle of the hips. */
  readonly root: THREE.Group;
  /** What it draws on the ground under the wizard. */
  readonly ground?: THREE.Object3D;
  /** The light of the spells it holds. */
  readonly glow: SpellGlow;
  /** Moves it, and says where each hand goes. */
  draw(p: Player, s: Stance): { left: Point; right: Point };
}

/** What an element looks like when there is none yet. */
export const PLAIN = 0x9d93b8;
export const shade = (e: ElementId | undefined) => (e ? colorOf(e) : PLAIN);
export const vertexPaint = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x33251a });
export const light = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
export const smooth = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
export const swell = (t: number) => Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
/** How big the light of a held spell is: it grows with its strength, and pulses. */
export const swollen = (p: Player, i: number, clock: number) => { const s = p.staff[i]; return s ? (1 + Math.sin(clock * 8 + i * 2) * 0.12) * (0.8 + 0.5 * s.power) * (1 - s.readyIn * 0.5) : 0; };

/**
 * The light that held spells cast on their wizard, in a blend of their colours. It only says how bright it is and where:
 * the scene has one real light for all wizards, because another number of lights makes every surface anew.
 */
export class SpellGlow {
  readonly lamp = new THREE.Object3D();
  readonly color = new THREE.Color();
  bright = 0;
  private readonly tint = new THREE.Color();
  draw(p: Player): void {
    this.bright = 0;
    this.color.setHex(0);
    for (const s of p.staff) {
      this.color.add(this.tint.setHex(colorOf(s.kind)).multiplyScalar(1 / p.staff.length));
      this.bright = Math.max(this.bright, 1 - s.readyIn * 0.6);
    }
  }
}
/** Two balls of light for the spells that are held, for weapons without a place of their own for them. */
export class SpellLights {
  readonly balls = [0, 1].map(() => {
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), light(PLAIN)), halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), light(PLAIN, 0.3));
    ball.add(halo);
    return { ball, halo };
  });
  draw(p: Player, clock: number, places: readonly Point[]): void {
    this.balls.forEach(({ ball, halo }, i) => {
      const spell = p.staff[i];
      ball.visible = !!spell;
      if (!spell) return;
      ball.material.color.setHex(colorOf(spell.kind));
      halo.material.color.setHex(colorOf(spell.kind));
      ball.scale.setScalar(swollen(p, i, clock));
      ball.position.copy(places[i]);
    });
  }
}
