import { readBuild, type Build } from '../game/loadout';
import { MIX_IDS, type MixId } from '../spells';

export interface Settings { volume: number; /** The music, and the sounds of the place itself. */ music: number; around: number; mouse: number; shake: number; flashes: boolean; quality: 'auto' | 0 | 1 | 2 | 3; largeText: boolean; /** Touch controls: on a phone by default. */ touch: 'auto' | 'on' | 'off' }
/** `found` is the mixed spells this player has made, `build` the character and elements they chose last, and `run` their best lantern run in seconds. */
export interface Saved { settings: Settings; found: MixId[]; build: Build | null; run: number | null }

const KEY = 'tiny-magic', NAME_KEY = 'tiny-magic-name', PLACE_KEY = 'tiny-magic-place';
export const DEFAULTS: Settings = { volume: 0.6, music: 0.6, around: 0.6, mouse: 1, shake: 1, flashes: true, quality: 'auto', largeText: false, touch: 'auto' };
export const MOUSE_RANGE = [0.2, 3] as const;

/** The browser may refuse even to hand over its storage. */
function browserStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

/** Reads what was saved. Anything missing or damaged falls back to its default. */
export function loadStore(storage = browserStorage()): Saved {
  let data: { settings?: Partial<Record<keyof Settings, unknown>>; found?: unknown; build?: unknown; run?: unknown } | null = null;
  try { data = JSON.parse(storage?.getItem(KEY) ?? 'null'); } catch { /* start fresh */ }
  const s = data?.settings ?? {}, d = DEFAULTS;
  const number = (v: unknown, low: number, high: number, normal: number) =>
    (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : normal);
  const yes = (v: unknown, normal: boolean) => (typeof v === 'boolean' ? v : normal);
  const found = Array.isArray(data?.found) ? (data.found as unknown[]) : [];
  return {
    settings: {
      volume: number(s.volume, 0, 1, d.volume), music: number(s.music, 0, 1, d.music), around: number(s.around, 0, 1, d.around), mouse: number(s.mouse, ...MOUSE_RANGE, d.mouse), shake: number(s.shake, 0, 1, d.shake),
      flashes: yes(s.flashes, d.flashes), largeText: yes(s.largeText, d.largeText),
      touch: s.touch === 'on' || s.touch === 'off' ? s.touch : 'auto',
      quality: ([0, 1, 2, 3] as unknown[]).includes(s.quality) ? (s.quality as Settings['quality']) : 'auto',
    },
    found: MIX_IDS.filter(m => found.includes(m)),
    build: readBuild(data?.build),
    run: typeof data?.run === 'number' && data.run > 0 && data.run < 600 ? data.run : null,
  };
}

export function saveStore(data: Saved, storage = browserStorage()): void {
  try { storage?.setItem(KEY, JSON.stringify(data)); } catch { /* play on without saving */ }
}

/** The name shown to friends. */
export const loadName = (storage = browserStorage()): string => { try { return storage?.getItem(NAME_KEY) ?? ''; } catch { return ''; } };
export const saveName = (name: string, storage = browserStorage()): void => { try { storage?.setItem(NAME_KEY, name); } catch { /* ask again next time */ } };

/** The game with friends this tab is in, so reloading the page takes the same place back. */
export interface Place { code: string; key: string; name: string }
export function loadPlace(): Place | null {
  try { return JSON.parse(sessionStorage.getItem(PLACE_KEY) ?? 'null'); } catch { return null; }
}
export function savePlace(place: Place | null): void {
  try { if (place) sessionStorage.setItem(PLACE_KEY, JSON.stringify(place)); else sessionStorage.removeItem(PLACE_KEY); } catch { /* it won't survive a reload */ }
}
