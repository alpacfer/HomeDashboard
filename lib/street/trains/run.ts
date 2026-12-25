// One train on its way through Vangede: how fast it goes, where it stops, and what its
// doors do. It is a few numbers, worked out whether anybody looks or not, so that a train
// is always where it would be.
import { GATE, halfAt, LENGTH, railAt, spotAt, STAIRS, type Spot } from '../town/rail';
import type { Call, Way } from './timetable';

// Litra SA: eight short cars on single axles between them. Half of one is four.
export const CAR = 10.47;
// 90 km/h, as this line allows.
export const TOP = 25;
const BRAKE = 0.95, PULL = 1.15;
// The end of a train at the stairs, and where both of them have it: so far from their foot.
export const MARK = STAIRS.from - 5;
export const lengthOf = (cars: number) => cars * CAR;
// Where its front stands at the platform.
export const stopOf = (way: Way, cars: number) => (way > 0 ? MARK : MARK - lengthOf(cars));
// Where it comes from: out of the haze in the south, or from under the road in the north.
// Each car is drawn as soon as its middle is on the line.
export const startOf = (way: Way) => (way > 0 ? 4 : LENGTH - 2);
export const shown = (d: number) => d > 6 && d < GATE.to - CAR / 2;

// How far a train needs to stop. The driver lets go of the brake a little at the end, so
// that nobody falls over.
const SOFT = 2.5, LEAST = 0.3, MORE = (1 - LEAST) / SOFT;
const soft = (v: number) => (v - (LEAST / MORE) * Math.log(1 + (MORE * v) / LEAST)) / (BRAKE * MORE);
const slowing = (v: number) => BRAKE * (v < SOFT ? LEAST + MORE * v : 1);
export const stopping = (v: number) => (v < SOFT ? soft(v) : soft(SOFT) + (v * v - SOFT * SOFT) / (2 * BRAKE));

export type Doing = 'coming' | 'standing' | 'leaving';
export type Train = {
  key: string;
  way: Way;
  // Which train it is, and how many cars it has.
  id: number;
  cars: number;
  // Where its front is along the line, and how fast it goes.
  d: number;
  speed: number;
  doing: Doing;
  // Since when, in seconds, and how far its doors are open: from 0 to 1.
  since: number;
  opening: number;
  // The doors are to be shut. The lamps over them flash for a moment first.
  closing: boolean;
  // Where each axle is, and with them each car.
  axles: Spot[];
};
const place = (): Spot => ({ x: 0, y: 0, z: 0, angle: 0 });
export function createTrain({ id, way, cars }: Call): Train {
  const name = way > 0 ? 'farum' : 'city';
  return {
    key: 'train:' + name + ':' + (id % 1440), way, id, cars, d: startOf(way), speed: TOP, doing: 'coming', since: 0,
    opening: 0, closing: false, axles: Array.from({ length: cars + 1 }, place),
  };
}
// The middle of a car, from the front one, 0, on.
export const carAt = ({ d, way }: Train, car: number) => d - way * (car + 0.5) * CAR;
export const trackOff = (way: Way, d: number) => way * halfAt(d);

// What a train waits for. `ready` says that nobody is getting in or out, and `clear` that
// nobody stands where the doors shut.
export type Wait = { ready: boolean; clear: boolean };
const SHUT = 1.9, OPEN = 1.4, WARN = 1.6, STAY = 17, LONG = 70;

// So many seconds on. It never goes more than a step of a tenth of a second at once.
export function run(train: Train, seconds: number, wait: Wait) {
  for (let left = Math.min(seconds, 120); left > 1e-9; left -= 0.1) step(train, Math.min(left, 0.1), wait);
}
function step(train: Train, dt: number, wait: Wait) {
  train.since += dt;
  const { way, doing } = train;
  if (doing === 'coming') {
    const rest = way * (stopOf(way, train.cars) - train.d), need = stopping(train.speed);
    if (rest < 0.02 || (train.speed < 0.03 && rest < 0.4)) {
      train.speed = 0;
      begin(train, 'standing');
      return;
    }
    // A little harder or softer than it means to, so that it comes to a stand on its mark.
    if (need >= rest - train.speed * dt) train.speed = Math.max(0.02, train.speed - slowing(train.speed) * Math.min(1.3, need / rest) * dt);
    train.d += way * Math.min(rest, train.speed * dt);
  } else if (doing === 'standing') {
    if (!train.closing) {
      if (train.since > 0.7) train.opening = Math.min(1, train.opening + dt / OPEN);
      if (train.since > STAY && (wait.ready || train.since > LONG)) {
        train.closing = true;
        train.since = 0;
      }
    } else if (!wait.clear && train.opening > 0.05) {
      // Somebody is in the way: open again, and wait for them.
      train.opening = Math.min(1, train.opening + dt / OPEN);
      train.since = Math.min(train.since, WARN - 0.6);
    } else if (train.since > WARN) {
      train.opening = Math.max(0, train.opening - dt / SHUT);
      if (!train.opening && train.since > WARN + SHUT + 1.2) begin(train, 'leaving');
    }
  } else {
    // The motors take hold softly, and have less to give the faster it goes.
    const pull = PULL * Math.min(1, 0.15 + train.since / 1.4) * Math.min(1, 14 / Math.max(1, train.speed));
    train.speed = Math.min(TOP, train.speed + pull * dt);
    train.d += way * train.speed * dt;
  }
}
function begin(train: Train, doing: Doing) {
  train.doing = doing;
  train.since = 0;
  train.closing = false;
}
// Past the edge with its last car.
export const gone = ({ d, way, cars }: Train) => (way > 0 ? d - lengthOf(cars) > LENGTH : d + lengthOf(cars) < 0);

// How long it takes from the edge until it stands: once for each way and length.
const times = new Map<number, number>();
export function arriving(way: Way, cars: number) {
  let time = times.get(way * cars);
  if (time !== undefined) return time;
  const train = createTrain({ id: 0, way, at: 0, cars: cars as 4 | 8 }), wait = { ready: true, clear: true };
  for (time = 0; train.doing === 'coming'; time += 0.1) step(train, 0.1, wait);
  times.set(way * cars, time);
  return time;
}

// Puts the axles on the track, each for itself, and so the train bends with it.
export function settle(train: Train) {
  const { axles, d, way } = train;
  for (let i = 0; i < axles.length; i++) {
    const at = d - way * i * CAR;
    spotAt(at, trackOff(way, at), axles[i]);
  }
}
// Where a car stands between its two axles, facing the way it goes.
// It says how much it climbs for a metre ahead.
export function carOn({ axles }: Train, car: number, out: Spot) {
  const a = axles[car], b = axles[car + 1];
  out.x = (a.x + b.x) / 2;
  out.y = (a.y + b.y) / 2;
  out.z = (a.z + b.z) / 2;
  out.angle = Math.atan2(a.z - b.z, a.x - b.x);
  return (a.y - b.y) / Math.hypot(a.x - b.x, a.z - b.z);
}
export const floorAt = (d: number) => railAt(d) + 1.1;
