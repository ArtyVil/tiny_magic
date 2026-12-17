import { expect, test } from 'vitest';
import type { CastScore } from '../src/casting/chant';
import { receive } from '../src/game/remote';
import { cast } from '../src/game/world';
import type { SpellId } from '../src/spells';
import { pair, runBoth } from './helpers';

const score = (spell: SpellId = 'fire'): CastScore => ({ kind: 'judged', spell, quality: 1, mix: null, great: false, hits: [], swapped: [] });
const never = () => 0.999999;

test("each world sees the other's wizard where it is", () => {
  const { host, guest } = pair('coop');
  runBoth(host, guest, 1, { moveX: 1 });
  expect(host.player.x).toBeGreaterThan(3);
  expect(guest.other!.x).toBeCloseTo(host.player.x, 0);
});

test('a big jump snaps the other wizard into place at once', () => {
  const { host, guest } = pair('coop');
  host.player.x = 6;
  runBoth(host, guest, 0.02);
  expect(guest.other!.x).toBeCloseTo(6, 1);
});

test('a release appears in the other world, owned by the other wizard', () => {
  const { host, guest } = pair('coop');
  cast(host, score('stone'), never);
  runBoth(host, guest, 0.04);
  expect(guest.otherStaff).toEqual(['stone']);
  runBoth(host, guest, 0.04, { release: true });
  expect(guest.effects).toMatchObject([{ kind: 'stone', owner: 'other' }]);
  expect(guest.otherStaff).toEqual([]);
});

test('messages after the end change nothing', () => {
  const { guest } = pair('duel');
  guest.phase = 'won';
  receive(guest, { t: 'release', id: 9, kind: 'storm', power: 1, size: 1, aim: 0, x: 0, z: -7, combined: false });
  expect(guest.effects).toEqual([]);
});

test('start begins an online game', () => {
  const { guest } = pair('coop');
  guest.started = false;
  receive(guest, { t: 'start' });
  expect(guest.started).toBe(true);
});
