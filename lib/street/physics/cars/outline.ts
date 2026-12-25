// What stands before the whole outline of a car, on a way of its own into a yard or out of
// one. Such a way bends so tightly that the front corner swings out beyond the lane and the
// flank cuts in, and there it is not enough to compare how far to the side the middle of
// each of them is. So the car is moved along the way in thought, and held against whoever
// stands near: a bus that lets it out, or somebody on a bicycle who waits at the lights.
import type { ObjectState } from '../body';
import type { Driver } from './driver';

// How far apart two looks are, how much is left on every side, what counts as standing, and how
// far ahead one looks for where somebody else in a car park will be, in seconds, and up to which
// speed of theirs.
const EVERY = 0.35, SPARE = 0.12, STILL = 0.4, SOON = 0.8, CRAWLS = 5;
export const touch = { gap: Infinity, who: undefined as ObjectState | undefined };
const near: ObjectState[] = [];

// Whether a box at x, z that points along c, s has a part in common with `b`.
export function meets(x: number, z: number, c: number, s: number, long: number, wide: number, b: ObjectState) {
  const dx = b.x - x, dz = b.z - z, l = b.length / 2, w = b.width / 2;
  const alike = Math.abs(c * b.c + s * b.s), askew = Math.abs(c * b.s - s * b.c);
  return Math.abs(dx * c + dz * s) < long + l * alike + w * askew && Math.abs(dz * c - dx * s) < wide + l * askew + w * alike &&
    Math.abs(dx * b.c + dz * b.s) < l + long * alike + wide * askew && Math.abs(dz * b.c - dx * b.s) < w + long * askew + wide * alike;
}

// In a car park nobody has the right of way, and all of them turn. Whoever leaves waits for the
// others, and of two who are after the same thing always the same one.
const yields = ({ trip }: Driver, his: Driver | undefined) => !!trip && !!his?.trip && (trip.doing === 'leaves' ? his.trip.doing !== 'leaves' || trip.key < his.trip.key : his.trip.doing !== 'leaves' && trip.key < his.trip.key);

// Looks as far along the way as it takes to stop. Returns whether there is anybody, and
// leaves in `touch` who it is and how far it is to them.
export function outline(d: Driver, o: ObjectState, among: { count: number; who: readonly ObjectState[] }) {
  const { make } = d, v = Math.abs(d.speed), far = 2.5 + 0.6 * v + (v * v) / 3.2, long = make.length / 2 + SPARE, wide = make.width / 2 + SPARE;
  near.length = 0;
  for (let i = 0; i < among.count; i++) {
    const b = among.who[i];
    if (b === o || b.kind === 'walker' || b.ownerOf === d.key) continue;
    const v = Math.abs(b.vx) + Math.abs(b.vz);
    if (v > STILL && (v > CRAWLS || !yields(d, b.driver))) continue;
    // Whatever is parked there they have thought about before (./planner).
    if (b.kind === 'parked' || b.driver?.visit?.stands || b.cyclist?.afoot) continue;
    if (Math.hypot(b.x - o.x, b.z - o.z) < o.radius + b.radius + far) near.push(b);
  }
  return sweep(d, long, wide, far);
}
// The same for people who stand about beside a car that gets into a place in the town or out of
// one: they have their friends to talk to, and no eyes for a corner that swings round. After a
// while a hand's breadth has to do.
const ROOM = 0.3, LEAST = 0.08, LONG = 8;
export function bystanders(d: Driver, o: ObjectState, among: { count: number; who: readonly ObjectState[] }) {
  const { make } = d, v = Math.abs(d.speed), far = 2 + 0.6 * v + (v * v) / 3.2, spare = d.stood > LONG ? LEAST : ROOM;
  near.length = 0;
  for (let i = 0; i < among.count; i++) {
    const b = among.who[i];
    if (b.kind === 'walker' && b.ownerOf !== d.key && Math.abs(b.vx) + Math.abs(b.vz) < STILL && Math.hypot(b.x - o.x, b.z - o.z) < o.radius + 0.4 + far) near.push(b);
  }
  return sweep(d, make.length / 2 + spare, make.width / 2 + spare, far);
}

// How far the car gets along its way until it meets one of those in `near`.
function sweep(d: Driver, long: number, wide: number, far: number) {
  const { way, make } = d;
  touch.gap = Infinity;
  touch.who = undefined;
  if (!near.length) return false;
  for (let ahead = 0; ahead <= far; ahead += EVERY) {
    const i = Math.min(way.count - 1, Math.max(0, Math.round((d.at + ahead) / way.step))), c = way.gear * way.c[i], s = way.gear * way.s[i];
    const x = way.x[i] - d.off * way.s[i] + make.rear * c, z = way.z[i] + d.off * way.c[i] + make.rear * s;
    for (let k = near.length - 1; k >= 0; k--) {
      const b = near[k];
      if (!meets(x, z, c, s, long, wide, b) && !(ahead && meets(x - SOON * b.vx, z - SOON * b.vz, c, s, long, wide, b))) continue;
      // Whoever is as close as that already, but not where they are going, is no reason to stay.
      if (!ahead && way.gear * ((b.x - x) * c + (b.z - z) * s) < 0.3 * make.length) {
        near.splice(k, 1);
        continue;
      }
      touch.gap = Math.max(0, ahead - EVERY);
      touch.who = b;
      return true;
    }
  }
  return false;
}
