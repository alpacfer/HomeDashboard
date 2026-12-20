import { drivePose, pedalStep, type Ride } from './street-chassis';
import {
  CROSS,
  EAST,
  SKEW,
  WEST,
  bridgeLane,
  cycleLane,
  roadPose,
  visit,
  zebra,
  type Bus,
  type Junction,
  type Pose,
} from './street-traffic';

// A trip owns its random choices from entry to exit. Sampling by trip and
// distance makes skipping hidden frames and replaying a camera cut cheap.
function random(key: number) {
  let n = Math.imul(key ^ (key >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function smooth(x: number) {
  const u = Math.max(0, Math.min(1, x));
  return u * u * (3 - 2 * u);
}
function roll(t: number, ramp: number) {
  return t < 0 ? 0 : t < ramp ? (t * t) / (2 * ramp) : t - ramp / 2;
}
// Blend into the leader's pace before running out of following distance.
export function follow(free: number, leader: number, gap: number, buffer: number) {
  const limit = leader - gap;
  const blend = Math.max(0, buffer - Math.abs(free - limit));
  return Math.min(free, limit) - (blend * blend) / (4 * buffer);
}

// One temperament per trip. Gaps are centre to centre for a 4.13 m car.
// Motorway gap acceptance includes the speed difference during the merge.
const styles = [
  { name: 'cautious', gap: 7.4, ramp: 3.85, buffer: 7, drift: 0.11, merge: 78, clearance: 18 },
  { name: 'steady', gap: 6.1, ramp: 3.1, buffer: 5, drift: 0.16, merge: 62, clearance: 13 },
  { name: 'impatient', gap: 5.25, ramp: 2.4, buffer: 3, drift: 0.22, merge: 47, clearance: 10 },
  { name: 'reckless', gap: 4.65, ramp: 1.75, buffer: 1.4, drift: 0.31, merge: 33, clearance: 7 },
] as const;
function temperament(pace: number) {
  return styles[pace < 0.23 ? 0 : pace < 0.71 ? 1 : pace < 0.89 ? 2 : 3];
}

type Traveller = Pose & {
  key?: string;
  ride?: Ride;
  braking?: boolean;
  style?: (typeof styles)[number]['name'];
  id?: string;
  paint: number;
  step?: number;
  child?: boolean;
  turning?: boolean;
};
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
    let insideFree = !across && !bike && (random(key + 701) < 0.21 || random(key + 702) < 0.76);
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
      // Only one driver can claim the passing lane. Compare desired
      // speeds before committing, then accelerate once clear of the leader.
      const passing = insideFree && i > 0 && pace > 0.71 && pace > random(k - 19 + 1) + 0.09;
      if (passing) insideFree = false;
      const change = (reckless ? 22 : 32) + random(k + 10) * 6;
      const begin = (reckless ? 11 : 17) + random(k + 11) * 5;
      const run = Math.max(0, constrained - begin - change * 0.8);
      const gain = (reckless ? 0.32 : 0.19) * roll(run, 16);
      const d = passing ? constrained + Math.min(gain, Math.max(0, free - constrained) + run * 0.08) : constrained;
      front = constrained;
      stop -= gap + 0.45;
      release += (bike ? 1.7 : north ? 1.28 : 1.42) + random(k + 5) * 0.45;
      if (Math.abs(d) > 245) continue;
      const bias = (random(k + 6) - 0.5) * (bike ? 0.44 : 0.75);
      const turning = bike && !across && i === 0 && random(k + 8) < 0.44;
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
        return offset + (passing ? side * 3.52 * smooth((s - begin) / change) : 0);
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
        key: 'stream:' + k,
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
export function branch(t: number, seed: number, side: number, buses: Bus[] = []): Traveller | null {
  const wave = Math.floor((t + 20) / 60);
  const phase = t - wave * 60;
  const key = seed + wave * 7919 + side * 331;
  const k = key + 701;
  if (random(k) < 0.21) return null;
  const turning = random(k + 1) < 0.76;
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
    turning ? right(side, false, s, bias, 5.9 + random(k + 6) * 1.8) : lane(side, false, false, s, side * 3.55 + bias);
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

function walkerPlan(key: number, i: number) {
  const k = key + i * 31 + 801;
  return {
    start: 1.3 + i * 0.8 + random(k) * 1.9,
    speed: Math.floor(random(k + 5) * 12) === 4 ? 1.19 + 0.12 * random(k + 1) : 1.39 + 0.49 * random(k + 1),
    wait: 3 + random(k + 2) * 5,
    offset: 0.18 + random(k + 3) * 0.23,
    turn: random(k + 4) < 0.54,
    paint: Math.floor(random(k + 5) * 12),
  };
}
function clearTime(key: number, side: number) {
  const a = walkerPlan(key, 0),
    b = walkerPlan(key, 1);
  const reach = side > 0 ? 9.03 : 10.48;
  return Math.max(a.start + (reach + 3) / a.speed, b.start + (reach + 3) / b.speed);
}

export function walkersAt(t: number, seed: number, j: Junction, arm: number): Traveller[] {
  const clock = t - (arm ? 30 : 0);
  const wave = Math.floor((clock + 26) / 60);
  const phase = clock - wave * 60;
  const key = seed + wave * 7919 + j.side * 331 + arm * 127;
  const curb = arm ? 7.18 : j.reach + 1.93;
  const plans = [walkerPlan(key, 0), walkerPlan(key, 1)];
  const distances = plans.map(
    ({ start, speed, wait }) => -curb + speed * (roll(phase - start, 0.65) - roll(start - wait - phase, 0.65)),
  );
  const people: Traveller[] = [];
  const pair = !arm && random(key + 978) < 0.36 ? Number(random(key + 979) > 0.5) : -1;
  for (const [i, plan] of plans.entries()) {
    const dir = i ? 1 : -1;
    const d = distances[i];
    const excess = Math.abs(d) - curb;
    if (excess > (arm ? 2.1 : 12)) continue;
    const separation = Math.abs(d + distances[1 - i]);
    const giveWay = smooth((4 - separation) / 3);
    const point = (s: number) => {
      // Split around oncoming walkers, then choose the continuation
      // along the shopfront or the pavement parallel to the cycle path.
      const offset = dir * (plan.offset + giveWay * 0.28 + 0.09 * Math.sin(s * 0.54 + plan.wait));
      const bend = arm || plan.turn;
      const radius = arm ? 0.85 : 1.65;
      const beyond = Math.abs(s) - curb;
      const out = bend ? roll(beyond + radius, 2 * radius) : 0;
      const along = dir * (s - Math.sign(s) * out);
      const p = zebra(j, arm, along, offset + (arm || -j.side) * out);
      if (!arm) p.z -= j.side * out * j.slope;
      return p;
    };
    const p = point(d),
      q = point(d + 0.12);
    const waiting = phase <= plan.start && phase >= plan.start - plan.wait;
    const glance = waiting ? 0.42 * Math.sin((phase - plan.start) * 1.8) * smooth(plan.start - phase) : 0;
    people.push({
      ...p,
      key: 'cross:' + key + ':' + i,
      angle: Math.atan2(q.z - p.z, q.x - p.x) + glance,
      paint: plan.paint,
      step: waiting
        ? plan.paint !== 4 && plan.paint % 3 === 1 && phase < plan.start - 0.8
          ? 9
          : 8
        : Math.floor((d + curb) * (4.45 + plan.offset * 1.8)) & 7,
      id: arm ? undefined : 'walker' + j.side + ':' + i,
    });
    if (i === pair) {
      // A companion falls in behind on narrow corners and steps back
      // alongside on the open crossing. Keep both out of oncoming feet.
      const room = smooth((curb - Math.abs(d)) / 2.7) * (1 - giveWay);
      const lag = 1.28 - 0.77 * room + 0.12 * Math.sin(d * 0.73);
      const friend = point(d - lag);
      const ahead = point(d - lag + 0.15);
      const angle = Math.atan2(ahead.z - friend.z, ahead.x - friend.x);
      const child = random(key + 981) < 0.56;
      const chatting = waiting && phase < plan.start - 0.45;
      people.push({
        ...friend,
        key: 'friend:' + key,
        child,
        x: friend.x + dir * room * 0.69,
        angle: angle + (chatting ? 0.35 : 0.11 * Math.sin(phase * 1.6)),
        paint: (plan.paint + 3 + Math.floor(random(key + 980) * 7)) % 12,
        step: waiting ? 8 : Math.floor((d - lag + curb) * (child ? 6.75 : 5.05) + 3) & 7,
      });
    }
  }
  return people.sort((a, b) => Number(!!b.id) - Number(!!a.id));
}

// Forecast the adjacent gap at the start and end of a lane change.
// Only the outer lane merges, so two drivers cannot claim the same gap.
export function motorway(t: number, seed: number, side: number) {
  const cars: Traveller[] = [];
  const spacing = 42;
  for (let i = 0; i < 3; i++) {
    const speed = 23.4 - i * 2.7;
    const first = Math.floor((t * speed - 205) / spacing);
    for (let n = first; n <= first + 10; n++) {
      const key = seed + n * 37 + side * 93 + i * 301;
      const headway = n * spacing + random(key) * 23;
      const d = t * speed - headway;
      const start = -125 + random(key + 1) * 128;
      const pace = random(key + 5);
      const style = temperament(pace);
      const length = style.merge;
      const truck = i === 2 && random(key + 6) < 0.31;
      let merge = !truck && i === 2 && random(key + 2) < pace + 0.13;
      if (merge) {
        const adjacent = ((start + headway) * (speed + 2.7)) / speed - start;
        const nearest = Math.floor(adjacent / spacing);
        for (let m = nearest - 1; m <= nearest + 1; m++) {
          const gap = adjacent - m * spacing - random(seed + m * 37 + side * 93 + 301) * 23;
          if (gap > -style.clearance - (1.35 * length) / speed && gap < style.clearance) merge = false;
        }
      }
      const paint = truck ? 16 : i !== 2 && random(key + 7) < 0.035 ? 17 : Math.floor(random(key + 4) * 16);
      const origin = 24.5 - side * (3.25 + 5 * i) + (random(key + 3) - 0.5) * 0.8;
      const u = merge ? Math.max(0, Math.min(1, (d - start) / length)) : 0;
      const advance = merge ? (2.7 / speed) * (length * (u ** 3 - 0.5 * u ** 4) + Math.max(0, d - start - length)) : 0;
      const slope = (30 * u * (1 - u)) / length;
      cars.push({
        x: origin + side * 5 * smooth(u),
        z: side * (d + advance),
        angle: side * halfPi - Math.atan(slope),
        style: style.name,
        paint,
      });
    }
  }
  return cars;
}

// A different errand each time the door opens. Any saved walking time
// is spent indoors, so the plan only switches while the shop is empty.
export function shopper(time: number, seed: number, reach: number, along: number, pause: number, inside: number) {
  const period = (2 * (reach + 0.65 + Math.abs(along))) / 1.35 + pause + inside;
  const trip = Math.floor(time / period);
  const k = seed + trip * 7919;
  const speed = 1.17 + random(k + 1) * 0.49;
  const distance = along * (0.25 + 0.75 * random(k + 2));
  const linger = 0.8 + random(k + 3) * 3.6;
  const remaining = period - (2 * (reach + 0.65 + Math.abs(distance))) / speed - linger;
  const person = visit(time - trip * period, reach, distance, linger, remaining, speed);
  return {
    ...person,
    step: person.moving
      ? (Math.floor((Math.abs(person.x) + person.z + 1) * 5.6) & 7) + (random(k + 6) < 0.48 ? 11 : 0)
      : random(k + 5) < 0.46
        ? 9
        : 8,
    paint: Math.floor(random(k + 4) * 12),
  };
}
