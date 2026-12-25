/** How a wizard's limbs and cape move. Only numbers here, so it can be tested without drawing anything. */
export interface Point { x: number; y: number; z: number }

/** Bends an arm of two lengths from a shoulder to a hand. The elbow points towards `hint`. */
export function reach(from: Point, to: Point, upper: number, lower: number, hint: Point): { elbow: Point; hand: Point } {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, whole = Math.hypot(d.x, d.y, d.z) || 1e-6;
  const long = Math.min(whole, (upper + lower) * 0.999), way = { x: d.x / whole, y: d.y / whole, z: d.z / whole };
  const along = (upper ** 2 - lower ** 2 + long ** 2) / (2 * long), out = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const dot = hint.x * way.x + hint.y * way.y + hint.z * way.z, side = { x: hint.x - way.x * dot, y: hint.y - way.y * dot, z: hint.z - way.z * dot };
  const size = Math.hypot(side.x, side.y, side.z) || 1, k = out / size;
  return {
    elbow: { x: from.x + way.x * along + side.x * k, y: from.y + way.y * along + side.y * k, z: from.z + way.z * along + side.z * k },
    hand: { x: from.x + way.x * long, y: from.y + way.y * long, z: from.z + way.z * long },
  };
}

const MOST_TURN = 1.15;
/** How far the hips turn for a speed ahead and to the right, and whether the steps go forwards or backwards. */
export function gait(ahead: number, right: number): { turn: number; way: 1 | -1 } {
  if (Math.hypot(ahead, right) < 0.3) return { turn: 0, way: 1 };
  const back = ahead < -0.3, turn = Math.atan2(back ? -right : right, Math.abs(ahead));
  return { turn: Math.max(-MOST_TURN, Math.min(MOST_TURN, turn)) || 0, way: back ? -1 : 1 };
}

/** How long, high and wide a body is drawn. A dodge stretches it the way it goes, and landing squashes it, both from 0 to 1. */
export function stretch(dash: number, landed: number, ahead: number, right: number): Point {
  const long = 0.2 * dash, flat = 0.13 * landed;
  return { x: (1 + long * Math.abs(right)) * (1 - long * 0.35 * Math.abs(ahead)) * (1 + flat * 0.5), y: (1 - long * 0.45) * (1 - flat), z: (1 + long * Math.abs(ahead)) * (1 - long * 0.35 * Math.abs(right)) * (1 + flat * 0.5) };
}

/** The line a cape follows down from the shoulders, as points from its top. `stream` is how far it is blown back and `flap` how much it ripples, both from 0 to 1. */
export function drape(rows: number, length: number, o: { stream: number; side: number; flap: number; clock: number }): Point[] {
  const step = length / rows, line: Point[] = [{ x: 0, y: 0, z: 0 }];
  for (let i = 1; i <= rows; i++) {
    const t = i / rows, last = line[i - 1];
    const over = Math.max(0, 0.75 - t * 2.6); // first it falls over the shoulders
    const back = over + 0.05 + o.stream * (0.35 + 0.55 * t) + Math.sin(o.clock * (2 + o.flap * 7) - t * 5) * t * (0.05 + 0.2 * o.flap);
    const side = o.side * t + Math.sin(o.clock * (1.6 + o.flap * 5) - t * 3.5) * t * (0.03 + 0.08 * o.flap);
    line.push({ x: last.x + Math.sin(side) * step, y: last.y - Math.cos(side) * Math.cos(back) * step, z: last.z + Math.cos(side) * Math.sin(back) * step });
  }
  return line;
}
