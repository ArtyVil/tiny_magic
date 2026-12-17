import type { Point } from './casting/rune';
import type { Input } from './game/world';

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
  onEnter: () => void = () => {};

  private held = new Set<string>();
  private dodge = false;
  private releasing = false;
  private releasingAll = false;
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
      if (e.button === 0) this.releasing = true;
      if (e.button === 2 && !this.chanting) this.stroke = [[0, 0]];
    });
    document.addEventListener('mouseup', e => {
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

  get active(): boolean { return document.pointerLockElement === this.canvas; }

  /** Captures the mouse. Browsers refuse for about a second after Esc, so a refusal is tried once more. */
  async capture(): Promise<boolean> {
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

  /** What the player is doing now. Dodge and release are reported once per press. */
  read(): Input {
    let moveX = 0, moveZ = 0;
    for (const key of this.held) if (MOVES[key]) { moveX += MOVES[key][0]; moveZ += MOVES[key][1]; }
    const input = {
      moveX: Math.sign(moveX), moveZ: Math.sign(moveZ), aim: this.aim,
      dodge: this.dodge, release: this.releasing, releaseAll: this.releasingAll, chanting: this.chanting, drawing: this.stroke !== null,
    };
    this.dodge = this.releasing = this.releasingAll = false;
    return input;
  }

  onStroke(fn: (s: Point[]) => void): void { this.finishStroke = fn; }
  onChant(start: () => void, stop: (cancelled: boolean) => void): void { this.startChant = start; this.stopChant = stop; }
  /** The unfinished stroke, in pixels from the middle of the screen. */
  strokeSoFar(): Point[] { return this.stroke ?? []; }

  /** Breaks off a chant or rune in progress, as when Lightning strikes in a duel. Nothing is cast. */
  cancel(): void {
    this.stroke = null;
    this.endChant(true);
  }

  /** Drops everything being held, so nothing stays stuck, and asks for a pause. */
  letGo(): void {
    this.held.clear();
    this.stroke = null;
    this.dodge = this.releasing = this.releasingAll = false;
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
    if (e.code === 'Enter') this.onEnter();
    if (e.code === 'Escape') this.letGo();
    if (e.code === 'KeyE' && !this.stroke) {
      this.chanting = true;
      this.startChant();
    }
  }

  private mouseMove(e: MouseEvent) {
    if (!this.active) return;
    if (this.stroke) {
      const [x, y] = this.stroke[this.stroke.length - 1];
      if (e.movementX || e.movementY) this.stroke.push([x + e.movementX, y + e.movementY]);
      return;
    }
    this.aim += e.movementX * LOOK * this.speed;
    this.pitch = Math.max(LOWEST, Math.min(HIGHEST, this.pitch - e.movementY * LOOK * this.speed));
  }
}
