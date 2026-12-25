import type { CastScore } from './chant';

type Judged = Extract<CastScore, { kind: 'judged' }>;

/** Accuracy that always works. */
const SURE = 0.9;

/** Picks which cast to keep while the wizard recharges. A worse one never replaces a good one. */
export const nextToCast = (waiting: Judged | null, made: Judged): Judged =>
  waiting && made.quality < SURE && made.quality < waiting.quality ? waiting : made;
