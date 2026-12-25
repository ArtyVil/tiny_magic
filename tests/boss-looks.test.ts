import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { BOSSES } from '../src/game/bosses';
import { BOSS_LIST } from '../src/game/elements';
import { WARNING, createGolem, type Attack, type Golem } from '../src/game/golem';
import { createWorld } from '../src/game/world';
import type { BossFrame, BossView } from '../src/view/bosses/boss';
import { BOSS_VIEWS } from '../src/view/scene';
import { SpellView } from '../src/view/spell-view';

const FRAME = 1 / 60;
/** Every place that decides where something is drawn: the parts, and the corners of what is laid anew in each frame. */
function* numbers(root: THREE.Object3D): Generator<number> {
  root.updateMatrixWorld(true);
  const parts: THREE.Object3D[] = [];
  root.traverse(part => parts.push(part));
  for (const part of parts) {
    yield* part.matrixWorld.elements;
    const at = (part as THREE.Mesh).geometry?.attributes.position;
    if (at && !(part as THREE.SkinnedMesh).isSkinnedMesh) yield* at.array;
  }
}
const sound = (root: THREE.Object3D) => { for (const n of numbers(root)) if (!Number.isFinite(n)) return false; return true; };
const triangles = (root: THREE.Object3D) => {
  let n = 0;
  root.traverse(part => { const { geometry, isMesh, count = 1 } = part as THREE.InstancedMesh; if (isMesh) n += (geometry.index ?? geometry.attributes.position).count / 3 * count; });
  return n;
};

describe.each(BOSS_LIST)('the look of the %s', id => {
  const attacks: Attack[] = ['slam', 'throw', BOSSES[id].fight.rush ?? 'charge', ...(BOSSES[id].fight.breath.range ? ['breath' as const] : [])];
  const start = () => { const view: BossView = new BOSS_VIEWS[id](), g = createGolem(false, 1, id), spells = new SpellView(); return { view, g, spells }; };
  let clock = 0;
  const show = (view: BossView, g: Golem, spells: BossFrame['spells'], seconds: number, more: Partial<BossFrame> = {}) => {
    for (let t = 0; t < seconds; t += FRAME) view.draw({ g, dt: FRAME, clock: clock += FRAME, warned: g.attack && g.state === 'warn' ? 1 - g.timer / WARNING[g.attack] : 0, flinch: 0, won: false, paused: false, spells, ...more });
  };

  test('is never drawn at a place that does not exist, whatever it does', () => {
    const { view, g, spells } = start();
    for (const enraged of [false, true]) for (const attack of attacks) for (const state of ['walk', 'warn', 'attack', 'rest', 'held'] as const) {
      Object.assign(g, { attack: state === 'warn' || state === 'attack' ? attack : null, state, enraged, timer: 0.4, hp: enraged ? 1 : g.maxHp, spot: { x: 2, z: 3 }, x: g.x + 0.3, angle: g.angle + 2.9 });
      show(view, g, spells, 0.3);
      show(view, g, spells, FRAME, { dt: 0, paused: true });
      show(view, g, spells, FRAME, { dt: 0.25, flinch: 1 });
      expect(sound(view.root), `${attack} ${state}`).toBe(true);
    }
    show(view, g, spells, 2, { won: true });
    expect(sound(view.root)).toBe(true);
  });

  test('is light enough for a slow computer', () => {
    const { view, g, spells } = start();
    show(view, g, spells, FRAME);
    expect(triangles(view.body)).toBeLessThan(18_000);
    let drawn = 0;
    view.root.traverseVisible(part => { if ((part as THREE.Mesh).isMesh) drawn++; });
    expect(drawn).toBeLessThanOrEqual(12);
  });

  test.runIf(BOSSES[id].fight.breath.range)('breathes from its mouth down to the ground it hurts', () => {
    const { view, g, spells } = start(), w = createWorld('fight', id);
    w.golem = g;
    Object.assign(g, { x: 0, z: 0, angle: 0, attack: 'breath', state: 'attack', timer: 1 });
    const reach = BOSSES[id].fight.breath.range, dust = spells.root.children.find(c => (c as THREE.Points).isPoints) as THREE.Points;
    show(view, g, spells, 0.5);
    let all = 0, high = 0, behind = 0;
    for (let t = 0; t < 1.2; t += FRAME) {
      show(view, g, spells, FRAME / 2);
      spells.draw(w, FRAME);
      const { position, look } = dust.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        if (look.getY(i) <= 0) continue;
        const far = Math.hypot(position.getX(i), position.getZ(i));
        all++;
        if (far > reach * 0.6 && position.getY(i) > 3) high++; // over a wizard's head
        if (position.getZ(i) > 4) behind++;
      }
    }
    expect(all).toBeGreaterThan(1000);
    expect(high / all).toBeLessThan(0.05);
    expect(behind).toBe(0);
  });
});
