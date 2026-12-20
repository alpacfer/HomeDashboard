import { entrances, fronts, stations } from './street-plan';
import { roadPose, type Pose } from './street-traffic';

// A knot gives the clock time, position and velocity in metres per second.
// Tangents match on both sides of each turn. The straight road approaches
// extend to the edge of town so a change of camera cannot spawn a visitor.
type Knot = [time: number, x: number, z: number, vx: number, vz: number];
type Drive = { path: Knot[]; reverse?: [number, number]; paint: number; destination: 'parking' | 'circle' | 'shell' };
export const parkingBay = (index: number) => -42 + 2.8 * index + 1.35;
const circle = stations[0],
  shell = stations[1];
const pumpX = circle.x + circle.canopy * 0.31 - 2.42;
const pumpZ = shell.z - 10 - shell.canopy * 0.31 + 2.42;

function lot(index: number): Drive {
  const x = parkingBay(index);
  return {
    destination: 'parking',
    paint: 0,
    reverse: [48.75, 53.75],
    path: [
      [0, -3.55, -267, 0, 9],
      [19, -3.55, -96, 0, 9],
      [22, -3.55, -77, 0, 4],
      [24.5, -9, -71.5, -3.8, 0],
      [index === 4 ? 29 : 25.8, x + 5, -71.5, -3, 0],
      [index === 4 ? 32 : 30.8, x, -66.5, 0, 2],
      [35, x, -63.5, 0, 0],
      [48.75, x, -63.5, 0, 0],
      [50.5, x, -66.5, 0, -2.6],
      [53.15, x - 4.2, -71.5, -2.65, 0],
      [53.75, x - 5, -71.5, 0, 0],
      [54.75, x - 4, -71.5, 2, 0],
      [60.25, -9, -71.5, 4, 0],
      [62.75, -3.55, -66, 0, 4],
      [68, -3.55, -40, 0, 9],
      [102, -3.55, 266, 0, 9],
    ],
  };
}
// East of the square these coordinates run along Kildegårdsvej. The two
// canopies face different ways. Circle K has a return loop behind its pumps.
const circleDrive: Drive = {
  destination: 'circle',
  paint: 1,
  path: [
    [0, 275, -5.3, -9.6, 0],
    [18, 102.2, -5.3, -9.6, 0],
    [22, 79, -5.3, -4, 0],
    [24.6, pumpX, -11.6, 0, -4],
    [27, pumpX, -21, 0, -3.4],
    [30.5, pumpX, circle.z + 10, 0, 0],
    [38, pumpX, circle.z + 10, 0, 0],
    [41, pumpX, -30, 0, -2.2],
    [43.6, circle.x, -33.5, -2.7, 0],
    [46, 2 * circle.x - pumpX, -30, 0, 2.7],
    [50, 2 * circle.x - pumpX, -11, 0, 5.6],
    [51.6, 57.6, -5.3, -5.6, 0],
    [54, 38, -5.3, -9.8, 0],
    [85, -265.8, -5.3, -9.8, 0],
  ],
};
const shellDrive: Drive = {
  destination: 'shell',
  paint: 2,
  path: [
    [13, -265, 5.3, 10, 0],
    [46, 65, 5.3, 10, 0],
    [49, 86, 5.3, 4, 0],
    [51.4, 92, 11.3, 0, 4],
    [52.3, 92, 14.4, 0, 3.3],
    [55, 97.7, pumpZ, 3, 0],
    [58, shell.x - 6, pumpZ, 0, 0],
    [82, shell.x - 6, pumpZ, 0, 0],
    [85, 108, pumpZ, 3.6, 0],
    [87.5, 114, 14, 0, -3.8],
    [88.2, 114, 11.3, 0, -4],
    [90.6, 120, 5.3, 4, 0],
    [94, 145, 5.3, 10, 0],
    [107, 275, 5.3, 10, 0],
  ],
};
const lots = [lot(4), lot(8)];
function sample(drive: Drive, time: number): Pose {
  const { path, reverse } = drive;
  let i = 1;
  while (time > path[i][0]) i++;
  const [a, x, z, u, v] = path[i - 1],
    [b, X, Z, U, V] = path[i];
  const dt = b - a,
    t = (time - a) / dt;
  const component = (p: number, q: number, d: number, e: number) => {
    const A = 3 * (q - p) - dt * (2 * d + e),
      B = 2 * (p - q) + dt * (d + e);
    return [p + t * (dt * d + t * (A + t * B)), dt * d + t * (2 * A + 3 * t * B)];
  };
  const [px, dx] = component(x, X, u, U),
    [pz, dz] = component(z, Z, v, V);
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
export function visitors(seconds: number, seed = 0) {
  const minute = Math.floor(seconds / 60);
  const cars = [];
  // Consecutive trips can be on opposite ends of the road at once.
  for (const n of [minute - 1, minute]) {
    const time = seconds - 60 * n;
    for (const drive of [lots[n & 1], circleDrive, shellDrive]) {
      if (time < drive.path[0][0] || time > drive.path[drive.path.length - 1][0]) continue;
      const paint = (((n * 5 + drive.paint * 3 + 6) % 14) + 14) % 14;
      const { arrival, departure, early, late, pace } = visitPlan(drive.destination, n, seed);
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
        time < start
          ? time + early * ease(from) + approachShift
          : time <= finish
            ? arrival
            : time - late * (1 - ease(to));
      // A small correction as the driver lines up, settling at rest.
      const p = sample(drive, clock);
      const correction =
        pace *
        (0.16 * Math.sin(Math.PI * ease(from)) ** 2 +
          0.21 * Math.sin(Math.PI * ease((time - bend + 4) / 6)) ** 2 +
          0.15 * Math.sin(Math.PI * ease(to)) ** 2);
      cars.push({
        ...p,
        x: p.x - Math.sin(p.angle) * correction,
        z: p.z + Math.cos(p.angle) * correction,
        paint,
        destination: drive.destination,
        minute: n,
      });
    }
  }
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
