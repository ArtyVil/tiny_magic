import { DurableObject } from 'cloudflare:workers';
import { Finder as Waiting, OFFER_EVERY } from '../src/online/finder';
import { newCode, readCode, type ToClient } from '../src/online/messages';
import { readTuning } from '../src/game/specials';
import { Room, type CheckPass, type Line } from '../src/online/room';

interface Env { ROOMS: DurableObjectNamespace<MatchRoom>; FINDER: DurableObjectNamespace<Finder>; /** Where the accounts server is, to ask about special characters. */ ACCOUNTS: string }

const TICK_MS = 50, TRIES = 5;
const finderOf = (env: Env) => env.FINDER.get(env.FINDER.idFromName('duels'));

/** Brings two players together who both look for an opponent. There is one for everyone. */
export class Finder extends DurableObject<Env> {
  private readonly waiting = new Waiting();
  offer(code: string): boolean { return this.waiting.offer(code, Date.now() / 1000); }
  take(): string | null { return this.waiting.take(Date.now() / 1000); }
}

/** Runs one game. Cloudflare keeps it in one place for as long as someone is connected. */
export class MatchRoom extends DurableObject<Env> {
  private room: Room | null = null;
  private timer: number | null = null;

  override fetch(request: Request): Response {
    const url = new URL(request.url), code = url.searchParams.get('code')!, fresh = url.searchParams.has('fresh'), quick = url.searchParams.has('quick');
    if (fresh ? this.room : quick && !this.room?.wants) return new Response('Taken', { status: 409 });
    const { 0: theirs, 1: ours } = new WebSocketPair();
    ours.accept();
    const line: Line = {
      send(text) { try { ours.send(text); } catch { /* already closed */ } },
      close() { try { ours.close(1000); } catch { /* already closed */ } },
    };
    if (fresh) this.start(code, quick);
    const { room } = this;
    if (room) {
      ours.addEventListener('message', e => { if (typeof e.data === 'string') room.receive(line, e.data); });
      ours.addEventListener('close', () => { room.closed(line); line.close(); });
      ours.addEventListener('error', () => room.closed(line));
      room.open(line);
    } else {
      line.send(JSON.stringify({ t: 'no', why: 'missing' } satisfies ToClient));
      line.close();
    }
    return new Response(null, { status: 101, webSocket: theirs });
  }

  /** Trades a pass for the character it is for. Without an answer, the character stays locked. */
  private readonly check: CheckPass = async pass => {
    const answer = await fetch(`${this.env.ACCOUNTS}/api/pass/use`, { method: 'POST', body: JSON.stringify({ pass }), signal: AbortSignal.timeout(5000) });
    if (!answer.ok) return null;
    const { character, tuning } = await answer.json<{ character: string; tuning: unknown }>();
    return { character, tuning: readTuning(tuning) };
  };

  private start(code: string, quick: boolean) {
    const room = this.room = new Room(code, Math.random, this.check, quick);
    let last = Date.now(), offerIn = 0;
    this.timer = setInterval(() => {
      const now = Date.now();
      const seconds = Math.min(0.5, (now - last) / 1000);
      room.tick(seconds);
      last = now;
      if (!room.wants) offerIn = 0;
      else if ((offerIn -= seconds) <= 0) {
        offerIn = OFFER_EVERY;
        finderOf(this.env).offer(code).then(others => { if (others) room.again(); }, () => { /* the next offer may get there */ });
      }
      if (!room.empty) return;
      clearInterval(this.timer);
      this.room = null;
    }, TICK_MS);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/play') return new Response('Tiny Magic match server', { status: url.pathname === '/' ? 200 : 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('This address is only for the game.', { status: 426 });
    const find = url.searchParams.has('find');
    const go = (code: string, fresh: boolean) => env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`https://room/?code=${code}${fresh ? '&fresh' : ''}${find ? '&quick' : ''}`, request));
    const asked = url.searchParams.get('code');
    if (asked !== null && !find) {
      const code = readCode(asked);
      return code ? go(code, false) : new Response('Not a code', { status: 400 });
    }
    for (let i = 0; find && i < TRIES; i++) {
      const code = await finderOf(env).take();
      if (code === null) break;
      const answer = await go(code, false);
      if (answer.status !== 409) return answer;
    }
    for (let i = 0; i < TRIES; i++) {
      const answer = await go(newCode(Math.random), true);
      if (answer.status !== 409) return answer;
    }
    return new Response('Busy', { status: 503 });
  },
} satisfies ExportedHandler<Env>;
