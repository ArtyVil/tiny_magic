import { RUNE_SHAPES } from '../casting/rune';
import type { RuneId } from '../spells';

type Child = Node | string | null | false;

/** Makes an element. Keys starting with "on" are listeners, and everything else is an attribute. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Record<string, string | number | boolean | EventListener> = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') e.addEventListener(key.slice(2), value);
    else if (value !== false) e.setAttribute(key, value === true ? '' : String(value));
  }
  e.append(...children.filter((c): c is Node | string => c !== null && c !== false));
  return e;
}

/** A small drawing of a rune, with a dot where the stroke can start. */
export function runeIcon(rune: RuneId): SVGSVGElement {
  const shape = RUNE_SHAPES[rune], xs = shape.map(p => p[0]), ys = shape.map(p => p[1]);
  const left = Math.min(...xs), top = Math.min(...ys), wide = Math.max(...xs) - left, tall = Math.max(...ys) - top, size = Math.max(wide, tall);
  const at = ([x, y]: [number, number]) => [10 + ((x - left + (size - wide) / 2) / size) * 80, 10 + ((y - top + (size - tall) / 2) / size) * 80];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'rune');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', rune);
  const [x, y] = at(shape[0]);
  svg.innerHTML = `<path d="M${shape.map(p => at(p).map(v => v.toFixed(1)).join(' ')).join('L')}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/>`;
  return svg;
}
