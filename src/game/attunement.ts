import type { ElementId } from '../spells';

/** What choosing an element does to a wizard. Numbers are changes: 0.08 is 8% more. */
export interface Trait {
  gives: string; takes: string;
  power?: number; health?: number; speed?: number; recharge?: number; cost?: number; regen?: number; cooldown?: number;
  /** Extra time the wizard's slows last, and health regained each second. */
  slow?: number; mend?: number;
  /** Attacks of these elements hurt the wizard less, and of these more. */
  resists: [ElementId, ElementId]; fears: [ElementId, ElementId];
  /** What its spells are good for, in attack and in defence, and what they leave on a boss. */
  attack: string; defence: string; status: string;
  /** What it adds to a character's own spells: to one that strikes the boss, and to one that helps. */
  strike: string; aid: string;
}

export const TRAITS: Record<ElementId, Trait> = {
  fire: {
    gives: 'Spells are 8% stronger', takes: '8 less health', power: 0.08, health: -8, resists: ['frost', 'nature'], fears: ['water', 'wind'],
    attack: 'Burst damage that keeps burning', defence: 'A phoenix that gets you back up', status: 'Burning: 2 damage a second. Water puts it out.',
    strike: 'burns the boss for 2 seconds', aid: 'your next spell hits 15% harder',
  },
  stone: {
    gives: '15 more health', takes: '6% slower on your feet', health: 15, speed: -0.06, resists: ['fire', 'storm'], fears: ['water', 'nature'],
    attack: 'Heavy hits that crack and trip', defence: 'Shields and walls', status: 'Cracked stoneskin, and attacks broken off',
    strike: 'hits 12% harder', aid: 'a ward that takes 8 damage for you',
  },
  wind: {
    gives: '10% faster on your feet, and cooldowns are 10% shorter', takes: 'Spells are 3% weaker', speed: 0.1, cooldown: -0.1, power: -0.03, resists: ['stone', 'nature'], fears: ['storm', 'frost'],
    attack: 'Pushes, and turns rocks around', defence: 'Speed and more dodges', status: 'Pushed back',
    strike: 'pushes the boss back', aid: '20% more speed for 3 seconds',
  },
  frost: {
    gives: 'Your slows last 25% longer', takes: 'The staff recharges 6% slower', slow: 0.25, recharge: 0.06, resists: ['frost', 'wind'], fears: ['fire', 'stone'],
    attack: 'Slows, then shatters', defence: 'A snowman that draws attacks', status: 'Slowed: moves and attacks at half speed',
    strike: 'slows the boss for 1.5 seconds', aid: 'slows a boss that is close for 1.5 seconds',
  },
  storm: {
    gives: 'The staff recharges 8% faster', takes: 'Spells cost 10% more mana', recharge: -0.08, cost: 0.1, resists: ['wind', 'water'], fears: ['stone', 'nature'],
    attack: 'Instant hits that break attacks off', defence: 'Stops a blow before it lands', status: 'Attack broken off',
    strike: 'a spark of lightning for 2 damage', aid: 'the staff is ready 0.8 seconds sooner',
  },
  water: {
    gives: 'Mana returns 20% faster, and 6 more health', takes: 'Spells are 4% weaker', regen: 0.2, health: 6, power: -0.04, resists: ['fire', 'stone'], fears: ['storm', 'frost'],
    attack: 'Waves that wash shots away', defence: 'Bubbles', status: 'Soaked: lightning hits harder, slows last longer, fire cannot burn',
    strike: 'soaks the boss for 2 seconds', aid: 'gives back 8 mana',
  },
  nature: {
    gives: 'You heal 0.2 health a second', takes: 'Spells are 3% weaker, and cooldowns are 10% longer', mend: 0.2, cooldown: 0.1, power: -0.03, resists: ['storm', 'water'], fears: ['fire', 'wind'],
    attack: 'Roots and thorns that hold', defence: 'Healing', status: 'Rooted: cannot walk or charge',
    strike: 'heals you for 2', aid: 'heals you for 3',
  },
};
/** How much less or more a blow hurts, for each of a wizard's elements that resists or fears it. */
export const GUARD = 0.12;
/** What the character's favoured elements gain, and what the strained one loses in strength and costs in mana. */
export const FAVOURED = 0.1, STRAINED = -0.1, STRAINED_COST = 0.2;

export type HarmonyId = 'wildflame' | 'permafrost' | 'conductor' | 'overgrown' | 'jetstream' | 'springtide' | 'finisher' | 'rampart';
export interface Harmony { id: HarmonyId; pair: [ElementId, ElementId]; name: string; text: string }
/** Pairs of elements that help each other. */
export const HARMONIES: Harmony[] = [
  { id: 'wildflame', pair: ['fire', 'wind'], name: 'Fanned flames', text: 'What you set alight burns half as long again.' },
  { id: 'permafrost', pair: ['frost', 'water'], name: 'Deep cold', text: 'Your slows last another 20% longer.' },
  { id: 'conductor', pair: ['storm', 'water'], name: 'Conductor', text: 'Your lightning hits a soaked boss another 15% harder.' },
  { id: 'overgrown', pair: ['nature', 'stone'], name: 'Old roots', text: 'You take 8% less damage.' },
  { id: 'jetstream', pair: ['storm', 'wind'], name: 'Jet stream', text: 'Your staff recharges another 8% faster.' },
  { id: 'springtide', pair: ['nature', 'water'], name: 'Spring tide', text: 'You receive 20% more healing.' },
  { id: 'finisher', pair: ['fire', 'storm'], name: 'Last spark', text: 'You hit 15% harder once the boss is below half health.' },
  { id: 'rampart', pair: ['frost', 'stone'], name: 'Rampart', text: 'Your Shields and walls last 30% longer.' },
];
/** Pairs that fight each other. Both elements cost more, but merging the two is worth more. */
export const CLASHES: [ElementId, ElementId][] = [['fire', 'water'], ['fire', 'frost'], ['stone', 'wind'], ['frost', 'nature'], ['stone', 'storm']];
export const CLASH_COST = 0.15, CLASH_MERGE = 1.25;

export type ConstellationId = 'tempest' | 'forge' | 'seasons' | 'peak' | 'stones' | 'rain' | 'aurora';
export interface Constellation { id: ConstellationId; elements: [ElementId, ElementId, ElementId]; name: string; text: string }
/** Seven sets of three with an attunement of their own. Every pair of elements is in exactly one, so no pair is a dead end. */
export const CONSTELLATIONS: Constellation[] = [
  { id: 'tempest', elements: ['fire', 'wind', 'storm'], name: 'The Tempest', text: 'Lightning strikes the boss for 6, and your staff is ready at once.' },
  { id: 'forge', elements: ['fire', 'stone', 'water'], name: 'The Forge', text: 'A ward of tempered steel takes the next 18 damage.' },
  { id: 'seasons', elements: ['fire', 'frost', 'nature'], name: 'The Four Seasons', text: 'Heals you for 10, slows the boss for 3 seconds and sets it alight.' },
  { id: 'peak', elements: ['stone', 'wind', 'frost'], name: 'The High Peak', text: 'A rockslide hits the boss for 14 and breaks off its attack.' },
  { id: 'stones', elements: ['stone', 'storm', 'nature'], name: 'The Standing Stones', text: 'Roots hold the boss for 2 seconds and tear at it for 10.' },
  { id: 'rain', elements: ['wind', 'water', 'nature'], name: 'The Spring Rain', text: 'Heals you and friends close by for 10, and thaws any chill.' },
  { id: 'aurora', elements: ['frost', 'storm', 'water'], name: 'The Polar Storm', text: 'Soaks and slows the boss for 3 seconds and strikes it for 6.' },
];

/** Letting go spells of all three elements within this long attunes a wizard. Then the chain rests. */
export const CHAIN_SECONDS = 14, CHAIN_RESTS = 8;
/** How long being attuned lasts, with a constellation and without one, and how much stronger it makes a spell. */
export const ATTUNED_SECONDS = 5, ATTUNED_PLAIN = 8, ATTUNED_POWER = 0.15;
