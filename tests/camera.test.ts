import { expect, test } from 'vitest';
import { inTheWay } from '../src/view/camera';

const wizard = { x: 0, z: 8 }, camera = { x: 1, z: 13.6 }; // behind the wizard, who faces the middle

test('a boss in front of the wizard is drawn whole, even right up close', () => {
  for (const boss of [{ x: 0, z: 0 }, { x: 0, z: 6.3 }, { x: 1.7, z: 7.6 }, { x: -6, z: 10 }]) expect(inTheWay(camera, wizard, boss)).toBe(false);
});

test('a boss between the camera and the wizard, or around the camera, is seen through', () => {
  for (const boss of [{ x: 0.3, z: 10 }, { x: 1, z: 12 }, { x: 1.5, z: 14 }, { x: -0.8, z: 11 }]) expect(inTheWay(camera, wizard, boss)).toBe(true);
});
