import type { Player, World } from '../game/world';
import { CODE_LENGTH, NAME_LENGTH, readCode } from '../online/messages';
import { BOSSES } from '../game/bosses';
import { AFFINITY, BOSS_LIST, type BossId } from '../game/elements';
import { ATTUNED_POWER, CHAIN_SECONDS, CLASHES, CLASH_COST, CLASH_MERGE, CONSTELLATIONS, HARMONIES, TRAITS } from '../game/attunement';
import { CHARACTERS } from '../game/characters';
import { kitOf, loadout, type Build } from '../game/loadout';
import { SPECS } from '../game/spellbook';
import { CHARACTER_IDS, ELEMENTS, MIX_IDS, MIX_NAMES, MIX_PAIRS, elementName, signaturesOf, spellsOf, type Castable, type CharacterId, type ElementId, type MixId } from '../spells';
import { cssColor } from '../view/spell-colors';
import { numbers } from './build-text';
import { WEAPONS } from '../game/weapons';
import { aboutWeapon, CharacterScreen, KIND_NAMES, listOf } from './character-screen';
import { el, runeIcon } from './dom';
import { mode } from './touch';
import { MOUSE_RANGE, loadName, type Saved, type Settings } from './store';
import { robeColor, waitingFor } from './team-hud';

const MIX_TEXT: Record<MixId, string> = {
  steam: 'Hides you, so attacks miss more.', lavawall: 'A wall that burns what touches it.', firewhirl: 'A column of fire that moves forward.',
  blast: 'A large explosion right in front of you, or at the boss when two spells merge.', icewall: 'A wall that slows the golem and stops rocks.', blizzard: 'Slows and hurts everything in an area.',
  hail: 'Six small hits from above.', sandstorm: 'Pushes back and stops an attack.', rocks: 'Heavy damage in a marked circle, after a moment.',
  tornado: 'Pulls the golem in and holds it.',
  geyser: 'Scalding water bursts under the target after a moment. Soaks.', glacier: 'Freezes the boss in place for a moment.',
  mudpit: 'A patch of mud that slows and soaks whatever stands in it.', waterspout: 'A moving column of water that hurts, soaks and pushes.',
  thunderstorm: 'Rain, then four lightning strikes. A soaked boss takes much more.',
  wildfire: 'Burning brush that spreads under the boss.', thornwall: 'A wall of thorns that hurts, slows and stops rocks.',
  petalstorm: 'Petals whirl around you, cutting a boss that comes close and healing you.', winterrose: 'A frozen rose opens under the boss, then bursts. It slows and holds.',
  stormbees: 'Electric bees chase the boss, break off its attack and keep stinging.', raingarden: 'Soft rain that heals everyone in it and soaks the boss.',
};
/** What to advise someone who has just lost to each boss. */
const ADVICE: Record<BossId, string> = {
  golem: 'Every attack has a warning. Keep a Shield ready, or dodge as it strikes.',
  dragon: 'Use Water and Frost. Fire and Nature barely hurt it.',
  titan: 'Use Fire, and roll a Boulder at it. Lightning, wind or Surf stops its frost blast while it builds.',
  roc: 'It is quick. Wind and Frost hurt it, and lightning barely does. Dodge its dive.',
  tree: 'Use Fire and Wind, and walk over its saplings before they heal it. Stand between the root lanes.',
  kraken: 'Use Lightning and Nature. When its ring stops, step out or dodge. Any Frost spell ends the tide.',
};
const WINNER: Record<BossId, string> = { golem: 'The golem', dragon: 'The dragon', titan: 'The titan', roc: 'The roc', tree: 'The ancient tree', kraken: 'The kraken' };

export interface Actions {
  practise(): void;
  fight(): void;
  /** The same, against a chosen boss. */
  practiseBoss(boss: BossId): void;
  fightBoss(boss: BossId): void;
  /** Picks who the team fights next, in the lobby. */
  chooseBoss(boss: BossId): void;
  /** Plays as this character with these elements from now on. */
  choose(build: Build): void;
  /** Goes back to the game that is running. */
  resume(): void;
  /** Gives up and goes back to the title screen. */
  quit(): void;
  /** How the fight stands, for the pause menu. */
  status(): { boss: BossId; practice: boolean; bossHp: number; bossMax: number; hp: number; maxHp: number; seconds: number };
  allowMicrophone(): Promise<boolean>;
  change(settings: Settings): void;
  /** Joins friends, or starts a new game without a code. Gives back what went wrong, or null. */
  join(name: string, code: string | null): Promise<string | null>;
  ready(): void;
  leave(): void;
}
/** The game with friends, as the lobby shows it. */
export interface Lobby { code: string; link: string; players: Player[]; me: number; ready: number[]; starting: number | null; boss: BossId }
type Name = 'title' | 'friends' | 'lobby' | 'menu' | 'pause' | 'microphone' | 'result' | 'book' | 'settings' | 'credits' | 'bosses' | 'character';

/** Joins names the way a sentence does: a, b and c. */
const NAMES = new Intl.ListFormat('en-GB');
const share = (v: number) => `${Math.round(v * 100)}%`;
const button = (label: string, act: () => void, main = false) => el('button', { type: 'button', class: main ? 'main' : '', onclick: act }, label);

type BookTab = 'elements' | 'characters' | 'traits' | 'bosses' | 'mixes';

/** The menus. One is open at a time, and Esc goes back. */
export class Screens {
  readonly root = el('div');
  open: Name | null = null;
  private bookTab: BookTab = 'elements';
  /** Where a character is being chosen, and the elements last chosen with each. */
  private picker: CharacterScreen | null = null;
  private readonly memory = new Map<CharacterId, ElementId[]>();
  /** The menu that Close and Esc lead back to, if this one was opened from another. */
  private from: { name: Name; screen: HTMLElement } | null = null;
  private screen: HTMLElement | null = null;

  /** `online` is whether there is a match server to play on, and `plain` leaves out characters, for tests of everything else. */
  constructor(private readonly act: Actions, private readonly saved: Saved, private readonly online = false, private readonly plain = false) {
    document.addEventListener('keydown', e => {
      if (!this.open || e.defaultPrevented) return;
      if (e.code === 'Escape') { e.preventDefault(); this.back(); }
      if (e.code === 'Tab') this.keepFocus(e);
    });
  }

  close(): void {
    this.open = this.from = this.screen = null;
    this.root.replaceChildren();
  }

  /** Leaves the open menu for the one before it, or for the game. */
  back(): void {
    if (this.from) this.show(this.from.name, this.from.screen);
    else if (this.open === 'friends') this.title();
    else if (this.open !== 'title' && this.open !== 'result') this.act.resume();
  }

  /** The character being chosen, for the 3D figure. */
  get choosing(): CharacterScreen | null { return this.open === 'character' ? this.picker : null; }

  /** Chooses a character and three elements, then goes on. */
  character(label: string, then: () => void): void {
    this.picker = new CharacterScreen({
      build: this.saved.build, memory: this.memory, label, back: () => this.back(),
      done: build => { this.act.choose(build); then(); },
    });
    this.sub('character', this.picker.root);
  }

  /** Nobody starts without a character, so the first time leads past the choice. */
  private ready(label: string, then: () => void): void {
    if (this.saved.build || this.plain) then(); else this.character(label, then);
  }

  /** Who the player is, and a way to be someone else. */
  private playing(label: string, then: () => void): HTMLElement | null {
    const { build } = this.saved;
    if (this.plain) return null;
    const c = build && CHARACTERS[build.character];
    return el('div', { class: 'playing', 'data-testid': 'playing' },
      el('p', {}, build ? `Playing as ${c!.name} ${c!.title}, with ${listOf(build.elements)}.` : 'Four wizards to choose from. Each has spells of their own, and you add three elements.'),
      button(build ? 'Change character' : 'Choose your wizard', () => this.character(label, then)));
  }

  title(): void {
    const practise = () => this.act.practise(), fight = () => this.act.fight();
    const screen = el('div', { class: 'screen title', role: 'dialog', 'aria-label': 'Tiny Magic', tabindex: -1 }, el('div', {},
      el('h1', {}, 'Tiny ', el('br'), 'Magic'),
      el('p', {}, 'Speak a chant or draw a rune. The better you cast it, the likelier it is to work.'),
      el('div', { class: 'row' }, button('Start practice', () => this.ready('Practise as', practise), true), button('Skip to the fight', () => this.ready('Fight as', fight)), this.online && button('Play with friends', () => this.friends())),
      this.playing('Choose', () => this.title()),
      el('div', { class: 'row' }, button('Choose a boss', () => this.bossMenu()), button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Credits', () => this.credits())),
    ));
    this.show('title', screen);
  }

  /** Starts a game with friends or joins one. `code` comes from a link, and `problem` says why the last try ended. */
  friends(code = '', problem = ''): void {
    const name = el('input', { type: 'text', id: 'name', maxlength: NAME_LENGTH, autocomplete: 'off', spellcheck: 'false', value: loadName() });
    const typed = el('input', { type: 'text', id: 'code', class: 'code', maxlength: CODE_LENGTH + 2, autocomplete: 'off', spellcheck: 'false', value: code });
    const status = el('p', { role: 'status' }, problem);
    let busy = false;
    const go = async (joining: boolean) => {
      if (busy) return;
      const read = joining ? readCode(typed.value) : null;
      if (joining && !read) { status.textContent = `A code is ${CODE_LENGTH} letters, with no vowels.`; typed.focus(); return; }
      if (!this.saved.build && !this.plain) return this.character(joining ? 'Join as' : 'Play as', () => { this.show('friends', screen); void enter(read); });
      await enter(read);
    };
    const enter = async (read: string | null) => {
      const joining = read !== null;
      busy = true;
      status.textContent = joining ? 'Joining…' : 'Starting a game…';
      const trouble = await this.act.join(name.value, read);
      busy = false;
      if (trouble) status.textContent = trouble;
    };
    const row = (label: string, input: HTMLElement) => el('div', { class: 'setting' }, el('label', { for: input.id }, label), input);
    const form = el('form', { onsubmit: e => { e.preventDefault(); void go(typed.value.trim() !== ''); } },
      row('Your name', name), row('A friend’s code', typed), status,
      el('div', { class: 'row' }, el('button', { type: 'submit', class: code ? 'main' : '' }, 'Join'), button('Start a new game', () => void go(false), !code), button('Back', () => this.title())));
    const screen = this.panel('Play with friends', el('p', {}, 'Two to four wizards fight a boss together. Start a game and send the code, or join with a friend’s.'), form);
    this.show('friends', screen);
    if (!name.value) name.focus();
  }

  private readonly members = el('ul', { class: 'members', 'data-testid': 'members' });
  private readonly waiting = el('p', { role: 'status' });
  private readonly bosses = el('div', { class: 'row', role: 'group', 'aria-label': 'Who to fight' });

  /** The lobby's menu. Practice carries on behind it. */
  lobby(game: Lobby): void {
    const copy = button('Copy link', async () => {
      try { await navigator.clipboard.writeText(game.link); copy.textContent = 'Copied'; } catch { link.hidden = false; link.select(); }
    });
    const link = el('input', { type: 'text', readonly: true, hidden: true, value: game.link, 'aria-label': 'Link to this game' });
    this.show('lobby', this.panel('Your game',
      el('p', {}, 'Friends can join with this code or the link.'),
      el('div', { class: 'invite' }, el('strong', { class: 'code', 'data-testid': 'code' }, game.code), copy, link),
      this.members, this.bosses, this.waiting,
      el('div', { class: 'row' }, button('I’m ready', this.act.ready, true), button('Practise first', this.act.resume)),
      el('div', { class: 'row' }, !this.plain && button('Change character', () => this.character('Play as', () => this.lobby(game))), button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Leave the game', this.act.leave))));
    this.update(game);
  }

  /** Keeps the open lobby up to date. */
  update({ players, me, ready, starting, boss }: Lobby): void {
    const picks = BOSS_LIST.map(b => {
      const pick = el('button', { type: 'button', class: b === boss ? 'main' : '', 'aria-pressed': String(b === boss), 'data-testid': `boss-${b}`, onclick: () => this.act.chooseBoss(b) }, BOSSES[b].name);
      return pick;
    });
    const shown = `${boss}`;
    if (this.bosses.dataset.now !== shown) { this.bosses.dataset.now = shown; this.bosses.replaceChildren(el('span', {}, 'Fight: '), ...picks); }
    const about = (p: Player) => (p.away ? 'Connection lost' : ready.includes(p.id) ? 'Ready' : 'Not ready yet');
    const who = (p: Player) => { const l = loadout(p.kit); return l && `${l.character.name}, ${l.character.role.toLowerCase()}, with ${listOf(l.build.elements)}`; };
    const now = JSON.stringify(players.map(p => [p.id, p.name, p.kit, about(p)]));
    if (this.members.dataset.now !== now) {
      this.members.dataset.now = now;
      this.members.replaceChildren(...players.map(p => el('li', {}, el('b', { class: 'dot', style: `background:${robeColor(p.slot)}` }), el('span', {}, `${p.name}${p.id === me ? ' (you)' : ''}`, who(p) && el('em', {}, who(p))), el('small', {}, about(p)))));
    }
    const others = players.some(p => p.id !== me && !p.away), text = others ? 'The fight starts when everyone is ready.' : waitingFor(players, me, { ready, starting });
    if (this.waiting.textContent !== text) this.waiting.textContent = text;
  }

  /** The menu during a fight with friends, which can't be paused. */
  menu(): void {
    this.show('menu', this.panel('The fight goes on',
      el('p', {}, 'Your friends are still fighting, and the boss can still hit you.'),
      el('div', { class: 'row' }, button('Back to the fight', this.act.resume, true), button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Leave the game', this.act.leave))));
  }

  pause(): void {
    const s = this.act.status(), boss = BOSSES[s.boss];
    const bar = (label: string, value: number, max: number, cls: string) => el('div', { class: `meter ${cls}` },
      el('span', {}, label), el('progress', { max, value: Math.max(0, Math.round(value)), 'aria-label': label }), el('b', {}, `${Math.max(0, Math.round(value))} / ${Math.round(max)}`));
    const time = `${Math.floor(s.seconds / 60)}:${String(Math.floor(s.seconds % 60)).padStart(2, '0')}`;
    const keys: [string, string][] = mode.touch ? [['Left stick', 'Move'], ['Drag right side', 'Look around'], ['Dodge', 'Dodge'], ['Hold Chant', 'Chant'], ['Rune, then drag', 'Draw a rune'], ['Cast', 'Release a spell, or attack'], ['Hold Cast', 'Keep attacking'], ['Both', 'Merge both'], ['Spells', 'More spells']] : [['W A S D', 'Move'], ['Shift', 'Dodge'], ['Hold E', 'Chant'], ['Hold right mouse', 'Draw a rune'], ['Click', 'Release a spell, or attack'], ['Hold click, or F', 'Keep attacking'], ['Space', 'Merge both'], ['Q', 'More spells']];
    this.show('pause', this.panel('Paused',
      el('div', { class: 'status', 'data-testid': 'pause-status' },
        el('div', { class: 'foe', style: `--spell:#${boss.glow.toString(16).padStart(6, '0')}` }, el('b', {}, boss.name), el('small', {}, `${s.practice ? 'Practice' : 'Fight'} · ${time}`)),
        s.practice ? null : bar('Boss', s.bossHp, s.bossMax, 'boss'), bar('You', s.hp, s.maxHp, 'you')),
      el('div', { class: 'row' }, button('Resume', this.act.resume, true)),
      el('div', { class: 'grid' }, button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Choose a boss', () => this.bossMenu()),
        button(s.practice ? 'Restart the fight' : 'Back to practice', () => (s.practice ? this.act.fight() : this.act.practise())),
        !this.plain && button('Change character', () => (s.practice ? this.character('Practise as', this.act.resume) : this.character('Fight as', this.act.fight))), button('Quit to title', this.act.quit)),
      el('dl', { class: 'keys' }, ...keys.flatMap(([k, what]) => [el('dt', {}, k), el('dd', {}, what)])),
      el('p', { class: 'hint' }, 'Esc opens this menu. You can hold two spells.'),
    ));
  }

  microphone(): void {
    const status = el('p', { role: 'status' }), row = el('div', { class: 'row' });
    const ask = async () => {
      status.textContent = 'Your browser is asking. Choose Allow.';
      const allowed = await this.act.allowMicrophone();
      if (this.open !== 'microphone') return;
      if (!allowed) {
        status.textContent = 'The microphone isn’t available. Allow it in your browser’s address bar and try again, or draw your spells.';
        return;
      }
      status.textContent = 'The microphone is ready. Hold E, say the whole chant, then let go.';
      const resume = button('Resume', this.act.resume, true);
      row.replaceChildren(resume);
      resume.focus();
    };
    row.append(button('Allow microphone', ask, true), button('Draw instead', this.act.resume));
    this.show('microphone', this.panel('Use your voice',
      el('p', {}, 'Tiny Magic listens only while you hold E. Your voice stays on this computer, and nothing is recorded.'), status, row));
  }

  book(): void {
    const body = el('div', { class: 'book-body' });
    const tab = (id: BookTab, label: string) => {
      const b = el('button', { type: 'button', role: 'tab', class: this.bookTab === id ? 'main' : '', 'aria-selected': String(this.bookTab === id), onclick: () => { this.bookTab = id; this.book(); } }, label);
      return b;
    };
    const panel = this.panel('Spellbook',
      el('p', {}, 'Say the chant, or draw the rune in one stroke. Start with “great”, or draw taller than half the screen, for a stronger spell that takes a second longer.'),
      el('div', { class: 'row tabs', role: 'tablist' }, tab('elements', 'Spells'), tab('characters', 'Characters'), tab('traits', 'Elements'), tab('bosses', 'Bosses'), tab('mixes', 'Changed spells')),
      body, el('div', { class: 'row' }, button('Close', () => this.back(), true)));
    panel.firstElementChild!.classList.add('wide');
    if (this.bookTab === 'elements') this.bookElements(body);
    else if (this.bookTab === 'characters') this.bookCharacters(body);
    else if (this.bookTab === 'traits') this.bookTraits(body);
    else if (this.bookTab === 'bosses') this.bookBosses(body);
    else this.bookMixes(body);
    if (this.open === 'book') { const from = this.from; this.show('book', panel); this.from = from; } // redrawn in place
    else this.sub('book', panel);
  }

  /** One spell with its rune, chant, and what it does and costs with the build that is chosen. */
  private entry(s: Castable, more: string[] = []): HTMLElement {
    const l = this.saved.build && loadout(kitOf(this.saved.build)), known = l?.cost[s.id] !== undefined;
    return el('li', { style: `--spell:${cssColor(s.id)}` }, runeIcon(s.rune),
      el('span', {}, el('b', {}, s.name), ` ${s.chant.join(' ')}`, el('small', {}, SPECS[s.id].text), ...more.map(text => el('small', {}, text)),
        !this.plain && el('small', { class: 'numbers' }, `${KIND_NAMES[SPECS[s.id].kind]}. ${numbers(s.id, known ? l : null)}.`)));
  }

  /** The four characters with the spells only they have. */
  private bookCharacters(body: HTMLElement) {
    body.append(...CHARACTER_IDS.flatMap(id => {
      const c = CHARACTERS[id];
      return [
        el('h3', { style: `color:${c.color}` }, `${c.name} ${c.title}`), el('p', {}, `${c.role}. ${c.style} ${c.hp} health, ${c.mana} mana.`),
        el('p', {}, el('b', {}, `${c.passive.name}. `), c.passive.text), el('p', { class: 'odds-note' }, `${listOf(c.favours)} suit ${c.name}. ${elementName(c.strained)} is hard for them.`),
        el('h4', {}, `${WEAPONS[id].name}, ${c.name}’s ${WEAPONS[id].word}`), ...aboutWeapon(id), el('h4', {}, `${c.name}’s own spells`),
        el('ul', { class: 'book' }, ...signaturesOf(id).map(s => { const { element, text } = SPECS[s.id].twist!; return this.entry(s, [`With ${elementName(element)}: ${text}`]); })),
      ];
    }));
  }

  /** What each element gives and takes, and how they get on with each other. */
  private bookTraits(body: HTMLElement) {
    body.append(
      el('p', {}, 'You carry three elements. Each gives something and takes something, and some of them help or fight each other.'),
      ...ELEMENTS.flatMap(({ id, name }) => {
        const t = TRAITS[id];
        return [el('h3', { style: `color:${cssColor(id)}` }, name), el('p', {}, `${t.gives}. ${t.takes}. ${listOf(t.resists)} hurt you less. ${listOf(t.fears)} hurt you more.`),
          el('p', {}, el('b', {}, 'Attack: '), `${t.attack}. `, el('b', {}, 'Defence: '), `${t.defence}. `, el('b', {}, 'On the boss: '), t.status),
          el('p', { class: 'odds-note' }, `On your character’s own spells: one that strikes ${t.strike}, and one that helps gives you this: ${t.aid}.`)];
      }),
      el('h3', {}, 'Pairs that help each other'), el('ul', { class: 'plain' }, ...HARMONIES.map(h => el('li', {}, el('b', {}, `${h.name}, ${listOf(h.pair)}. `), h.text))),
      el('h3', {}, 'Pairs that clash'), el('p', {}, `${CLASHES.map(listOf).join('; ')}. Both elements cost ${share(CLASH_COST)} more mana, but the two merged hit ${share(CLASH_MERGE - 1)} harder.`),
      el('h3', {}, 'Sets of three'), el('p', {}, `Let go spells of all three of your elements within ${CHAIN_SECONDS} seconds, and your spells hit ${share(ATTUNED_POWER)} harder for a while. These seven sets do more.`),
      el('ul', { class: 'plain' }, ...CONSTELLATIONS.map(c => el('li', {}, el('b', {}, `${c.name}, ${listOf(c.elements)}. `), c.text))));
  }

  /** Every element with its three spells. */
  private bookElements(body: HTMLElement) {
    body.append(
      el('p', {}, 'The more accurate your cast, the harder it hits. Casts of 90% or more in a row make you recharge faster and your weapon hit harder, until one goes wrong.'),
      ...ELEMENTS.flatMap(({ id, name }) => [
        el('h3', { style: `color:${cssColor(id)}` }, name),
        el('p', { class: 'odds-note' }, this.against(id)),
        el('ul', { class: 'book' }, ...spellsOf(id).map(s => this.entry(s))),
      ]));
  }

  /** Which bosses an element is good and bad against, in words. */
  private against(id: ElementId): string {
    const list = (which: (v: number) => boolean) => NAMES.format(BOSS_LIST.filter(b => which(AFFINITY[b][id])).map(b => BOSSES[b].name.toLowerCase()));
    return `Strong against the ${list(v => v > 1)}. Weak against the ${list(v => v < 1)}.`;
  }

  private bookBosses(body: HTMLElement) {
    for (const boss of BOSS_LIST) {
      const table = AFFINITY[boss], rows = ELEMENTS.map(e => e.id).sort((a, b) => table[b] - table[a]);
      body.append(
        el('h3', {}, BOSSES[boss].name), el('p', {}, BOSSES[boss].story), el('p', {}, el('b', {}, `${BOSSES[boss].mechanic.name}. `), BOSSES[boss].mechanic.text),
        el('ul', { class: 'affinity' }, ...rows.map(id => el('li', { class: `${table[id] > 1 ? 'weak' : table[id] < 1 ? 'strong' : ''}`, style: `--spell:${cssColor(id)}` },
          el('b', {}, elementName(id)), el('span', {}, table[id] > 1 ? `Weak, ×${table[id]}` : table[id] < 1 ? `Resists, ×${table[id]}` : 'Normal, ×1')))),
        el('ul', { class: 'book' }, ...BOSSES[boss].attacks.map(([name, answer]) => el('li', { class: 'mix' }, el('span', {}, el('b', {}, name), el('small', {}, answer))))));
    }
    body.append(el('h3', {}, 'Soaked'), el('p', {}, 'Water leaves a boss soaked for 5 seconds. Lightning does 1.5 times as much to it, Frost slows it for 1.5 times as long, and fire cannot burn it. A changed spell takes the average of its two elements.'));
  }

  private bookMixes(body: HTMLElement) {
    const { found } = this.saved;
    body.append(
      el('h3', {}, `Changed spells, ${found.length} of ${MIX_IDS.length} found`),
      el('p', {}, `Hold two different elements and ${mode.touch ? 'tap Both' : 'press Space'} to merge them, which costs both recharges. Or swap a word for one from another spell, and the two may mix in a single cast. Only the elements matter: any Fire spell and any Frost spell make the same one.`),
      el('p', {}, 'With friends, two wizards who release different elements at the boss within about a second of each other make the mixed spell together, and it is stronger than either alone.'),
      el('ul', { class: 'book' }, ...MIX_IDS.map(m => (found.includes(m)
        ? el('li', { class: 'mix', style: `--spell:${cssColor(m)}` }, el('span', {}, el('b', {}, MIX_NAMES[m]), ` ${MIX_PAIRS[m].map(elementName).join(' and ')}`, el('small', {}, MIX_TEXT[m])))
        : el('li', { class: 'mix unknown' }, 'Not found yet')))));
  }

  /** Chooses who to fight or practise against. Each card shows what the boss is weak to. */
  bossMenu(): void {
    const names = (ids: ElementId[]) => ids.map(elementName).join(', ');
    const card = (id: BossId) => {
      const boss = BOSSES[id], table = AFFINITY[id], ids = ELEMENTS.map(e => e.id);
      const weak = ids.filter(x => table[x] > 1), resists = ids.filter(x => table[x] < 1);
      return el('li', { class: 'boss-card', 'data-testid': `boss-card-${id}`, style: `--spell:#${boss.glow.toString(16).padStart(6, '0')}` },
        el('h3', {}, boss.name), el('p', {}, boss.story),
        el('p', { class: 'mechanic' }, el('b', {}, `${boss.mechanic.name}. `), boss.mechanic.text),
        el('p', { class: 'weak' }, el('b', {}, 'Weak to '), names(weak)), el('p', { class: 'resists' }, el('b', {}, 'Resists '), names(resists)),
        el('small', {}, `${boss.health} health`),
        el('div', { class: 'row' }, button('Fight', () => this.ready('Fight as', () => this.act.fightBoss(id)), true), button('Practice', () => this.ready('Practise as', () => this.act.practiseBoss(id)))));
    };
    const panel = this.panel('Choose a boss', el('ul', { class: 'boss-cards' }, ...BOSS_LIST.map(card)),
      el('div', { class: 'row' }, button('Spellbook', () => this.book()), button('Close', () => this.back(), true)));
    panel.firstElementChild!.classList.add('wide');
    this.sub('bosses', panel);
  }

  settings(): void {
    const s = this.saved.settings;
    const changed = () => this.act.change(s);
    const row = (label: string, id: string, input: HTMLElement) => {
      input.id = id;
      return el('div', { class: 'setting' }, el('label', { for: id }, label), input);
    };
    const slider = (key: 'volume' | 'mouse' | 'shake', low: number, high: number) => {
      const input = el('input', { type: 'range', min: low, max: high, step: 0.05, value: s[key] });
      input.oninput = () => { s[key] = input.valueAsNumber; changed(); };
      return input;
    };
    const tick = (key: 'flashes' | 'largeText') => {
      const input = el('input', { type: 'checkbox', checked: s[key] });
      input.onchange = () => { s[key] = input.checked; changed(); };
      return input;
    };
    const quality = el('select', {}, ...([['auto', 'Automatic'], [0, 'Lowest'], [1, 'Low'], [2, 'Medium'], [3, 'High']] as const)
      .map(([value, label]) => el('option', { value, selected: s.quality === value }, label)));
    const touch = el('select', {}, ...([['auto', 'Automatic (phones)'], ['on', 'On'], ['off', 'Off']] as const)
      .map(([value, label]) => el('option', { value, selected: s.touch === value }, label)));
    touch.onchange = () => { s.touch = touch.value as Settings['touch']; changed(); };
    quality.onchange = () => { s.quality = quality.value === 'auto' ? 'auto' : (Number(quality.value) as Settings['quality']); changed(); };
    this.sub('settings', this.panel('Settings',
      row('Volume', 'volume', slider('volume', 0, 1)), row('Mouse speed', 'mouse', slider('mouse', ...MOUSE_RANGE)),
      row('Screen shake', 'shake', slider('shake', 0, 1)), row('Full-screen flashes', 'flashes', tick('flashes')),
      row('Larger text', 'large', tick('largeText')), row('Graphics quality', 'quality', quality), row('Touch controls', 'touch', touch),
      el('div', { class: 'row' }, button('Close', () => this.back(), true))));
  }

  credits(): void {
    this.sub('credits', this.panel('Credits',
      el('p', {}, 'Speech is read on your computer by vosk-browser (Apache 2.0, changed to keep its model in memory) with the Vosk small US English model (Apache 2.0) by Alpha Cephei.'),
      el('p', {}, '3D graphics use Three.js (MIT). The typeface is Grandstander (SIL Open Font License).'),
      el('p', {}, 'The islands, characters, spells and sounds were made for this game.'),
      el('p', {}, el('a', { href: 'credits.txt', target: '_blank', rel: 'noopener' }, 'Full licences')),
      el('div', { class: 'row' }, button('Close', () => this.back(), true))));
  }

  /** `lobby` leads back to the friends you played with. */
  result(w: Pick<World, 'phase' | 'time' | 'stats'> & { golem?: { boss: BossId } | null; boss?: BossId }, isNew: MixId[], lobby?: () => void): void {
    const boss = w.boss ?? w.golem?.boss ?? 'golem';
    const won = w.phase === 'won', seconds = Math.round(w.time), { casts, qualitySum, found } = w.stats;
    const stat = (name: string, value: string) => [el('dt', {}, name), el('dd', {}, value)];
    this.show('result', this.panel(won ? `${WINNER[boss]} falls` : `${WINNER[boss]} wins`,
      el('dl', { class: 'stats' },
        ...stat('Time', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`),
        ...stat('Casts', String(casts)),
        ...stat('Average accuracy', casts ? `${Math.round((qualitySum / casts) * 100)}%` : 'None')),
      el('p', {}, found.length
        ? `Changed spells you made: ${found.map(m => MIX_NAMES[m] + (isNew.includes(m) ? ' (new)' : '')).join(', ')}.`
        : `You made no changed spells. Try holding two different elements and ${mode.touch ? 'tapping Both' : 'pressing Space'}.`),
      !won && el('p', {}, lobby ? 'Help fallen friends between attacks, and draw the golem away from them.' : ADVICE[boss]),
      lobby ? el('div', { class: 'row' }, button('Back to the lobby', lobby, true), button('Spellbook', () => this.book()), button('Leave the game', this.act.leave))
        : el('div', { class: 'row' }, button('Try again', () => this.act.fightBoss(boss), true), button('Practice', () => this.act.practiseBoss(boss)), !this.plain && button('Change character', () => this.character('Fight as', () => this.act.fightBoss(boss))),
          button('Other bosses', () => this.bossMenu()), button('Spellbook', () => this.book()))));
  }

  private panel(heading: string, ...children: (Node | string | null | false)[]): HTMLElement {
    return el('div', { class: 'screen veil' },
      el('div', { class: 'panel', role: 'dialog', 'aria-modal': true, 'aria-label': heading, tabindex: -1 }, el('h2', {}, heading), ...children));
  }

  private show(name: Name, screen: HTMLElement) {
    this.open = name;
    this.from = null;
    this.screen = screen;
    this.root.replaceChildren(screen);
    (screen.querySelector<HTMLElement>('button.main') ?? screen).focus({ preventScroll: true });
    const panel = screen.querySelector('.panel');
    if (panel) panel.scrollTop = 0;
  }

  /** Opens a menu that leads back to the one it was opened from. */
  private sub(name: Name, screen: HTMLElement) {
    const from = this.open && this.screen ? { name: this.open, screen: this.screen } : null;
    this.show(name, screen);
    this.from = from;
  }

  /** Keeps Tab inside the open menu. The voice retry button counts where it is shown. */
  private keepFocus(e: KeyboardEvent) {
    const retry = this.open === 'title' || this.open === 'pause' || this.open === 'lobby' ? [...document.querySelectorAll<HTMLElement>('.hud-voice button:not([hidden])')] : [];
    const all = [...this.root.querySelectorAll<HTMLElement>('button, input, select, a'), ...retry];
    const now = document.activeElement as HTMLElement, last = all[all.length - 1];
    if (!all.length || (all.includes(now) && now !== (e.shiftKey ? all[0] : last))) return;
    e.preventDefault();
    (e.shiftKey ? last : all[0]).focus();
  }
}
