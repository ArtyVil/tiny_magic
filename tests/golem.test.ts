import { expect, test } from 'vitest';
import { GOLEM_HEALTH, type Attack } from '../src/game/golem';
import { createWorld, step, type Input, type World } from '../src/game/world';
import type { SpellKind } from '../src/spells';

const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
/** A golem that has just begun to warn of an attack, at the distance it would choose. */
function warning(attack: Attack, distance = attack === 'slam' ? 3 : 8): World {
  const w = createWorld('fight');
  Object.assign(w.player, { x: 0, z: 6 });
  Object.assign(w.golem!, { x: 0, z: 6 - distance, state: 'warn', attack, timer: { slam: 1.5, throw: 1.8, charge: 1.6 }[attack] });
  return w;
}
/** Plays on, with input chosen each frame, until the attack is over. */
function play(w: World, act: (w: World, t: number) => Partial<Input> = () => ({}), seconds = 4) {
  const types: string[] = [];
  for (let t = 0; t < seconds; t += 0.02) {
    types.push(...step(w, 0.02, { ...still, ...act(w, t) }, () => 0.99).map(e => e.type));
    if (types.includes('player-hit') || (w.golem!.state === 'walk' && !w.rocks.length)) break;
  }
  return types;
}
/** Plays on with the player standing still until something happens. */
function until(w: World, type: string, random: () => number, seconds = 6) {
  const types: string[] = [];
  for (let t = 0; t < seconds && !types.includes(type); t += 0.02) types.push(...step(w, 0.02, still, random).map(e => e.type));
  return types;
}
const ready = (w: World, kind: SpellKind) => { w.staff = [{ kind, power: 1, size: 1, great: false, readyIn: 0, left: 12 }]; };

test.each(['slam', 'throw', 'charge'] as Attack[])('%s hits a player who stands still, once, for 20', attack => {
  const w = warning(attack);
  expect(play(w)).toContain('player-hit');
  expect(w.player.hp).toBe(80);
});

/** Each attack's fair answers, and when in the attack they are used. */
const answers: [Attack, SpellKind | 'dodge', number][] = [
  ['slam', 'dodge', 1.4], ['slam', 'stone', 1], ['slam', 'wind', 1],
  ['throw', 'stone', 1], ['throw', 'wind', 1], ['throw', 'wind', 2], ['throw', 'dodge', 2.2],
  ['charge', 'storm', 1], ['charge', 'frost', 1], ['charge', 'storm', 1.8], ['charge', 'frost', 1.8], ['charge', 'dodge', 1.7],
];
test.each(answers)('%s is answered by %s at %s seconds', (attack, answer, at) => {
  const w = warning(attack);
  if (answer !== 'dodge') ready(w, answer);
  const types = play(w, (_, t) => {
    const now = t >= at && t < at + 0.02;
    return answer === 'dodge' ? { dodge: now, moveX: t >= at ? 1 : 0 } : { release: now };
  });
  expect(types).not.toContain('player-hit');
  expect(w.player.hp).toBe(100);
});

test('answers work for a player right next to the golem too', () => {
  for (const [attack, answer] of [['slam', 'wind'], ['charge', 'frost'], ['charge', 'storm']] as const) {
    const w = warning(attack, 2);
    ready(w, answer);
    expect(play(w, (_, t) => ({ release: t >= 1 })), `${attack} ${answer}`).not.toContain('player-hit');
  }
});

test('a rock turned around by wind hurts the golem', () => {
  const w = warning('throw');
  ready(w, 'wind');
  for (let t = 0; t < 4; t += 0.02) step(w, 0.02, { ...still, release: t >= 2 }, () => 0.99);
  expect(w.golem!.hp).toBeLessThan(GOLEM_HEALTH);
});

test('warnings last at least 1.5 seconds, even at half health', () => {
  for (const hp of [300, 100]) {
    const w = createWorld('fight'), times: number[] = [];
    let from = 0, seen = 0.5;
    for (let t = 0; t < 120; t += 0.02) {
      w.golem!.hp = hp;
      w.player.hp = 100;
      seen = (seen * 7.13 + 0.371) % 1;
      const before = w.golem!.state;
      step(w, 0.02, { ...still, moveX: Math.sin(t / 3), moveZ: Math.cos(t / 5) }, () => seen);
      if (before !== 'warn' && w.golem!.state === 'warn') from = t;
      if (before === 'warn' && w.golem!.state !== 'warn') times.push(t - from);
    }
    expect(times.length).toBeGreaterThan(10);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(1.5 - 0.021);
  }
});

test('the golem attacks more often at half health', () => {
  const attacks = (hp: number) => {
    const w = createWorld('fight');
    let n = 0;
    for (let t = 0; t < 120; t += 0.02) {
      w.golem!.hp = hp;
      w.player.hp = 100;
      n += step(w, 0.02, still, () => 0.5).filter(e => e.type === 'warn').length;
    }
    return n;
  };
  expect(attacks(140)).toBeGreaterThan(attacks(300));
});

test('the fight uses all three attacks', () => {
  const w = createWorld('fight'), seen = new Set<unknown>();
  let r = 0.1;
  for (let t = 0; t < 90; t += 0.02) {
    w.player.hp = 100;
    r = (r * 7.13 + 0.371) % 1;
    for (const e of step(w, 0.02, { ...still, moveZ: Math.sin(t / 4) }, () => r)) if (e.type === 'warn') seen.add(e.attack);
  }
  expect([...seen].sort()).toEqual(['charge', 'slam', 'throw']);
});

test('steam makes most attacks on the player miss', () => {
  for (const attack of ['slam', 'throw', 'charge'] as Attack[]) {
    let missed = 0;
    for (let i = 0; i < 50; i++) {
      const w = warning(attack);
      w.effects.push({ id: 50, kind: 'steam', x: 0, z: 6, angle: 0, age: 0, life: 6, power: 1, size: 1, stage: 0 });
      for (let t = 0; t < 4 && w.golem!.state !== 'walk'; t += 0.02) step(w, 0.02, still, () => i / 50);
      if (w.player.hp === 100) missed++;
    }
    expect(missed, attack).toBeGreaterThanOrEqual(28);
    expect(missed, attack).toBeLessThanOrEqual(32);
  }
});

test('five hits end the fight, and nothing moves afterwards', () => {
  const w = createWorld('fight'), types: string[] = [];
  for (let t = 0; t < 120 && w.phase === 'fight'; t += 0.02) types.push(...step(w, 0.02, still, () => 0.5).map(e => e.type));
  expect(w.phase).toBe('lost');
  expect(types.filter(t => t === 'player-hit').length).toBe(5);
  const before = structuredClone(w);
  step(w, 0.02, { ...still, moveX: 1 }, () => 0.5);
  expect(w).toEqual(before);
});

test('the golem falls at zero health', () => {
  const w = warning('slam', 5);
  w.golem!.hp = 5;
  ready(w, 'storm');
  expect(play(w, () => ({ release: true }))).toContain('won');
  expect(w.phase).toBe('won');
});

test('the practice dummy never attacks', () => {
  const w = createWorld('practice');
  for (let t = 0; t < 30; t += 0.02) step(w, 0.02, { ...still, moveZ: 1 }, () => 0.5);
  expect(w.player.hp).toBe(100);
  expect(w.golem!.state).toBe('rest');
});

test('up close the golem only slams, because a rock or charge could not be dodged', () => {
  for (let i = 0; i < 50; i++) {
    const w = createWorld('fight');
    Object.assign(w.player, { x: 0, z: -4 });
    Object.assign(w.golem!, { state: 'rest', timer: 0.02 });
    const warn = until(w, 'warn', () => i / 50), attack = w.golem!.attack;
    expect(warn).toContain('warn');
    expect(attack).toBe('slam');
  }
});
