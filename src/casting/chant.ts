import { SIGNATURES, SPELLS, isSpell, mixOf, spellOf, type CastId, type Castable, type MixId } from '../spells';

/** One word from the recogniser. '[unk]' means it was not a spell word. */
export interface HeardWord { word: string; conf: number }
export type RetryReason = 'no-words' | 'unclear' | 'too-noisy' | 'too-short';
export type CastScore =
  | { kind: 'judged'; spell: CastId; quality: number; mix: MixId | null; great: boolean; hits: boolean[]; swapped: string[] }
  | { kind: 'retry'; reason: RetryReason };

/** Points for each place in a chant: first word, adjective, element, "and", final word. */
const POINTS = [1.25, 1, 2, 0.25, 1.5];
const TOTAL = POINTS.reduce((a, b) => a + b);
const ELEMENT = 2, AND = 3, FINAL = 4;
const EXTRA_WORD_COST = 0.05;
const MIN_CONFIDENCE = 0.55;
const MIN_CLARITY = 3;

/** Which spell each word belongs to. */
const OWNERS = new Map<string, { spell: CastId; place: number }>();
for (const s of [...SPELLS, ...SIGNATURES]) s.chant.forEach((word, place) => { if (word !== 'and') OWNERS.set(word, { spell: s.id, place }); });

/** The highest-scoring way to match the heard words to a chant without changing their order. */
function align(words: string[], chant: string[]) {
  const n = chant.length, m = words.length;
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      best[i][j] = Math.max(best[i - 1][j], best[i][j - 1],
        words[j - 1] === chant[i - 1] ? best[i - 1][j - 1] + POINTS[i - 1] : 0);
  const hits = new Array<boolean>(n).fill(false), used = new Array<boolean>(m).fill(false);
  for (let i = n, j = m; i && j;) {
    if (words[j - 1] === chant[i - 1] && best[i][j] === best[i - 1][j - 1] + POINTS[i - 1]) hits[--i] = used[--j] = true;
    else if (best[i - 1][j] >= best[i][j - 1]) i--;
    else j--;
  }
  return { points: best[n][m], hits, used };
}

/** Reads a chant as one of the spells in `among`: those the wizard has. */
export function scoreChant(heard: HeardWord[], clarity: number, among: readonly Castable[] = SPELLS): CastScore {
  const known = heard.filter(h => h.word !== '[unk]');
  // "break" and "great" rhyme, and noise can turn one into the other. After "and", only a final word makes sense.
  const last = known.length - 1;
  if (known[last]?.word === 'great' && known[last - 1]?.word === 'and') known[last] = { ...known[last], word: 'break' };
  const words = known.map(h => h.word).filter(w => w !== 'great');
  if (!words.length) return { kind: 'retry', reason: 'no-words' };
  const confidence = known.reduce((sum, h) => sum + h.conf, 0) / known.length;
  if (confidence < MIN_CONFIDENCE || known.length < heard.length / 2) return { kind: 'retry', reason: 'unclear' };

  const matches = among.map(spell => ({ spell, ...align(words, spell.chant) }));
  const match = matches.reduce((a, b) => (b.points > a.points ? b : a));
  if (match.points <= POINTS[AND]) return { kind: 'retry', reason: 'no-words' }; // "and" alone is not a try at anything

  // A swap is a word from another spell, in a place where this chant's own word is missing.
  const swaps = words.flatMap((word, i) => {
    const owner = OWNERS.get(word);
    return !match.used[i] && owner && owner.spell !== match.spell.id && !match.hits[owner.place] ? [{ word, ...owner }] : [];
  });
  const extras = match.used.filter(u => !u).length - swaps.length;
  const quality = Math.max(0, match.points / TOTAL - EXTRA_WORD_COST * extras);
  if (quality < 0.9 && clarity < MIN_CLARITY) return { kind: 'retry', reason: 'too-noisy' };

  // Only a word from another element changes the spell. One from the same element is just a wrong word.
  const own = match.spell.id;
  const foreign = isSpell(own) ? swaps.filter(s => isSpell(s.spell) && spellOf(s.spell).element !== spellOf(own).element) : [];
  const deciding = foreign.find(s => s.place === ELEMENT) ?? foreign.find(s => s.place === FINAL) ?? foreign[0];
  return {
    kind: 'judged', spell: match.spell.id, quality, great: known.some(h => h.word === 'great'), hits: match.hits,
    mix: deciding && isSpell(own) && isSpell(deciding.spell) ? mixOf(own, deciding.spell) : null, swapped: swaps.map(s => s.word),
  };
}
