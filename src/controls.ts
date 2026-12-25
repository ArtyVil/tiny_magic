import type { Point } from './casting/rune';
import type { Input } from './game/world';

/** Holding the button this long keeps the weapon going, so that a click lets go one spell and no more. */
const HOLD_MS = 250;
const LOOK = 0.0023, HIGHEST = 0.35, LOWEST = -0.5;
const MOVES: Record<string, [number, number]> = {
  KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

/** Turns the mouse and keyboard into game input. Only listens while the mouse is captured by the game. */
const LOCK_LIMIT_MS = 1500;

export class Controls {
  aim = 0;
  pitch = 0;
  /** Mouse speed, 1 is normal. */
  speed = 1;
  /** Called when the game should pause: Esc, a hidden tab or a lost window. */
  onPause: () => void = () => {};
  onBook: () => void = () => {};
  /** Shows the next page of spells. */
  onPage: () => void = () => {};
  onEnter: () => void = () => {};

  /** On a phone or tablet: no mouse to capture, so the touch pad drives the game instead. */
  touch = false;
  private touching = false;
  private stick: [number, number] = [0, 0];
  private held = new Set<string>();
  private dodge = false;
  private releasing = false;
  private releasingAll = false;
  /** When the attack button went down, or null, and whether F was pressed since the last look. */
  private firing: number | null = null;
  private struck = false;
  private stroke: Point[] | null = null;
  private chanting = false;
  private finishStroke: (s: Point[]) => void = () => {};
  private startChant = () => {};
  private stopChant: (cancelled: boolean) => void = () => {};

  constructor(private readonly canvas: HTMLCanvasElement) {
    document.addEventListener('keydown', e => this.keyDown(e));
    document.addEventListener('keyup', e => {
      this.held.delete(e.code);
      if (e.code === 'KeyE') this.endChant(false);
    });
    document.addEventListener('mousedown', e => {
      if (!this.active) return;
      if (e.button === 0) this.cast();
      if (e.button === 2 && !this.chanting) this.stroke = [[0, 0]];
    });
    document.addEventListener('mouseup', e => {
      if (e.button === 0) this.castEnd();
      if (e.button !== 2 || !this.stroke) return;
      const stroke = this.stroke;
      this.stroke = null;
      this.finishStroke(stroke);
    });
    document.addEventListener('mousemove', e => this.mouseMove(e));
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (!this.active) this.letGo(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.letGo(); });
    window.addEventListener('blur', () => this.letGo());
  }

  get active(): boolean { return this.touch ? this.touching : document.pointerLockElement === this.canvas; }

  /** Captures the mouse. Browsers refuse for about a second after Esc, so a refusal is tried once more. */
  async capture(): Promise<boolean> {
    if (this.touch) {
      this.touching = true;
      return true;
    }
    for (const wait of [0, 1300]) {
      if (wait) await new Promise(r => setTimeout(r, wait));
      if (await this.lock()) return true;
    }
    return false;
  }

  /** Asks for the mouse once. Some browsers answer only with an event, so the answer is always what actually happened. */
  private lock(): Promise<boolean> {
    if (this.active) return Promise.resolve(true);
    return new Promise(done => {
      const answer = () => {
        clearTimeout(timer);
        document.removeEventListener('pointerlockchange', answer);
        document.removeEventListener('pointerlockerror', answer);
        done(this.active);
      };
      const timer = setTimeout(answer, LOCK_LIMIT_MS);
      document.addEventListener('pointerlockchange', answer);
      document.addEventListener('pointerlockerror', answer);
      try {
        Promise.resolve(this.canvas.requestPointerLock()).catch(answer);
      } catch {
        answer();
      }
    });
  }

  /** Gives the mouse (or the touch pad) back, as a menu opens. */
  release(): void {
    this.touching = false;
    this.firing = null;
    this.stick = [0, 0];
    this.stroke = null;
    this.endChant(true);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** The joystick, each from -1 to 1. Forward is 1 on z. */
  move(x: number, z: number): void { this.stick = [x, z]; }
  /** Turns the view by a drag of this many pixels. */
  turn(dx: number, dy: number): void {
    this.aim += dx * LOOK * this.speed;
    this.pitch = Math.max(LOWEST, Math.min(HIGHEST, this.pitch - dy * LOOK * this.speed));
  }
  /** Lets go a spell, or attacks with the weapon. Kept down until `castEnd`, it goes on attacking. */
  cast(): void { if (this.active) { this.releasing = true; this.firing = performance.now(); } }
  castEnd(): void { this.firing = null; }
  castAll(): void { if (this.active) this.releasingAll = true; }
  dive(): void { if (this.active) this.dodge = true; }
  /** Starts or ends holding the chant. */
  chant(on: boolean): void {
    if (!this.active) return;
    if (on && !this.chanting && !this.stroke) {
      this.chanting = true;
      this.startChant();
    } else if (!on) this.endChant(false);
  }
  /** Draws a rune with a finger: begin, drag by pixels, then end to have it read. */
  beginStroke(): void { if (this.active && !this.chanting) this.stroke = [[0, 0]]; }
  dragStroke(dx: number, dy: number): void {
    if (!this.stroke) return;
    const [x, y] = this.stroke[this.stroke.length - 1];
    if (dx || dy) this.stroke.push([x + dx, y + dy]);
  }
  endStroke(): void {
    if (!this.stroke) return;
    const stroke = this.stroke;
    this.stroke = null;
    this.finishStroke(stroke);
  }

  /** What the player is doing now. Dodge and release are reported once per press. */
  read(): Input {
    let moveX = 0, moveZ = 0;
    for (const key of this.held) if (MOVES[key]) { moveX += MOVES[key][0]; moveZ += MOVES[key][1]; }
    const [sx, sz] = this.stick, still = Math.hypot(sx, sz) < 0.08;
    const strike = !this.stroke && (this.struck || this.held.has('KeyF') || (this.firing !== null && performance.now() - this.firing > HOLD_MS));
    const input = {
      moveX: still ? Math.sign(moveX) : sx, moveZ: still ? Math.sign(moveZ) : sz, aim: this.aim,
      dodge: this.dodge, release: this.releasing, releaseAll: this.releasingAll, strike, chanting: this.chanting, drawing: this.stroke !== null,
    };
    this.dodge = this.releasing = this.releasingAll = this.struck = false;
    return input;
  }

  onStroke(fn: (s: Point[]) => void): void { this.finishStroke = fn; }
  onChant(start: () => void, stop: (cancelled: boolean) => void): void { this.startChant = start; this.stopChant = stop; }
  /** The unfinished stroke, in pixels from the middle of the screen. */
  strokeSoFar(): Point[] { return this.stroke ?? []; }

  /** Drops everything being held, so nothing stays stuck, and asks for a pause. */
  letGo(): void {
    this.held.clear();
    this.stick = [0, 0];
    this.stroke = null;
    this.dodge = this.releasing = this.releasingAll = this.struck = false;
    this.firing = null;
    this.endChant(true);
    this.onPause();
  }

  private endChant(cancelled: boolean) {
    if (!this.chanting) return;
    this.chanting = false;
    this.stopChant(cancelled);
  }

  private keyDown(e: KeyboardEvent) {
    if (!this.active) return;
    if (e.code in MOVES || e.code === 'Tab' || e.code === 'Space' || e.code === 'Escape') e.preventDefault();
    if (e.repeat) return;
    this.held.add(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dodge = true;
    if (e.code === 'Space') this.releasingAll = true;
    if (e.code === 'Tab') this.onBook();
    if (e.code === 'KeyF') this.struck = true;
    if (e.code === 'KeyQ') this.onPage();
    if (e.code === 'Enter') this.onEnter();
    if (e.code === 'Escape') this.letGo();
    if (e.code === 'KeyE' && !this.stroke) {
      this.chanting = true;
      this.startChant();
    }
  }

  private mouseMove(e: MouseEvent) {
    if (!this.active) return;
    if (this.stroke) this.dragStroke(e.movementX, e.movementY);
    else this.turn(e.movementX, e.movementY);
  }
}
