import { describe, expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { hurtMe } from '../src/game/combat';
import { place } from '../src/game/effects';
import { newDuel } from '../src/game/duel';
import { receive } from '../src/game/remote';
import { cast, type World } from '../src/game/world';
import type { SpellId } from '../src/spells';
import { pair, runBoth } from './helpers';

const score = (spell: SpellId, quality = 1): CastScore => ({ kind: 'judged', spell, quality, mix: null, great: false, hits: [], swapped: [] });
const never = () => 0.999999;
/** The host faces the guest along -z, `gap` metres apart. */
function duel(gap = 14) {
  const { host, guest } = pair('duel');
  host.player.z = 7;
  guest.player.z = 7 - gap;
  host.player.aim = 0;
  guest.player.aim = Math.PI;
  runBoth(host, guest, 0.6); // each side's view of the other settles into place
  return { host, guest };
}
function shoot(host: World, guest: World, spell: SpellId) {
  cast(host, score(spell), never);
  return runBoth(host, guest, 0.04, { release: true });
}

test('lightning shows its mark for 0.5 seconds before it can hurt', () => {
  const { host, guest } = duel();
  shoot(host, guest, 'storm');
  runBoth(host, guest, 0.4);
  expect(guest.player.hp).toBe(100);
  runBoth(host, guest, 0.2);
  expect(guest.player.hp).toBe(90);
});

test("a dodge on the target's own screen always counts", () => {
  const { host, guest } = duel();
  shoot(host, guest, 'storm');
  runBoth(host, guest, 0.36);
  runBoth(host, guest, 0.3, {}, { dodge: true });
  expect(guest.player.hp).toBe(100);
});

test("a spell never hurts its caster's own wizard on the caster's computer", () => {
  const { host, guest } = duel(4);
  shoot(host, guest, 'blast');
  runBoth(host, guest, 1);
  expect(host.player.hp).toBe(100);
  expect(guest.player.hp).toBe(78);
});

test('lightning cancels a chant in progress', () => {
  const { host, guest } = duel();
  shoot(host, guest, 'storm');
  expect(runBoth(host, guest, 0.6, {}, { chanting: true }).b).toContain('cast-cancelled');
});

test('lightning cancels nothing when no cast is in progress', () => {
  const { host, guest } = duel();
  shoot(host, guest, 'storm');
  expect(runBoth(host, guest, 0.6).b).not.toContain('cast-cancelled');
});

test('frost hurts a little and slows the other wizard for 4 seconds', () => {
  const { host, guest } = duel(8);
  shoot(host, guest, 'frost');
  runBoth(host, guest, 0.6);
  expect(guest.player.hp).toBe(96);
  expect(guest.player.slowLeft).toBeGreaterThan(3.5);
  const from = guest.player.z;
  runBoth(host, guest, 0.5, {}, { moveZ: 1 });
  expect(Math.abs(guest.player.z - from)).toBeCloseTo(1.25, 1);
});

test('wind pushes the other wizard back', () => {
  const { host, guest } = duel(6);
  shoot(host, guest, 'wind');
  runBoth(host, guest, 0.6);
  expect(guest.player.z).toBeCloseTo(1 - 5, 0);
});

test('wind sends a flying fireball back at its caster', () => {
  const { host, guest } = duel(10);
  cast(guest, score('wind'), never);
  shoot(host, guest, 'fire');
  runBoth(host, guest, 0.1);
  runBoth(host, guest, 0.04, {}, { release: true });
  expect(guest.effects.find(e => e.kind === 'fire')?.owner).toBe('me');
  expect(host.effects.find(e => e.kind === 'fire')?.owner).toBe('other');
  runBoth(host, guest, 1.5);
  expect(host.player.hp).toBeLessThan(100);
  expect(guest.player.hp).toBe(100);
});

test('a fireball at close range waits for 0.5 seconds before exploding', () => {
  const { host, guest } = duel(3);
  shoot(host, guest, 'fire');
  runBoth(host, guest, 0.26);
  expect(guest.player.hp).toBe(100);
  runBoth(host, guest, 0.3);
  expect(guest.player.hp).toBeLessThan(100);
});

test('a misfire never takes the last point of health in a duel', () => {
  const { host } = duel();
  host.player.hp = 3;
  expect(cast(host, score('fire', 0.4), () => 0.3).outcome).toBe('misfire');
  expect(host.player.hp).toBe(1);
});

test('steam stops aim help snapping to the wizard inside it', () => {
  const aimAt = (steamed: boolean) => {
    const { host, guest } = duel(11);
    if (steamed) place(host, 'steam', 1, 1, 0, host.other!, 'other');
    host.staff = [{ kind: 'blizzard', power: 1, size: 1, great: false, readyIn: 0, left: 5 }];
    runBoth(host, guest, 0.02, { release: true });
    return host.effects.find(e => e.kind === 'blizzard')!.z;
  };
  expect(aimAt(false)).toBeCloseTo(-4, 0);
  expect(aimAt(true)).toBeCloseTo(-1, 0);
});

test('a lava wall burns a wizard who touches it', () => {
  const { host, guest } = duel(6);
  host.staff = [{ kind: 'lavawall', power: 1, size: 1, great: false, readyIn: 0, left: 5 }];
  runBoth(host, guest, 0.02, { release: true });
  guest.player.z = 3;
  runBoth(host, guest, 1.5);
  expect(guest.player.hp).toBeLessThan(100);
});

test('a tornado pulls the other wizard in, then hurts and holds them', () => {
  const { host, guest } = duel(10);
  host.staff = [{ kind: 'tornado', power: 1, size: 1, great: false, readyIn: 0, left: 5 }];
  runBoth(host, guest, 0.02, { release: true });
  guest.player.x = 3;
  runBoth(host, guest, 3.6);
  expect(guest.player.hp).toBe(92);
  expect(guest.player.holdLeft).toBeGreaterThan(0);
});

test('both computers place the two wizards at the same opposite starts', () => {
  const { host, guest } = pair('duel');
  expect([host.player.z, host.other!.z, guest.player.z, guest.other!.z]).toEqual([7, -7, -7, 7]);
  const coop = pair('coop');
  expect(coop.host.player.x).toBe(coop.guest.other!.x);
  expect(coop.guest.player.x).toBe(coop.host.other!.x);
  expect(coop.host.player.x).not.toBe(coop.guest.player.x);
});

describe('rounds', () => {
  /** Two duel worlds that have not yet started. */
  function fresh() {
    const { host, guest } = pair('duel');
    host.started = guest.started = false;
    host.duel = newDuel();
    guest.duel = newDuel();
    receive(host, { t: 'start' });
    receive(guest, { t: 'start' });
    return { host, guest };
  }
  const knockOut = (w: World) => { w.player.hp = 1; hurtMe(w, 5, null); };

  test('a round starts after a 3-second countdown, with no casting or moving before it', () => {
    const { host, guest } = fresh();
    runBoth(host, guest, 0.1);
    expect([host.duel!.state, guest.duel!.state]).toEqual(['countdown', 'countdown']);
    expect(cast(host, score('fire'), never).outcome).toBeNull();
    runBoth(host, guest, 1, { moveZ: 1 });
    expect(host.player.z).toBe(7);
    runBoth(host, guest, 2);
    expect([host.duel!.state, guest.duel!.state]).toEqual(['fight', 'fight']);
    expect(cast(host, score('fire'), never).outcome).toBe('work');
  });

  test('first to two rounds wins the duel on both computers', () => {
    const { host, guest } = fresh();
    runBoth(host, guest, 3.1);
    knockOut(guest);
    runBoth(host, guest, 0.1);
    expect(host.duel!.wins).toEqual({ me: 1, other: 0 });
    expect(guest.duel!.wins).toEqual({ me: 0, other: 1 });
    expect(guest.duel!.state).toBe('between');
    runBoth(host, guest, 6.2);
    expect(host.duel!.state).toBe('fight');
    knockOut(guest);
    runBoth(host, guest, 0.1);
    expect([host.phase, guest.phase]).toEqual(['won', 'lost']);
  });

  test('at the end of a duel each side learns the other\'s casts, and keeps its own result', () => {
    const { host, guest } = fresh();
    runBoth(host, guest, 3.1);
    host.stats = { ...host.stats, casts: 4, qualitySum: 3 };
    guest.stats = { ...guest.stats, casts: 2, qualitySum: 1 };
    knockOut(guest);
    runBoth(host, guest, 6.3);
    knockOut(guest);
    runBoth(host, guest, 0.2);
    expect([host.phase, guest.phase]).toEqual(['won', 'lost']);
    expect(host.otherStats).toEqual({ casts: 2, qualitySum: 1 });
    expect(guest.otherStats).toEqual({ casts: 4, qualitySum: 3 });
  });

  test("the host losing all health gives the guest the round", () => {
    const { host, guest } = fresh();
    runBoth(host, guest, 3.1);
    knockOut(host);
    runBoth(host, guest, 0.1);
    expect(guest.duel!.wins).toEqual({ me: 1, other: 0 });
  });

  test('after 2 minutes the wizard with more health wins the round', () => {
    const { host, guest } = fresh();
    runBoth(host, guest, 3.1);
    host.player.hp = 60;
    guest.player.hp = 40;
    runBoth(host, guest, 120.1);
    expect(host.duel!.wins).toEqual({ me: 1, other: 0 });
  });

  test('a tie at 2 minutes replays the round without a point', () => {
    const { host, guest } = fresh();
    runBoth(host, guest, 3.1);
    host.player.hp = guest.player.hp = 50;
    runBoth(host, guest, 120.1);
    expect(host.duel!.wins).toEqual({ me: 0, other: 0 });
    expect(host.duel!.round).toBe(1);
    expect(host.duel!.state).toBe('between');
  });

  test('a new round resets health, places, staffs and effects', () => {
    const { host, guest } = fresh();
    runBoth(host, guest, 3.1, { moveX: 1 });
    cast(guest, score('fire'), never);
    place(guest, 'steam', 1, 1, 0, guest.player, 'me');
    knockOut(guest);
    runBoth(host, guest, 3.2);
    expect(guest.duel!.state).toBe('countdown');
    expect(guest.player).toMatchObject({ hp: 100, x: 0, z: -7, downed: false });
    expect(host.player).toMatchObject({ x: 0, z: 7 });
    expect([guest.staff, guest.effects]).toEqual([[], []]);
    expect(guest.duel!.round).toBe(2);
  });
});
