import { joinRoom } from 'trystero';
import type { Message } from '../game/messages';
import type { Link, OpenLink } from './link';

/** Names this game's rooms on the public relays, apart from every other app using them. */
const APP_ID = 'tiny-magic/two-player';

/**
 * Joins a room through Trystero's free public relays. The relays only see an encrypted introduction:
 * the code is the room password. After that the two browsers talk directly.
 * `identity: 'none'` keeps Trystero from saving a lasting identity in the browser.
 */
export const openTrystero: OpenLink = async code => {
  const room = joinRoom({ appId: APP_ID, password: code, maxUsers: 2, identity: 'none', relayConfig: { warnOnRelayFailure: false } }, `room-${code}`);
  const channel = room.makeAction<string>('m');
  let open = true;
  const link: Link = {
    send: m => { if (open) void channel.send(JSON.stringify(m)).catch(() => {}); },
    close: () => { if (open) { open = false; void room.leave(); } },
    onMessage: () => {},
    onPeer: () => {},
    onProblem: () => {},
  };
  channel.onMessage(data => {
    try { link.onMessage(JSON.parse(data) as Message); } catch { /* not ours */ }
  });
  room.onPeerJoin(() => link.onPeer(true));
  room.onPeerLeave(() => link.onPeer(false));
  room.onError(e => {
    if (e.code === 'room-full') link.onProblem('full');
    else if (e.code === 'relay-failed') link.onProblem('service');
  });
  return link;
};
