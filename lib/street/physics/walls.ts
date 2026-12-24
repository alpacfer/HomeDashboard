// How far a car or a bicycle is from a wall.
//
// Everything else on the street is about as long as a car, so its size as seen
// from the driver's seat says enough. A barrier is sixty metres long: seen that
// way it fills the whole view as soon as a car stands a little askew beside it.
import { extent, type ObjectState } from './body';

// How far `a` can go before it touches `b`, along (u, w), starting `offset` to
// its right. Less than zero if they touch already, Infinity if they never do.
export function until(a: ObjectState, b: ObjectState, u: number, w: number, offset = 0) {
  const x = b.x - a.x + offset * a.s, z = b.z - a.z - offset * a.c;
  let start = -Infinity, end = Infinity;
  for (let axis = 0; axis < 4; axis++) {
    const o = axis < 2 ? a : b;
    const p = axis % 2 ? -o.s : o.c, q = axis % 2 ? o.c : o.s;
    const d = x * p + z * q, r = extent(a, p, q) + extent(b, p, q), v = u * p + w * q;
    if (Math.abs(v) < 0.001) {
      if (Math.abs(d) >= r) return Infinity;
      continue;
    }
    start = Math.max(start, d / v - r / Math.abs(v));
    end = Math.min(end, d / v + r / Math.abs(v));
  }
  return start < end && end > 0 ? start : Infinity;
}

// Whether a wall is too far from `a` to matter. Most are, though the box round a
// long one that stands askew takes in half the street.
export function wallAway(a: ObjectState, b: ObjectState) {
  const x = a.x - b.x, z = a.z - b.z;
  return Math.abs(x * b.c + z * b.s) - b.length / 2 - a.radius > 9 ||
    Math.abs(z * b.c - x * b.s) - b.width / 2 - a.radius > 9;
}
// Whether it is close enough beside `a` for it to rub along.
export function wallBeside(a: ObjectState, b: ObjectState) {
  const x = a.x - b.x, z = a.z - b.z;
  return Math.abs(x * b.c + z * b.s) - b.length / 2 < a.radius + 1.25 &&
    Math.abs(z * b.c - x * b.s) - b.width / 2 < a.radius + 1.25;
}

// The wall's nearest point, as a distance to the right of `a`. The middle of a
// long wall may be on the other side.
export function wallSide(a: ObjectState, b: ObjectState) {
  const x = a.x - b.x, z = a.z - b.z;
  const u = x * b.c + z * b.s, w = z * b.c - x * b.s;
  const p = Math.max(-b.length / 2, Math.min(b.length / 2, u)) - u;
  const q = Math.max(-b.width / 2, Math.min(b.width / 2, w)) - w;
  // Back from the axes of the wall to those of the one looking.
  const dx = p * b.c - q * b.s, dz = p * b.s + q * b.c;
  return dz * a.c - dx * a.s;
}

// What a wall leaves of the ways out of a jam.
export function probeWall(a: ObjectState, b: ObjectState, bypass: number, ahead: number) {
  const { c, s } = a;
  a.frontGap = Math.min(a.frontGap, until(a, b, c, s));
  a.rearGap = Math.min(a.rearGap, until(a, b, -c, -s));
  if (a.exitLeft && (until(a, b, s, -c) < bypass || until(a, b, c, s, -bypass) < ahead)) a.exitLeft = false;
  if (a.exitRight && (until(a, b, -s, c) < bypass || until(a, b, c, s, bypass) < ahead)) a.exitRight = false;
}
