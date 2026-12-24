// Those of the services who are on foot: how they get about, and where they may.
import { createBody, type Body } from '@/lib/street/physics';
import { CUT, EAST, chainage, roadPose, type Pose } from '@/lib/street/traffic';

export const distance2 = (a: Pose, b: Pose) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

// Somebody on foot who belongs to the services.
export function helper(key: string, at: Pose, ownerOf?: string) {
  const body = createBody(key, 'walker', 0.46, 0.52);
  body.x = at.x;
  body.z = at.z;
  body.angle = at.angle;
  body.ownerOf = ownerOf;
  body.led = true;
  return body;
}

// Whoever is on foot stays in the street: away from the bridges there is only the
// motorway between its two halves. `most` is how far to move them at once.
export function stayAshore(p: Pose, most = Infinity) {
  if (p.x <= 1.6 || p.x >= EAST - 1.6) return;
  if (Math.abs(chainage(p.x, p.z).off) < 9 || Math.abs(chainage(p.x, p.z, true).off) < 7) return;
  p.x = p.x < EAST / 2 ? Math.max(1.6, p.x - most) : Math.min(EAST - 1.6, p.x + most);
}
// A place beside a car, but never past the parapet of a bridge, over the motorway.
export function ashore(p: Pose) {
  if (p.x < CUT.west || p.x > CUT.east) return p;
  const south = chainage(p.x, p.z), north = chainage(p.x, p.z, true), far = Math.abs(north.off) < Math.abs(south.off);
  const { along, off } = far ? north : south, most = far ? 6.5 : 8.8;
  const { x, z } = roadPose(along, Math.max(-most, Math.min(most, off)), far);
  p.x = x;
  p.z = z;
  return p;
}

// Walk up to a place, but not nearer than `short`. Returns how far it was.
export function stroll(worker: Body, x: number, z: number, most: number, short = 0) {
  const dx = x - worker.x, dz = z - worker.z, gap = Math.hypot(dx, dz);
  if (gap > 0.01) {
    const step = Math.min(most, Math.max(0, gap - short));
    worker.angle = Math.atan2(dz, dx);
    worker.x += (dx * step) / gap;
    worker.z += (dz * step) / gap;
    stayAshore(worker, 2 * most);
  }
  return gap;
}

// A car as it stands on the ground, for those who have to walk round it.
export type Footprint = Pose & { length: number; width: number };
// The same to a place beside or behind a car, given in metres ahead of its middle and
// to its right: round the corners, and not across the bonnet. Returns how far it is
// yet, by the way they take.
const EDGE = 0.45;
export function round(worker: Body, car: Footprint, ahead: number, right: number, most: number) {
  const c = Math.cos(car.angle), s = Math.sin(car.angle), dx = worker.x - car.x, dz = worker.z - car.z;
  const a = dx * c + dz * s, b = dz * c - dx * s, long = car.length / 2 + EDGE, wide = car.width / 2 + EDGE;
  let to = ahead, aside = right, more = 0;
  const beside = Math.abs(a) < long - 0.1, there = Math.abs(ahead) < long - 0.1;
  if (beside && (!there || b * right < 0)) {
    // Along this side first, to the corner that is nearer to where they are going.
    const end = there ? Math.sign(a) || 1 : Math.sign(ahead);
    to = end * long;
    aside = Math.sign(b || 1) * Math.max(wide, Math.min(Math.abs(b), wide + 0.6));
    more = Math.hypot(ahead - to, right - aside);
  } else if (!beside && there && (Math.abs(b) < wide - 0.1 || b * right < 0)) {
    // Past the end, over to the side they want.
    to = Math.sign(a) * Math.max(long, Math.abs(a));
    aside = Math.sign(right || 1) * wide;
    more = Math.hypot(ahead - to, right - aside);
  } else if (!beside && !there && a * ahead < 0) {
    to = a;
    aside = Math.sign(b || 1) * wide;
    if (Math.abs(b) >= wide - 0.1) to = Math.sign(ahead) * long;
    more = Math.hypot(ahead - to, right - aside);
  }
  return more + stroll(worker, car.x + to * c - aside * s, car.z + to * s + aside * c, most);
}
