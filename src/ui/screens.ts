import type { World } from '../game/world';
import { MIX_IDS, MIX_NAMES, MIX_PAIRS, SPELLS, nameOf, type MixId, type SpellId } from '../spells';
import { cssColor } from '../view/spell-colors';
import { el, runeIcon } from './dom';
import { MOUSE_RANGE, type Saved, type Settings } from './store';

const SPELL_TEXT: Record<SpellId, string> = {
  fire: 'Explodes on impact, then burns.', stone: 'Blocks what comes from the front for 5 seconds.',
  wind: 'Pushes the golem back and turns rocks around.', frost: 'Slows the golem for 4 seconds and stops a charge.',
  storm: 'Hits at once and stops an attack being prepared.',
};
const MIX_TEXT: Record<MixId, string> = {
  steam: 'Hides you, so attacks miss more.', lavawall: 'A wall that burns what touches it.', firewhirl: 'A column of fire that moves forward.',
  blast: 'A large explosion right in front of you.', icewall: 'A wall that slows the golem and stops rocks.', blizzard: 'Slows and hurts everything in an area.',
  hail: 'Six small hits from above.', sandstorm: 'Pushes back and stops an attack.', rocks: 'Heavy damage in a marked circle, after a moment.',
  tornado: 'Pulls the golem in and holds it.',
};

export interface Actions {
  practise(): void;
  fight(): void;
  /** Goes back to the game that is running. */
  resume(): void;
  allowMicrophone(): Promise<boolean>;
  change(settings: Settings): void;
}
type Name = 'title' | 'pause' | 'microphone' | 'result' | 'book' | 'settings' | 'credits';

const button = (label: string, act: () => void, main = false) => el('button', { type: 'button', class: main ? 'main' : '', onclick: act }, label);

/** The menus. One is open at a time, and Esc goes back. */
export class Screens {
  readonly root = el('div');
  open: Name | null = null;
  /** The menu that Close and Esc lead back to, if this one was opened from another. */
  private from: { name: Name; screen: HTMLElement } | null = null;
  private screen: HTMLElement | null = null;

  constructor(private readonly act: Actions, private readonly saved: Saved) {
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
    else if (this.open !== 'title' && this.open !== 'result') this.act.resume();
  }

  title(): void {
    const screen = el('div', { class: 'screen title', role: 'dialog', 'aria-label': 'Tiny Magic', tabindex: -1 }, el('div', {},
      el('h1', {}, 'Tiny', el('br'), 'Magic'),
      el('p', {}, 'Speak a chant or draw a rune. The better you cast it, the likelier it is to work.'),
      el('div', { class: 'row' }, button('Start practice', this.act.practise, true), button('Skip to the fight', this.act.fight)),
      el('div', { class: 'row' }, button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Credits', () => this.credits())),
    ));
    this.show('title', screen);
  }

  pause(): void {
    this.show('pause', this.panel('Paused',
      el('p', {}, 'W A S D to move, Shift to dodge. Hold E and speak a chant, or hold the right mouse button and draw a rune. The staff holds two spells. Click to release the first, or press Space to release both at once.'),
      el('div', { class: 'row' }, button('Resume', this.act.resume, true), button('Spellbook', () => this.book()), button('Settings', () => this.settings())),
      el('div', { class: 'row' }, button('Back to practice', this.act.practise), button('Restart the fight', this.act.fight)),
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
    const { found } = this.saved;
    const panel = this.panel('Spellbook',
      el('p', {}, 'Say the chant, or draw the rune in one stroke. Start with “great”, or draw taller than half the screen, for a stronger spell that takes a second longer.'),
      el('h3', {}, 'Spells'),
      el('ul', { class: 'book' }, ...SPELLS.map(s => el('li', { style: `--spell:${cssColor(s.id)}` }, runeIcon(s.rune),
        el('span', {}, el('b', {}, s.name), ` ${s.chant.join(' ')}`, el('small', {}, SPELL_TEXT[s.id]))))),
      el('h3', {}, `Changed spells, ${found.length} of ${MIX_IDS.length} found`),
      el('p', {}, 'Swap a word for one from another spell, and the two may mix.'),
      el('ul', { class: 'book' }, ...MIX_IDS.map(m => found.includes(m)
        ? el('li', { class: 'mix', style: `--spell:${cssColor(m)}` }, el('span', {}, el('b', {}, MIX_NAMES[m]), ` ${MIX_PAIRS[m].map(nameOf).join(' and ')}`, el('small', {}, MIX_TEXT[m])))
        : el('li', { class: 'mix unknown' }, 'Not found yet'))),
      el('div', { class: 'row' }, button('Close', () => this.back(), true)));
    panel.firstElementChild!.classList.add('wide');
    this.sub('book', panel);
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
    quality.onchange = () => { s.quality = quality.value === 'auto' ? 'auto' : (Number(quality.value) as Settings['quality']); changed(); };
    this.sub('settings', this.panel('Settings',
      row('Volume', 'volume', slider('volume', 0, 1)), row('Mouse speed', 'mouse', slider('mouse', ...MOUSE_RANGE)),
      row('Screen shake', 'shake', slider('shake', 0, 1)), row('Full-screen flashes', 'flashes', tick('flashes')),
      row('Larger text', 'large', tick('largeText')), row('Graphics quality', 'quality', quality),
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

  result(w: World, isNew: MixId[]): void {
    const won = w.phase === 'won', seconds = Math.round(w.time), { casts, qualitySum, found } = w.stats;
    const stat = (name: string, value: string) => [el('dt', {}, name), el('dd', {}, value)];
    this.show('result', this.panel(won ? 'The golem falls' : 'The golem wins',
      el('dl', { class: 'stats' },
        ...stat('Time', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`),
        ...stat('Casts', String(casts)),
        ...stat('Average accuracy', casts ? `${Math.round((qualitySum / casts) * 100)}%` : 'None')),
      el('p', {}, found.length
        ? `Changed spells you made: ${found.map(m => MIX_NAMES[m] + (isNew.includes(m) ? ' (new)' : '')).join(', ')}.`
        : 'You made no changed spells. Try swapping one word of a chant for a word from another spell.'),
      !won && el('p', {}, 'Every attack has a warning. Keep a Shield ready, or dodge as it strikes.'),
      el('div', { class: 'row' }, button('Try again', this.act.fight, true), button('Practice', this.act.practise), button('Spellbook', () => this.book()))));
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
    const retry = this.open === 'title' || this.open === 'pause' ? [...document.querySelectorAll<HTMLElement>('.hud-voice button:not([hidden])')] : [];
    const all = [...this.root.querySelectorAll<HTMLElement>('button, input, select, a'), ...retry];
    const now = document.activeElement as HTMLElement, last = all[all.length - 1];
    if (!all.length || (all.includes(now) && now !== (e.shiftKey ? all[0] : last))) return;
    e.preventDefault();
    (e.shiftKey ? last : all[0]).focus();
  }
}
