// To a car of one's own and into it, wherever its owner has left it and however it stands, and
// out of it again: from the net of ways across the ground to its nearer end, along its side, and
// through the door. The car itself is a trip of lib/street/physics/cars/trips.ts.
import { comesPast, soonAt } from '@/lib/street/physics/cars/parking';
import type { Trip } from '@/lib/street/physics/cars/trips';
import type { ObjectState } from '@/lib/street/physics';
import { along, halfAt, nearest, TRACK } from '@/lib/street/town';
import type { Home } from '@/lib/street/town/homes';
import { lead } from '../doors';
import { DO, type Person } from '../person';
import { lot, places } from '../places';
import type { Scene } from '../scene';
import { headFor } from '../way';

type Spot = { x: number; z: number };
// Off the net: by which places, how many of them there are and which is next, and whether they
// get in at the end of it or go on from there on foot.
export type Stroll = { readonly by: Spot[]; count: number; next: number; into: boolean };
export const stroll = (): Stroll => ({ by: Array.from({ length: 4 }, () => ({ x: 0, z: 0 })), count: 0, next: 0, into: false });

// The seat and the way along the side, as seen from the middle of the car: +x is ahead, +z the
// right. Beyond either end there is this much more of it.
const SEAT_X = 0.12, SEAT_Z = -0.62, OUT = 0.4, END = 0.55, SILL = 0.06;
// From how near one leaves the net for it, and for how long one tries to get there round
// whatever is in between.
const NEAR = 3.6, PATIENT = 14;
// Where one walks beside the track.
const PAVEMENT = TRACK + 1.3;

const spot = { x: 0, z: 0 };
function at(o: ObjectState, x: number, z: number, to: Spot = spot) {
  to.x = o.x + x * o.c - z * o.s;
  to.z = o.z + x * o.s + z * o.c;
  return to;
}
const beside = (trip: Trip) => -trip.driver!.make.width / 2 - OUT;
const tip = (trip: Trip, end: number) => at(trip.driver!.state!, end * (trip.driver!.make.length / 2 + END), beside(trip));

// Which end of it one passes: the one that is nearer to where one goes from there, or comes from.
// At the far end of a drive there is a wall.
export function endOf(trip: Trip, home: Home | undefined, x: number, z: number) {
  let best = 1, least = Infinity;
  for (let end = -1; end < 2; end += 2) {
    const { x: u, z: w } = tip(trip, end), drive = home?.drive;
    const deep = drive && trip.at === 'home' ? (u - drive.x) * Math.cos(drive.angle) + (w - drive.z) * Math.sin(drive.angle) : 0;
    const far = Math.hypot(u - x, w - z) + (drive && deep > drive.length - 0.2 ? 20 : 0);
    if (far >= least) continue;
    least = far;
    best = end;
  }
  return best;
}
// The place in one of the two aisles that is nearest to where a car stands.
export function aisleBy({ x, z }: Spot) {
  let best = lot[0], least = Infinity;
  for (let i = 0; i < lot.length; i++) {
    const far = Math.hypot(places[lot[i]].x - x, places[lot[i]].z - z);
    if (far >= least) continue;
    least = far;
    best = lot[i];
  }
  return best;
}
// Whether it stands at the kerb and not on the drive.
export function byKerb({ at: where, driver }: Trip, home: Home | undefined) {
  const o = driver?.state;
  if (!home || where !== 'home' || !o) return false;
  const { road, side } = home;
  return nearest(road, o.x, o.z).off * side < halfAt(road, 0) + TRACK / 2;
}

// Whether somebody on their way to it is so near that they leave the net.
export function isNear(p: Person, trip: Trip, home?: Home) {
  const o = trip.driver?.state;
  if (!o || Math.abs(o.x - p.x) > 8 || Math.abs(o.z - p.z) > 8) return false;
  const { x, z } = tip(trip, endOf(trip, home, p.x, p.z));
  return Math.hypot(x - p.x, z - p.z) < NEAR;
}
// Across to it, or from it back to where one walks. Returns whether there is anything to cross.
export function cross(p: Person, trip: Trip, home: Home | undefined, way: Stroll, into: boolean, time: number) {
  const o = trip.driver!.state!, kerb = byKerb(trip, home);
  way.count = way.next = 0;
  way.into = into;
  const put = ({ x, z }: Spot) => {
    const next = way.by[way.count++];
    next.x = x;
    next.z = z;
  };
  if (home && kerb) {
    const { road, side } = home, { d } = nearest(road, o.x, o.z);
    if (into) put(along(road, home.at, side * (halfAt(road, home.at) + PAVEMENT)));
    put(along(road, d, side * (halfAt(road, d) + PAVEMENT)));
  }
  if (into) put(tip(trip, endOf(trip, home, p.x, p.z)));
  if (!way.count) return false;
  p.state = DO.roam;
  p.since = time;
  p.stuck = p.hug = 0;
  return true;
}
// One step of that. Returns whether they are there.
export function roam(p: Person, way: Stroll, scene: Scene) {
  if (way.next >= way.count) return true;
  const { x, z } = way.by[way.next], gap = headFor(p, x, z, p.pace, scene);
  if (gap > 0.3 && !(gap < 1.1 && p.stuck > 1.2) && scene.time - p.since < PATIENT) return false;
  p.since = scene.time;
  p.stuck = 0;
  return ++way.next >= way.count;
}

// Whether somebody on wheels stands where one gets to at that end of it, or will.
const body = { x: 0, z: 0, angle: 0, length: 0.6, width: 0.6 };
function full(trip: Trip, end: number, among: readonly ObjectState[]) {
  const { x, z } = tip(trip, end);
  body.x = x;
  body.z = z;
  return soonAt(body, trip.driver!.state!, among, 0);
}

// Out: the door first, then they, and along it past the end. They look round before they open it,
// and at the kerb they go round the front if somebody has stopped right behind. Returns whether
// they are clear of it.
export function getOut(p: Person, trip: Trip, to: { end: number; home?: Home }, { time, dt }: Scene, among: readonly ObjectState[]) {
  const { driver } = trip, o = driver?.state, v = driver?.visit;
  if (!o || !v) return true;
  if (!p.phase) {
    if (!v.door && time - p.since < PATIENT && comesPast(o, among)) return false;
    v.door = Math.min(1, v.door + 2.6 * dt);
    if (v.door < 0.8) return false;
    const { x, z } = at(o, SILL, beside(trip));
    if (!lead(p, x, z, 0.85, dt)) return false;
    p.phase = 1;
    if (byKerb(trip, to.home) && full(trip, to.end, among) && !full(trip, -to.end, among)) to.end = -to.end;
    return false;
  }
  const { x, z } = tip(trip, to.end);
  return lead(p, x, z, 1.2, dt);
}
// In, the same the other way about. Returns whether they sit at the wheel.
export function getIn(p: Person, trip: Trip, dt: number) {
  const { driver } = trip, o = driver?.state, v = driver?.visit;
  if (!o || !v) return true;
  if (!p.phase) {
    const { x, z } = at(o, SILL, beside(trip));
    if (lead(p, x, z, 1.1, dt)) p.phase = 1;
    return false;
  }
  v.door = Math.min(1, v.door + 2.6 * dt);
  if (v.door < 0.85) return false;
  const { x, z } = at(o, SEAT_X, SEAT_Z);
  return lead(p, x, z, 0.75, dt);
}
// In the seat, as the car stands now.
export function sit(p: Person, trip: Trip) {
  const o = trip.driver!.state!, { x, z } = at(o, SEAT_X, SEAT_Z);
  p.x = p.body.x = x;
  p.z = p.body.z = z;
  p.facing = o.angle - Math.PI / 2;
  p.vx = p.vz = p.speed = 0;
}
