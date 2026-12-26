// Where on the picture somebody's head is, and where their bubble goes. All in pixels of
// 320 x 180: the street is drawn at that size or at twice that, and a bubble looks the same.
import type { Actor } from '@/lib/street/model';
import { FOCAL, HEIGHT, WIDTH, type Camera } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { POSE, isChild, isSenior } from '@/lib/street/who';

export const W = WIDTH / 2, H = HEIGHT / 2;
// `far` is how many metres ahead of the camera, and `size` how many pixels a metre is there.
export type Spot = { x: number; y: number; far: number; size: number };

export function project({ x: cx, z: cz, height, c, s, pitch, tele = 1 }: Camera, x: number, z: number, y: number): Spot {
  const dx = x - cx, dz = z - cz, up = y - height, cp = Math.cos(pitch), sp = Math.sin(pitch), ahead = -(dx * s + dz * c);
  const far = ahead * cp - up * sp, size = ((FOCAL / 2) * tele) / Math.max(0.1, far);
  return { x: W / 2 + (dx * c - dz * s) * size, y: H / 2 - (ahead * sp + up * cp) * size, far, size };
}

// How high above the ground they are on the top of somebody is, of their car, or of the bus.
const topOf = ({ kind, width = 0, look = 0, step = 0 }: Actor) => {
  if (kind === 'bus') return 3.3;
  if (kind === 'car') return width > 2 ? 3.1 : 1.65;
  if (kind === 'bike') return 2;
  return (step === POSE.sit ? 1.42 : 1.9) * (isChild(look) ? (look & 1 ? 0.72 : 0.6) : isSenior(look) ? 0.93 : 1);
};
export function headOf(actor: Actor, camera: Camera): Spot {
  const { x, z, y, lift = 0 } = actor;
  return project(camera, x, z, land(x, z) + y + lift + topOf(actor));
}

// Nobody further away than this has anything to say, with the usual lens: they would be smaller
// than their own words.
const FARTHEST = 21;
export const unreadable = (actor: Actor, camera: Camera) => headOf(actor, camera).far > FARTHEST * (camera.tele ?? 1);
// Clear of the clock at the top right and of the buses at the bottom.
const EDGE = 7, TOP = 7, CLOCK = { x: 226, y: 22 }, BOTTOM = 128;
// The room for a tail, or for the puffs that lead up to a cloud.
export const TAIL = 9, TRAIL = 15;
// Closer than this a bubble over somebody's head would be out of the picture, or on their face.
const CLOSE = 3;

// `tail` is where it comes from: a point at their head. Nobody is there to point at when they are
// the one who sees all this, and then it is at the bottom.
export type Box = { x: number; y: number; tail: { x: number; y: number }; from: 'above' | 'below' | 'own' };
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

// Whoever has begun to say something is read to the end of it: wherever they have got to by then,
// all of their bubble is in the picture, and points to where they are.
export function placed(width: number, height: number, at: Spot | undefined, think: boolean): Box {
  const sideways = (x: number) => clamp(x, EDGE, W - EDGE - width);
  if (!at) {
    const y = BOTTOM - height - TAIL;
    return { x: (W - width) / 2, y, tail: { x: W / 2, y: BOTTOM }, from: 'own' };
  }
  // Beside or behind the camera: it comes in from the side they are on.
  if (at.far < 0.4) {
    const right = at.x > W / 2;
    return { x: right ? W - EDGE - width : EDGE, y: 60, tail: { x: right ? W : 0, y: 60 + height + TAIL }, from: 'above' };
  }
  const head = { ...at, x: clamp(at.x, EDGE, W - EDGE), y: clamp(at.y, TOP - 16, BOTTOM - 4) };
  // Half the width of a head.
  const half = 0.17 * head.size, top = (x: number) => (x + width > CLOCK.x ? CLOCK.y : TOP);
  // Close by, or with no room over them.
  if (!think && (head.far < CLOSE || head.y - 2 - TAIL - height < top(sideways(head.x - width / 2)) - 26)) {
    // Under the chin, so that the face is still there.
    const x = sideways(head.x - width / 2), chin = Math.max(TOP, head.y + 0.46 * head.size);
    return { x, y: clamp(chin + TAIL, TOP, BOTTOM - height), tail: { x: head.x, y: chin }, from: 'below' };
  }
  if (!think) {
    const x = sideways(head.x - width / 2), y = head.y - 2 - TAIL - height;
    return { x, y: clamp(y, top(x), BOTTOM - height), tail: { x: head.x, y: head.y }, from: 'above' };
  }
  // A cloud is a little to one side, where there is more room, with the puffs beside the head.
  const right = head.x < W * 0.55, side = right ? 1 : -1, x = sideways(head.x + side * (half + 12) - width / 2);
  const y = clamp(head.y - TRAIL + 2 - height, top(x), BOTTOM - height), beside = { x: head.x + side * (half + 4), y: head.y + 6 };
  if (y + height + 4 <= head.y) return { x, y, tail: beside, from: 'above' };
  // No room above them. Then all of it is beside them, or below their face if there is none there.
  const aside = right ? head.x + half + 10 : head.x - half - 10 - width;
  if (aside === sideways(aside)) return { x: aside, y, tail: beside, from: 'above' };
  const chin = head.y + 0.46 * head.size;
  return { x, y: clamp(chin + TAIL, TOP, BOTTOM - height), tail: { x: beside.x, y: chin - 4 }, from: 'below' };
}
