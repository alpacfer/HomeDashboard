import { drivePose, type Ride } from './chassis';
import { entrances, fronts, stations, type Plot } from './plan';
import { CROSS, norm, signals, streetLights, roadPose, type Bus, type Pose } from './traffic';

import { interpolate, search, type Gate, type State } from './routing';

const posts = [...streetLights, ...signals];
const shell = stations[1],
  pumpZ = shell.z - 10 - shell.canopy * 0.31 + 2.42;
type District = { destination: 'parking' | 'circle' | 'shell'; paint: number; first: number; last: number };
type Drive = District & { path: State[]; reverse?: [number, number] };
const districts: District[] = [
  { destination: 'parking', paint: 0, first: 0, last: 102 },
  { destination: 'circle', paint: 1, first: 0, last: 85 },
  { destination: 'shell', paint: 2, first: 13, last: 107 },
];
const homeEntrances = entrances.parking.map(u => fronts.parking.at(u));
export const parkingBay = (index: number) => -42 + 2.8 * index + 1.35;

// Road entries and occupied space are map constraints. Sample across the
// available width and vary approach speed, turn-in point and steering.
function* planDrive(area: District, minute: number, key: number): Generator<void, Drive | null> {
  const gates: Gate[] = [],
    obstacles: Plot[] = [];
  const reserve = (...state: State) => gates.push([state]);
  function open(t: number, x: number, z: number, u: number, v: number, width: number, reach = 0.4) {
    const choices: Gate = [[t, x, z, u, v]];
    const speed = Math.hypot(u, v);
    for (let i = 0; i < 5; i++) {
      const lateral = width * Math.sin(key + i * 2.4 + t);
      const along = reach * Math.cos(key * 0.61 + i * 4 + t);
      const pace = 1 + 0.086 * Math.sin(i + key + t);
      choices.push([
        t,
        x + (u * along - v * lateral) / speed,
        z + (v * along + u * lateral) / speed,
        u * pace,
        v * pace,
      ]);
    }
    gates.push(choices);
  }
  const home = area.destination === 'parking';
  if (home) {
    for (const p of posts) if (Math.abs(p.x) < 10) obstacles.push([p.x, p.z, 0.36, 0.36, p.angle, 0, 0]);
    const bay = parkingBay(minute & 1 ? 8 : 4);
    for (let j = 0; j < 11; j++) if (j % 4) obstacles.push([parkingBay(j), -63.5, 4.2, 1.8, Math.PI / 2, 0, 0]);
    // Solid kerb except for the driveway, with room for two-way traffic.
    obstacles.push([-8, -84, 1, 18, 0, 0, 0], [-8, -59, 1, 18, 0, 0, 0]);
    reserve(0, -3.55, -267, 0, 9);
    open(19, -3.55, -96, 0, 9, 0.28);
    open(22, -3.55, -77, 0, 4, 0.24, 0.83);
    open(24.5, -9, -71.5, -3.8, 0, 0.71);
    open(minute & 1 ? 25.8 : 29, bay + 5, -71.5, -3, 0, 0.87, 0.78);
    // The nose swings out to the left, where the next car stands.
    open(minute & 1 ? 30.8 : 32, bay + 0.15, -66.5, 0, 2, 0, 0.22);
    reserve(35, bay, -63.5, 0, 0);
    reserve(48.75, bay, -63.5, 0, 0);
    reserve(50.5, bay, -66.5, 0, -2.6);
    open(53.15, bay - 4.2, -71.5, -2.65, 0, 0, 0.14);
    reserve(53.75, bay - 5, -71.5, 0, 0);
    open(54.75, bay - 4, -71.5, 2, 0, 0, 0.12);
    open(60.25, -9, -71.5, 4, 0, 0.76);
    open(62.75, -3.55, -66, 0, 4, 0.23, 0.65);
    open(68, -3.55, -40, 0, 9, 0.22);
    reserve(102, -3.55, 266, 0, 9);
  } else {
    const circle = area.destination === 'circle';
    const station = stations[circle ? 0 : 1];
    const { x, z, canopy, width, depth } = station;
    const side = circle ? 1 : -1;
    for (const direction of [-1, 1]) {
      const offset = direction * canopy * 0.31;
      obstacles.push([
        x + (circle ? offset : -6),
        z + side * 10 + (circle ? 0 : offset),
        1.54,
        4.8,
        circle ? 0 : Math.PI / 2,
        0,
        0,
      ]);
    }
    obstacles.push(
      [x, z - (side * depth) / 2, width, depth, 0, 0, 0],
      [x - side * 10, z + side * (circle ? 20 : 17), 2.7, 0.64, 0, 0, 0],
    );
    // Forecourt gates use coordinates along the east bridge. Transform
    // nearby signal posts into that same frame before searching.
    const c = Math.cos(CROSS),
      s = Math.sin(CROSS);
    for (const pole of posts) {
      const u = c * pole.x + s * pole.z,
        v = c * pole.z - s * pole.x;
      if (u > 40 && Math.abs(v) < 25) obstacles.push([u, v, 0.52, 0.52, pole.angle - CROSS, 0, 0]);
    }
    if (circle) {
      const pump = x + canopy * 0.31 - 2.42;
      reserve(0, 275, -5.3, -9.6, 0);
      open(18, 102.2, -5.3, -9.6, 0, 0.3);
      open(22, 79, -5.3, -4, 0, 0.25, 0.8);
      open(24.6, pump, -11.6, 0, -4, 1.32);
      open(27, pump, -21, 0, -3.4, 0.32);
      reserve(30.5, pump, z + 10, 0, 0);
      reserve(38, pump, z + 10, 0, 0);
      open(41, pump, -30, 0, -2.2, 0.12, 0.15);
      open(43.6, x, z + 3.5, -2.7, 0, 0.63);
      open(46, 2 * x - pump + 0.91, -30, 0, 2.7, 0.21, 0.13);
      open(50, 2 * x - pump, -11, 0, 5.6, 3.8);
      for (const offset of [-3.6, -2.8, 2.8, 3.6])
        gates[gates.length - 1].push([50, 2 * x - pump + offset, -11, 0, 5.6]);
      open(51.8, 60, -5.3, -6.3, 0, 0.21, 1.35);
      reserve(54, 38, -5.3, -9.8, 0);
      reserve(85, -265.8, -5.3, -9.8, 0);
    } else {
      const pump = pumpZ;
      reserve(13, -265, 5.3, 10, 0);
      open(46, 65, 5.3, 10, 0, 0.23);
      open(49, 86, 5.3, 4, 0, 0.23, 0.85);
      open(51.4, 92, 11.3, 0, 4, 1.17);
      open(52.3, 92, 14.4, 0, 3.3, 1.13);
      open(55, 97.7, pump, 3, 0, 0.27);
      reserve(58, x - 6, pump, 0, 0);
      reserve(82, x - 6, pump, 0, 0);
      open(85, 108, pump, 3.6, 0, 0.27);
      open(87.5, 114, 14, 0, -3.8, 1.18);
      open(88.2, 114, 11.3, 0, -4, 1.12);
      open(90.6, 120, 5.3, 4, 0, 0.24, 0.77);
      open(94, 145, 5.3, 10, 0, 0.22);
      reserve(107, 275, 5.3, 10, 0);
    }
  }
  const path = yield* search(gates, obstacles, key);
  return path ? { ...area, path, reverse: home ? [48.75, 53.75] : undefined } : null;
}
function sample(drive: Drive, time: number): Pose {
  const { path, reverse } = drive;
  let i = 1;
  while (time > path[i][0]) i++;
  const { x: px, z: pz, u: dx, v: dz } = interpolate(path[i - 1], path[i], time);
  const reversing = reverse && time > reverse[0] && time <= reverse[1];
  // Hold the final heading at zero velocity, including the gear change.
  let angle = Math.atan2(dz, dx) + (reversing ? Math.PI : 0);
  if (Math.hypot(dx, dz) < 1e-6) {
    if (reverse) angle = time >= reverse[1] ? 0 : Math.PI / 2;
    else angle = drive.destination === 'circle' ? -Math.PI / 2 : 0;
  }
  if (drive.destination === 'parking') return { x: px, z: pz, angle };
  const p = roadPose(px, pz);
  return { ...p, angle: p.angle + angle };
}

// Shift the manoeuvre clock only within the lot or forecourt. Incoming
// and outgoing traffic still meets the cycle tracks in the reserved gaps.
function ease(x: number) {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
}
function visitPlan(destination: Drive['destination'], minute: number, seed: number) {
  const home = destination === 'parking',
    circle = destination === 'circle';
  const character = (Math.imul(minute + seed, 1664525) + (home ? 37 : circle ? 91 : 187)) >>> 0;
  const pace = Math.sin(character * 0.036);
  const arrival = home ? 35 : circle ? 30.5 : 58;
  const departure = home ? 48.75 : circle ? 38 : 82;
  const early = circle ? 1.22 + 0.21 * pace : 0.54 * pace;
  const late = circle ? 1.09 - 0.18 * pace : 0.36 * Math.cos(character);
  return { arrival, departure, early, late, character, pace };
}
export function shopsAfterFuel(minute: number, seed: number) {
  return visitPlan('shell', minute, seed).character % 3 !== 1;
}
function routePoint(drive: Drive, time: number, plan: ReturnType<typeof visitPlan>) {
  const { arrival, departure, early, late, pace } = plan;
  const start = arrival - early,
    finish = departure + late;
  const approach = drive.destination === 'parking' ? 9 : 4;
  const from = (time - start + approach) / approach;
  const to = (time - finish) / 4;
  // Each driver eases off at a different point before steering in.
  // Ease back to the common speed before the tight turn itself.
  const bend = drive.destination === 'parking' ? 23.5 : drive.destination === 'circle' ? 23 : 50.5;
  const approachShift = 0.46 * pace * ease((time - bend + 3) / 3) * (1 - ease((time - bend) / 3));
  const clock =
    time < start ? time + early * ease(from) + approachShift : time <= finish ? arrival : time - late * (1 - ease(to));
  // A small correction as the driver lines up, settling at rest.
  const p = sample(drive, clock);
  const correction =
    pace *
    (0.16 * Math.sin(Math.PI * ease(from * 1.6)) ** 2 +
      0.21 * Math.sin(Math.PI * ease((time - bend + 4) / 6)) ** 2 +
      (drive.reverse ? 0 : 0.15) * Math.sin(Math.PI * ease(to)) ** 2);
  return { x: p.x - Math.sin(p.angle) * correction, z: p.z + Math.cos(p.angle) * correction };
}

// The place a path has reached. One for every path in this file: read it before
// asking for the next.
const spot = { x: 0, z: 0 };
type Moving = Pose & { ride: Ride };
const createMoving = (): Moving => ({
  x: 0, z: 0, angle: 0, ride: { speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 },
});

// Convert the timed spline to metres once per trip. Separate gears allow
// the rear axle to lead on the way out and trail on the way in.
function* profile(drive: Drive, n: number, seed: number) {
  const plan = visitPlan(drive.destination, n, seed);
  const first = drive.path[0][0],
    last = drive.path[drive.path.length - 1][0];
  const hz = 24;
  const count = Math.ceil((last - first) * hz + 1);
  const xs = new Float64Array(count), zs = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const p = routePoint(drive, first + i / hz, plan);
    xs[i] = p.x;
    zs[i] = p.z;
    if (i % 6 === 5) yield;
  }
  const lengths = new Float64Array(count);
  for (let i = 1; i < count; i++) lengths[i] = lengths[i - 1] + norm(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  const at = (t: number) => {
    const f = Math.max(0, Math.min(count - 1, (t - first) * hz)),
      i = Math.floor(f);
    return lengths[i] + (f - i) * (lengths[Math.ceil(f)] - lengths[i]);
  };
  const reverse = drive.reverse;
  const begin = reverse ? at(plan.departure + plan.late) : Infinity;
  const end = reverse ? at(reverse[1]) : Infinity;
  const signed = (s: number) => s - 2 * Math.max(0, Math.min(end, s) - begin);
  // Where the car stands, the moments it stops and sets off, and where the
  // tyres count from.
  const parked = sample(drive, plan.arrival);
  const stops = plan.arrival - plan.early, leaves = plan.departure + plan.late;
  const origin = at(plan.arrival - plan.early + 1);
  // Backing out ends here, at a stop.
  const turned = reverse ? (reverse[1] - first) * hz : 0, out = signed(end);
  const now = { s: 0, distance: 0, back: false };
  const path = (metres: number) => {
    const { s, distance, back } = now;
    if (s >= end && metres < out) {
      spot.x = xs[turned] + metres - out;
      spot.z = zs[turned];
      return spot;
    }
    const target = s + (back ? -1 : 1) * (metres - distance);
    if (back && target >= end) {
      spot.x = xs[turned] - (target - end);
      spot.z = zs[turned];
      return spot;
    }
    let lo = 0,
      hi = count - 1;
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1;
      if (lengths[mid] < target) lo = mid;
      else hi = mid;
    }
    const f = (target - lengths[lo]) / (lengths[hi] - lengths[lo]);
    spot.x = xs[lo] + f * (xs[hi] - xs[lo]);
    spot.z = zs[lo] + f * (zs[hi] - zs[lo]);
    return spot;
  };
  const velocity = (time: number) => (signed(at(time)) - signed(at(time - 0.15))) / 0.15;
  return function pose(time: number, paint: number, car: Moving) {
    if (time >= stops && time <= leaves) {
      const { ride } = car;
      car.x = parked.x;
      car.z = parked.z;
      car.angle = parked.angle;
      ride.speed = ride.distance = ride.curvature = ride.pitch = ride.roll = 0;
      return;
    }
    now.s = at(time);
    now.back = now.s > begin && now.s < end;
    now.distance = signed(now.s);
    const speed = velocity(time);
    drivePose(paint, path, now.distance, speed, (speed - velocity(time - 0.15)) / 0.15, false, car);
    car.ride.distance -= origin;
  };
}
function* planTrip(area: District, n: number, seed: number) {
  const drive = yield* planDrive(area, n, visitPlan(area.destination, n, seed).character);
  return drive && (yield* profile(drive, n, seed));
}
type Pilot = ReturnType<typeof profile> extends Generator<void, infer T> ? T : never;
type Trip = { n: number; seed: number; car: string; owner: string; work?: ReturnType<typeof planTrip>; pose?: Pilot | null };
// Two overlapping minutes and the one being planned, three destinations each.
// A slot is reused every third minute, which bounds storage across sleeps.
const trips: Trip[] = [];
function tripAt(area: District, n: number, seed: number) {
  const slot = 3 * (((n % 3) + 3) % 3) + area.paint;
  const trip = trips[slot];
  if (trip?.n === n && trip.seed === seed) return trip;
  const car = area.destination + n;
  return (trips[slot] = { n, seed, car, owner: 'owner' + car, work: planTrip(area, n, seed) });
}
function advance(trip: Trip, steps: number) {
  for (; trip.work && steps > 0; steps--) {
    const step = trip.work.next();
    if (!step.done) continue;
    trip.pose = step.value;
    trip.work = undefined;
  }
}
// Three trips set off on the minute, and planning them all at once stopped a
// slow display for a fifth of a second. Take a few of the 2100 steps on every
// frame of the minute before. The plan is the same however it is divided.
function planAhead(minute: number, seed: number) {
  for (const n of [minute, minute + 1]) {
    for (const area of districts) {
      const trip = tripAt(area, n, seed);
      if (trip.work) return advance(trip, 3);
    }
  }
}
// The paths of a car that has to make way for a bus, on its way back into the
// traffic. The buses are those of the call that asks.
let ahead: readonly Bus[] = [];
// Past the bus stop at the kerb, by the other lane.
const roundStop = (z: number) => {
  let change = 0;
  for (let i = 0; i < ahead.length; i++) {
    const bus = ahead[i];
    if (bus.direction !== 'south') continue;
    change = Math.max(change, ease((44 - Math.abs(bus.z - z - 4)) / 26));
  }
  spot.x = -3.55 + 3.45 * change * ease((z + 28) / 28);
  spot.z = z;
  return spot;
};
function passing(d: number) {
  let change = 0;
  for (let i = 0; i < ahead.length; i++) {
    const bus = ahead[i];
    if (bus.direction !== 'west' || bus.travel === undefined) continue;
    const gap = 26 + bus.travel - d;
    change = Math.max(change, ease((36 - Math.abs(gap - 3)) / 22));
  }
  return change * ease((d + 57) / 15);
}
const deck: Pose = { x: 0, z: 0, angle: 0 };
const roundWestbound = (d: number) => roadPose(-d, -5.3 + 3.22 * passing(d), false, deck);

// Hold inside the driveway until the tail of a bus clears the cycle track.
// Ease back up to road speed before joining the through lane.
const setOff = (t: number) => (t < 0 ? 0 : t < 1.6 ? (t * t) / 3.2 : t - 0.8);
function heldBack(time: number, buses: readonly Bus[]) {
  let clock = time;
  for (let i = 0; i < buses.length; i++) {
    const bus = buses[i];
    if (bus.direction !== 'south' || bus.z > 36) continue;
    const crossing = time - (bus.z + 71.5) / 8;
    if (crossing < 58 || crossing > 66) continue;
    const release = crossing + 1.05;
    const hold = 59.85 + setOff(time - release) - setOff(59.85 - time);
    clock = Math.min(clock, hold + (time - hold) * ease((time - release - 4) / 8));
  }
  return clock;
}

// Its key and that of its driver, when it came, and by how many seconds it is late.
type Visitor = Moving & {
  paint: number; destination: District['destination']; minute: number; key: string; owner: string; late: number;
};
const createVisitor = (): Visitor => ({
  ...createMoving(), paint: 0, destination: 'parking', minute: 0, key: '', owner: '', late: 0,
});

// For how many seconds a visitor puts up with standing still. Longer than those on
// the road: in a car park nobody gets anywhere without a journey to follow.
const PATIENCE = 60;

// The cars that call at the car park and the fuel stations. The records in
// `out`, if there are any, are filled in again for this moment. Somebody who was held
// up on the way has a timetable that waits for them, as on the bridges. Without that
// it would drive on alone, and they would cut across the yards to catch up.
export function visitors(
  seconds: number, seed = 0, buses: readonly Bus[] = [], out: Visitor[] = [],
  planner?: { late(key: string, patience: number): number },
) {
  const minute = Math.floor(seconds / 60);
  let count = 0;
  ahead = buses;
  // Consecutive trips can be on opposite ends of the road at once.
  for (let n = minute - 1; n <= minute; n++) {
    for (let k = 0; k < districts.length; k++) {
      const drive = districts[k], elapsed = seconds - 60 * n;
      if (elapsed < drive.first) continue;
      const paint = (((n * 5 + drive.paint * 3 + 6) % 14) + 14) % 14;
      // Plan the rest now on the first frame, or after the clock jumped.
      const trip = tripAt(drive, n, seed);
      const held = planner ? planner.late(trip.car, PATIENCE) : 0, late = Math.max(0, held), time = elapsed - late;
      if (time > drive.last || held === -Infinity) continue;
      if (trip.work) advance(trip, Infinity);
      if (!trip.pose) continue;
      const car = (out[count++] ??= createVisitor());
      car.paint = paint;
      car.destination = drive.destination;
      car.minute = n;
      car.key = trip.car;
      car.owner = trip.owner;
      car.late = late;
      const clock = drive.destination === 'parking' && time > 57 && time < 79 ? heldBack(time, buses) : time;
      trip.pose(clock, paint, car);
      const { ride } = car;
      if (clock !== time) ride.speed *= Math.min(1, Math.abs(clock - 59.85) / 0.8);
      if (drive.destination === 'parking' && car.z > -28 && time > 68) {
        const { distance } = ride;
        if (roundStop(car.z).x > -3.55) {
          drivePose(paint, roundStop, car.z, ride.speed, 0, false, car);
          ride.distance = distance;
        }
      }
      // A returning customer joins westbound traffic. Start moving into
      // the through lane well before the back of a stopped or slower 164.
      if (drive.destination === 'circle' && time >= 51.6) {
        const s = 9.8 * (time - 54) - 38;
        const { distance } = ride;
        if (passing(s) > 0) {
          drivePose(paint, roundWestbound, s, 9.8, 0, false, car);
          ride.distance = distance;
        }
      }
    }
  }
  planAhead(minute, seed);
  if (out.length !== count) out.length = count;
  return out;
}

// A walk: a time and a place for each corner, one after the other. Those who
// walk the same way every time share one, and `count` says how much of it is
// in use.
export type Walk = { marks: Float64Array; count: number };
export function walkOf(...marks: Mark[]): Walk {
  return { marks: Float64Array.from(marks.flat()), count: marks.length };
}
export type Mark = [time: number, x: number, z: number];
type Stride = { x: number; z: number; distance: number; speed: number; angle: number };

// Round the corner between consecutive walking segments, with a shorter
// blend at a doorway. The same path works in either direction.
const rounded = (s: number, blend: number) => (s < -blend ? 0 : s > blend ? s : (s + blend) ** 2 / (4 * blend));
const reached = { x: 0, z: 0, distance: 0 };
function walked({ marks, count }: Walk, t: number) {
  let x = marks[1],
    z = marks[2],
    distance = 0;
  for (let i = 3; i < count * 3; i += 3) {
    const a = marks[i - 3], u = marks[i - 2], v = marks[i - 1];
    const b = marks[i], X = marks[i + 1], Z = marks[i + 2];
    const blend = Math.min(0.24, (b - a) * 0.32);
    const f = (rounded(t - a, blend) - rounded(t - b, blend)) / (b - a);
    x += (X - u) * f;
    z += (Z - v) * f;
    distance += norm(X - u, Z - v) * f;
  }
  reached.x = x;
  reached.z = z;
  reached.distance = distance;
  return reached;
}
export function walkRoute(
  walk: Walk, time: number, out: Stride = { x: 0, z: 0, distance: 0, speed: 0, angle: 0 },
) {
  const { x, z, distance } = walked(walk, time);
  const next = walked(walk, time + 0.085);
  out.x = x;
  out.z = z;
  out.distance = distance;
  out.speed = (next.distance - distance) / 0.085;
  out.angle = Math.atan2(next.z - z, next.x - x);
  return out;
}

// Driver coordinates are relative to the stopped vehicle. +x is the
// bonnet, -z the driver's door. The filler is beside the rear wheel.
type Owner = Pose & { step: number; paint: number; crouch: number };
export type StopAction = {
  braking: boolean;
  // The driver is out of the car, or in the shop.
  away: boolean;
  door: number;
  fuel: number;
  opening: number;
  driver?: Owner;
  // Who that is when there is one, kept for the next time.
  owner: Owner;
};
export const createStop = (): StopAction => ({
  braking: false, away: false, door: 0, fuel: 0, opening: 0, driver: undefined,
  owner: { x: 0, z: 0, angle: 0, step: 0, paint: 0, crouch: 0 },
});
// The errand being walked, written down afresh for each: the hours of it depend
// on the driver and shift a little with the clock.
const errands: Walk = { marks: new Float64Array(3 * 14), count: 0 };
const stride: Stride = { x: 0, z: 0, distance: 0, speed: 0, angle: 0 };
function mark(time: number, x: number, z: number) {
  const { marks } = errands, i = 3 * errands.count++;
  marks[i] = time;
  marks[i + 1] = x;
  marks[i + 2] = z;
}
export function errand(car: Visitor, seconds: number, seed = 0, out = createStop()): StopAction {
  const { arrival, departure, early, late, character, pace } = visitPlan(car.destination, car.minute, seed);
  const clock = seconds - car.minute * 60 - car.late;
  const elapsed = clock - arrival + early,
    left = departure + late - clock;
  out.braking = elapsed >= -2.6 && elapsed < 0.44;
  out.door = out.fuel = out.opening = 0;
  out.driver = undefined;
  out.away = false;
  if (elapsed < 0 || left < 0) return out;
  const home = car.destination === 'parking',
    circle = car.destination === 'circle';
  const shopping = !home && !circle && shopsAfterFuel(car.minute, seed);
  const fuelSide = circle ? 1 : -1;
  const edge = Math.min(elapsed, left);
  out.door = ease((edge - 0.1) / 0.38) * (1 - ease((edge - 0.91) / 0.45));
  if (edge < 0.46) return out;
  out.away = true;
  const duration = elapsed + left;
  let opening = 0,
    inside = false,
    fuel = false,
    bag = false,
    facing = 0;
  // Out of the seat, and round the door.
  errands.count = 0;
  mark(0.46, 0.12, -0.65);
  mark(1.02, 0.06, -1.37);
  if (home) {
    const entrance = homeEntrances[car.minute & 1 ? 0 : 1];
    const end = car.x - entrance.x;
    const run = 0.5 * duration - 0.48;
    const corner = 2.3 + 0.1 * pace;
    mark(corner, 2.85, -1.37);
    // On the shorter walk use the spare time to check the phone outside.
    if (Math.abs(end + 1.37) < 2) {
      mark(run - 1.75, 2.85, -1.37);
      mark(run - 1.43, 3.32, end);
    } else mark(run - 1.75, 2.85, end);
    mark(run, 6.85, end);
    opening = ease((edge - run + 1.18) / 0.67);
    inside = edge >= run - 0.12;
    facing = 0;
    bag = elapsed < left && character % 2 === 1;
  } else if (circle) {
    mark(2.28, -2.61, -1.37);
    mark(3.57, -2.61, 1.31);
    mark(4.18, -1.46, 1.31);
    fuel = edge >= 4.07;
    facing = -Math.PI / 2;
  } else {
    const fillEnd = shopping ? 4.7 + pace * 0.45 : duration - 2.8;
    mark(2.05, -1.35, -1.34);
    mark(fillEnd, -1.35, -1.34);
    fuel = elapsed > 1.92 && elapsed < fillEnd;
    facing = Math.PI / 2;
    if (shopping) {
      // Walk around the end of the second island and past the displays.
      const doorZ = shell.z - pumpZ;
      mark(fillEnd + 2.55, 3.35, -1.36);
      mark(fillEnd + 6.32, 3.35, doorZ - 2.5);
      mark(fillEnd + 7.82, 6, doorZ - 2.5);
      mark(fillEnd + 9.32, 6, doorZ + 0.55);
      mark(duration - 9.08, 6, doorZ + 0.55);
      mark(duration - 7.44, 6, doorZ - 2.5);
      mark(duration - 6.02, 3.35, doorZ - 2.5);
      mark(duration - 2.45, 3.35, -1.36);
    }
    mark(duration - 1.02, 0.06, -1.37);
    mark(duration - 0.46, 0.12, -0.65);
  }
  const returning = (home || circle) && elapsed > left;
  const p = walkRoute(errands, home || circle ? edge : elapsed, stride);
  if (shopping) {
    opening = ease((p.z - (shell.z - pumpZ) + 1.55) / 1.32);
    inside = p.z > shell.z - pumpZ + 0.24;
    bag = left < 9.08;
  }
  out.opening = opening;
  out.fuel = fuel ? fuelSide : 0;
  if (inside) return out;
  const c = Math.cos(car.angle),
    s = Math.sin(car.angle);
  const walking = p.speed > 0.14;
  const angle = walking && !fuel ? p.angle + (returning ? Math.PI : 0) : facing + 0.12 * Math.sin(elapsed * 2);
  const driver = (out.driver = out.owner);
  driver.x = car.x + p.x * c - p.z * s;
  driver.z = car.z + p.x * s + p.z * c;
  driver.angle = car.angle + angle;
  driver.step = fuel ? 10 : walking ? (Math.floor(p.distance * 4.85) & 7) + (bag ? 11 : 0) : 9;
  driver.paint = character % 12;
  driver.crouch = 0.61 * (1 - ease((edge - 0.46) / 0.52));
  return out;
}
