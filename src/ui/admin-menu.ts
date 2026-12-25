import { TUNABLE, TUNING_RANGE, type Tuning } from '../game/specials';
import type { Account, Answer } from '../online/account';
import { button, field, row, type Host } from './account-menu';
import { el } from './dom';
import { DATE, Terminal, named, told } from './terminal';

interface Found { id: string; name: string; admin: boolean; blocked: boolean; you: boolean; created: string; seen: string }
type Tab = 'players' | 'notice' | 'log' | 'characters' | 'terminal';

const TUNES: Record<(typeof TUNABLE)[number], string> = { health: 'Health', speed: 'Speed', strength: 'Spell strength', mana: 'Mana', regen: 'Mana returned' };

/** What admins can do. The server checks every right again, so nothing here gives anyone more than they have. */
export class AdminMenu {
  private readonly body = el('div', { class: 'book-body' });
  private readonly status = el('p', { role: 'status' });
  private readonly tabs = el('div', { class: 'row tabs', role: 'tablist' });
  /** The page now open, so a slow answer for another isn't shown. */
  private now: Tab = 'players';
  private find = '';
  /** What was typed and answered stays while the page is open. */
  private readonly lines = el('div', { class: 'lines', role: 'log', tabindex: 0, 'aria-label': 'What was typed and answered', 'data-testid': 'terminal' }, el('p', {}, 'Type a command and press Enter. Type help to see them all.'));
  private readonly typed: string[] = [];
  private readonly terminal: Terminal;

  constructor(private readonly account: Account, private readonly host: Host) { this.terminal = new Terminal(account); }

  open(): void {
    const panel = this.host.panel('Admin page', this.tabs, this.status, this.body, row(button('Close', () => this.host.back())));
    panel.firstElementChild!.classList.add('wide');
    this.host.sub('admin', panel);
    void this.show('players');
    const before = String(this.may);
    void this.account.refresh().then(() => { if (String(this.may) !== before) void this.show(this.now); });
  }

  private get may() { return this.account.kept?.can ?? []; }

  private async show(tab: Tab) {
    this.now = tab;
    const all = ([['players', 'Players'], ['notice', 'Notice'], ['log', 'Totals and log'], ['characters', 'Characters'], ['terminal', 'Terminal']] as [Tab, string][]).filter(([id]) => id === 'players' || id === 'terminal' || this.may.includes(id));
    this.tabs.replaceChildren(...all.map(([id, label]) => el('button', { type: 'button', role: 'tab', class: id === tab ? 'main' : '', 'aria-selected': String(id === tab), onclick: () => void this.show(id) }, label)));
    this.body.replaceChildren();
    this.status.textContent = '';
    if (tab === 'players') await this.players();
    else if (tab === 'notice') await this.notice();
    else if (tab === 'log') await this.log();
    else if (tab === 'characters') await this.characters();
    else this.type();
  }

  /** Asks the server, and says so when it refuses. Gives back null then, or when another page is open by now. */
  private async ask(method: string, path: string, body?: unknown): Promise<any> {
    const { now } = this, answer: Answer = await this.account.ask(method, path, body);
    if (this.now !== now) return null;
    this.status.textContent = this.account.checked(answer) ?? '';
    return answer.ok ? answer.data : null;
  }

  private async players() {
    const list = el('ul', { class: 'members players', 'data-testid': 'players' }), more = button('Show more', () => void load(true));
    const search = field('Find a player', 'find-player', { maxlength: 14, value: this.find, autocomplete: 'off' });
    search.line.classList.add('long');
    let last = '', asked = 0;
    const load = async (on = false) => {
      const turn = ++asked, answer = await this.ask('GET', `/admin/players?find=${encodeURIComponent(this.find)}&after=${on ? encodeURIComponent(last) : ''}`);
      if (!answer || turn !== asked) return;
      const { players, more: rest } = answer as { players: Found[]; more: boolean };
      const lines = players.map(p => el('li', {}, el('span', {}, `${p.name}${p.you ? ' (you)' : ''}`, el('em', {}, `${p.admin ? 'Admin. ' : ''}${p.blocked ? 'Blocked. ' : ''}Last here on ${DATE.format(new Date(p.seen))}`)), !p.you && (p.admin ? this.may.includes('admins') : ['block', 'reset', 'delete', 'appoint'].some(r => this.may.includes(r))) && el('button', { type: 'button', 'aria-label': `Change ${p.name}`, onclick: () => this.player(p) }, 'Change')));
      if (on) list.append(...lines); else list.replaceChildren(...lines);
      if (!on && !players.length) this.status.textContent = 'Nobody by that name.';
      last = players.at(-1)?.name ?? last;
      more.hidden = !rest;
    };
    let wait: ReturnType<typeof setTimeout>;
    search.input.oninput = () => { this.find = search.input.value.trim(); clearTimeout(wait); wait = setTimeout(() => void load(), 250); };
    more.hidden = true;
    this.body.replaceChildren(search.line, list, row(more));
    await load();
  }

  /** Everything that can be done about one player. */
  private player(p: Found) {
    const said = el('p', { role: 'status' });
    const act = async (what: string, done: (answer: any) => void) => {
      said.textContent = 'One moment…';
      const answer = await this.account.ask('POST', '/admin/players', { id: p.id, what }), trouble = this.account.checked(answer);
      if (trouble) said.textContent = trouble; else done(answer.data);
    };
    const again = (change: Partial<Found>, text: string) => { this.player(Object.assign(p, change)); this.body.querySelector('[role=status]')!.textContent = text; };
    const remove = button('Delete account', () => {
      if (remove.textContent !== 'Delete it for good') { remove.textContent = 'Delete it for good'; said.textContent = `This deletes ${p.name} and everything saved for them. It can’t be undone. Press again to go on.`; return; }
      void act('delete', () => { void this.show('players').then(() => { this.status.textContent = `${p.name} was deleted.`; }); });
    });
    this.status.textContent = '';
    this.body.replaceChildren(el('h3', {}, p.name), el('p', {}, `${p.admin ? 'An admin. ' : ''}${p.blocked ? 'Blocked. ' : ''}Here since ${DATE.format(new Date(p.created))}, last on ${DATE.format(new Date(p.seen))}.`),
      row(this.may.includes('block') && (p.blocked ? button('Unblock', () => void act('unblock', () => again({ blocked: false }, `${p.name} can sign in again.`))) : button('Block', () => void act('block', () => again({ blocked: true }, `${p.name} is signed out and can’t sign in.`)))),
        this.may.includes('block') && button('Sign out everywhere', () => void act('sign out', () => { said.textContent = `${p.name} is signed out on every device.`; })),
        this.may.includes('reset') && button('Make a reset code', () => void act('reset code', ({ code }) => said.replaceChildren(`Give this code to ${p.name}. With “Forgot password” it sets a new password once, until this time tomorrow: `, el('strong', { class: 'copyable', 'data-testid': 'reset-code' }, code)))),
        p.admin ? button('Take admin rights away', () => void act('dismiss', () => again({ admin: false }, `${p.name} is a player again.`))) : !p.blocked && this.may.includes('appoint') && button('Make an admin', () => void act('appoint', () => (this.may.includes('admins') ? again({ admin: true }, `${p.name} is an admin now.`) : void this.show('players').then(() => { this.status.textContent = `${p.name} is an admin now.`; })))),
        this.may.includes('delete') && remove),
      said, row(button('Back to the players', () => void this.show('players'))));
    this.body.querySelector('button')!.focus();
  }

  private async notice() {
    const about = await this.ask('GET', '/admin/about');
    if (!about) return;
    const text = field('Notice', 'notice-text', { maxlength: 200, value: about.notice, autocomplete: 'off' });
    text.input.required = false;
    text.line.classList.add('long');
    const post = async (value: string) => { if (await this.ask('PUT', '/admin/notice', { text: value })) { text.input.value = value; this.status.textContent = value.trim() ? 'Posted. Everyone sees it within a minute or two.' : 'The notice is gone within a minute or two.'; } };
    this.body.replaceChildren(el('p', {}, 'Everyone sees this on the title screen.'),
      el('form', { onsubmit: e => { e.preventDefault(); void post(text.input.value); } }, text.line, row(el('button', { type: 'submit', class: 'main' }, 'Post it'), button('Take it down', () => void post('')))));
  }

  private async log() {
    const about = await this.ask('GET', '/admin/about');
    if (!about) return;
    const { totals, log } = about, stat = (name: string, value: number) => [el('dt', {}, name), el('dd', {}, String(value))];
    this.body.replaceChildren(
      el('dl', { class: 'stats totals', 'data-testid': 'totals' }, ...[stat('Accounts', totals.players), stat('Here this week', totals.week), stat('New this week', totals.new), stat('Blocked', totals.blocked), stat('Admins', totals.admins)].map(pair => el('div', {}, ...pair))),
      el('h3', {}, 'What admins did'),
      log.length ? el('ul', { class: 'plain', 'data-testid': 'log' }, ...log.map((l: Parameters<typeof told>[0]) => el('li', {}, told({ ...l, admin: l.admin === this.account.kept?.name ? 'You' : l.admin })))) : el('p', {}, 'Nothing yet.'));
  }

  /** The same rights as the other pages, for those who would rather type. */
  private type() {
    const { lines, typed } = this, input = el('input', { type: 'text', id: 'command', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 300, 'aria-label': 'Command' });
    let at = typed.length, busy = false;
    const say = (text: string, kind = '') => { lines.append(el('p', { class: kind }, text)); lines.scrollTop = lines.scrollHeight; };
    input.onkeydown = e => {
      if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
      e.preventDefault();
      at = Math.max(0, Math.min(typed.length, at + (e.code === 'ArrowUp' ? -1 : 1)));
      input.value = typed[at] ?? '';
    };
    const send = async () => {
      const line = input.value.trim();
      if (busy || !line) return;
      if (typed.at(-1) !== line) typed.push(line);
      at = typed.length;
      input.value = '';
      if (line.toLowerCase() === 'clear') { lines.replaceChildren(); void this.terminal.run(''); return; } // an open question goes as well
      say(`> ${line}`, 'typed');
      busy = true;
      try { for (const text of await this.terminal.run(line)) say(text); } finally { busy = false; }
    };
    this.body.replaceChildren(el('div', { class: 'terminal' }, lines, el('form', { onsubmit: e => { e.preventDefault(); void send(); } }, el('span', { 'aria-hidden': 'true' }, '>'), input, el('button', { type: 'submit' }, 'Run'))));
    lines.scrollTop = lines.scrollHeight;
    input.focus();
  }

  /** Whose each special character is, and how strong. */
  private async characters() {
    const got = await this.ask('GET', '/admin/characters');
    if (!got) return;
    const { admins, characters } = got as { admins: { id: string; name: string }[]; characters: { character: string; account: string | null; tuning: Tuning }[] };
    if (!characters.length) { this.body.replaceChildren(el('p', {}, 'There are no special characters yet. Each one that is made for the game shows up here, to be given to an admin.')); return; }
    this.body.replaceChildren(el('p', {}, 'Each belongs to one admin, and nobody else can play them. Changes count from their next game.'), ...characters.map(({ character, account, tuning }) => {
      const owner = el('select', { id: `owner-${character}` }, el('option', { value: '' }, 'Nobody'), ...admins.map(a => el('option', { value: a.id, selected: a.id === account }, a.id === this.account.kept?.id ? 'You' : a.name)));
      const sliders = TUNABLE.map(key => {
        const id = `${character}-${key}`, input = el('input', { type: 'range', id, min: TUNING_RANGE[0], max: TUNING_RANGE[1], step: 0.05, value: tuning[key] }), label = el('label', { for: id });
        const say = () => { label.textContent = `${TUNES[key]}, ×${input.valueAsNumber}`; };
        input.oninput = say;
        say();
        return { key, input, line: el('div', { class: 'setting' }, label, input) };
      });
      const save = async () => {
        const now = Object.fromEntries(sliders.map(s => [s.key, s.input.valueAsNumber]));
        if (await this.ask('PUT', '/admin/characters', { character, account: owner.value || null, tuning: now })) this.status.textContent = `${named(character)} is saved.`;
      };
      return el('section', { 'data-testid': `special-${character}` }, el('h3', {}, named(character)), el('div', { class: 'setting' }, el('label', { for: owner.id }, 'Belongs to'), owner), ...sliders.map(s => s.line),
        row(button(`Save ${named(character)}`, () => void save(), true), button('As they were made', () => sliders.forEach(s => { s.input.value = '1'; s.input.dispatchEvent(new Event('input')); }))));
    }));
  }
}
