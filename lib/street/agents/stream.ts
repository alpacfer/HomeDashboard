// Cars and bicycles through the two junctions: the waves of each green light,
// and the one car a minute that may turn right.
//
// What a trip decides by lot it decides once, when it is first seen, and that
// is kept. Every frame then only works out how far along it is.
import { drivePose, pedalStep } from '@/lib/street/chassis';
import { Cast, type StreetPhysics } from '@/lib/street/physics';
import {
  CROSS, EAST, SKEW, SIGNAL_OFFSET, STOPS, WEST, bridgeLane, cycleLane, junctionAt, keepRight, roadPose, type Bus, type Pose,
} from '@/lib/street/traffic';
import { CYCLISTS } from '@/lib/street/who';
import { follow, random, roll, smooth, temperament } from './temper';
import { clearTime } from './walkers';

const span = EAST / Math.cos(CROSS);
const halfPi = Math.PI / 2;
// The middle of a lane on the bridges, from the line between the two directions.
const LANE = 1.75;
const cosWest = Math.cos(WEST), sinWest = Math.sin(WEST);
const cosCross = Math.cos(CROSS), sinCross = Math.sin(CROSS);

// The journey being worked out. One for everybody and filled in afresh for each,
// because a path of its own for every driver would be thrown away every frame.
const trip = {
  side: 1, across: false, bike: false, north: false,
  // The way it leaves: round the corner, and how wide.
  turning: false, reach: 0,
  // Its place in the lane, and how it wanders about that.
  bias: 0, drift: 0, stride: 1, phase: 0,
  // The rider in front, for a rider who has one.
  behind: false, leader: 0,
  // The point of it that is wanted: how far along, and how far to the side. In
  // here because each number handed to a function would be allocated.
  d: 0, offset: 0,
  obstacles: [] as readonly Pose[],
};
// Where that journey is. Read it before asking for the next place.
const here: Pose = { x: 0, z: 0, angle: 0 };

// The middle of the lane, `d` along it. The angle is that of the road, which
// those who come from the east drive the other way.
function middle() {
  const { side, across, bike, north, d } = trip;
  if (across) {
    const s = (side > 0 ? 0 : north ? EAST : span) + side * d;
    if (bike) bridgeLane(s, side, here);
    else roadPose(s, side * LANE, north, here);
    return;
  }
  const x = side > 0 ? 0 : EAST;
  here.z = x * SKEW + side * d;
  here.x = bike ? cycleLane(here.z, side) : x;
  here.angle = side * halfPi;
}
function aside() {
  const { offset } = trip;
  if (trip.across) {
    const { angle } = here;
    here.x -= offset * Math.sin(angle);
    here.z += offset * Math.cos(angle);
  } else here.x += offset;
  return here;
}

// Right turns leave the one-way service road on the outside of the
// junction. Join the outgoing lane tangentially, including the skew. The refuge of
// the zebra is there: a car swings wide of it, and eases into the lane behind it.
const WIDE = 1.15;
function right() {
  const { side, bike, bias, reach, d } = trip;
  const x = side > 0 ? 0 : EAST;
  const start = bike ? 6.22 : 3.55;
  const c = side > 0 ? cosWest : cosCross, s = side > 0 ? sinWest : sinCross;
  const end = (bike ? (side > 0 ? 7.52 : 8.24) : 1.76 + WIDE) + bias;
  const corner = -(end + start * s) / c;

  const a = corner - reach;
  const b = (start + end * s) / c + reach;
  if (d < a) {
    here.z = x * SKEW + side * d;
    here.x = bike ? cycleLane(here.z, side) + bias * smooth((a - d) / 5) : x - side * start;
    return here;
  }
  const u = Math.min(1, (d - a) / (2 * reach));
  const tail = Math.max(0, d - a - 2 * reach);
  const out = b - reach + reach * u * u + tail;
  const lane = bike ? end : end - WIDE * smooth((out - 14) / 14);
  // Ellegårdsvej bends once the turn is over.
  if (side > 0 && u === 1) return roadPose(-out, -lane, false, here);
  here.x = x - side * (out * c - lane * s);
  here.z = x * SKEW - side * (out * s + lane * c) - side * reach * (1 - u) ** 2;
  return here;
}

// Keep clear of the kerb lane when a bus or a merging visitor
// occupies it. Look ahead and ease back after passing the rear.
function steerClear() {
  const { side, across, obstacles } = trip;
  let { offset } = trip;
  const angle = across && side < 0 ? here.angle + Math.PI : here.angle;
  const c = Math.cos(angle),
    h = Math.sin(angle);
  for (let i = 0; i < obstacles.length; i++) {
    const other = obstacles[i];
    const dx = other.x - here.x,
      dz = other.z - here.z;
    const lateral = dz * c - dx * h,
      ahead = dx * c + dz * h;
    if (Math.abs(lateral) > 5 || Math.abs(ahead - 4) > 28) continue;
    const away = across ? -side : side;
    const weight = smooth((28 - Math.abs(ahead - 4)) / 18) * smooth((5 - Math.abs(lateral)) / 1.5);
    offset += (away * 0.49 - offset) * weight;
  }
  trip.offset = offset;
}

// The path of the journey, `s` metres along it.
function path(s: number) {
  const { side, across, bike } = trip;
  trip.d = s;
  if (trip.turning) return right();
  trip.offset = trip.bias + trip.drift * Math.sin(s / trip.stride + trip.phase);
  middle();
  if (!bike && !trip.north && trip.obstacles.length) steerClear();
  // Whatever else moves a car about in its lane, it stays clear of the islands,
  // and inside the line on its other side.
  if (across && !bike) {
    const lane = Math.max(1, Math.min(2.55, LANE + side * trip.offset));
    trip.offset = side * (keepRight((side > 0 ? 0 : trip.north ? EAST : span) + side * s, lane, trip.north) - LANE);
  }
  // Riders move out to the left when catching a slower bicycle.
  if (trip.behind) trip.offset += (across ? -side : side) * 0.23 * smooth((7 - (trip.leader - s)) / 4);
  return aside();
}

// Everything one driver or rider of a wave is, from the light that lets them go.
function draw(
  k: number, i: number, side: number, across: boolean, bike: boolean, north: boolean, stop: number, release: number,
) {
  const pace = random(k + 1);
  const style = temperament(pace);
  const reckless = style.name === 'reckless';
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
  // The camera finds its subjects by name.
  const role = north ? '' : bike ? (i === 2 ? (across ? 'bridgeBike' : 'bike') : '') :
    i === 0 ? (across ? 'windscreen' : 'driver') : i === 1 ? (across ? 'bridge' : 'car') : '';
  return {
    key: 'stream:' + k, name: role ? role + side : undefined, pace, style, speed, reaction, stop, release,
    gap: bike ? 2.3 + random(k + 2) : style.gap + random(k + 2) * 0.48,
    ramp: bike ? 1.6 : style.ramp + random(k + 4) * 0.22,
    rolling: bike ? i === 2 : i >= 4,
    pause: random(k + 5) * 0.45,
    bias: (random(k + 6) - 0.5) * (bike ? 0.44 : 0.75),
    drift: bike ? 0.095 : style.drift,
    stride: bike ? 4 : reckless ? 6 : 10,
    paint: Math.floor(random(k + 7) * (bike ? CYCLISTS : 16)),
    turns: bike && !across && i === 0 && random(k + 8) < 0.44,
    reach: 2.4 + random(k + 9) * 0.82,
    // The two exits as a rider sees them on the approach.
    straight: { x: 0, z: 0, angle: 0 }, bend: { x: 0, z: 0, angle: 0 },
  };
}
type Wave = { seed: number; wave: number; trips: ReturnType<typeof draw>[] };
// Five waves of each of the sixteen streams. The seed and the number of the
// wave say everything about it, so it does not matter whose street asks.
const waves: Wave[] = [];
function waveOf(seed: number, wave: number, side: number, across: boolean, bike: boolean, north: boolean) {
  const slot = 5 * (Number(side > 0) + 2 * Number(across) + 4 * Number(bike) + 8 * Number(north)) + (((wave % 5) + 5) % 5);
  const last = waves[slot];
  if (last?.wave === wave && last.seed === seed) return last.trips;
  const key = seed + wave * 7919 + side * 331 + Number(across) * 107 + Number(bike) * 307 + Number(north) * 151;
  const count = north ? 2 : bike ? 3 : across ? 4 : 4 + Math.floor(random(key) * 3);
  const trips: Wave['trips'] = [];
  const { stop: line, deckStop } = junctionAt(side, north);
  let stop = across ? deckStop - (bike ? 3 : 0) : line - (bike ? 1 : 0);
  let release = bike ? (across ? 0.1 : side > 0 ? 3.5 : 6.9) : 0.15;
  for (let i = 0; i < count; i++) {
    const one = draw(key + i * 19, i, side, across, bike, north, stop, release);
    trips.push(one);
    stop -= one.gap + 0.45;
    release += (bike ? 1.7 : north ? 1.28 : 1.42) + one.pause;
    if (!bike || across || i) continue;
    Object.assign(trip, { side, across, bike, north, bias: one.bias, reach: 2.8, d: 12 });
    middle();
    Object.assign(one.straight, here);
    trip.d = 10;
    Object.assign(one.bend, right());
  }
  waves[slot] = { seed, wave, trips };
  return trips;
}

// How hard somebody is on the pedal, from 0 to 1, `t` into a pull that takes `ramp`.
const fraction = (t: number, ramp: number) => Math.max(0, Math.min(1, t / ramp));

// Places everybody of one stream who is on the map, and returns the list they
// are in: that of the whole frame if there is a `cast`.
export function stream(
  t: number,
  seed: number,
  side: number,
  across: boolean,
  bike: boolean,
  obstacles: readonly Pose[],
  north = false,
  planner?: StreetPhysics,
  cast = new Cast(),
) {
  const green = north ? (side > 0 ? 28 : 29) : across ? 30 : 0;
  const cycle = Math.floor((t - green + 30) / 60);
  // Past a slower car by the kerb lane, since there is no other, but not where a bus
  // is standing in it.
  const berth = side > 0 ? STOPS.south.z : EAST * SKEW - STOPS.north.z;
  let bus = false;
  if (!across) for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i], along = side > 0 ? o.z : EAST * SKEW - o.z;
    if (Math.abs(o.x - (side > 0 ? -3.55 : EAST + 3.55)) < 1.2 && Math.abs(along - berth) < 30) bus = true;
  }
  // Both adjacent waves can be visible on a long approach, and somebody who was
  // held up is later still. The services look after a car, but nobody after a rider.
  for (let wave = cycle - (planner ? (bike ? 3 : 2) : 1); wave <= cycle + 1; wave++) {
    const due = t - green - wave * 60;
    if (due < (bike ? -68 : -38)) continue;
    const trips = waveOf(seed, wave, side, across, bike, north);
    let front = Infinity, lateness = 0, before = 0;
    for (let i = 0; i < trips.length; i++) {
      const one = trips[i];
      const { speed, reaction, ramp, rolling, pace, style } = one;
      const late = planner ? planner.late(one.key) : 0, phase = due - late;
      if (phase > (bike ? 75 : 46)) {
        front = Infinity;
        continue;
      }
      const launch = one.release + reaction;
      const early = bike && !across && side > 0 ? 2.4 : 9;
      const free = rolling
        ? speed * (phase - (bike ? (across ? 7.3 : side > 0 ? 10.6 : 15.2) : 11.25 + (i - 4) * 1.55) - reaction)
        : one.stop +
          speed *
            (roll(phase - launch, ramp) -
              roll(-phase - early + i * 1.45 + reaction, ramp));
      const previous = front;
      // Somebody in front who is later than this one counts as if they were not. That
      // they really are held up shows on the road, where they may have been passed.
      front += Math.max(0, lateness - late) * before;
      const d = (front = follow(free, front, one.gap, bike ? 1.9 : style.buffer));
      lateness = late;
      before = speed;
      if (Math.abs(d) > 245) continue;
      let turning = one.turns;
      if (planner && bike && !across && i === 0 && phase >= -1) {
        turning = planner.chooseExit(t - SIGNAL_OFFSET, one.key, turning, one.straight, one.bend, d > -10);
      }
      trip.side = side;
      trip.across = across;
      trip.bike = bike;
      trip.north = north;
      trip.turning = turning;
      trip.reach = one.reach;
      trip.bias = one.bias;
      trip.drift = one.drift;
      trip.stride = one.stride;
      trip.phase = pace * 7;
      trip.behind = bike && i > 0;
      trip.leader = previous;
      trip.obstacles = obstacles;
      const brakingTime = -early + i * 1.45 + reaction - phase;
      const movingTime = phase - launch;
      let now = speed, gained = 0;
      if (!rolling) {
        now = speed * (fraction(movingTime, ramp) + fraction(brakingTime, ramp));
        gained = speed * (fraction(movingTime + 0.04, ramp) + fraction(brakingTime - 0.04, ramp)) -
          speed * (fraction(movingTime - 0.26, ramp) + fraction(brakingTime + 0.26, ramp));
      }
      const a = cast.place();
      a.ride = cast.ride();
      drivePose(one.paint, path, d, now, gained / 0.3, bike, a);
      a.key = one.key;
      // Riders pass on the left.
      a.passLane = turning ? undefined : bike ? (across ? -0.63 : -0.66) :
        !across && (d > 14 || d < -60) && !(bus && Math.abs(d - berth + 10) < 24) ? 3.52 : undefined;
      a.turning = turning;
      a.id = wave === cycle ? one.name : undefined;
      a.style = bike ? undefined : style.name;
      a.braking = !bike && !rolling && phase > -9 + i * 1.45 + reaction - ramp && phase < launch;
      a.paint = one.paint;
      a.step = bike ? pedalStep(d + pace * 4.8) : undefined;
    }
  }
  return cast.list;
}

// The car that comes along the kerb after the queue, one a minute at each end.
function drawBranch(seed: number, wave: number, side: number) {
  const key = seed + wave * 7919 + side * 331;
  const k = key + 701;
  const pace = random(k + 2);
  const one = {
    seed, wave, key: 'branch:' + k, comes: random(k) >= 0.21, turns: random(k + 1) < 0.76,
    pace, style: temperament(pace),
    start: 8.95 - pace,
    rider: (side > 0 ? 10.6 : 15.2) + random(key + 307 + 38 + 3) * 0.58,
    clear: clearTime(key, side),
    bias: (random(k + 4) - 0.5) * 0.32,
    paint: Math.floor(random(k + 5) * 14),
    reach: 5.9 + random(k + 6) * 1.8,
    straight: { x: 0, z: 0, angle: 0 }, bend: { x: 0, z: 0, angle: 0 },
  };
  Object.assign(trip, { side, across: false, bike: false, north: false, bias: 0, reach: 6, d: 14, offset: -side * 3.55 });
  middle();
  Object.assign(one.straight, aside());
  trip.d = 13;
  Object.assign(one.bend, right());
  return one;
}
const branches: ReturnType<typeof drawBranch>[] = [];

// How far that car is, in the time since its light and since it set off again.
const pull = { stop: 0, phase: 0, elapsed: 0, speed: 0, pace: 0, ramp: 0, turning: false };
function reached(dt: number) {
  const { phase, elapsed, speed, pace, ramp, turning } = pull;
  return pull.stop - 3 -
    speed * roll(6 - phase - dt, ramp) +
    (turning
      ? (3.7 + pace * 1.7) * roll(elapsed + dt, ramp * 0.73) +
        (speed - 3.7 - pace * 1.7) * roll(elapsed + dt - 5, ramp)
      : speed * roll(elapsed + dt, ramp));
}
const paceAt = (dt: number) => (reached(dt + 0.05) - reached(dt - 0.05)) * 10;
const branchPath = (s: number) => {
  trip.d = s;
  if (trip.turning) return right();
  trip.offset = -trip.side * 3.55 + trip.bias;
  middle();
  return aside();
};

// A kerb-side arrival can take the side street or continue through.
// Reserve the conflict area for the last through rider and the slower
// of the two walkers before the driver starts crossing the blue strip.
export function branch(
  t: number, seed: number, side: number, buses: readonly Bus[] = [], planner?: StreetPhysics, cast = new Cast(),
) {
  const wave = Math.floor((t + 20) / 60);
  const slot = Number(side > 0);
  let one = branches[slot];
  if (one?.wave !== wave || one.seed !== seed) one = branches[slot] = drawBranch(seed, wave, side);
  if (!one.comes) return null;
  const phase = t - wave * 60 - (planner ? planner.late(one.key) : 0);
  if (phase > 60) return null;
  const turning = planner && phase >= 4
    ? planner.chooseExit(t - SIGNAL_OFFSET, one.key, one.turns, one.straight, one.bend, phase > 14)
    : one.turns;
  const { pace, style } = one;
  const release = turning ? Math.max(one.start, one.rider - 1, one.clear) : one.start;
  pull.stop = junctionAt(side).stop;
  pull.phase = phase;
  pull.elapsed = phase - release;
  pull.speed = 9.45 + pace * 2.9;
  pull.pace = pace;
  pull.ramp = style.ramp;
  pull.turning = turning;
  const free = reached(0);
  let d = free;
  // A through driver joins the bus queue in the kerb lane. Keep the
  // same leader even after the unconstrained trip would have overtaken.
  for (let i = 0; i < buses.length; i++) {
    const bus = buses[i];
    if (bus.direction !== (side > 0 ? 'south' : 'north')) continue;
    const ahead = side * (bus.z - (side > 0 ? 0 : EAST * SKEW));
    if (ahead < pull.stop - 1 || (turning && ahead > 9)) continue;
    if (phase < 0 || (phase > 25 && ahead < 15)) continue;
    d = follow(d, ahead, 9.7, 7);
  }
  if (d < -210 || d > 210) return null;
  trip.side = side;
  trip.across = trip.bike = trip.north = trip.behind = false;
  trip.turning = turning;
  trip.reach = one.reach;
  trip.bias = one.bias;
  const now = paceAt(0);
  const a = cast.place();
  a.ride = cast.ride();
  drivePose(one.paint, branchPath, d, now, (now - paceAt(-0.3)) / 0.3, false, a);
  a.key = one.key;
  a.style = style.name;
  a.braking = d < free - 0.1 || (phase > 6 - style.ramp && phase - release < 0);
  a.turning = turning;
  a.paint = one.paint;
  return a;
}
