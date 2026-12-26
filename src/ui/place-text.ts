import type { Drill, PlaceId } from '../game/places';

/** What to call each place, what it is, and what can be used there. The first tip is shown when a fight begins. */
export const PLACE_TEXT: Record<PlaceId, { name: string; story: string; tips: string[] }> = {
  training: {
    name: 'The Rune Garden', story: 'A meadow between windmills and round trees, where nobody gets hurt for long. Rings on the ground show 4, 8 and 12 steps.',
    tips: ['Stand on a plate at the left to make the target move or throw rocks.', 'The two star pools fill your mana and end every wait.', 'Touch a lamp at the edge to start the lantern run: reach all six as fast as you can.'],
  },
  duel: {
    name: 'The Circle of Blades', story: 'A green island high in a blue sky, for wizards who fight each other.',
    tips: ['Standing stones stop spells. Hold the star in the middle to recharge faster.', 'After 70 seconds a ring of fire closes in, until only the middle is safe.', 'With three or four, spells that find someone by themselves go for whoever they were sent at.'],
  },
  golem: {
    name: 'The Buried Hall', story: 'A thousand years of ivy, and a hole in the wall where the golem came in. Four columns still stand.',
    tips: ['Columns stop its rocks. Lead a charge into one, and it falls on the golem.'],
  },
  dragon: {
    name: 'The Elder’s Bones', story: 'A valley between tan cliffs, where the oldest dragon lay down. Two pools are left of its river.',
    tips: ['Stand in a pool, and it takes the dragon’s breath for you once. A Water spell fills it again.'],
  },
  titan: {
    name: 'The Last Hearth', story: 'A village built around one great fire. The titan put it out, but four braziers still burn.',
    tips: ['Nobody freezes near a burning brazier. Its blows put them out, and a Fire spell lights them again.'],
  },
  roc: {
    name: 'The Broken Stair', story: 'A stair to the sky that lightning broke long ago. The roc nests at the top.',
    tips: ['Beside a lit rod, its bolt goes into the rod and your staff recharges at once. A Lightning spell charges the rod again.'],
  },
  tree: {
    name: 'The Elder Roots', story: 'The oldest part of the wood, where the stars fall into wells.',
    tips: ['Star wells between the stones give mana. A Nature spell fills them again.'],
  },
  kraken: {
    name: 'The Drowned Rotunda', story: 'A temple the sea took back. Its keepers still hold their lamps.',
    tips: ['Stand on one of the three raised stones when the tide comes in, and you stay dry.'],
  },
};
export const DRILL_TEXT: Record<Drill, { name: string; note: string }> = {
  still: { name: 'Target stands still', note: 'The target stands still' },
  moving: { name: 'Target moves', note: 'The target starts to move. Lead your shots' },
  sparring: { name: 'Target throws rocks', note: 'The target throws rocks. Dodge them, block them or turn them around' },
};
