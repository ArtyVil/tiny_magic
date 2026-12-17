import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Message } from '../src/game/messages';
import { memoryHub } from '../src/net/link';
import { Session } from '../src/net/session';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

let clock = 0;
/** Moves time on for every session in 10 ms frames, delivering messages as they come due. */
async function tick(ms: number, ...all: Session[]) {
  for (let t = 0; t < ms; t += 10) {
    clock += 10;
    await vi.advanceTimersByTimeAsync(10);
    for (const s of all) s.frame(clock);
  }
}
async function connected(delay = 0, versions = ['1.0.0', '1.0.0']) {
  clock = 0;
  const hub = memoryHub(delay), host = new Session(async () => hub, versions[0]), guest = new Session(async () => hub, versions[1]);
  for (const s of [host, guest]) s.frame(0);
  const code = await host.hostGame('duel', () => 0.1);
  await guest.join(code);
  await tick(100 + 4 * delay, host, guest);
  return { host, guest, hub, code };
}

test('host and friend connect, and agree on the mode', async () => {
  const { host, guest } = await connected();
  expect(host.state.s).toBe('connected');
  expect(guest.state.s).toBe('connected');
  expect([host.mode, guest.mode, host.host, guest.host]).toEqual(['duel', 'duel', true, false]);
});

test('game messages pass both ways', async () => {
  const { host, guest } = await connected();
  const heard: Message[] = [];
  guest.onMessage = m => heard.push(m);
  host.send({ t: 'start' });
  await tick(20, host, guest);
  expect(heard).toEqual([{ t: 'start' }]);
});

test('join times out after 20 seconds', async () => {
  clock = 0;
  const guest = new Session(async () => memoryHub(0), '1.0.0');
  guest.frame(0);
  await guest.join('K7MPQ');
  await tick(19_990, guest);
  expect(guest.state.s).toBe('joining');
  await tick(20, guest);
  expect(guest.state).toEqual({ s: 'failed', why: 'no-connection' });
});

test('different versions are explained on both sides', async () => {
  const { host, guest } = await connected(0, ['1.1.0', '1.0.0']);
  expect(host.state).toEqual({ s: 'failed', why: 'version', mine: '1.1.0', theirs: '1.0.0' });
  expect(guest.state).toEqual({ s: 'failed', why: 'version', mine: '1.0.0', theirs: '1.1.0' });
});

test('a full room explains itself', async () => {
  const { hub, code } = await connected();
  const third = new Session(async () => hub, '1.0.0');
  third.frame(clock);
  await third.join(code);
  await tick(20, third);
  expect(third.state).toEqual({ s: 'failed', why: 'full' });
});

test('in a game, silence for 2 seconds is lost, a message brings it back, 15 more seconds is gone', async () => {
  const { host, guest } = await connected();
  host.playing = guest.playing = true;
  await tick(1800, host);
  expect(host.state.s).toBe('connected');
  await tick(300, host);
  expect(host.state).toMatchObject({ s: 'lost' });
  await tick(5000, host);
  expect(host.state).toMatchObject({ s: 'lost', left: 10 });
  await tick(100, host, guest);
  expect(host.state.s).toBe('connected');
  await tick(17_100, host);
  expect(host.state.s).toBe('gone');
});

test('a friend who says goodbye is gone at once', async () => {
  const { host, guest } = await connected();
  guest.leave();
  await tick(20, host);
  expect(host.state.s).toBe('gone');
});

test('a slow connection is reported above 250 ms', async () => {
  const { host, guest } = await connected(150);
  await tick(6000, host, guest);
  expect(host.state).toMatchObject({ s: 'connected', slow: true });
  expect((host.state as { ms: number }).ms).toBeGreaterThanOrEqual(290);
  const fast = await connected(20);
  await tick(6000, fast.host, fast.guest);
  expect(fast.host.state).toMatchObject({ s: 'connected', slow: false });
});

test('the friend keeps saying hello until the host answers, in case the first was lost', async () => {
  clock = 0;
  const hub = memoryHub(0);
  let dropped = 0;
  /** Loses the guest's first message, as a connection that is not quite ready might. */
  const lossy: typeof hub = async code => {
    const link = await hub(code), send = link.send.bind(link);
    link.send = m => { if (m.t === 'hello' && !dropped++) return; send(m); };
    return link;
  };
  const host = new Session(async () => hub, '1.0.0'), guest = new Session(async () => lossy, '1.0.0');
  for (const s of [host, guest]) s.frame(0);
  const code = await host.hostGame('coop', () => 0.1);
  await guest.join(code);
  await tick(1500, host, guest);
  expect(dropped).toBeGreaterThan(1);
  expect([host.state.s, guest.state.s]).toEqual(['connected', 'connected']);
});

test("the host answers every hello, in case its first answer was lost", async () => {
  clock = 0;
  const hub = memoryHub(0);
  let dropped = 0;
  const lossy: typeof hub = async code => {
    const link = await hub(code), send = link.send.bind(link);
    link.send = m => { if (m.t === 'hello' && !dropped++) return; send(m); };
    return link;
  };
  const host = new Session(async () => lossy, '1.0.0'), guest = new Session(async () => hub, '1.0.0');
  for (const s of [host, guest]) s.frame(0);
  const code = await host.hostGame('duel', () => 0.1);
  await guest.join(code);
  await tick(1500, host, guest);
  expect([host.state.s, guest.state.s, guest.mode]).toEqual(['connected', 'connected', 'duel']);
});

test('the join limit counts from pressing Join, not from opening the page', async () => {
  clock = 60_000; // the page has been open a minute, and no frame has run since the session was made
  const guest = new Session(async () => memoryHub(0), '1.0.0');
  await guest.join('K7MPQ');
  await tick(1000, guest);
  expect(guest.state.s).toBe('joining');
  await tick(19_500, guest);
  expect(guest.state).toEqual({ s: 'failed', why: 'no-connection' });
});

test('outside a game, a hidden tab still answers, so the lobby waits for it', async () => {
  const { host, guest } = await connected();
  await tick(20_000, guest); // the host's tab is hidden: no frames there
  expect(guest.state.s).toBe('connected');
  await tick(100, host, guest); // the host comes back
  expect([host.state.s, guest.state.s]).toEqual(['connected', 'connected']);
});

test('leaving while the connection is still opening closes it when it opens', async () => {
  clock = 0;
  const hub = memoryHub(0), opened: { close(): void; closed?: boolean }[] = [];
  const slow = () => new Promise<typeof hub>(done => setTimeout(() => done(async code => {
    const link = await hub(code), close = link.close.bind(link);
    const record = { close: () => { record.closed = true; close(); }, closed: false };
    link.close = record.close;
    opened.push(record);
    return link;
  }), 500));
  const host = new Session(slow, '1.0.0');
  host.frame(0);
  void host.hostGame('coop', () => 0.1);
  host.leave();
  await tick(1000, host);
  expect(opened.map(o => o.closed)).toEqual([true]);
  expect(host.state.s).toBe('idle');
});
