import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Input } from '../src/game/world';
import { createDuel, createTeamWorld } from '../src/game/world';
import { Match, type Socket } from '../src/online/match';
import type { State, ToClient, ToServer } from '../src/online/messages';

const still: Input = { moveX: 0, moveZ: 0, aim: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };
class FakeSocket implements Socket {
  static all: FakeSocket[] = [];
  sent: ToServer[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) { FakeSocket.all.push(this); }
  send(text: string) { this.sent.push(JSON.parse(text)); }
  close() { this.closed = true; }
  hear(m: ToClient) { this.onmessage?.({ data: JSON.stringify(m) }); }
}
const latest = () => FakeSocket.all.at(-1)!;
const { time, phase, players, golem, effects, strikes, rocks } = createTeamWorld('practice', [{ id: 1, slot: 0, name: 'Ada' }, { id: 2, slot: 1, name: 'Grace' }]);
/** A message from the server, with changes made to the arena. */
function state(at: number, change: (w: State['w']) => void = () => {}, over: Partial<State> = {}): State {
  const w = structuredClone({ time, phase, players, golem, effects, strikes, rocks });
  change(w);
  return { t: 'state', at, round: 1, ready: [], starting: null, w, events: [], ...over };
}
async function joined() {
  const match = new Match('ws://host', { name: 'Ada' }, url => new FakeSocket(url)), entered = match.enter();
  latest().onopen!();
  latest().hear({ t: 'you', id: 1, key: 'secret', code: 'BCDF' });
  latest().hear(state(0));
  expect(await entered).toBeNull();
  return match;
}
/** Plays frames of a 60th of a second. */
const frames = (m: Match, n: number, input = still) => Array.from({ length: n }, () => m.frame(1 / 60, input)).flat();

beforeEach(() => { vi.useFakeTimers(); FakeSocket.all = []; });
afterEach(() => { vi.useRealTimers(); });

test('starting a game asks for a new one, and joining asks for that code', async () => {
  await joined();
  expect(latest().url).toBe('ws://host/play');
  expect(latest().sent[0]).toEqual({ t: 'hello', name: 'Ada' });
  void new Match('ws://host', { name: 'Ada', code: 'BCDF' }, url => new FakeSocket(url)).enter();
  expect(latest().url).toBe('ws://host/play?code=BCDF');
});

test.each(['missing', 'full', 'started'] as const)('a refusal is passed on: %s', async why => {
  const m = new Match('ws://host', { name: 'Ada', code: 'BCDF' }, url => new FakeSocket(url)), entered = m.enter();
  latest().onopen!();
  latest().hear({ t: 'no', why });
  latest().onclose!();
  expect(await entered).toBe(why);
  vi.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(1);
});

test('a server that can’t be reached is reported, at once or after 10 seconds of silence', async () => {
  const first = new Match('ws://host', { name: 'Ada' }, url => new FakeSocket(url)).enter();
  latest().onclose!();
  expect(await first).toBe('offline');
  const second = new Match('ws://host', { name: 'Ada' }, url => new FakeSocket(url)).enter();
  vi.advanceTimersByTime(10_000);
  expect(await second).toBe('offline');
});

test('your own wizard moves at once, and the server is told about 20 times a second', async () => {
  const m = await joined(), from = m.world.player.z;
  latest().sent = [];
  frames(m, 60, { ...still, moveZ: 1 });
  expect(from - m.world.player.z).toBeCloseTo(5, 1);
  const moves = latest().sent.filter(s => s.t === 'move');
  expect(moves.length).toBeGreaterThan(15);
  expect(moves.length).toBeLessThan(23);
  latest().sent = [];
  frames(m, 60);
  expect(latest().sent.filter(s => s.t === 'move').length).toBeLessThan(2); // nothing new to say
});

test('a click or dodge is sent in the same frame', async () => {
  const m = await joined();
  frames(m, 2);
  latest().sent = [];
  frames(m, 1, { ...still, release: true });
  expect(latest().sent).toMatchObject([{ t: 'move', release: true }]);
  frames(m, 1, { ...still, dodge: true });
  expect(latest().sent[1]).toMatchObject({ t: 'move', dodge: true });
});

test('friends and the golem glide between messages', async () => {
  const m = await joined(), at = (s: number, x: number) => latest().hear(state(s, w => { w.players[1].x = x; w.golem!.x = x; }));
  let before = 0, biggest = 0;
  for (let i = 0; i < 60; i++) {
    if (i % 3 === 0) at(i / 60 + 0.05, i / 10);
    frames(m, 1);
    const { x } = m.world.players[1];
    if (i > 12) { expect(x).toBeGreaterThanOrEqual(before); biggest = Math.max(biggest, x - before); }
    before = x;
  }
  expect(before).toBeGreaterThan(4);
  expect(biggest).toBeLessThan(0.2); // and not 0.3 at a time, as the messages came
});

test('your own health, spells and fall come straight from the server', async () => {
  const m = await joined();
  latest().hear(state(0.05, w => Object.assign(w.players[0], { hp: 30, castPause: 2 })));
  frames(m, 1);
  expect(m.world.player).toMatchObject({ hp: 30, castPause: 2 });
  latest().hear(state(0.1, w => Object.assign(w.players[0], { hp: 0, down: true, x: 1, z: 2 })));
  frames(m, 5, { ...still, moveZ: 1 });
  expect(m.world.player).toMatchObject({ down: true, x: 1, z: 2 }); // and a fallen wizard can't walk
});

test('a new arena puts you at its starting place, and so does a correction', async () => {
  const m = await joined();
  frames(m, 60, { ...still, moveZ: 1 });
  latest().hear(state(1, w => { w.phase = 'fight'; }, { round: 2 }));
  frames(m, 1);
  expect(m.world).toMatchObject({ phase: 'fight', player: { x: 0, z: 7 } });
  latest().hear({ t: 'put', x: 3, z: 4 });
  frames(m, 1);
  expect(m.world.player).toMatchObject({ x: 3, z: 4 });
});

test('each event is handed over once', async () => {
  const m = await joined();
  latest().hear(state(0.05, () => {}, { events: [{ type: 'slam' }] }));
  latest().hear(state(0.1, () => {}, { events: [{ type: 'explode' }] }));
  latest().hear(state(0.15));
  latest().hear(state(0.4));
  expect(frames(m, 60).map(e => e.type)).toEqual(['slam', 'explode']);
});

test('after losing the connection it comes back with its key', async () => {
  const m = await joined();
  latest().onclose!();
  expect(m.lost).toBe(true);
  vi.advanceTimersByTime(1500);
  expect(FakeSocket.all).toHaveLength(2);
  expect(latest().url).toBe('ws://host/play?code=BCDF');
  latest().onopen!();
  expect(latest().sent[0]).toEqual({ t: 'hello', name: 'Ada', key: 'secret' });
  latest().hear({ t: 'you', id: 1, key: 'secret', code: 'BCDF' });
  expect(m.lost).toBe(false);
});

test('after 30 seconds it gives up, and it stops at once if its place is gone', async () => {
  const ended = vi.fn(), m = await joined();
  m.onEnd = ended;
  for (let i = 0; i < 70; i++) { latest().onclose?.(); vi.advanceTimersByTime(500); }
  expect(ended).toHaveBeenCalledExactlyOnceWith('offline');
  const other = await joined(), gone = vi.fn();
  other.onEnd = gone;
  latest().hear({ t: 'no', why: 'moved' });
  latest().onclose!();
  vi.advanceTimersByTime(60_000);
  expect(gone).toHaveBeenCalledExactlyOnceWith('moved');
});

test('leaving says so, closes, and stays closed', async () => {
  const m = await joined(), made = FakeSocket.all.length;
  m.leave();
  expect(latest().sent.at(-1)).toEqual({ t: 'leave' });
  expect(latest().closed).toBe(true);
  latest().onclose?.();
  vi.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(made);
});

test('the build goes with the greeting, and can be changed later', async () => {
  const build = { character: 'arlo', elements: ['fire', 'wind', 'storm'] } as const;
  const m = new Match('ws://host', { name: 'Ada', build: { ...build, elements: [...build.elements] } }, url => new FakeSocket(url));
  void m.enter();
  latest().onopen!();
  expect(latest().sent[0]).toEqual({ t: 'hello', name: 'Ada', build });
  m.setBuild({ character: 'wick', elements: ['fire', 'stone', 'storm'] });
  expect(latest().sent.at(-1)).toEqual({ t: 'build', build: { character: 'wick', elements: ['fire', 'stone', 'storm'] } });
  latest().onopen!(); // after coming back, the newest build is sent
  expect(latest().sent.at(-1)).toMatchObject({ t: 'hello', build: { character: 'wick' } });
});

test('a Blade dash moves this wizard at once, before the arena shows it', async () => {
  const m = await joined();
  latest().hear(state(0.05, () => {}, { events: [{ type: 'dash', who: 1, aim: 0 }] }));
  const from = m.world.player.z;
  frames(m, 24);
  expect(from - m.world.player.z).toBeGreaterThan(5);
});

test('a friend’s Blade dash does not move this wizard', async () => {
  const m = await joined();
  latest().hear(state(0.05, () => {}, { events: [{ type: 'dash', who: 2, aim: 0 }] }));
  const from = m.world.player.z;
  frames(m, 24);
  expect(m.world.player.z).toBeCloseTo(from);
});

test('what weapons send out glides between two messages, and a held button is told about 20 times a second', async () => {
  const m = await joined(), flame = { id: 9, kind: 'flame' as const, by: 2, x: 0, z: 4, angle: 0, age: 0.1, life: 2, power: 1, slot: 0, stage: 0, seeks: true };
  latest().hear(state(1, w => { w.strikes = [flame]; }));
  latest().hear(state(1.1, w => { w.strikes = [{ ...flame, z: 3, age: 0.2 }]; }));
  frames(m, 3);
  const [shown] = m.world.strikes;
  expect(shown.z).toBeGreaterThan(3);
  expect(shown.z).toBeLessThan(4.01);
  expect(shown.age).toBeLessThan(0.2);
  latest().sent = [];
  frames(m, 60, { ...still, strike: true });
  const told = latest().sent.filter(s => s.t === 'move');
  expect(told.length).toBeGreaterThan(15);
  expect(told.length).toBeLessThan(25);
  expect(told.every(s => s.t === 'move' && s.strike)).toBe(true);
});

/** A message from the server in the middle of a duel between Ada and Grace. */
function duelState(at: number, change: (w: State['w']) => void = () => {}, over: Partial<State> = {}): State {
  const { time, phase, players, effects, strikes, rocks, land, duel } = createDuel([{ id: 1, slot: 0, name: 'Ada' }, { id: 2, slot: 1, name: 'Grace' }], 0), w = structuredClone({ time, phase, players, golem: null, effects, strikes, rocks, land, duel });
  change(w);
  return { t: 'state', at, round: 2, ready: [], boss: 'golem', duel: 0, starting: null, w, events: [], ...over };
}

test('choosing a duel tells the server, and the choice comes back', async () => {
  const m = await joined();
  m.setDuel(2);
  expect(latest().sent.at(-1)).toEqual({ t: 'duel', format: 2 });
  expect(m.duel).toBeNull();
  latest().hear(state(0.05, () => {}, { duel: 2 }));
  expect(m.duel).toBe(2);
});

test('in a duel the rival stands where a boss would, and is followed as they glide', async () => {
  const m = await joined(), starts: number[] = [];
  m.onStart = aim => starts.push(aim);
  latest().hear(duelState(1));
  frames(m, 1);
  expect(starts).toEqual([m.world.player.aim]);
  expect(m.world).toMatchObject({ duel: { format: 0 }, land: { place: 'duel' }, golem: { rival: 2 } });
  latest().hear(duelState(1.1, w => { w.players[1].x = 3; }));
  frames(m, 12);
  const rival = m.world.players[1];
  expect(rival.x).toBeGreaterThan(2);
  expect(rival.body).toMatchObject({ x: rival.x, z: rival.z });
  expect(m.world.golem).toMatchObject({ x: rival.x, z: rival.z });
  latest().hear(state(1.2, () => {}, { round: 3 }));
  frames(m, 12);
  expect(m.world.duel).toBeNull();
  expect(m.world.golem!.rival).toBeUndefined();
  expect(starts).toHaveLength(2);
});

test('a push moves your own wizard at once', async () => {
  const m = await joined();
  latest().hear(duelState(1));
  frames(m, 1);
  const { z } = m.world.player;
  latest().hear(duelState(1.05, () => {}, { events: [{ type: 'shoved', who: 1, angle: 0, far: 3 }] }));
  frames(m, 30);
  expect(m.world.player.z).toBeCloseTo(z - 3, 0);
  latest().hear(duelState(1.1, () => {}, { events: [{ type: 'shoved', who: 2, angle: 0, far: 3 }] }));
  frames(m, 30);
  expect(m.world.player.z).toBeCloseTo(z - 3, 0);
});

test('a duel that is over is won or lost for each wizard by their side', async () => {
  const m = await joined();
  latest().hear(duelState(1, w => { w.phase = 'won'; w.duel!.winner = 0; }));
  frames(m, 20);
  expect(m.world.phase).toBe('won');
  latest().hear(duelState(1.4, w => { w.phase = 'won'; w.duel!.winner = 1; }));
  frames(m, 20);
  expect(m.world.phase).toBe('lost');
});

test.each([
  ['on the second side', (w: State['w']) => { [w.players[0].side, w.players[1].side] = [1, 0]; }],
  ['whose rival has left', (w: State['w']) => { w.players.pop(); }],
])('someone %s gets back to the lobby from a duel at once, and the game goes on', async (_, change) => {
  const m = await joined();
  latest().hear(duelState(1, change));
  frames(m, 6);
  latest().hear(duelState(1.05, change));
  frames(m, 3);
  latest().hear(state(1.1, () => {}, { round: 3 }));
  frames(m, 1);
  expect(m.world).toMatchObject({ duel: null, phase: 'practice', land: { place: 'training' }, golem: { dummy: true } });
  expect(() => frames(m, 30)).not.toThrow();
});

test('looking for an opponent asks the server for one, and coming back goes to the same room', async () => {
  const match = new Match('ws://host', { name: 'Ada', find: true }, url => new FakeSocket(url)), entered = match.enter(), again = vi.fn();
  match.onAgain = again;
  expect(latest().url).toBe('ws://host/play?find');
  latest().onopen!();
  latest().hear({ t: 'you', id: 1, key: 'k', code: 'BCDF' });
  latest().hear(state(1, () => {}, { quick: true, duel: 0 }));
  expect(await entered).toBeNull();
  expect([match.quick, match.duel]).toEqual([true, 0]);
  latest().hear({ t: 'again' });
  expect(again).toHaveBeenCalledOnce();
  latest().onclose!();
  vi.advanceTimersByTime(1100);
  expect(latest().url).toBe('ws://host/play?code=BCDF');
  match.leave();
});
