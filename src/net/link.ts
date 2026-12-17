import type { Message } from '../game/messages';

/** A connection to the friend's computer, however it is made. */
export interface Link {
  send(m: Message): void;
  close(): void;
  onMessage: (m: Message) => void;
  /** The friend's computer has joined or left the room. */
  onPeer: (here: boolean) => void;
  /** The room already has two players, or the connection service isn't answering. */
  onProblem: (p: 'full' | 'service') => void;
}

/** Joins the room for a code. */
export type OpenLink = (code: string) => Promise<Link>;

/** Rooms in memory, for tests: every message arrives after `delayMs`. A third visitor to a room is told it is full. */
export function memoryHub(delayMs = 0): OpenLink {
  const rooms = new Map<string, MemoryLink[]>();
  return async code => {
    const room = rooms.get(code) ?? [];
    rooms.set(code, room);
    const link = new MemoryLink(delayMs, () => room.filter(l => l !== link && l.open));
    if (room.filter(l => l.open).length >= 2) {
      setTimeout(() => link.onProblem('full'), delayMs);
      return link;
    }
    for (const other of room.filter(l => l.open)) setTimeout(() => { other.onPeer(true); link.onPeer(true); }, delayMs);
    room.push(link);
    return link;
  };
}

class MemoryLink implements Link {
  open = true;
  onMessage: (m: Message) => void = () => {};
  onPeer: (here: boolean) => void = () => {};
  onProblem: (p: 'full' | 'service') => void = () => {};
  constructor(private readonly delay: number, private readonly others: () => MemoryLink[]) {}
  send(m: Message): void {
    if (!this.open) return;
    const copy = JSON.parse(JSON.stringify(m)) as Message; // as if it went over the wire
    for (const other of this.others()) setTimeout(() => { if (other.open) other.onMessage(copy); }, this.delay);
  }
  close(): void {
    if (!this.open) return;
    this.open = false;
    for (const other of this.others()) setTimeout(() => other.onPeer(false), this.delay);
  }
}
