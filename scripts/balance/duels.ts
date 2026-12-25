import { CHARACTERS } from '../../src/game/characters';
import { KITS, buildOf } from '../../src/game/loadout';
import { Shadow, type ShadowSkill } from '../../src/game/shadow';
import { createDuel, step } from '../../src/game/world';
import { CHARACTER_IDS } from '../../src/spells';
import { seeded } from './bot';

/** Shadows with builds picked at random fight each other. Shows how long duels take, what hurts, and which characters and elements win too often. */
const [skill = 'fair', count = '600'] = process.argv.slice(2) as [ShadowSkill, string];
const times: number[] = [], won: Record<string, [number, number]> = {}, harm: Record<string, Record<string, number>> = {};
let first = 0, burnt = 0, draws = 0;
const note = (key: string, win: boolean) => { const n = (won[key] ??= [0, 0]); n[0] += win ? 1 : 0; n[1]++; };
for (let i = 0; i < Number(count); i++) {
  const random = seeded(i + 1), kits = [0, 1].map(() => Math.floor(random() * KITS)), w = createDuel(kits.map((kit, n) => ({ id: n + 1, slot: n, name: '', kit })), 0, false);
  const minds = kits.map(() => new Shadow(skill, random));
  while (w.phase === 'fight') for (const e of step(w, 1 / 30, minds[0].play(w, w.players[0]), random, new Map([[2, minds[1].play(w, w.players[1])]])))
    if (e.type === 'struck') for (const who of ['all', buildOf(kits[(e.who as number) - 1]).character]) {
      const list = (harm[who] ??= {}), key = e.weapon ? 'weapon' : String(e.kind);
      list[key] = (list[key] ?? 0) + (e.amount as number);
    }
  times.push(w.time);
  const { winner } = w.duel!;
  if (winner === null) { draws++; continue; }
  first += winner === 0 ? 1 : 0;
  burnt += w.time > 100 ? 1 : 0;
  kits.forEach((kit, n) => { const { character, elements } = buildOf(kit); for (const key of [character, ...elements]) note(key, winner === n); });
}
times.sort((a, b) => a - b);
const at = (share: number) => times[Math.floor((times.length - 1) * share)].toFixed(0);
console.log(`${skill}: ${count} duels. Seconds: a tenth end by ${at(0.1)}, half by ${at(0.5)}, nine tenths by ${at(0.9)}. The first side wins ${((first / Number(count)) * 100).toFixed(0)}%. ${draws} draws, ${burnt} longer than 100.`);
const share = ([wins, all]: [number, number]) => `${((wins / all) * 100).toFixed(0)}%`;
console.log(CHARACTER_IDS.map(c => `${CHARACTERS[c].name} ${share(won[c])}`).join(', '), '|', Object.entries(won).filter(([k]) => !(k in CHARACTERS)).map(([k, v]) => `${k} ${share(v)}`).join(', '));
for (const [who, list] of Object.entries(harm).sort()) {
  const all = Object.values(list).reduce((a, b) => a + b, 0);
  console.log(`  ${who.padEnd(7)}${Object.entries(list).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${((v / all) * 100).toFixed(0)}%`).join(', ')}`);
}
