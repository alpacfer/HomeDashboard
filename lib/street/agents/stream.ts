// Cars and bicycles through the two junctions: the waves of each green light,
// and the one car a minute that may turn right.
import { drivePose, pedalStep } from '@/lib/street/chassis';
import type { StreetPhysics } from '@/lib/street/physics';
import {
  CROSS, EAST, SKEW, SIGNAL_OFFSET, WEST, bridgeLane, cycleLane, roadPose, type Bus, type Pose,
} from '@/lib/street/traffic';
import { follow, random, roll, smooth, temperament, type Traveller } from './temper';
import { clearTime } from './walkers';

const span = EAST / Math.cos(CROSS);
const halfPi = Math.PI / 2;

// Right turns leave the one-way service road on the outside of the
// junction. Join the outgoing lane tangentially, including the skew.
function right(side: number, bike: boolean, d: number, bias: number, reach: number): Pose {
  const x = side > 0 ? 0 : EAST;
  const start = bike ? 6.22 : 3.55;
  const angle = side > 0 ? WEST : CROSS;
  const end = (bike ? (side > 0 ? 7.52 : 8.24) : 1.76) + bias;
  const corner = -(end + start * Math.sin(angle)) / Math.cos(angle);

  const a = corner - reach;
  const b = (start + end * Math.sin(angle)) / Math.cos(angle) + reach;
  if (d < a) {
    if (!bike) return { x: x - side * start, z: x * SKEW + side * d, angle: side * halfPi };
    const p = lane(side, false, true, d, bias * smooth((a - d) / 5));
    const q = lane(side, false, true, d + 0.5, bias * smooth((a - d - 0.5) / 5));
    return { ...p, angle: Math.atan2(q.z - p.z, q.x - p.x) };
  }
  const u = Math.min(1, (d - a) / (2 * reach));
  const tail = Math.max(0, d - a - 2 * reach);
  const out = b - reach + reach * u * u + tail;
  const p = {
    x: x - side * (out * Math.cos(angle) - end * Math.sin(angle)),
    z: x * SKEW - side * (out * Math.sin(angle) + end * Math.cos(angle)),
  };
  return {
    x: p.x,
    z: p.z - side * reach * (1 - u) ** 2,
    angle: Math.atan2(side * (1 - u - u * Math.sin(angle)), -side * u * Math.cos(angle)),
  };
}

function lane(side: number, across: boolean, bike: boolean, d: number, offset: number, north = false): Pose {
  const x = side > 0 ? 0 : EAST;
  if (across) {
    const s = (side > 0 ? 0 : north ? EAST : span) + side * d;
    const p = bike ? bridgeLane(s, side) : roadPose(s, side * 1.75, north);
    return {
      x: p.x - offset * Math.sin(p.angle),
      z: p.z + offset * Math.cos(p.angle),
      angle: p.angle + (side < 0 ? Math.PI : 0),
    };
  }
  const z = x * SKEW + side * d;
  return { x: (bike ? cycleLane(z, side) : x) + offset, z, angle: side * halfPi };
}

export function stream(
  t: number,
  seed: number,
  side: number,
  across: boolean,
  bike: boolean,
  obstacles: Pose[],
  north = false,
  planner?: StreetPhysics,
) {
  const actors: Traveller[] = [];
  const green = north ? (side > 0 ? 28 : 29) : across ? 30 : 0;
  const cycle = Math.floor((t - green + 30) / 60);
  // Both adjacent waves can be visible on a long approach.
  for (let wave = cycle - 1; wave <= cycle + 1; wave++) {
    const phase = t - green - wave * 60;
    if (phase < -68 || phase > 75 || (!bike && (phase < -38 || phase > 46))) continue;
    const key = seed + wave * 7919 + side * 331 + Number(across) * 107 + Number(bike) * 307 + Number(north) * 151;
    const count = north ? 2 : bike ? 3 : across ? 4 : 4 + Math.floor(random(key) * 3);
    let front = Infinity;

    let stop = -(across ? (bike ? 15 : 12) : bike ? 18 : 17);
    let release = bike ? (across ? 0.1 : side > 0 ? 3.5 : 6.9) : 0.15;
    for (let i = 0; i < count; i++) {
      const k = key + i * 19;
      const pace = random(k + 1);
      const style = temperament(pace);
      const reckless = style.name === 'reckless';
      const gap = bike ? 2.3 + random(k + 2) : style.gap + random(k + 2) * 0.48;
      const speed = bike
        ? across
          ? 5.55 + pace * 0.55
          : side > 0
            ? 5.12 + pace * 0.36
            : 3.89 + pace * 0.17
        : north
          ? 11.7 + pace * 1.55
          : 9.5 + pace * 2.55 + (reckless ? 0.6 : 0);
      const reaction = north
        ? random(k + 3) * 0.13
        : bike
          ? random(k + 3) * 0.58
          : (1 - pace) * 0.58 + random(k + 3) * 0.14;
      const ramp = bike ? 1.6 : style.ramp + random(k + 4) * 0.22;
      const rolling = bike ? i === 2 : i >= 4;
      const launch = release + reaction;
      const free = rolling
        ? speed * (phase - (bike ? (across ? 7.3 : side > 0 ? 10.6 : 15.2) : 11.25 + (i - 4) * 1.55) - reaction)
        : stop +
          speed *
            (roll(phase - launch, ramp) -
              roll(-phase - (bike && !across && side > 0 ? 2.4 : 9) + i * 1.45 + reaction, ramp));
      const previous = front;
      const constrained = follow(free, front, gap, bike ? 1.9 : style.buffer);
      const d = constrained;
      front = constrained;
      stop -= gap + 0.45;
      release += (bike ? 1.7 : north ? 1.28 : 1.42) + random(k + 5) * 0.45;
      if (Math.abs(d) > 245) continue;
      const bias = (random(k + 6) - 0.5) * (bike ? 0.44 : 0.75);
      let turning = bike && !across && i === 0 && random(k + 8) < 0.44;
      const trip = 'stream:' + k;
      if (planner && bike && !across && i === 0 && phase >= -1) {
        turning = planner.chooseExit(t - SIGNAL_OFFSET, trip, turning, lane(side, false, true, 12, 0), right(side, true, 10, bias, 2.8));
      }
      const steering = (s: number) => {
        let offset = bias + (bike ? 0.095 : style.drift) * Math.sin(s / (bike ? 4 : reckless ? 6 : 10) + pace * 7);
        // Keep clear of the kerb lane when a bus or a merging visitor
        // occupies it. Look ahead and ease back after passing the rear.
        if (!bike && !north) {
          const p = lane(side, across, false, s, 0);
          const c = Math.cos(p.angle),
            h = Math.sin(p.angle);
          for (const other of obstacles) {
            const dx = other.x - p.x,
              dz = other.z - p.z;
            const lateral = dz * c - dx * h,
              ahead = dx * c + dz * h;
            if (Math.abs(lateral) > 5 || Math.abs(ahead - 4) > 28) continue;
            const away = across ? -side : side;
            const weight = smooth((28 - Math.abs(ahead - 4)) / 18) * smooth((5 - Math.abs(lateral)) / 1.5);
            offset += (away * 0.49 - offset) * weight;
          }
        }
        // Riders move out to the left when catching a slower bicycle.
        if (bike && i) offset += (across ? -side : side) * 0.23 * smooth((7 - (previous - s)) / 4);
        return offset;
      };
      const paint = Math.floor(random(k + 7) * (bike ? 6 : 16));
      const path = (s: number) =>
        turning
          ? right(side, true, s, bias, 2.4 + random(k + 9) * 0.82)
          : lane(side, across, bike, s, steering(s), north);
      const brakingTime = -(bike && !across && side > 0 ? 2.4 : 9) + i * 1.45 + reaction - phase;
      const movingTime = phase - launch;
      const fraction = (t: number) => Math.max(0, Math.min(1, t / ramp));
      const velocity = (dt: number) =>
        rolling ? speed : speed * (fraction(movingTime + dt) + fraction(brakingTime - dt));
      const pose = drivePose(paint, path, d, velocity(0), (velocity(0.04) - velocity(-0.26)) / 0.3, bike);
      const id =
        north || wave !== cycle
          ? undefined
          : bike
            ? i === 2
              ? (across ? 'bridgeBike' : 'bike') + side
              : undefined
            : i === 0
              ? (across ? 'windscreen' : 'driver') + side
              : i === 1
                ? (across ? 'bridge' : 'car') + side
                : undefined;
      actors.push({
        ...pose,
        key: trip,
        passLane: turning ? undefined : bike ? (across ? -0.63 : -0.66) :
          !across && (d > 14 || d < -35) ? -3.52 : undefined,
        turning,
        id,
        style: bike ? undefined : style.name,
        braking: !bike && !rolling && phase > -9 + i * 1.45 + reaction - ramp && phase < launch,
        paint,
        step: bike ? pedalStep(d + pace * 4.8) : undefined,
      });
    }
  }
  return actors;
}

// A kerb-side arrival can take the side street or continue through.
// Reserve the conflict area for the last through rider and the slower
// of the two walkers before the driver starts crossing the blue strip.
export function branch(t: number, seed: number, side: number, buses: Bus[] = [], planner?: StreetPhysics): Traveller | null {
  const wave = Math.floor((t + 20) / 60);
  const phase = t - wave * 60;
  const key = seed + wave * 7919 + side * 331;
  const k = key + 701;
  if (random(k) < 0.21) return null;
  const preferred = random(k + 1) < 0.76;
  const turning = planner && phase >= 4
    ? planner.chooseExit(t - SIGNAL_OFFSET, 'branch:' + k, preferred, lane(side, false, false, 14, -side * 3.55), right(side, false, 13, 0, 6))
    : preferred;
  const pace = random(k + 2);
  const style = temperament(pace);
  const start = 8.95 - pace;
  const riderArrival = (side > 0 ? 10.6 : 15.2) + random(key + 307 + 38 + 3) * 0.58;
  const release = turning ? Math.max(start, riderArrival - 1, clearTime(key, side)) : start;
  const speed = 9.45 + pace * 2.9;
  const elapsed = phase - release;
  const distance = (dt: number) =>
    -20 -
    speed * roll(6 - phase - dt, style.ramp) +
    (turning
      ? (3.7 + pace * 1.7) * roll(elapsed + dt, style.ramp * 0.73) +
        (speed - 3.7 - pace * 1.7) * roll(elapsed + dt - 5, style.ramp)
      : speed * roll(elapsed + dt, style.ramp));
  const free = distance(0);
  let d = free;
  // A through driver joins the bus queue in the kerb lane. Keep the
  // same leader even after the unconstrained trip would have overtaken.
  for (const bus of buses) {
    if (bus.direction !== (side > 0 ? 'south' : 'north')) continue;
    const ahead = side * (bus.z - (side > 0 ? 0 : EAST * SKEW));
    if (ahead < -18 || (turning && ahead > 9)) continue;
    if (phase < 0 || (phase > 25 && ahead < 15)) continue;
    d = follow(d, ahead, 9.7, 7);
  }
  const velocity = (dt: number) => (distance(dt + 0.05) - distance(dt - 0.05)) * 10;
  if (d < -210 || d > 210) return null;
  const bias = (random(k + 4) - 0.5) * 0.32;
  const path = (s: number) =>
    turning ? right(side, false, s, bias, 5.9 + random(k + 6) * 1.8) : lane(side, false, false, s, -side * 3.55 + bias);
  const paint = Math.floor(random(k + 5) * 14);
  const p = drivePose(paint, path, d, velocity(0), (velocity(0) - velocity(-0.3)) / 0.3);
  return {
    ...p,
    key: 'branch:' + k,
    style: style.name,
    braking: d < free - 0.1 || (phase > 6 - style.ramp && elapsed < 0),
    turning,
    paint,
  };
}
