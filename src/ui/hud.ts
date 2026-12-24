import { mode } from './touch';
import { BOSSES } from '../game/bosses';
import type { BossId } from '../game/elements';
import type { CastScore, RetryReason } from '../casting/chant';
import { accuracyPower, type Outcome } from '../casting/odds';
import type { Point } from '../casting/rune';
import { distance, standing } from '../game/combat';
import { GOLEM_HEALTH } from '../game/golem';
import { HELP_RANGE, LONGEST_STREAK, PLAYER_HEALTH, READY_SECONDS, STAFF_SLOTS, type CastResult, type GameEvent, type World } from '../game/world';
import { ELEMENTS, SPELLS, SPELLS_EACH, isSpell, mixOf, nameOf, spellsOf, type Spell, type SpellId, type SpellKind } from '../spells';
import { cssColor } from '../view/spell-colors';
import { el, runeIcon } from './dom';
import { TeamHud, type Team } from './team-hud';

const SHOW_SECONDS = 3;
const RETRY_TEXT: Record<RetryReason, string> = {
  'no-words': 'I heard no spell words.',
  unclear: 'I couldn’t hear that clearly.',
  'too-noisy': 'There was too much background noise to judge that fairly.',
  'too-short': 'That stroke was too short to read.',
};
const ODDS_TEXT: Record<Outcome, string> = { work: 'Works', altered: 'Changes', weak: 'Weak', misfire: 'Misfires', fizzle: 'Fizzles' };
/** Things that happen without a cast, said in words so colour and sound are never the only sign. */
const NOTES: Record<string, string> = {
  blocked: 'Blocked', deflected: 'The rock turns around', interrupted: 'You stopped its attack',
  expired: 'A held spell faded', 'player-hit': 'You were hit',
  popped: 'Your bubble took the hit', reborn: 'The phoenix brings you back!', shattered: 'Shattered! Extra damage', grown: 'Your sprout grows into a tree',
};

const quoted = (words: string[]) => words.map(w => `“${w}”`).join(', ');
const percent = (v: number) => `${Math.round(v * 100 + 1e-6)}%`;

function outcomeText({ outcome, kind, score }: CastResult): string {
  const name = nameOf(kind!), great = score.kind === 'judged' && score.great;
  switch (outcome!) {
    case 'work': return `${great ? 'Great ' : ''}${name} is ready`;
    case 'weak': return `Weak ${name} is ready`;
    case 'altered': return `It changed into ${name}`;
    case 'misfire': return `Misfire! ${name} went off at your feet`;
    case 'fizzle': return 'Fizzled';
  }
}

/** What releasing both held spells would make, or null if they would stay two spells. */
function mergeOf(w: World): SpellKind | null {
  const [a, b] = w.staff;
  if (!a || !b || a.readyIn > 0 || b.readyIn > 0 || !isSpell(a.kind) || !isSpell(b.kind)) return null;
  return mixOf(a.kind, b.kind);
}
/** How much harder or softer a cast of this accuracy hits, in words. */
function strength(quality: number): string {
  const change = Math.round((accuracyPower(quality) - 1) * 100);
  return change ? `Hits ${Math.abs(change)}% ${change > 0 ? 'harder' : 'softer'}` : '';
}

/** Everything shown over the arena while playing. */
export class Hud {
  readonly root = el('div');
  /** Which spells have been cast in practice. */
  readonly learned = new Set<SpellId>();
  /** Whether the screen may flash red when the player is hit. */
  flashes = true;
  /** Turns a spot in the arena into a spot on the screen, or null when it is out of sight. */
  project: ((x: number, y: number, z: number) => [number, number] | null) | null = null;

  private readonly health = el('i');
  private readonly foeHealth = el('i');
  private readonly healthText = el('b', { class: 'hp', 'data-testid': 'player-hp' });
  private readonly foeName = el('span', {}, 'Stone golem ');
  private readonly foeHealthText = el('b', { class: 'hp', 'data-testid': 'golem-hp' });
  private readonly foe = el('div', { class: 'hud hud-foe', 'data-hud': 'golem', 'data-testid': 'golem-health' }, this.foeName, this.foeHealthText, el('div', { class: 'bar' }, this.foeHealth));
  /** Damage not yet shown as a floating number, so a burn or a long spell adds up to one number. */
  private readonly damage = {
    you: { last: PLAYER_HEALTH, pending: 0, age: 0, quiet: 0, world: null as World | null },
    foe: { last: GOLEM_HEALTH, pending: 0, age: 0, quiet: 0, world: null as World | null },
  };
  /** One row for each spell the staff can hold. The top one is released first. */
  private readonly slots = Array.from({ length: STAFF_SLOTS }, () => {
    const name = el('span'), left = el('small'), time = el('i');
    return { name, left, time, root: el('div', { class: 'slot', 'data-testid': 'slot' }, name, left, el('div', { class: 'time' }, time)) };
  });
  private readonly readyHint = el('p');
  /** Fills up with each accurate cast in a row. */
  private readonly streakText = el('span');
  private readonly streak = el('div', { class: 'streak', 'data-testid': 'streak' }, this.streakText, ...Array.from({ length: LONGEST_STREAK }, () => el('i')));
  private readonly ready = el('div', { class: 'hud hud-ready', 'data-hud': 'ready' }, this.streak, ...this.slots.map(s => s.root), this.readyHint);
  private readonly cast = el('div', { class: 'hud hud-cast', 'data-hud': 'cast', 'data-testid': 'cast', role: 'status' });
  private readonly lessons = el('ul');
  private readonly lessonHint = el('p');
  private readonly lessonTitle = el('span');
  /** Which spell of every element the list shows: the first, second or third. */
  private page = 0;
  private readonly practice = el('div', { class: 'hud hud-lessons', 'data-hud': 'lessons' }, this.lessonTitle, this.lessons, this.lessonHint);
  private readonly runes = el('div', { class: 'hud hud-runes' });
  private readonly friends = new TeamHud();
  private readonly stroke = el('canvas', { id: 'stroke' });
  private readonly flash = el('div', { id: 'flash' });
  private readonly pen = this.stroke.getContext('2d')!;
  private castLeft = 0;
  private flashLeft = 0;
  private drewStroke = false;

  /** `online` is for playing with friends. */
  constructor(private readonly online = false) {
    const you = el('div', { class: 'hud hud-you', 'data-hud': 'you' }, 'You ', this.healthText, el('div', { class: 'bar five' }, this.health));
    this.runes.append(...ELEMENTS.map(e => el('div', {}, ...spellsOf(e.id).map(s => el('span', { style: `--spell:${cssColor(s.id)}` }, runeIcon(s.rune), s.name)))));
    this.root.append(this.flash, this.stroke, you, this.foe, el('div', { class: 'hud hud-aim' }), this.runes, this.practice, this.ready, this.cast);
    if (online) this.root.append(this.friends.root);
    this.cast.hidden = this.runes.hidden = true;
    this.showLessons();
  }

  /** Shows the next spell of every element. */
  turnPage(): void {
    this.page = (this.page + 1) % SPELLS_EACH;
    this.showLessons();
  }

  private titleLessons(practising: boolean) {
    const at = `${this.page + 1} of ${SPELLS_EACH}`, more = mode.touch ? '' : ', Q for more', text = practising ? `Lesson ${at}${more}` : `Spells ${at}${more}`;
    if (this.lessonTitle.textContent !== text) this.lessonTitle.textContent = text;
  }

  /** Called every frame. */
  update(w: World, stroke: Point[], dt: number, waiting: CastScore | null = null, team: Team | null = null): void {
    this.health.style.transform = `scaleX(${w.player.hp / PLAYER_HEALTH})`;
    this.foe.hidden = w.phase === 'practice';
    const g = w.golem!;
    this.healthText.textContent = `${Math.ceil(w.player.hp)} / ${PLAYER_HEALTH}`;
    this.foeName.textContent = g.dummy ? 'Practice target ' : `${BOSSES[g.boss].name} `;
    this.foeHealthText.textContent = `${Math.ceil(g.hp)} / ${Math.round(g.maxHp)}`;
    this.showDamage('you', w, w.player.hp, dt, true);
    this.showDamage('foe', w, g.hp, dt, true);
    this.foeHealth.style.transform = `scaleX(${g.hp / g.maxHp})`;
    const practising = w.phase === 'practice';
    this.practice.hidden = w.phase !== 'practice' && w.phase !== 'fight';
    this.practice.classList.toggle('reminder', !practising);
    this.titleLessons(practising);
    this.showReady(w, waiting?.kind === 'judged' ? waiting : null);
    this.drawStroke(stroke);
    if (team) this.friends.update(w, team);
    if (this.castLeft > 0 && (this.castLeft -= dt) <= 0) this.cast.hidden = true;
    this.flashLeft = Math.max(0, this.flashLeft - dt * 2.5);
    this.flash.style.opacity = String(this.flashes ? this.flashLeft * 0.55 : 0);
  }

  /** Shows what was lost as a number that floats up from the health bar. */
  private showDamage(side: 'you' | 'foe', w: World, hp: number, dt: number, visible: boolean) {
    const d = this.damage[side];
    if (d.world !== w) Object.assign(d, { world: w, last: hp, pending: 0, age: 0, quiet: 0 }); // a new fight starts again
    if (hp < d.last) { d.pending += d.last - hp; d.quiet = 0; }
    d.last = hp;
    if (d.pending <= 0) return;
    d.age += dt;
    d.quiet += dt;
    if (d.quiet < 0.15 && d.age < 0.5) return;
    const amount = Math.round(d.pending);
    d.pending = d.age = d.quiet = 0;
    if (!visible || amount < 1) return;
    const pop = el('span', { class: `hud hud-damage ${side}`, 'data-testid': 'damage' }, `${side === 'you' ? '-' : ''}${amount}`);
    // Like in an action game, the number appears over the head of whoever was hurt, a little off centre so they do not stack.
    const who = side === 'foe' ? w.golem! : w.player, high = side === 'you' ? 2.4 : w.golem!.dummy ? 2.4 : ({ golem: 3.6, dragon: 5, titan: 4.6, roc: 5.2, tree: 4.8, kraken: 4.6 })[w.golem!.boss];
    const spot = this.project?.(who.x, high, who.z);
    if (!spot) return;
    pop.style.left = `${spot[0] + (Math.random() - 0.5) * 70}px`;
    pop.style.top = `${spot[1] - Math.random() * 30}px`;
    pop.addEventListener('animationend', () => pop.remove());
    this.root.append(pop);
  }

  react(events: GameEvent[], w: World): void {
    for (const e of events) {
      if (e.type === 'down' || e.type === 'revived') this.news(e, w);
      if (e.type === 'combo') {
        const name = (id: unknown) => w.players.find(p => p.id === id)?.name || 'A friend';
        this.note(`Team combo! ${nameOf(e.kind as SpellKind)}, from ${name(e.with)} and ${name(e.by)}`);
      }
      if (e.type === 'cracked') this.note('Its stoneskin cracks! Hit it now');
      if (e.type === 'marked') this.note('Thunder marks! Step out of the rings');
      if (e.type === 'planted') this.note('Saplings! Walk over them before they heal it');
      if (e.type === 'tide') this.note('High tide! Frost freezes it, and lightning runs through it');
      if (e.type === 'tidefrozen') this.note('The tide freezes and drains away');
      if (e.who !== undefined && e.who !== w.me) continue; // it happened to a friend
      if (e.type === 'merge') this.note(`Your spells merge into ${nameOf(e.kind as SpellKind)}`);
      if (e.type === 'chilled') this.note('Chilled. One more blow freezes you');
      if (e.type === 'frozen') this.note('Frozen! You cannot cast for 2 seconds');
      if (e.type === 'player-hit') this.flashLeft = 1;
      if (e.type === 'golem-hit' && !e.steady && this.castLeft <= 1 && (e.scale as number) !== 1) this.note((e.scale as number) > 1 ? 'Weak to that! Extra damage' : 'It resists that element');
      else if (e.type === 'golem-hit' && e.armored && !e.steady && this.castLeft <= 1) this.note('Stoneskin takes the edge off. Turn a rock back at it');
      if (e.type === 'enrage') this.note(({ golem: 'The golem is furious!', dragon: 'The dragon roars with rage!', titan: 'The titan howls and the air freezes!', roc: 'The roc screams and the sky crackles!', tree: 'The tree groans and its roots writhe!', kraken: 'The kraken thrashes and the sea rises!' })[e.boss as BossId]);
      const said = NOTES[e.type];
      if (said && this.castLeft <= 1) this.note(said); // never cover a cast result that is still being read
    }
  }

  /** Says who has fallen and who is back. */
  private news(e: GameEvent, w: World) {
    const name = w.players.find(p => p.id === e.who)?.name ?? 'A friend', mine = e.who === w.me;
    if (this.castLeft > 1 && !mine) return;
    if (e.type === 'revived') this.note(mine ? 'You are back up' : `${name} is back up`);
    else if (!mine) this.note(`${name} is down`, 'Stand beside them to help them up.');
  }

  /** The words heard so far, while the chant is still being spoken. */
  listening(text: string): void {
    this.cast.replaceChildren(el('div', { class: 'chant' }, text || 'Listening…'));
    this.cast.hidden = false;
    this.castLeft = Infinity;
  }

  /** A short message in the same place as cast results. */
  note(...lines: string[]): void {
    this.cast.replaceChildren(...lines.map((line, i) => el('div', { class: i ? 'small' : 'headline' }, line)));
    this.cast.hidden = false;
    this.castLeft = SHOW_SECONDS;
  }

  clearCast(): void {
    this.cast.hidden = true;
    this.castLeft = 0;
  }

  showCast(result: CastResult, retriesInRow: number): void {
    const { score, odds, outcome, kind, replaced } = result;
    if (score.kind === 'retry') {
      const lines = [RETRY_TEXT[score.reason], 'That try cost nothing.'];
      if (retriesInRow >= 3) lines.push('Drawing may work better here. '+(mode.touch?'Switch on Rune and draw with a finger.':'Hold the right mouse button and draw a rune.')+'');
      return this.note(...lines);
    }
    if (!odds || !outcome) return;
    const spell = SPELLS.find(s => s.id === score.spell)!;
    const spoken = score.hits.length > 0, missed = spell.chant.filter((_, i) => spoken && !score.hits[i]);
    const details = [
      `Accuracy ${percent(score.quality)}`,
      outcome === 'work' || outcome === 'altered' ? strength(score.quality) : '',
      missed.length ? `Missed ${quoted(missed)}` : '',
      score.swapped.length ? `Heard ${quoted(score.swapped)} instead` : '',
      !spoken && score.mix ? 'Halfway between two runes' : '',
      replaced ? `It took the place of ${nameOf(replaced)}` : '',
    ].filter(Boolean);
    const shares = Object.entries(odds) as [Outcome, number][];
    this.cast.replaceChildren(
      ...(spoken ? [el('div', { class: 'chant' }, score.great && el('span', { class: 'hit' }, 'great'),
        ...spell.chant.map((word, i) => el('span', { class: score.hits[i] ? 'hit' : 'miss' }, word)))] : []),
      el('div', { class: 'headline' }, outcomeText(result)),
      el('div', { class: 'small' }, `${details.join('. ')}.`),
      el('div', { class: 'odds' }, ...shares.map(([name, share]) => el('i', { class: name, style: `flex:${share}` }))),
      el('div', { class: 'small' }, shares.map(([name, share]) => `${ODDS_TEXT[name]} ${percent(share)}`).join(', ')),
    );
    this.cast.style.setProperty('--spell', cssColor(outcome === 'altered' ? kind! : score.spell));
    this.cast.hidden = false;
    this.castLeft = SHOW_SECONDS;
    if (outcome === 'work' || outcome === 'weak') {
      this.learned.add(score.spell);
      const lesson = this.lesson();
      if (lesson.some(s => s.id === score.spell) && lesson.every(s => this.learned.has(s.id)) && this.page < SPELLS_EACH - 1) this.page++;
      this.showLessons();
    }
  }

  private showReady(w: World, waiting: Extract<CastScore, { kind: 'judged' }> | null) {
    const set = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
    this.slots.forEach(({ root, name, left, time }, i) => {
      const s = w.staff[i];
      root.classList.toggle('empty', !s);
      root.style.setProperty('--spell', s ? cssColor(s.kind) : 'transparent');
      set(name, s ? `${s.weak ? 'Weak ' : s.great ? 'Great ' : ''}${nameOf(s.kind)}` : 'Empty');
      set(left, !s ? '' : s.readyIn > 0 ? 'Gathering' : `${Math.ceil(s.left)} s`);
      time.style.transform = `scaleX(${s ? (s.readyIn > 0 ? 1 - s.readyIn : s.left / READY_SECONDS) : 0})`;
    });
    const run = w.player.streak;
    this.streak.hidden = !run;
    set(this.streakText, run >= LONGEST_STREAK ? 'Fastest recharge' : 'Faster recharge');
    [...this.streak.querySelectorAll('i')].forEach((pip, i) => pip.classList.toggle('on', i < run));
    set(this.readyHint, this.hint(w, waiting));
  }

  private hint(w: World, waiting: Extract<CastScore, { kind: 'judged' }> | null): string {
    const recharging = w.player.castPause > 0, near = w.players.find(p => p.down && p.id !== w.me && distance(p, w.player) <= HELP_RANGE);
    if (w.player.down) return 'You can’t cast while you are down';
    if (near && standing(w.player)) return `Stay close to ${near.name}`;
    if (waiting && recharging) return `${waiting.mix ? 'Changed spell' : nameOf(waiting.spell)} is next, when the staff has recharged`;
    const tap = mode.touch;
    if (w.staff.length > 1) {
      const mix = mergeOf(w), what = mix ? `merge them into ${nameOf(mix)}` : 'release both';
      return tap ? `Tap Cast to release the top one, Both to ${what}` : `Click to release the top one, Space to ${what}`;
    }
    if (w.staff.length) return recharging ? (tap ? 'Tap Cast to release. Staff is recharging…' : 'Click to release. Staff is recharging…') : tap ? 'Tap Cast to release, or cast another to hold both' : 'Click to release, or cast another to hold both';
    return recharging ? 'Staff is recharging…' : tap ? 'Hold Chant to speak, or tap Rune and draw' : 'Hold E to chant, or the right mouse button to draw';
  }

  /** The spells on the page that is showing, one for each element. */
  private lesson(): Spell[] { return ELEMENTS.map(e => spellsOf(e.id)[this.page]); }

  private showLessons() {
    this.lessons.replaceChildren(...this.lesson().map(s => {
      const done = this.learned.has(s.id);
      return el('li', { class: done ? 'done' : '', 'data-testid': 'lesson', style: `--spell:${cssColor(s.id)}` },
        runeIcon(s.rune), el('span', {}, s.name, done && el('span', { class: 'learned' }, ' ✓ Learned'), el('small', {}, s.chant.join(' '))));
    }));
    const all = SPELLS.every(s => this.learned.has(s.id)), known = all ? 'You know every spell.' : 'Cast each one: say the words or draw the shape.';
    this.lessonHint.textContent = this.online ? `${known} Press Enter when you are ready to fight.`
      : all ? `${known} Hold two different elements and press Space to merge them. Press Enter to fight.` : `${known} Press Enter to skip to the fight.`;
  }

  private drawStroke(stroke: Point[]) {
    const { stroke: canvas, pen } = this;
    this.runes.hidden = !stroke.length;
    if (!stroke.length && !this.drewStroke) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    pen.clearRect(0, 0, width, height);
    this.drewStroke = stroke.length > 0;
    if (!stroke.length) return;
    pen.lineCap = pen.lineJoin = 'round';
    pen.beginPath();
    for (const [x, y] of stroke) pen.lineTo(width / 2 + x, height / 2 + y);
    for (const [color, thick] of [['rgb(43 34 87 / 0.55)', 15], ['#ffc46b', 8], ['#fff1d0', 3]] as const) {
      pen.strokeStyle = color;
      pen.lineWidth = thick;
      pen.stroke();
    }
  }
}
