import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { angleTo, distance, standing } from '../src/game/combat';
import { keepApart } from '../src/game/golem';
import { cast, createTeamWorld, movePlayer, stepTeam, type Act, type Input } from '../src/game/world';
import { seeded } from './helpers';

const ATTACKS = ['fire', 'storm', 'frost', 'fire'] as const;

/** The same middling player as in fight.test.ts, several at once, who also help each other up. */
function fight(seed: number, size: number) {
  const random = seeded(seed), w = createTeamWorld('fight', Array.from({ length: size }, (_, i) => ({ id: i + 1, slot: i, name: '' })));
  const minds = w.players.map((_, i) => ({ nextCast: 2 + i, reacting: false, n: i }));
  let falls = 0, revived = 0;
  for (let i = 0; i < 600 * 50 && w.phase === 'fight'; i++) {
    const g = w.golem!, acts = new Map<number, Act>();
    w.players.forEach((p, k) => {
      if (!standing(p)) return;
      const mind = minds[k], far = distance(p, g), threatened = g.state === 'warn' || g.state === 'attack' || w.rocks.length > 0;
      const aim = angleTo(p, g), inward = p.x * Math.cos(aim) + p.z * Math.sin(aim) > 0 ? -1 : 1;
      const input: Input = {
        aim, moveX: inward * (threatened && mind.reacting ? 1 : 0.4), moveZ: far > 8 ? 1 : far < 5 ? -1 : 0,
        dodge: false, release: p.staff.length > 0 && far < 13, releaseAll: false, chanting: w.time > mind.nextCast - 2, drawing: false,
      };
      const fallen = w.players.find(q => q.down);
      if (fallen && !(threatened && mind.reacting) && distance(p, fallen) > 1) {
        const turn = angleTo(p, fallen) - aim;
        Object.assign(input, { moveX: Math.sin(turn), moveZ: Math.cos(turn) });
      } else if (fallen && !threatened) Object.assign(input, { moveX: 0, moveZ: 0 });
      if (mind.reacting && ((g.attack === 'slam' && g.state === 'warn' && g.timer < 0.12) || (g.attack === 'charge' && g.state === 'attack' && far < 4.5) || w.rocks.some(r => distance(r, p) < 3)))
        input.dodge = true;
      if (w.time >= mind.nextCast) {
        mind.nextCast += 5;
        const score: CastScore = { kind: 'judged', spell: ATTACKS[mind.n++ % 4], quality: 0.8, mix: null, great: false, hits: [], swapped: [] };
        cast(w, score, random, p);
      }
      movePlayer(p, 0.02, input, true);
      keepApart(p, g);
      acts.set(p.id, input);
    });
    for (const e of stepTeam(w, 0.02, acts, random)) {
      if (e.type === 'warn') for (const mind of minds) mind.reacting = random() < 0.8;
      if (e.type === 'down') falls++;
      if (e.type === 'revived') revived++;
    }
  }
  return { w, falls, revived };
}

/** Hundreds of whole fights take a few seconds, more on a busy computer. */
const SLOW = 30_000;

test.each([2, 3, 4])('%i middling players usually win, in 1.5 to 4 minutes', size => {
  const fights = Array.from({ length: 100 }, (_, i) => fight(i + 1, size));
  const times = fights.filter(f => f.w.phase === 'won').map(f => f.w.time).sort((a, b) => a - b), middle = times[times.length >> 1];
  const sum = (key: 'falls' | 'revived') => fights.reduce((n, f) => n + f[key], 0);
  const about = `${size}: won ${times.length} of 100, median ${Math.round(middle)}s, ${sum('falls')} falls, ${sum('revived')} helped up`;
  expect(times.length, about).toBeGreaterThanOrEqual(75);
  expect(middle, about).toBeGreaterThanOrEqual(90);
  expect(middle, about).toBeLessThanOrEqual(240);
}, SLOW);
