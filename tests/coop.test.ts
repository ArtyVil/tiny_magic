import { describe, expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { angleTo, blocked, hurtMe } from '../src/game/combat';
import { place } from '../src/game/effects';
import { COOP_HEALTH, GOLEM_BODY, targetOf } from '../src/game/golem';
import { receive } from '../src/game/remote';
import { cast, goAlone, step, type World } from '../src/game/world';
import { MIX_IDS, MIX_PAIRS, type SpellId } from '../src/spells';
import { pair, runBoth, still } from './helpers';

const score = (spell: SpellId): CastScore => ({ kind: 'judged', spell, quality: 1, mix: null, great: false, hits: [], swapped: [] });
const never = () => 0.999999;
/** Steps one world alone, as if its messages had not arrived yet. */
function alone(w: World, seconds: number, input = {}) {
  const types: string[] = [];
  for (let t = 0; t < seconds - 1e-6; t += 0.02) types.push(...step(w, 0.02, { ...still, aim: w.player.aim, ...input }, () => 0.5).map(e => e.type));
  return types;
}
/** Puts the host's golem at the end of a warning for an attack. */
function warn(w: World, attack: 'slam' | 'charge', at: { x: number; z: number }, target: 'me' | 'other', timer = 0.05) {
  Object.assign(w.golem!, { ...at, state: 'warn', attack, timer, attackId: 7, target, angle: target === 'me' ? angleTo(at, w.player) : angleTo(at, w.other!) });
}

test('the co-op golem has 480 health and waits until both have started', () => {
  const { host, guest } = pair('coop');
  host.started = false;
  expect(COOP_HEALTH).toBe(480);
  expect([host.golem!.hp, guest.golem!.hp]).toEqual([480, 480]);
  expect(runBoth(host, guest, 10).a).not.toContain('warn');
});

test('it goes after the closer wizard, then whoever hurt it most in the last 4 seconds', () => {
  const { host } = pair('coop');
  host.other!.z = -2;
  expect(targetOf(host)).toBe('other');
  host.golem!.hurt.push({ at: host.time, by: 'me', amount: 30 });
  expect(targetOf(host)).toBe('me');
  host.time += 4.1;
  expect(targetOf(host)).toBe('other');
});

test('it never targets a downed wizard', () => {
  const { host } = pair('coop');
  host.other!.z = -2;
  host.other!.downed = true;
  expect(targetOf(host)).toBe('me');
});

test('the guest judges a slam against itself, and a dodge on its screen counts', () => {
  const { host, guest } = pair('coop');
  warn(host, 'slam', { x: 0, z: 4 }, 'other');
  runBoth(host, guest, 0.1, {}, { dodge: true });
  expect([host.player.hp, guest.player.hp]).toEqual([80, 100]);
  const again = pair('coop');
  warn(again.host, 'slam', { x: 0, z: 4 }, 'other');
  runBoth(again.host, again.guest, 0.1);
  expect([again.host.player.hp, again.guest.player.hp]).toEqual([80, 80]);
});

test("the guest's lightning during a warning aimed at it always stops that attack for the guest", () => {
  const { host, guest } = pair('coop');
  warn(host, 'charge', { x: 0, z: -4 }, 'other', 1);
  runBoth(host, guest, 0.04);
  expect(guest.golem!.target).toBe('me');
  guest.player.aim = angleTo(guest.player, guest.golem!);
  cast(guest, score('storm'), never);
  expect(alone(guest, 0.04, { release: true })).toContain('interrupted');
  alone(host, 1.1); // the host strikes before the guest's message arrives
  expect(host.golem!.state).toBe('attack');
  for (let i = 0; i < 80; i++) runBoth(host, guest, 0.02);
  expect(guest.player.hp).toBe(100);
  expect(host.golem!.attack).not.toBe('charge');
});

test("only the host's world changes the golem's health", () => {
  const { host, guest } = pair('coop');
  runBoth(host, guest, 0.04);
  guest.player.aim = angleTo(guest.player, guest.golem!);
  cast(guest, score('storm'), never);
  expect(alone(guest, 0.1, { release: true })).toContain('golem-hit');
  expect(guest.golem!.hp).toBe(480);
  runBoth(host, guest, 0.1);
  expect(host.golem!.hp).toBe(470);
  expect(guest.golem!.hp).toBe(470);
});

test("a partner's shield protects a wizard standing behind it", () => {
  const { host } = pair('coop');
  Object.assign(host.player, { x: 0, z: 7 });
  Object.assign(host.other!, { x: 0, z: 5, aim: 0 });
  place(host, 'stone', 1, 1, 0, host.other!, 'other');
  expect(blocked(host, { x: 0, z: -4 })).toBe(true);
  host.player.x = 4;
  expect(blocked(host, { x: 0, z: -4 })).toBe(false);
});

test("a partner's blast never hurts", () => {
  const { host } = pair('coop');
  receive(host, { t: 'release', id: 1, kind: 'blast', power: 1, size: 1, aim: Math.PI, x: host.player.x, z: host.player.z - 1, combined: false });
  alone(host, 1);
  expect(host.player.hp).toBe(100);
});

test('the host tells the guest when the golem falls, and they swap casts', () => {
  const { host, guest } = pair('coop');
  host.golem!.hp = 5;
  cast(host, score('storm'), never);
  host.player.aim = angleTo(host.player, host.golem!);
  runBoth(host, guest, 0.1, { release: true });
  expect([host.phase, guest.phase]).toEqual(['won', 'won']);
  expect(guest.otherStats).toEqual({ casts: 1, qualitySum: 1 });
  expect(host.otherStats).toEqual({ casts: 0, qualitySum: 0 });
});

const knockOut = (w: World) => { w.player.hp = 1; hurtMe(w, 5, null); };

test('at 0 health a co-op wizard is knocked down, not out', () => {
  const { host, guest } = pair('coop');
  host.other!.x = guest.player.x = 8;
  knockOut(host);
  const events = runBoth(host, guest, 0.5, { moveZ: 1 });
  expect(host.phase).toBe('fight');
  expect(host.player).toMatchObject({ downed: true, z: 7 });
  expect(guest.other!.downed).toBe(true);
  expect(events.a).toContain('downed');
  expect(cast(host, score('fire'), never).outcome).toBeNull();
});

test('standing within 2 metres for 3 seconds revives at half health', () => {
  const { host, guest } = pair('coop');
  knockOut(host);
  guest.player.x = host.player.x + 1.5;
  guest.player.z = host.player.z;
  runBoth(host, guest, 2.9);
  expect(host.player.downed).toBe(true);
  expect(runBoth(host, guest, 0.3).a).toContain('revived');
  expect(host.player).toMatchObject({ downed: false, hp: 50 });
});

test('stepping away resets the revive', () => {
  const { host, guest } = pair('coop');
  knockOut(host);
  guest.player.x = host.player.x + 1.5;
  runBoth(host, guest, 2);
  guest.player.x = host.player.x + 6;
  runBoth(host, guest, 0.5);
  guest.player.x = host.player.x + 1.5;
  runBoth(host, guest, 2);
  expect(host.player.downed).toBe(true);
});

test('the fight is lost only when both are down', () => {
  const { host, guest } = pair('coop');
  guest.player.x = 10;
  knockOut(guest);
  runBoth(host, guest, 0.2);
  expect([host.phase, guest.phase]).toEqual(['fight', 'fight']);
  knockOut(host);
  runBoth(host, guest, 0.2);
  expect([host.phase, guest.phase]).toEqual(['lost', 'lost']);
});

test('fighting alone scales the golem down and lets the guest run it', () => {
  const { host, guest } = pair('coop');
  runBoth(host, guest, 0.1);
  goAlone(guest);
  expect(guest.golem!.hp).toBeCloseTo(300);
  expect(guest.other).toBeNull();
  expect(alone(guest, 12)).toContain('warn');
});

test('fighting alone while knocked down loses', () => {
  const { host, guest } = pair('coop');
  knockOut(host);
  goAlone(host);
  expect(host.phase).toBe('lost');
});

describe('combined spells', () => {
  /** Both wizards aiming at a golem 10 metres off. */
  function ready() {
    const { host, guest } = pair('coop');
    host.golem!.z = -3;
    runBoth(host, guest, 0.1);
    host.player.aim = angleTo(host.player, host.golem!);
    guest.player.aim = angleTo(guest.player, guest.golem!);
    return { host, guest };
  }
  function both(a: SpellId, b: SpellId, gap: number, turnGuest = 0) {
    const { host, guest } = ready();
    guest.player.aim += turnGuest;
    cast(host, score(a), never);
    cast(guest, score(b), never);
    runBoth(host, guest, 0.04, { release: true });
    runBoth(host, guest, gap);
    runBoth(host, guest, 0.04, {}, { release: true });
    runBoth(host, guest, 0.04);
    return { host, guest };
  }

  test.each(MIX_IDS)('both players releasing at the golem within a second makes %s', mix => {
    const [a, b] = MIX_PAIRS[mix];
    const { host, guest } = both(a, b, 0.5);
    expect(host.effects.some(e => e.kind === mix)).toBe(true);
    expect(guest.effects.some(e => e.kind === mix)).toBe(true);
    expect(host.stats.found).toContain(mix);
    expect(guest.stats.found).toContain(mix);
  });

  test('more than a second apart makes no combined spell', () => {
    const { host } = both('fire', 'frost', 1.2);
    expect(host.effects.some(e => e.kind === 'steam')).toBe(false);
  });

  test('a spell not aimed at the golem makes no combined spell', () => {
    const { host } = both('fire', 'frost', 0.5, Math.PI / 2);
    expect(host.effects.some(e => e.kind === 'steam')).toBe(false);
  });

  test('the same spell twice makes nothing extra', () => {
    const { host } = both('fire', 'fire', 0.5);
    expect(host.effects.every(e => e.kind === 'fire')).toBe(true);
  });

  test('a lava wall appears between the golem and the nearer wizard, facing the golem', () => {
    const { host } = both('fire', 'stone', 0.3);
    const wall = host.effects.find(e => e.kind === 'lavawall')!, g = host.golem!;
    const nearer = Math.hypot(host.player.x - g.x, host.player.z - g.z) <= Math.hypot(host.other!.x - g.x, host.other!.z - g.z) ? host.player : host.other!;
    expect(Math.hypot(wall.x - g.x, wall.z - g.z)).toBeCloseTo(GOLEM_BODY + 2, 0);
    expect(Math.hypot(wall.x - nearer.x, wall.z - nearer.z)).toBeLessThan(Math.hypot(g.x - nearer.x, g.z - nearer.z));
    expect(wall.angle).toBeCloseTo(angleTo(nearer, g), 1);
  });
});

test('before both have pressed Start, nothing can be cast at the golem', () => {
  const { host } = pair('coop');
  host.started = false;
  expect(cast(host, score('fire'), never).outcome).toBeNull();
  host.started = true;
  expect(cast(host, score('fire'), never).outcome).toBe('work');
});
