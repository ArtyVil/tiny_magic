import { elementsOf, type SpellKind } from '../spells';
import { ATTUNED_PLAIN, ATTUNED_POWER, ATTUNED_SECONDS, CHAIN_RESTS, CHAIN_SECONDS, type ConstellationId } from './attunement';
import { MOMENTUM, MOMENTUM_SECONDS, PATIENCE_EACH, PATIENCE_MOST } from './characters';
import { distance, heal, hurtGolem, interrupt, standing } from './combat';
import { alliesOf } from './duel';
import { ignite, root, slow, soak } from './effects';
import { loadout } from './loadout';
import { primed } from './weapons';
import { READY_SECONDS, type Player, type ReadySpell, type World } from './world';

/**
 * What helps a wizard for a while. Each holds the moment it ends, so nothing has to be counted down.
 * - momentum: Arlo has just dodged, and kindled: fire has warmed their hands. The next spell uses both up.
 * - attuned: all three elements were released in a row
 * - haste: faster on their feet
 * - lit: beside a Great lighthouse, and quick: inside a Still hour. They recharge faster.
 */
export type Boon = 'momentum' | 'kindled' | 'attuned' | 'haste' | 'lit' | 'quick';
export type Boons = Record<Boon, number>;
export const noBoons = (): Boons => ({ momentum: 0, kindled: 0, attuned: 0, haste: 0, lit: 0, quick: 0 });

const KINDLED = 0.15, LIT = 0.1;
/** Bonuses add up, and stop here. */
export const MOST_BONUS = 0.5;
export const HASTE = 1.2, QUICK = 1.4;

export const blessed = (w: Pick<World, 'time'>, p: Player, boon: Boon): boolean => p.until[boon] > w.time;
/** Gives a boon for this long. Having it already only makes it last until the later end. */
export function grant(w: World, p: Player, boon: Boon, seconds: number): void { p.until[boon] = Math.max(p.until[boon], w.time + seconds); }
/** Gives a ward that takes damage first. A bigger one replaces a smaller one, and they never add up. */
export function shield(p: Player, amount: number): void { p.ward = Math.max(p.ward, amount); }

/** How much stronger a spell is if it is let go now, as a share. */
export function bonusFor(w: World, p: Player, spell: ReadySpell): number {
  const kit = loadout(p.kit);
  if (!kit) return 0;
  const { until } = p, now = w.time;
  const patience = kit.character.id === 'sable' ? Math.min(PATIENCE_MOST, PATIENCE_EACH * (READY_SECONDS - spell.left)) : 0;
  return Math.min(MOST_BONUS, patience + (until.momentum > now ? MOMENTUM : 0) + (until.kindled > now ? KINDLED : 0) + (until.attuned > now ? ATTUNED_POWER : 0) + (until.lit > now ? LIT : 0));
}

/** Arlo's next spell after a dodge is stronger, and their next attack is a beam. */
export function dodged(w: World, p: Player): void {
  if (p.body) p.body.rootLeft = 0; // it tears a wizard out of vines
  if (loadout(p.kit)?.character.id !== 'arlo') return;
  grant(w, p, 'momentum', MOMENTUM_SECONDS);
  primed(w, p);
}

/** Counts the elements of a spell that was let go towards all three in a row. */
export function chainOn(w: World, p: Player, kind: SpellKind): void {
  const kit = loadout(p.kit), made = elementsOf(kind);
  if (!kit || !made.length || w.time < p.chainRests) return;
  if (w.time > p.chainUntil) p.chain = [];
  if (!p.chain.length) p.chainUntil = w.time + CHAIN_SECONDS;
  for (const e of made) if (kit.has[e] && !p.chain.includes(e)) p.chain.push(e);
  if (p.chain.length < 3) return;
  p.chain = [];
  p.chainRests = w.time + CHAIN_RESTS;
  grant(w, p, 'attuned', kit.constellation ? ATTUNED_SECONDS : ATTUNED_PLAIN);
  if (kit.constellation) SPECIAL[kit.constellation.id](w, p);
  w.events.push({ type: 'attuned', who: p.id, constellation: kit.constellation?.id ?? null });
}

const RAIN_RADIUS = 8;
/** What each constellation adds. None of it counts as a spell, so it can't start another chain. */
const SPECIAL: Record<ConstellationId, (w: World, p: Player) => void> = {
  tempest(w, p) { hurtGolem(w, 6, 'storm', false, p.id); p.castPause = 0; },
  forge(_, p) { shield(p, 18); },
  seasons(w, p) { heal(p, 10); slow(w, 3, p.id); ignite(w, 3, p.id); },
  peak(w, p) { hurtGolem(w, 14, 'quake', false, p.id); interrupt(w); },
  stones(w, p) { root(w, 2); hurtGolem(w, 10, 'nature', false, p.id); },
  rain(w, p) { for (const q of alliesOf(w, p.id)) if (standing(q) && distance(p, q) <= RAIN_RADIUS) { heal(q, 10); q.chill = 0; } },
  aurora(w, p) { soak(w, 3); slow(w, 3, p.id); hurtGolem(w, 6, 'storm', false, p.id); },
};
