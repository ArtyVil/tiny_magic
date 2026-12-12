// THROWAWAY SPIKE: scoring and odds for spoken chants and drawn runes.
export const WEIGHTS = [1.25, 1, 2, 0.25, 1.5]; // verb, adjective, element, and, effect
export const SPELLS = [
  { id: 'fire',  name: 'Fireball',  chant: 'rise bright flame and burn',    rune: 'triangle' },
  { id: 'stone', name: 'Shield',    chant: 'stand strong stone and guard',  rune: 'circle' },
  { id: 'wind',  name: 'Wind',      chant: 'blow wild wind and push',       rune: 'spiral' },
  { id: 'frost', name: 'Frost',     chant: 'fall cold frost and freeze',    rune: 'star' },
  { id: 'storm', name: 'Lightning', chant: 'strike swift storm and break',  rune: 'zigzag' },
];
const MIX = {
  'fire+frost': 'Steam cloud', 'fire+stone': 'Lava wall', 'fire+wind': 'Fire whirl', 'fire+storm': 'Blast',
  'frost+stone': 'Ice wall', 'frost+wind': 'Blizzard', 'frost+storm': 'Hail', 'stone+wind': 'Sandstorm',
  'stone+storm': 'Falling rocks', 'storm+wind': 'Tornado',
};
export const mix = (a, b) => MIX[[a, b].sort().join('+')];
const owner = {};
for (const s of SPELLS) s.chant.split(' ').forEach((w, i) => { if (w !== 'and') owner[w] = { id: s.id, slot: i }; });
export const VOCAB = [...new Set(SPELLS.flatMap(s => s.chant.split(' '))), 'great'];

// Best in-order match of the heard words against one chant.
function align(words, chant) {
  const n = chant.length, m = words.length;
  const d = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    d[i][j] = Math.max(d[i-1][j], d[i][j-1], words[j-1] === chant[i-1] ? d[i-1][j-1] + WEIGHTS[i-1] : 0);
  const hit = Array(n).fill(false), used = Array(m).fill(false);
  let i = n, j = m;
  while (i && j) {
    if (words[j-1] === chant[i-1] && d[i][j] === d[i-1][j-1] + WEIGHTS[i-1]) { hit[--i] = used[--j] = true; }
    else if (d[i-1][j] >= d[i][j-1]) i--; else j--;
  }
  return { points: d[n][m], hit, used };
}

// heard: [{word, conf}]. conf is how sure the recogniser is, never how "good" the voice is.
export function scoreChant(heard) {
  const known = heard.filter(h => h.word !== '[unk]');
  const sure = known.length ? known.reduce((a, h) => a + (h.conf ?? 1), 0) / known.length : 0;
  if (!known.length || sure < 0.55 || known.length < heard.length / 2)
    return { unclear: true, reason: known.length ? 'I could not hear that clearly' : 'I heard no spell words', sure };
  const great = known.some(h => h.word === 'great');
  const words = known.map(h => h.word).filter(w => w !== 'great');
  const total = WEIGHTS.reduce((a, b) => a + b);
  let best = null;
  for (const spell of SPELLS) {
    const r = align(words, spell.chant.split(' '));
    if (!best || r.points > best.points) best = { spell, ...r };
  }
  if (!best.points) return { unclear: true, reason: 'I heard no spell words', sure };
  const extra = best.used.filter(u => !u).length;
  const swaps = words.map((w, k) => ({ w, o: owner[w], used: best.used[k] }))
    .filter(x => !x.used && x.o && x.o.id !== best.spell.id && !best.hit[x.o.slot]);
  const spare = Math.max(0, extra - swaps.length);
  const quality = Math.max(0, best.points / total - 0.05 * spare);
  const key = swaps.find(x => x.o.slot === 2) || swaps.find(x => x.o.slot === 4) || swaps[0];
  return { spell: best.spell, quality, hit: best.hit, great, sure,
    alteredTo: key ? mix(best.spell.id, key.o.id) : null, swapped: swaps.map(x => x.w) };
}

const lerp = (q, a, b, x, y) => x + (y - x) * (q - a) / (b - a);
export function oddsFor(quality, altered) {
  const q = Math.round(quality * 100) / 100;
  if (q < 0.3) return { fizzle: 1 };
  if (q < 0.6) {
    const w = lerp(q, 0.3, 0.6, 0.1, 0.5), rest = 1 - w;
    return { [altered ? 'altered' : 'work']: w, misfire: rest * 0.3, fizzle: rest * 0.7 };
  }
  const w = q >= 0.9 ? 1 : lerp(q, 0.6, 0.9, 0.6, 0.95), rest = 1 - w;
  return altered ? { altered: w + rest * 0.7, fizzle: rest * 0.3 } : { work: w, weak: rest * 0.7, fizzle: rest * 0.3 };
}
export function roll(odds, r = Math.random()) {
  for (const [k, p] of Object.entries(odds)) { if (r < p) return k; r -= p; }
  return Object.keys(odds)[0];
}

// ---- Runes: single strokes compared with ideal shapes (after the "$1" recogniser idea) ----
const N = 64, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const len = p => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);
export function resample(pts, n = N) {
  const step = len(pts) / (n - 1), src = pts.map(p => [p[0], p[1]]), out = [src[0]];
  let acc = 0;
  for (let i = 1; i < src.length; i++) {
    const d = dist(src[i-1], src[i]);
    if (d && acc + d >= step) {
      const t = (step - acc) / d, q = [src[i-1][0] + t * (src[i][0] - src[i-1][0]), src[i-1][1] + t * (src[i][1] - src[i-1][1])];
      out.push(q); src.splice(i, 0, q); acc = 0;
    } else acc += d;
  }
  while (out.length < n) out.push(src[src.length - 1]);
  return out.slice(0, n);
}
function norm(p) {
  const xs = p.map(a => a[0]), ys = p.map(a => a[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), s = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1;
  const cx = (x0 + Math.max(...xs)) / 2, cy = (y0 + Math.max(...ys)) / 2;
  return p.map(a => [(a[0] - cx) / s, (a[1] - cy) / s]);
}
const rot = (p, t) => p.map(([x, y]) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]);
const ring = (n, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + i * k * 2 * Math.PI / n; return [Math.cos(a), Math.sin(a)]; });
const coil = (turns, from = 0) => Array.from({ length: 80 }, (_, i) => { const r = i / 79, a = from + r * turns * 2 * Math.PI; return [r * Math.cos(a), r * Math.sin(a)]; });
export const RUNES = {
  triangle: ring(3), circle: ring(48), star: ring(5, 2),
  spiral: coil(2.5),
  zigzag: [[0, 0], [1, 0], [0, 1], [1, 1]],
};
const CLOSED = { triangle: 1, circle: 1, star: 1 };
const TEMPLATES = Object.entries(RUNES).flatMap(([name, pts]) => {
  const base = resample(pts), all = [];
  for (const dir of [base, [...base].reverse()]) {
    const starts = CLOSED[name] ? 16 : 1;
    for (let k = 0; k < starts; k++) {
      const o = Math.round(k * (N - 1) / starts), loop = dir.slice(0, N - 1);
      all.push({ name, pts: norm(CLOSED[name] ? resample([...loop.slice(o), ...loop.slice(0, o), loop[o]]) : dir) });
    }
  }
  return all;
});
// People draw spirals with different numbers of turns, starting at any angle. All of those count.
for (const turns of [1.5, 2, 2.5, 3, 3.5]) for (let k = 0; k < 12; k++) for (const flip of [1, -1]) {
  const s = norm(resample(coil(turns, k * Math.PI / 6).map(([x, y]) => [x * flip, y])));
  TEMPLATES.push({ name: 'spiral', pts: s }, { name: 'spiral', pts: [...s].reverse() });
}
// Light smoothing, so a shaky hand does not distort the spacing of points along the line.
const smooth = p => p.map((_, i) => { const w = p.slice(Math.max(0, i - 2), i + 3); return [0, 1].map(k => w.reduce((s, q) => s + q[k], 0) / w.length); });
export function scoreRune(points) {
  if (points.length < 8 || len(points) < 80) return { unclear: true, reason: 'That stroke was too short to read' };
  const p = resample(smooth(resample(points, 128))), best = {};
  for (const t of TEMPLATES) for (let a = -20; a <= 20; a += 5) {
    const q = norm(rot(p, a * Math.PI / 180));
    const d = q.reduce((s, x, i) => s + dist(x, t.pts[i]), 0) / N;
    if (best[t.name] === undefined || d < best[t.name]) best[t.name] = d;
  }
  // 0.03 average error (of the rune's size) is a careful drawing; 0.25 is unrecognisable.
  const ranked = Object.entries(best).map(([name, d]) => ({ name, q: Math.min(1, Math.max(0, 1 - (d - 0.03) / 0.22)) })).sort((a, b) => b.q - a.q);
  const spellOf = r => SPELLS.find(s => s.rune === r.name);
  const spell = spellOf(ranked[0]), close = ranked[0].q < 0.9 && ranked[1].q > 0.3 && ranked[0].q - ranked[1].q < 0.12;
  return { spell, quality: ranked[0].q, alteredTo: close ? mix(spell.id, spellOf(ranked[1]).id) : null, ranked };
}
