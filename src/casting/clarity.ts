/** How many times louder speech was than the background, from the loudness of each slice of sound. */
export function clarityOf(levels: number[]): number {
  const sorted = levels.filter(l => l > 0).sort((a, b) => a - b);
  if (!sorted.length) return Infinity;
  const at = (share: number) => sorted[Math.floor(share * sorted.length)];
  return at(0.85) / at(0.1);
}
