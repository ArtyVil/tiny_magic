export type Outcome = 'work' | 'altered' | 'weak' | 'misfire' | 'fizzle';
export type Odds = Partial<Record<Outcome, number>>;

const between = (q: number, from: number, to: number, low: number, high: number) =>
  low + ((high - low) * (q - from)) / (to - from);

/** The chance of each outcome for a cast of this accuracy. `mixed` means a changed word or a mixed rune. */
export function oddsFor(quality: number, mixed: boolean): Odds {
  const q = Math.round(quality * 100) / 100;
  if (q >= 0.9) return mixed ? { altered: 1 } : { work: 1 };
  if (q < 0.3) return { fizzle: 1 };
  if (q < 0.6) {
    const good = between(q, 0.3, 0.6, 0.1, 0.5);
    return { [mixed ? 'altered' : 'work']: good, misfire: (1 - good) * 0.3, fizzle: (1 - good) * 0.7 };
  }
  const good = between(q, 0.6, 0.9, 0.6, 0.95);
  return mixed
    ? { altered: good + (1 - good) * 0.7, fizzle: (1 - good) * 0.3 }
    : { work: good, weak: (1 - good) * 0.7, fizzle: (1 - good) * 0.3 };
}

/** How hard a cast of this accuracy hits: 1 at 80%, up to a quarter more when perfect, and never less than 0.75. */
export const accuracyPower = (quality: number) => between(Math.min(1, Math.max(0.6, quality)), 0.6, 1, 0.75, 1.25);

/** Picks an outcome. `random` is in [0, 1). */
export function roll(odds: Odds, random: number): Outcome {
  const entries = Object.entries(odds) as [Outcome, number][];
  for (const [outcome, share] of entries) {
    if (random < share) return outcome;
    random -= share;
  }
  return entries[0][0];
}
