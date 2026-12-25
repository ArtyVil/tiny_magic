import type { Controls } from '../controls';
import { el } from './dom';

/** Whether the game is being played by touch. The words on screen change to match. */
export const mode = { touch: false };

/** A phone or tablet: a finger is the main pointer. */
export const isTouchDevice = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const STICK = 56, DEAD = 0.12;

/**
 * The controls drawn on screen for phones and tablets.
 * The left half is a floating joystick. The right half turns the view when dragged, or draws a rune when Rune is switched on.
 * Buttons: Cast and Both release spells, Dodge, Chant (hold), Rune (draw), and small Menu, Book and Full screen buttons.
 */
export class TouchPad {
  readonly root = el('div', { class: 'touchpad', hidden: true });
  private readonly base = el('div', { class: 'stick-base', hidden: true }, el('div', { class: 'stick-knob' }));
  private readonly knob = this.base.firstElementChild as HTMLElement;
  private readonly rune = el('button', { class: 'tbtn rune-btn', type: 'button' }, 'Rune');
  private drawing = false;
  private stickId: number | null = null;
  private lookId: number | null = null;
  private origin = { x: 0, y: 0 };
  private last = { x: 0, y: 0 };

  constructor(private readonly controls: Controls, act: { pause(): void; book(): void; page(): void }) {
    const left = el('div', { class: 'zone zone-move' }), right = el('div', { class: 'zone zone-look' });
    this.hold(left, {
      down: e => { this.stickId = e.pointerId; this.origin = { x: e.clientX, y: e.clientY }; this.base.style.left = `${e.clientX}px`; this.base.style.top = `${e.clientY}px`; this.base.hidden = false; this.stick(e); },
      move: e => this.stick(e),
      up: () => { this.stickId = null; this.base.hidden = true; this.knob.style.transform = ''; controls.move(0, 0); },
      id: () => this.stickId,
    });
    this.hold(right, {
      down: e => { this.lookId = e.pointerId; this.last = { x: e.clientX, y: e.clientY }; if (this.drawing) controls.beginStroke(); },
      move: e => {
        const dx = e.clientX - this.last.x, dy = e.clientY - this.last.y;
        this.last = { x: e.clientX, y: e.clientY };
        if (this.drawing) controls.dragStroke(dx, dy);
        else controls.turn(dx, dy);
      },
      up: () => { this.lookId = null; if (this.drawing) controls.endStroke(); },
      id: () => this.lookId,
    });

    this.rune.addEventListener('click', () => this.setDrawing(!this.drawing));
    const press = (label: string, cls: string, down: () => void, up?: () => void) => {
      const b = el('button', { class: `tbtn ${cls}`, type: 'button' }, label);
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('down'); down(); });
      const end = () => { if (b.classList.contains('down')) { b.classList.remove('down'); up?.(); } };
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      return b;
    };
    const small = (label: string, label2: string, fn: () => void) => {
      const b = el('button', { class: 'tbtn small', type: 'button', 'aria-label': label2 }, label);
      b.addEventListener('click', fn);
      return b;
    };
    const buttons = el('div', { class: 'buttons' },
      press('Cast', 'cast', () => controls.cast(), () => controls.castEnd()),
      press('Both', 'both', () => controls.castAll()),
      press('Dodge', 'dodge', () => controls.dive()),
      press('Chant', 'chant', () => controls.chant(true), () => controls.chant(false)),
      this.rune);
    const top = el('div', { class: 'top-buttons' },
      small('Menu', 'Pause menu', act.pause), small('Book', 'Spellbook', act.book), small('Spells', 'More spells', act.page),
      small('Full', 'Full screen', () => void goFullscreen()));
    const turn = el('div', { class: 'turn' }, el('div', {}, el('b', {}, 'Turn your phone sideways'), el('p', {}, 'The game plays best in landscape.')));
    this.root.append(left, right, this.base, buttons, top, turn);
  }

  /** Shows or hides the pad. */
  set enabled(on: boolean) {
    mode.touch = on;
    this.controls.touch = on;
    this.root.hidden = !on;
    document.documentElement.classList.toggle('touch', on);
    if (!on) this.setDrawing(false);
  }

  /** Whether the pad is on. */
  get enabled(): boolean { return mode.touch; }

  /** Switches the right half between turning and drawing a rune. */
  setDrawing(on: boolean): void {
    this.drawing = on;
    this.rune.classList.toggle('on', on);
    this.root.classList.toggle('drawing', on);
  }

  private stick(e: PointerEvent) {
    const dx = e.clientX - this.origin.x, dy = e.clientY - this.origin.y, len = Math.hypot(dx, dy) || 1, k = Math.min(1, len / STICK);
    this.knob.style.transform = `translate(${(dx / len) * k * STICK}px, ${(dy / len) * k * STICK}px)`;
    const power = k < DEAD ? 0 : (k - DEAD) / (1 - DEAD);
    this.controls.move((dx / len) * power, (-dy / len) * power);
  }

  private hold(zone: HTMLElement, h: { down(e: PointerEvent): void; move(e: PointerEvent): void; up(): void; id(): number | null }) {
    zone.addEventListener('pointerdown', e => { e.preventDefault(); if (h.id() !== null) return; zone.setPointerCapture(e.pointerId); h.down(e); });
    zone.addEventListener('pointermove', e => { if (e.pointerId === h.id()) h.move(e); });
    const end = (e: PointerEvent) => { if (e.pointerId === h.id()) h.up(); };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }
}

/** Fills the screen and turns it sideways, where the browser allows. Both need a tap to ask. */
export async function goFullscreen(): Promise<void> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    await (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.('landscape');
  } catch { /* the browser said no; the game still works */ }
}
