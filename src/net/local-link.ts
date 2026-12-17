import type { Message } from '../game/messages';
import type { Link, OpenLink } from './link';

/**
 * Two tabs of the same browser, for tests only: messages go through a BroadcastChannel after `delayMs`.
 * Each side says "here" when it opens and answers the other's "here", so both learn of each other.
 */
export function openLocal(delayMs = 0): OpenLink {
  return async code => {
    const channel = new BroadcastChannel(`tiny-magic-${code}`), me = Math.random().toString(36).slice(2);
    let open = true, friend: string | null = null;
    const post = (data: unknown) => setTimeout(() => { if (open) channel.postMessage({ from: me, data }); }, delayMs);
    const link: Link = {
      send: (m: Message) => post({ m }),
      close: () => { if (!open) return; post({ bye: true }); setTimeout(() => { open = false; channel.close(); }, delayMs + 10); },
      onMessage: () => {},
      onPeer: () => {},
      onProblem: () => {},
    };
    channel.onmessage = ({ data }) => {
      const { from, data: d } = data as { from: string; data: { here?: boolean; answer?: boolean; m?: Message; bye?: boolean } };
      if (!open || from === me) return;
      if (d.here && !friend) { friend = from; link.onPeer(true); if (!d.answer) post({ here: true, answer: true }); return; }
      if (from !== friend) return;
      if (d.bye) { friend = null; link.onPeer(false); return; }
      if (d.m) setTimeout(() => link.onMessage(d.m!), 0);
    };
    post({ here: true });
    return link;
  };
}
