import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { swirl } from '../src/view/look';
import { DANGER, edged, inkRing } from '../src/view/warnings';

const colors = (g: THREE.BufferGeometry) => { const c = g.attributes.color; return Array.from({ length: c.count }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i), c.getW(i)]); };

describe('marks that warn', () => {
  it('have a colour for every boss that is strong and not pale', () => {
    for (const hex of Object.values(DANGER)) { const { r, g, b } = new THREE.Color(hex); expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeGreaterThan(0.7); }
  });
  it('are solid along the border and thinner inside', () => {
    const g = edged(new THREE.PlaneGeometry(2, 4, 4, 6), 4, 6, 0.5), at = g.attributes.position, all = colors(g);
    expect(at.count).toBe(all.length);
    all.forEach(([, , , a], i) => { const border = Math.abs(at.getX(i)) === 1 || Math.abs(at.getY(i)) === 2; expect(a).toBe(border ? 1 : 0.5); });
  });
  it('end exactly where the blow ends, with ink on both sides', () => {
    const g = inkRing(5), at = g.attributes.position, all = colors(g);
    expect(at.count).toBe(all.length);
    for (let i = 0; i < at.count; i++) {
      const far = Math.hypot(at.getX(i), at.getZ(i)), rim = Math.abs(far - 5) < 1e-4 || Math.abs(far - 4.58) < 1e-4;
      expect(far).toBeLessThan(5.0001);
      expect(all[i][0] < 0.1).toBe(rim);
    }
  });
});

describe('a sweep of magic', () => {
  it('is pointed at both ends and broad in the middle', () => {
    const steps = 16, g = swirl(1, 0.1, 5, steps, Math.PI), at = g.attributes.position, tall = Array<number>(steps + 1).fill(0);
    for (let i = 0; i < at.count; i++) { const k = i % (steps + 1); tall[k] = Math.max(tall[k], Math.abs(at.getZ(i))); expect(Number.isFinite(at.getX(i))).toBe(true); }
    expect(tall[0]).toBeLessThan(0.02);
    expect(tall[steps]).toBeLessThan(0.05);
    expect(tall[8]).toBeGreaterThan(0.15);
  });
});
