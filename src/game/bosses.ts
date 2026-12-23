import type { BossId } from './elements';

/** How a thrown volley looks and how many there are. `fan` is the angle between neighbours. */
export interface Volley { count: number; enraged: number; fan: number; look: 'rock' | 'fire' | 'ice' | 'feather' }
export interface Boss {
  id: BossId; name: string; health: number; story: string;
  /** The one rule that sets this boss apart from the others. */
  mechanic: { name: string; text: string };
  /** The attack names a player sees, each with its answer. */
  attacks: [string, string][];
  fight: {
    walk: number; rest: number; haste: number; chargeSpeed: number;
    hurt: { slam: number; throw: number; charge: number; breath: number };
    slam: number;
    breath: { range: number; half: number };
    volley: Volley;
    /** How it picks attacks: the chance of breath up close, and the chances of breath and a volley from afar (a charge is what is left). */
    picks: { closeBreath: number; farBreath: number; farVolley: number } | null;
  };
  /** The colour of its glow, and a short word for how it moves. */
  glow: number;
}

export const BOSSES: Record<BossId, Boss> = {
  golem: {
    id: 'golem', name: 'Stone golem', health: 280, glow: 0xff6a3d,
    mechanic: { name: 'Stoneskin', text: 'Its skin turns away 40% of every hit. Turn one of its rocks back at it with Wind to crack the skin: for 10 seconds it takes 25% extra damage. A Boulder cracks it for 5.' },
    story: 'A slow giant of rock. Fire and lightning hurt it and roots split it, but water and wind slide off it.',
    attacks: [['Slam', 'Dodge it, or hold a Shield. Lightning breaks it off.'], ['Rock throw', 'Wind turns the rock around. A Shield stops it.'], ['Charge', 'Frost or Thorn vines stop it. Dodge through it.']],
    fight: {
      walk: 2.2, rest: 3.3, haste: 1.25, chargeSpeed: 10, hurt: { slam: 20, throw: 20, charge: 20, breath: 0 }, slam: 4,
      breath: { range: 0, half: 0 }, volley: { count: 1, enraged: 1, fan: 0, look: 'rock' }, picks: null,
    },
  },
  dragon: {
    id: 'dragon', name: 'Fire dragon', health: 340, glow: 0xff5a14,
    mechanic: { name: 'Scorching heat', text: 'Anyone within a few steps of it burns, and it burns wider when enraged. Soak it with Water and the fire goes out for 5 seconds.' },
    story: 'A huge, angry dragon. Water and frost hurt it. Fire, which it breathes, barely scratches it, and plants burn up.',
    attacks: [
      ['Fire breath', 'A cone of fire. Surf, lightning or wind stops it while it builds. A Shield blocks it.'], ['Fireballs', 'Three fan out, five when it is enraged. Surf washes them away, wind turns them back.'],
      ['Tail sweep', 'A wide circle all around it. Dodge or Shield.'], ['Dive', 'It rushes across the arena. Frost stops it.'], ['Rage', 'Below half health it moves and attacks much faster.'],
    ],
    fight: {
      walk: 2.5, rest: 3.1, haste: 1.3, chargeSpeed: 11, hurt: { slam: 20, throw: 8, charge: 18, breath: 22 }, slam: 5.2,
      breath: { range: 11, half: 0.42 }, volley: { count: 3, enraged: 5, fan: 0.3, look: 'fire' }, picks: { closeBreath: 0.5, farBreath: 0.35, farVolley: 0.35 },
    },
  },
  titan: {
    id: 'titan', name: 'Frost titan', health: 520, glow: 0x7fe0ff,
    mechanic: { name: 'Frostbite', text: 'Each blow from it chills you. A second blow while chilled freezes you for 2 seconds, and a frozen wizard cannot cast or release. Dodge or Shield its attacks.' },
    story: 'A towering giant of ice, slow and heavy. Fire melts it and boulders crack it. Frost and water do little.',
    attacks: [
      ['Ground slam', 'The ground freezes in a wide ring. Dodge or Shield. Lightning breaks it off.'], ['Ice shards', 'Three fan out, five when it is enraged. Surf washes them away.'],
      ['Frost blast', 'A wide cone of freezing air. A Shield blocks it, and lightning, wind or Surf stops it while it builds.'], ['Avalanche rush', 'It charges slowly but hits hard. Dodge through it.'], ['Rage', 'Below half health it speeds up.'],
    ],
    fight: {
      walk: 1.9, rest: 4.2, haste: 1.25, chargeSpeed: 8.5, hurt: { slam: 20, throw: 8, charge: 18, breath: 15 }, slam: 4.8,
      breath: { range: 10, half: 0.5 }, volley: { count: 3, enraged: 5, fan: 0.4, look: 'ice' }, picks: { closeBreath: 0.4, farBreath: 0.25, farVolley: 0.4 },
    },
  },
  roc: {
    id: 'roc', name: 'Storm roc', health: 260, glow: 0xffe45c,
    mechanic: { name: 'Thunder marks', text: 'Every few seconds it marks a ring where each wizard stands. A bolt falls there 1.6 seconds later. Step out of the ring, or dodge as it lands.' },
    story: 'A giant bird of the thunderclouds, fast and hard to pin down. Wind and frost hurt it, and it shrugs off lightning.',
    attacks: [
      ['Lightning beam', 'A narrow, long bolt. A Shield blocks it, and wind, lightning or Surf stops it while it builds.'], ['Feather volley', 'Five fan out, seven when it is enraged. Surf washes them away.'],
      ['Wing gust', 'A wide blast all around it. Dodge or Shield.'], ['Dive', 'It plunges across the arena. Frost stops it.'], ['Rage', 'Below half health it is much quicker.'],
    ],
    fight: {
      walk: 3.0, rest: 3.4, haste: 1.25, chargeSpeed: 11, hurt: { slam: 12, throw: 5, charge: 16, breath: 18 }, slam: 5.5,
      breath: { range: 14, half: 0.18 }, volley: { count: 5, enraged: 7, fan: 0.2, look: 'feather' }, picks: { closeBreath: 0.5, farBreath: 0.3, farVolley: 0.35 },
    },
  },
};
