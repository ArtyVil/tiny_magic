import * as THREE from 'three';
import { GOLEM_BODY } from '../game/golem';
import type { PlaceId } from '../game/places';
import type { GameEvent, World } from '../game/world';
import { Forces } from './forces';
import { Marks } from './marks';
import { shared } from './places/ground';
import { Litter } from './places/litter';
import { LYING, Props, type Knock } from './places/props';
import type { SpellView } from './spell-view';

/** How fast the front of a blast runs through the grass, and how soon it is spent. */
const FRONT = 13, SPENT = 2.4;

/** What feet throw up in each place: grit, sand, ash, snow, leaves or silt. */
const DUST: Record<PlaceId, number[]> = {
  training: [0xac906e, 0x937656], duel: [0x868393, 0x636173], golem: [0xb99c70, 0xa07b50], dragon: [0x6e5960, 0x493b43], titan: [0xcccccc, 0xa9b9c8], roc: [0xa196b9, 0x6e6390], tree: [0x937b56, 0x6e613b], kraken: [0xb3a98c, 0x869c93],
};

/** Everything in a place that answers to what happens there: loose things, leaves, grass and the ground itself. */
export class Life {
  readonly root = new THREE.Group();
  /** Told when a loose thing is heard: what, where, and how hard from 0 to 1. */
  heard: (what: Knock | 'smash', x: number, z: number, hard: number) => void = () => {};
  private readonly marks = new Marks();
  private readonly forces = new Forces();
  private place = '';
  props: Props | null = null;
  private litter: Litter | null = null;
  private share = 1;
  private events: GameEvent[] = [];
  /** Who is in the middle of a dodge. */
  private readonly dodging = new Set<number>();

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly spells: SpellView) {}

  set dense(share: number) { this.share = share; if (this.litter) this.litter.dense = share; }

  react(events: GameEvent[]): void { this.events.push(...events); }

  /** Lays out the things of another place. Gives true if it did. */
  enter({ land }: World): boolean {
    const place = `${land.place}${land.seats}`;
    if (this.place === place) return false;
    this.place = place;
    this.marks.clear();
    for (const o of [...this.root.children]) {
      this.root.remove(o);
      o.traverse(part => {
        const { geometry, material } = part as THREE.InstancedMesh;
        geometry?.dispose();
        (material as THREE.Material | undefined)?.dispose();
        if ((part as THREE.InstancedMesh).isInstancedMesh) (part as THREE.InstancedMesh).dispose();
      });
    }
    this.props = new Props(land);
    this.props.heard = (...what) => this.heard(...what);
    this.props.broke = (x, y, z, colors) => this.spells.scatter(x, y, z, 14, { colors, width: 0.4, speed: 1.6, size: 0.14, life: 0.7, pull: -1.5 });
    this.litter = new Litter(LYING[land.place]);
    this.litter.dense = this.share;
    this.root.add(this.props.root, this.litter.mesh);
    return true;
  }

  draw(w: World, dt: number): void {
    const felt = this.forces.feel(w, this.events, dt), { gust, feet } = shared;
    if (dt) this.kickUp(w, felt.stamps.filter(s => s.shape === 'foot'), dt);
    this.events = [];
    this.marks.draw(this.renderer, felt.stamps, dt);
    this.props?.draw(felt, w.land, dt);
    this.litter?.draw(felt, dt);
    gust.value.z += FRONT * dt;
    gust.value.w *= Math.exp(-SPENT * dt);
    for (const b of felt.blasts) if (b.power * 0.12 > gust.value.w && b.angle === undefined) gust.value.set(b.x, b.z, 0, Math.min(1.2, b.power * 0.12));
    const { golem: g } = w, boss = g && !g.dummy && !w.duel ? g : null;
    feet.value.forEach((f, i) => {
      const p = w.players[i];
      if (i === 3 && boss) f.set(boss.x, boss.z, GOLEM_BODY * 1.15);
      else if (p && !p.away) f.set(p.x, p.z, 0.42);
      else f.set(0, 0, 0);
    });
  }

  /** The dust of running, of a dodge, and of landing after it. */
  private kickUp({ players, land }: World, steps: { x: number; z: number }[], dt: number) {
    const colors = DUST[land.place], { spells, dodging } = this;
    for (const s of steps) spells.scatter(s.x, 0.12, s.z, 2.5, { colors, width: 0.2, speed: 0.7, size: 0.13, life: 0.5, pull: 0.35 });
    for (const p of players) {
      if (p.dodge.left > 0 && !p.away) {
        if (!dodging.has(p.id)) spells.scatter(p.x, 0.15, p.z, 14, { colors, width: 0.5, speed: 2.2, size: 0.15, life: 0.55, pull: 0.3 });
        dodging.add(p.id);
        spells.scatter(p.x, 0.15, p.z, 80 * dt, { colors, width: 0.4, speed: 0.9, size: 0.13, life: 0.5, pull: 0.4 });
      } else if (dodging.delete(p.id)) spells.scatter(p.x, 0.12, p.z, 12, { colors, width: 0.7, speed: 1.8, size: 0.13, life: 0.5, pull: 0.2 });
    }
  }
}
