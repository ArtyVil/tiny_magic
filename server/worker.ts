import { DurableObject } from 'cloudflare:workers';
import { newCode, readCode, type ToClient } from '../src/online/messages';
import { readTuning } from '../src/game/specials';
import { Room, type CheckPass, type Line } from '../src/online/room';

interface Env { ROOMS: DurableObjectNamespace<MatchRoom>; /** Where the accounts server is, to ask about special characters. */ ACCOUNTS: string }

const TICK_MS = 50, TRIES = 5;

/** Runs one game between friends. Cloudflare keeps it in one place for as long as someone is connected. */
export class MatchRoom extends DurableObject<Env> {
  private room: Room | null = null;
  private timer: number | null = null;

  override fetch(request: Request): Response {
    const url = new URL(request.url), code = url.searchParams.get('code')!, fresh = url.searchParams.has('fresh');
    if (fresh && this.room) return new Response('Taken', { status: 409 });
    const { 0: theirs, 1: ours } = new WebSocketPair();
    ours.accept();
    const line: Line = {
      send(text) { try { ours.send(text); } catch { /* already closed */ } },
      close() { try { ours.close(1000); } catch { /* already closed */ } },
    };
    if (fresh) this.start(code);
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

  private start(code: string) {
    const room = this.room = new Room(code, Math.random, this.check);
    let last = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now();
      room.tick(Math.min(0.5, (now - last) / 1000));
      last = now;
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
    const go = (code: string, fresh: boolean) => env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`https://room/?code=${code}${fresh ? '&fresh' : ''}`, request));
    const asked = url.searchParams.get('code');
    if (asked !== null) {
      const code = readCode(asked);
      return code ? go(code, false) : new Response('Not a code', { status: 400 });
    }
    for (let i = 0; i < TRIES; i++) {
      const answer = await go(newCode(Math.random), true);
      if (answer.status !== 409) return answer;
    }
    return new Response('Busy', { status: 503 });
  },
} satisfies ExportedHandler<Env>;
