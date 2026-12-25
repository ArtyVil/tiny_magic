import { readCasts, type Casts } from '../casting/rapid';
import { readBuild, type Build } from '../game/loadout';
import type { Tuning } from '../game/specials';
import { MIX_IDS, type MixId } from '../spells';

export interface Settings { volume: number; /** The music, and the sounds of the place itself. */ music: number; around: number; mouse: number; shake: number; flashes: boolean; quality: 'auto' | 0 | 1 | 2 | 3; largeText: boolean; /** Touch controls: on a phone by default. */ touch: 'auto' | 'on' | 'off' }
/** `found` is the mixed spells this player has made, `build` the character and elements they chose last, `run` their best lantern run in seconds, and `casts` how often each spell has worked. */
export interface Saved { settings: Settings; found: MixId[]; build: Build | null; run: number | null; casts: Casts }

const KEY = 'tiny-magic', NAME_KEY = 'tiny-magic-name', PLACE_KEY = 'tiny-magic-place', ACCOUNT_KEY = 'tiny-magic-account';
export const DEFAULTS: Settings = { volume: 0.6, music: 0.6, around: 0.6, mouse: 1, shake: 1, flashes: true, quality: 'auto', largeText: false, touch: 'auto' };
export const MOUSE_RANGE = [0.2, 3] as const;

/** The browser may refuse even to hand over its storage. */
export function browserStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

/** Everyone with an account has a place of their own, beside the one for playing without. */
const placeOf = (account?: string) => (account ? `${KEY}:${account}` : KEY);

export function loadStore(storage = browserStorage(), account?: string): Saved {
  let data: unknown = null;
  try { data = JSON.parse(storage?.getItem(placeOf(account)) ?? 'null'); } catch { /* start fresh */ }
  return readSaved(data);
}

/** Reads what was saved here or with an account. Anything missing or damaged falls back to its default. */
export function readSaved(v: unknown): Saved {
  const data = v as { settings?: Partial<Record<keyof Settings, unknown>>; found?: unknown; build?: unknown; run?: unknown; casts?: unknown } | null;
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
    casts: readCasts(data?.casts),
  };
}

export function saveStore(data: Saved, storage = browserStorage(), account?: string): void {
  try { storage?.setItem(placeOf(account), JSON.stringify(data)); } catch { /* play on without saving */ }
}

export function dropStore(account: string, storage = browserStorage()): void { try { storage?.removeItem(placeOf(account)); } catch { /* nothing was kept */ } }

/** Whose progress this browser plays with, so that it is there before the network answers and without it. */
export interface Kept {
  id: string; name: string; admin: boolean;
  /** What this admin may do. */
  can: string[];
  /** The characters that only this admin can play. */
  specials: { character: string; tuning: Tuning }[];
  /** Something here hasn't reached the account yet. */
  unsent: boolean;
}
export function loadKept(storage = browserStorage()): Kept | null {
  try {
    const k = JSON.parse(storage?.getItem(ACCOUNT_KEY) ?? 'null');
    if (typeof k?.id !== 'string' || typeof k.name !== 'string') return null;
    return { id: k.id, name: k.name, admin: k.admin === true, can: Array.isArray(k.can) ? k.can : [], specials: Array.isArray(k.specials) ? k.specials : [], unsent: k.unsent === true };
  } catch { return null; }
}
export function saveKept(kept: Kept | null, storage = browserStorage()): void {
  try { if (kept) storage?.setItem(ACCOUNT_KEY, JSON.stringify(kept)); else storage?.removeItem(ACCOUNT_KEY); } catch { /* it won't survive a reload */ }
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
