/** Letters for game codes: no 0 or O, no 1, I or L, so a code read aloud or typed can't be mistaken. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

export function makeCode(random = Math.random): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)]).join('');
}

/** Reads a typed code, forgiving case, spaces and dashes. Explains anything that can't be a code. */
export function normaliseCode(typed: string): { code: string } | { problem: string } {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  if (!code) return { problem: 'Type the code your friend sent.' };
  const wrong = [...code].find(c => !CODE_LETTERS.includes(c));
  if (wrong) return { problem: /[A-Z0-9]/.test(wrong) ? `Codes never contain ${wrong}. Check the code your friend sent.` : 'Codes only have letters and numbers.' };
  if (code.length !== CODE_LENGTH) return { problem: `Codes have ${CODE_LENGTH} characters.` };
  return { code };
}
