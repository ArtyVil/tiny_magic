interface Spot { x: number; z: number }
/** How wide a boss is, as far as hiding the wizard goes, and how near the wizard's end of the view it may stand without being in the way. */
const BOSS_WIDTH = 2.3, BEHIND = 0.12;

/** Whether a boss stands between the camera and the wizard, or right around the camera, so that it would hide everything. */
export function inTheWay(camera: Spot, wizard: Spot, boss: Spot): boolean {
  const x = camera.x - wizard.x, z = camera.z - wizard.z, long = Math.hypot(x, z) || 1;
  const back = ((boss.x - wizard.x) * x + (boss.z - wizard.z) * z) / long, side = Math.abs((boss.x - wizard.x) * z - (boss.z - wizard.z) * x) / long;
  return back > long * BEHIND && back < long + BOSS_WIDTH && side < BOSS_WIDTH;
}
