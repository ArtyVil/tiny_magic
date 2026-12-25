import { distance, standing } from '../game/combat';
import { loadout } from '../game/loadout';
import { HELP_RANGE, type Player, type World } from '../game/world';
import { nameOf } from '../spells';
import { ROBES } from '../view/models';
import { el } from './dom';

export interface Team {
  code: string; /** The opponent was found by the server. */ quick: boolean; ready: number[]; starting: number | null; lost: boolean;
  project(x: number, y: number, z: number): { x: number; y: number; seen: boolean };
}

export const robeColor = (slot: number) => `#${ROBES[slot].toString(16).padStart(6, '0')}`;
const NAME_HEIGHT = 2.35, EDGE = 60;
const set = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };

/** What the lobby is waiting for, in words. */
export function waitingFor(players: Player[], me: number, { ready, starting, quick }: Pick<Team, 'ready' | 'starting' | 'quick'>): string {
  const here = players.filter(p => !p.away), slow = here.filter(p => p.id !== me && !ready.includes(p.id)).map(p => p.name);
  if (starting !== null) return `The fight starts in ${Math.max(1, Math.ceil(starting))}`;
  if (here.length < 2) return quick ? 'Looking for an opponent' : 'Waiting for a friend to join';
  if (!ready.includes(me)) return 'Press Enter when you are ready';
  return `Waiting for ${slow.join(' and ')}`;
}

/** Friends while playing: the list at the side, names overhead, and helping each other up. */
export class TeamHud {
  readonly root = el('div');
  private readonly lobby = el('div', { class: 'hud hud-lobby', 'data-testid': 'lobby-status', role: 'status' });
  private readonly list = el('ul', { class: 'hud hud-friends', 'data-testid': 'friends' });
  private readonly bar = el('i');
  private readonly helpTitle = el('div', { class: 'headline' });
  private readonly helpText = el('div', { class: 'small' });
  private readonly help = el('div', { class: 'hud hud-help', 'data-testid': 'help', role: 'status' }, this.helpTitle, this.helpText, el('div', { class: 'bar' }, this.bar));
  private readonly rows = new Map<number, { root: HTMLElement; health: HTMLElement; about: HTMLElement; who: HTMLElement; tag: HTMLElement }>();

  constructor() { this.root.append(this.lobby, this.list, this.help); }

  update(w: World, team: Team): void {
    const practising = w.phase === 'practice';
    this.lobby.hidden = !practising && !team.lost;
    set(this.lobby, team.lost ? 'Connection lost. Trying to get back…' : `${team.quick ? 'PvP' : `Game ${team.code}`}. ${waitingFor(w.players, w.me, team)}`);
    for (const p of w.players) if (p.id !== w.me) this.friend(w, p, team, practising);
    for (const [id, { root, tag }] of this.rows) if (!w.players.some(p => p.id === id)) { root.remove(); tag.remove(); this.rows.delete(id); }
    this.showHelp(w);
  }

  private friend(w: World, p: Player, team: Team, practising: boolean) {
    let row = this.rows.get(p.id);
    if (!row) {
      const health = el('i'), about = el('small'), who = el('span'), dot = () => el('b', { class: 'dot', style: `background:${robeColor(p.slot)}` });
      row = { health, about, who, root: el('li', {}, el('span', {}, dot(), p.name, who), el('div', { class: 'bar' }, health), about), tag: el('div', { class: 'hud hud-name' }, dot(), p.name) };
      this.rows.set(p.id, row);
      this.list.append(row.root);
      this.root.append(row.tag);
    }
    const who = loadout(p.kit)?.character.name;
    set(row.who, who ? `, ${who}` : '');
    const held = p.staff.map(s => nameOf(s.kind)).join(' and ');
    row.health.style.transform = `scaleX(${p.hp / p.maxHp})`;
    const rival = !!w.duel && p.side !== w.player.side;
    row.root.classList.toggle('rival', rival);
    set(row.about, p.away ? 'Connection lost' : p.down ? (rival ? 'Down' : 'Down. Needs help') : rival ? 'Rival' : practising ? (team.ready.includes(p.id) ? 'Ready' : 'Not ready') : held ? `Holds ${held}` : '');
    row.root.classList.toggle('trouble', p.down || p.away);
    const at = team.project(p.x, p.down ? 1.1 : NAME_HEIGHT, p.z), { clientWidth: wide, clientHeight: high } = document.documentElement;
    let { x, y } = at;
    if (p.down && !rival) { // always findable: kept at the edge when out of view
      if (!at.seen) { x = wide - x; y = high; }
      x = Math.max(EDGE, Math.min(wide - EDGE, x));
      y = Math.max(EDGE * 2, Math.min(high - EDGE * 3, y));
    }
    row.tag.hidden = rival || (!p.down && !at.seen); // a rival's name comes with their health, which the rest of the screen shows
    row.tag.classList.toggle('trouble', p.down);
    row.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }

  private showHelp(w: World) {
    const me = w.player, friend = standing(me) ? w.players.find(p => p.down && (!w.duel || p.side === me.side) && distance(p, me) <= HELP_RANGE) : undefined;
    const who = me.down ? me : friend;
    this.help.hidden = !who || w.phase !== 'fight' || (me.down && !!w.duel && !w.players.some(p => p !== me && p.side === me.side)); // alone in a duel, nobody comes
    if (!who) return;
    set(this.helpTitle, me.down ? 'You are down' : `Helping ${who.name} up`);
    set(this.helpText, me.down ? (me.help > 0 ? 'A friend is helping you up.' : 'A friend can stand beside you to help you up.') : 'Stay close.');
    this.bar.style.transform = `scaleX(${who.help})`;
  }
}
