import { drivePose } from './street-chassis';
import { entrances, fronts, stations, type Plot } from './street-plan';
import { CROSS, signals, streetLights, roadPose, type Bus, type Pose } from './street-traffic';

import { interpolate, search, type Gate, type State } from './street-routing';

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
    open(minute & 1 ? 30.8 : 32, bay, -66.5, 0, 2, 0, 0.22);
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

// Convert the timed spline to metres once per trip. Separate gears allow
// the rear axle to lead on the way out and trail on the way in.
function* profile(drive: Drive, n: number, seed: number) {
  const plan = visitPlan(drive.destination, n, seed);
  const first = drive.path[0][0],
    last = drive.path[drive.path.length - 1][0];
  const hz = 24;
  const points: ReturnType<typeof routePoint>[] = [];
  for (let i = 0; i < (last - first) * hz + 1; i++) {
    points.push(routePoint(drive, first + i / hz, plan));
    if (i % 6 === 5) yield;
  }
  const lengths = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1],
      q = points[i];
    lengths[i] = lengths[i - 1] + Math.hypot(q.x - p.x, q.z - p.z);
  }
  const at = (t: number) => {
    const f = Math.max(0, Math.min(points.length - 1, (t - first) * hz)),
      i = Math.floor(f);
    return lengths[i] + (f - i) * (lengths[Math.ceil(f)] - lengths[i]);
  };
  const reverse = drive.reverse;
  const begin = reverse ? at(plan.departure + plan.late) : Infinity;
  const end = reverse ? at(reverse[1]) : Infinity;
  const signed = (s: number) => s - 2 * Math.max(0, Math.min(end, s) - begin);
  function pose(time: number, paint: number) {
    const s = at(time),
      back = s > begin && s < end;
    const distance = signed(s);
    const path = (metres: number) => {
      if (s >= end && metres < signed(end)) {
        const p = points[(reverse![1] - first) * hz];
        return { x: p.x + metres - signed(end), z: p.z };
      }
      const target = s + (back ? -1 : 1) * (metres - distance);
      let lo = 0,
        hi = points.length - 1;
      if (back && target >= end) {
        const p = points[(reverse![1] - first) * hz];
        return { x: p.x - (target - end), z: p.z };
      }
      while (hi - lo > 1) {
        const mid = (hi + lo) >> 1;
        if (lengths[mid] < target) lo = mid;
        else hi = mid;
      }
      const p = points[lo],
        q = points[hi],
        f = (target - lengths[lo]) / (lengths[hi] - lengths[lo]);
      return { x: p.x + f * (q.x - p.x), z: p.z + f * (q.z - p.z) };
    };
    const velocity = (dt: number) => (signed(at(time + dt)) - signed(at(time + dt - 0.15))) / 0.15;
    const stopped = time >= plan.arrival - plan.early && time <= plan.departure + plan.late;
    const result = drivePose(paint, path, distance, velocity(0), stopped ? 0 : (velocity(0) - velocity(-0.15)) / 0.15);
    result.ride.distance -= at(plan.arrival - plan.early + 1);
    if (stopped) {
      const p = sample(drive, plan.arrival);
      return { ...p, ride: { ...result.ride, curvature: 0, roll: 0, distance: 0, speed: 0 } };
    }
    return result;
  }
  return pose;
}
function* planTrip(area: District, n: number, seed: number) {
  const drive = yield* planDrive(area, n, visitPlan(area.destination, n, seed).character);
  return drive && (yield* profile(drive, n, seed));
}
type Pilot = ReturnType<typeof profile> extends Generator<void, infer T> ? T : never;
type Trip = { n: number; seed: number; work?: ReturnType<typeof planTrip>; pose?: Pilot | null };
// Two overlapping minutes and the one being planned, three destinations each.
// A slot is reused every third minute, which bounds storage across sleeps.
const trips: Trip[] = [];
function tripAt(area: District, n: number, seed: number) {
  const slot = 3 * (((n % 3) + 3) % 3) + area.paint;
  const trip = trips[slot];
  if (trip?.n === n && trip.seed === seed) return trip;
  return (trips[slot] = { n, seed, work: planTrip(area, n, seed) } as Trip);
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
export function visitors(seconds: number, seed = 0, buses: Bus[] = []) {
  const minute = Math.floor(seconds / 60);
  const cars = [];
  // Consecutive trips can be on opposite ends of the road at once.
  for (const n of [minute - 1, minute]) {
    const time = seconds - 60 * n;
    for (const drive of districts) {
      if (time < drive.first || time > drive.last) continue;
      const paint = (((n * 5 + drive.paint * 3 + 6) % 14) + 14) % 14;
      // Plan the rest now on the first frame, or after the clock jumped.
      const trip = tripAt(drive, n, seed);
      advance(trip, Infinity);
      const { pose } = trip;
      if (!pose) continue;
      // Hold inside the driveway until the tail clears the cycle track.
      // Ease back up to road speed before joining the through lane.
      let clock = time;
      if (drive.destination === 'parking' && time > 57 && time < 79) {
        for (const bus of buses) {
          if (bus.direction !== 'south' || bus.z > 36) continue;
          const crossing = time - (bus.z + 71.5) / 8;
          if (crossing < 58 || crossing > 66) continue;
          const release = crossing + 1.05;
          const ramp = (t: number) => (t < 0 ? 0 : t < 1.6 ? (t * t) / 3.2 : t - 0.8);
          const hold = 59.85 + ramp(time - release) - ramp(59.85 - time);
          clock = Math.min(clock, hold + (time - hold) * ease((time - release - 4) / 8));
        }
      }
      let car = pose(clock, paint);
      if (clock !== time) {
        car.ride.speed *= Math.min(1, Math.abs(clock - 59.85) / 0.8);
      }
      if (drive.destination === 'parking' && car.z > -28 && time > 68) {
        const path = (z: number) => {
          let change = 0;
          for (const bus of buses) {
            if (bus.direction !== 'south') continue;
            change = Math.max(change, ease((44 - Math.abs(bus.z - z - 4)) / 26));
          }
          return { x: -3.55 + 3.45 * change * ease((z + 28) / 28), z };
        };
        if (path(car.z).x > -3.55) {
          const adjusted = drivePose(paint, path, car.z, car.ride.speed, 0);
          adjusted.ride.distance = car.ride.distance;
          car = adjusted;
        }
      }
      // A returning customer joins westbound traffic. Start moving into
      // the through lane well before the back of a stopped or slower 164.
      if (drive.destination === 'circle' && time >= 51.6) {
        const s = 9.8 * (time - 54) - 38;
        const passing = (d: number) => {
          let change = 0;
          for (const bus of buses) {
            if (bus.direction !== 'west' || bus.travel === undefined) continue;
            const gap = 26 + bus.travel - d;
            change = Math.max(change, ease((36 - Math.abs(gap - 3)) / 22));
          }
          return change * ease((d + 57) / 15);
        };
        if (passing(s) > 0) {
          const path = (d: number) => roadPose(-d, -5.3 + 3.22 * passing(d));
          const adjusted = drivePose(paint, path, s, 9.8, 0);
          adjusted.ride.distance = car.ride.distance;
          car = adjusted;
        }
      }
      cars.push({
        ...car,
        paint,
        destination: drive.destination,
        minute: n,
      });
    }
  }
  planAhead(minute, seed);
  return cars;
}

type Visitor = ReturnType<typeof visitors>[number];
type Mark = [time: number, x: number, z: number];

// Round the corner between consecutive walking segments, with a shorter
// blend at a doorway. The same path works in either direction.
export function walkRoute(path: Mark[], time: number) {
  const point = (t: number) => {
    let x = path[0][1],
      z = path[0][2],
      distance = 0;
    for (let i = 1; i < path.length; i++) {
      const [a, u, v] = path[i - 1],
        [b, X, Z] = path[i];
      const blend = Math.min(0.24, (b - a) * 0.32);
      const ramp = (s: number) => (s < -blend ? 0 : s > blend ? s : (s + blend) ** 2 / (4 * blend));
      const f = (ramp(t - a) - ramp(t - b)) / (b - a);
      x += (X - u) * f;
      z += (Z - v) * f;
      distance += Math.hypot(X - u, Z - v) * f;
    }
    return { x, z, distance };
  };
  const p = point(time),
    q = point(time + 0.085);
  const speed = (q.distance - p.distance) / 0.085;
  return { ...p, speed, angle: Math.atan2(q.z - p.z, q.x - p.x) };
}

// Driver coordinates are relative to the stopped vehicle. +x is the
// bonnet, -z the driver's door. The filler is beside the rear wheel.
type StopAction = {
  braking: boolean;
  door: number;
  fuel?: number;
  opening?: number;
  driver?: Pose & { step: number; paint: number; crouch: number };
};
export function errand(car: Visitor, seconds: number, seed = 0): StopAction {
  const { arrival, departure, early, late, character, pace } = visitPlan(car.destination, car.minute, seed);
  const clock = seconds - car.minute * 60;
  const elapsed = clock - arrival + early,
    left = departure + late - clock;
  const braking = elapsed >= -2.6 && elapsed < 0.44;
  if (elapsed < 0 || left < 0) return { braking, door: 0 };
  const home = car.destination === 'parking',
    circle = car.destination === 'circle';
  const shopping = !home && !circle && shopsAfterFuel(car.minute, seed);
  const fuelSide = circle ? 1 : -1;
  const edge = Math.min(elapsed, left);
  const door = ease((edge - 0.1) / 0.38) * (1 - ease((edge - 0.91) / 0.45));
  if (edge < 0.46) return { braking, door };
  const duration = elapsed + left;
  const seat: Mark = [0.46, 0.12, -0.65],
    outside: Mark = [1.02, 0.06, -1.37];
  let path: Mark[];
  let opening = 0,
    inside = false,
    fuel = false,
    bag = false,
    facing = 0;
  if (home) {
    const entrance = fronts.parking.at(entrances.parking[car.minute & 1 ? 0 : 1]);
    const end = car.x - entrance.x;
    const run = 0.5 * duration - 0.48;
    const corner = 2.3 + 0.1 * pace;
    const route: Mark[] = [seat, outside, [corner, 2.85, -1.37], [run - 1.75, 2.85, end], [run, 6.85, end]];
    // On the shorter walk use the spare time to check the phone outside.
    if (Math.abs(end + 1.37) < 2) route.splice(3, 1, [run - 1.75, 2.85, -1.37], [run - 1.43, 3.32, end]);
    path = route;
    opening = ease((edge - run + 1.18) / 0.67);
    inside = edge >= run - 0.12;
    facing = 0;
    bag = elapsed < left && character % 2 === 1;
  } else if (circle) {
    path = [seat, outside, [2.28, -2.61, -1.37], [3.57, -2.61, 1.31], [4.18, -1.46, 1.31]];
    fuel = edge >= 4.07;
    facing = -Math.PI / 2;
  } else {
    const fillEnd = shopping ? 4.7 + pace * 0.45 : duration - 2.8;
    path = [seat, outside, [2.05, -1.35, -1.34], [fillEnd, -1.35, -1.34]];
    fuel = elapsed > 1.92 && elapsed < fillEnd;
    facing = Math.PI / 2;
    if (shopping) {
      // Walk around the end of the second island and past the displays.
      const doorZ = shell.z - pumpZ;
      path.push(
        [fillEnd + 2.55, 3.35, -1.36],
        [fillEnd + 6.32, 3.35, doorZ - 2.5],
        [fillEnd + 7.82, 6, doorZ - 2.5],
        [fillEnd + 9.32, 6, doorZ + 0.55],
        [duration - 9.08, 6, doorZ + 0.55],
        [duration - 7.44, 6, doorZ - 2.5],
        [duration - 6.02, 3.35, doorZ - 2.5],
        [duration - 2.45, 3.35, -1.36],
      );
    }
    path.push([duration - outside[0], outside[1], outside[2]], [duration - seat[0], seat[1], seat[2]]);
  }
  const returning = (home || circle) && elapsed > left;
  const p = walkRoute(path, home || circle ? edge : elapsed);
  if (shopping) {
    opening = ease((p.z - (shell.z - pumpZ) + 1.55) / 1.32);
    inside = p.z > shell.z - pumpZ + 0.24;
    bag = left < 9.08;
  }
  const base = { door, braking, opening, fuel: fuel ? fuelSide : 0 };
  if (inside) return base;
  const c = Math.cos(car.angle),
    s = Math.sin(car.angle);
  const walking = p.speed > 0.14;
  const angle = walking && !fuel ? p.angle + (returning ? Math.PI : 0) : facing + 0.12 * Math.sin(elapsed * 2);
  const step = fuel ? 10 : walking ? (Math.floor(p.distance * 4.85) & 7) + (bag ? 11 : 0) : 9;
  return {
    ...base,
    driver: {
      x: car.x + p.x * c - p.z * s,
      z: car.z + p.x * s + p.z * c,
      angle: car.angle + angle,
      step,
      paint: character % 12,
      crouch: 0.61 * (1 - ease((edge - 0.46) / 0.52)),
    },
  };
}
