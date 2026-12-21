import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { angleTo, distance } from '../src/game/combat';
import { cast, createWorld, step, type Input } from '../src/game/world';
import { seeded } from './helpers';

const ATTACKS = ['fire', 'storm', 'frost', 'fire'] as const;

/** A middling player: dodges 4 warnings in 5, casts an attack every 5 seconds at 80% accuracy, keeps some distance and dodges inwards. */
function fight(seed: number) {
  const random = seeded(seed), w = createWorld('fight');
  let nextCast = 2, reacting = false, dodgeAt = Infinity, n = 0;
  for (let i = 0; i < 600 * 50 && w.phase === 'fight'; i++) {
    const g = w.golem!, far = distance(w.player, g), threatened = g.state === 'warn' || g.state === 'attack' || w.rocks.length > 0;
    if (!threatened) dodgeAt = Infinity;
    const aim = angleTo(w.player, g), inward = w.player.x * Math.cos(aim) + w.player.z * Math.sin(aim) > 0 ? -1 : 1;
    const input: Input = {
      aim, moveX: inward * (threatened && reacting ? 1 : 0.4), moveZ: far > 8 ? 1 : far < 5 ? -1 : 0,
      dodge: false, release: w.staff.length > 0 && far < 13, releaseAll: false, chanting: w.time > nextCast - 2, drawing: false,
    };
    const nearRock = w.rocks.some(r => distance(r, w.player) < 3);
    if (reacting && ((g.attack === 'slam' && g.state === 'warn' && g.timer < 0.12) || (g.attack === 'charge' && g.state === 'attack' && far < 4.5) || nearRock))
      input.dodge = w.time < dodgeAt;
    if (w.time >= nextCast) {
      nextCast += 5;
      const score: CastScore = { kind: 'judged', spell: ATTACKS[n++ % 4], quality: 0.8, mix: null, great: false, hits: [], swapped: [] };
      cast(w, score, random);
    }
    for (const e of step(w, 0.02, input, random)) if (e.type === 'warn') reacting = random() < 0.8;
  }
  return w;
}

/** Hundreds of whole fights take a few seconds, more on a busy computer. */
const SLOW = 30_000;

test('a middling player usually wins, in 2 to 4 minutes', () => {
  const fights = Array.from({ length: 200 }, (_, i) => fight(i + 1));
  const times = fights.filter(w => w.phase === 'won').map(w => w.time).sort((a, b) => a - b);
  const about = `won ${times.length} of 200, median ${Math.round(times[times.length >> 1])}s`;
  expect(times.length, about).toBeGreaterThanOrEqual(150);
  expect(times[times.length >> 1], about).toBeGreaterThanOrEqual(120);
  expect(times[times.length >> 1], about).toBeLessThanOrEqual(240);
}, SLOW);
