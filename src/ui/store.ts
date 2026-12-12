import { MIX_IDS, type MixId } from '../spells';

export interface Settings { volume: number; mouse: number; shake: number; flashes: boolean; quality: 'auto' | 0 | 1 | 2 | 3; largeText: boolean }
export interface Saved { settings: Settings; found: MixId[] }

const KEY = 'tiny-magic';
export const DEFAULTS: Settings = { volume: 0.6, mouse: 1, shake: 1, flashes: true, quality: 'auto', largeText: false };
export const MOUSE_RANGE = [0.2, 3] as const;

/** The browser may refuse even to hand over its storage. */
function browserStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

/** Reads what was saved. Anything missing or damaged falls back to its default. */
export function loadStore(storage = browserStorage()): Saved {
  let data: { settings?: Partial<Record<keyof Settings, unknown>>; found?: unknown } | null = null;
  try { data = JSON.parse(storage?.getItem(KEY) ?? 'null'); } catch { /* start fresh */ }
  const s = data?.settings ?? {}, d = DEFAULTS;
  const number = (v: unknown, low: number, high: number, normal: number) =>
    (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : normal);
  const yes = (v: unknown, normal: boolean) => (typeof v === 'boolean' ? v : normal);
  const found = Array.isArray(data?.found) ? (data.found as unknown[]) : [];
  return {
    settings: {
      volume: number(s.volume, 0, 1, d.volume), mouse: number(s.mouse, ...MOUSE_RANGE, d.mouse), shake: number(s.shake, 0, 1, d.shake),
      flashes: yes(s.flashes, d.flashes), largeText: yes(s.largeText, d.largeText),
      quality: ([0, 1, 2, 3] as unknown[]).includes(s.quality) ? (s.quality as Settings['quality']) : 'auto',
    },
    found: MIX_IDS.filter(m => found.includes(m)),
  };
}

export function saveStore(data: Saved, storage = browserStorage()): void {
  try { storage?.setItem(KEY, JSON.stringify(data)); } catch { /* play on without saving */ }
}
