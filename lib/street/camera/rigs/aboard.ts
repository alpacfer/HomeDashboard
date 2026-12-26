// A ride with the S-train into town. The camera comes down where the platform has no roof, walks
// along it to where a door will be while the train comes in, goes in once everybody has got out, looks round while it stands there and sits down by a
// window. Out on the open line, on the way past the gardens of Kærvangen, it leaves through that
// window, rises over the wires and lets the train go.
//
// All of it is worked out in the frame of the car, whose measures are in
// lib/street/model/trains/places.ts: x is ahead, y over the rails, z to the right, where the
// outside of the line is. The turn is from ahead towards the right.
import { mastsOf, PLACES, ride, type Ride, type RidePlace } from '@/lib/street/model';
import { halfAt, spotAt } from '@/lib/street/town/rail';
import { CAR, carAt, createTrain, run, settle, stopOf, type Train } from '@/lib/street/trains/run';
import { along, type Key } from '../keys';
import { clamp, frame, head, look, mix, part, toward, type Rig, type Stage } from '../stage';

// On the platform, across from where the door will be.
const WAITS: Key = [0, 0, 2.75, -4.3, Math.PI / 2, 0.06];
const { door, window } = PLACES;
// In at the door, whose top is lower than somebody's eyes, and round to face the platform.
const IN: readonly Key[] = [
  WAITS, [1.8, 0, 2.55, -2.6, 1.57, 0.05], [2.9, 0.05, 2.36, -1.4, 1.62, 0.03], [3.9, 0.35, 2.48, -0.5, 1.95, 0.04],
  [5.6, 1.4, 2.66, 0.08, 2.9, 0.1], [7.4, door.x, door.y, door.z, door.turn + 2 * Math.PI, door.pitch],
];
// Down the whole train, and to the seat by the window.
const SITS: readonly Key[] = [
  [0, door.x, door.y, door.z, door.turn + 2 * Math.PI, door.pitch], [2.4, 2.2, 2.72, 0.16, 3, 0.1], [5, 2.05, 2.58, 0.34, 1.6, 0.05], [7.2, window.x, window.y, window.z, window.turn, window.pitch],
];
// Out of the window, up between the train and the masts, and back and away from it.
const OUT: readonly Key[] = [
  [0, window.x, window.y, window.z, window.turn, window.pitch], [0.9, 1.9, 2.42, 1.2, 0.8, 0.02], [1.6, 2.05, 2.62, 1.95, 0.78, 0.04], [2.5, 1.5, 4.7, 2.1, 0.5, 0.16],
  [3.5, -0.4, 7.9, 2.3, 0.12, 0.34], [5.2, -8, 10.6, 4.6, -0.24, 0.38], [8.5, -36, 13, 9, -0.2, 0.2], [11.5, -80, 14, 12, -0.12, 0.1],
];
// When it is out of the car, and when over all of the wires.
const OUTSIDE = 1.6, OVER = 3.5, DONE = 10.5;
// For how long everybody gets out before it gets in, and how long after the train has left one
// looks for a seat.
const LETS_OUT = 3.4, SETTLES = 3;
// Where it leaves, along the line: not before, and not much after. And how far behind it the
// last mast is to be by then, so that the next one is as far off as it can be.
const LEAVES = [630, 455] as const, CLEAR = [2, 9] as const;
// How far one looks to either side while there is nothing else to do.
const SWAYS = 0.17;
// How near the door it has to be before it goes in, and where it is on the platform before that:
// as near the door as there is sky above it, and no further off than one walks meanwhile.
const THERE = 0.6, SKY = 944, WALKS = 31, PACE = 2.8;

const doorAt = (cars: number, car: number) => stopOf(-1, cars) + (car + 0.5) * CAR;
const aside = (d: number) => -WAITS[3] - halfAt(d);
const here = { x: 0, y: 0, z: 0, angle: 0 };
// About where it waits, for a camera that is to be near it in time.
export const boards = spotAt(SKY, aside(SKY));

export function aboard(id: number, cars: number, salt: number): Rig {
  // One of the cars in the middle of the train, and the train as it will be when the picture is on.
  const doors = Array.from({ length: cars - 2 }, (_, i) => i + 1).filter((i) => doorAt(cars, i) - SKY < WALKS), car = doors[Math.floor(part(salt, 1) * doors.length * 0.999)] ?? 1;
  const waits = doorAt(cars, car), stop = createTrain({ id, way: -1, at: 0, cars: cars as Train['cars'] & (4 | 8) }), pan = head(1.1), at: Ride = { x: 0, y: 0, z: 0, atX: 0, atY: 0, atZ: 0 }, axles: Train['axles'] = [];
  const place: { -readonly [K in keyof RidePlace]: RidePlace[K] } = { ...door };
  let step: 'waits' | 'in' | 'sits' | 'out' = 'waits', since = 0, sways = 0, left = Math.max(0, waits - SKY), pace = 0;
  stop.d = stopOf(-1, cars);
  settle(stop);
  const stands = (train: Train, key: number[]) => {
    [place.x, place.y, place.z] = key;
    return ride(train, car, place, at, key[3], key[4]);
  };
  // As it is by the time that the picture is on: it is known what it does next.
  const soon = (train: Train, { ahead }: Stage): Train => {
    while (axles.length <= train.cars) axles.push({ x: 0, y: 0, z: 0, angle: 0 });
    const copy = { ...train, axles };
    axles.length = train.cars + 1;
    run(copy, ahead, { ready: true, clear: true });
    settle(copy);
    return copy;
  };
  return {
    name: 'aboard', family: 'inside', length: 130, patient: true,
    view: () => step,
    held: () => step !== 'waits' && (step !== 'out' || since < OVER),
    through: () => step !== 'waits' && (step !== 'out' || since < OVER),
    at(stage, _age, dt) {
      const now = stage.rail?.trains.find((train) => train.id === id && train.way < 0);
      if (!now) return;
      const train = soon(now, stage), d = carAt(train, car);
      since += dt;
      const next = (to: typeof step) => ([step, since] = [to, 0]);
      if (step === 'waits') {
        const comes = { x: 0, z: 0, y: 0 };
        // Where the car is now, and where one stands once it has stopped.
        ride(train, car, { ...door, x: 0, y: 2.1, z: 0 }, at);
        [comes.x, comes.y, comes.z] = [at.x, at.y, at.z];
        stands(stop, WAITS.slice(1));
        const eye = { x: at.x, y: at.y, z: at.z };
        if (left) {
          const from = spotAt(waits, aside(waits), here), { x, y, z } = from, to = spotAt(waits - left, aside(waits - left), here);
          [eye.x, eye.y, eye.z] = [eye.x + to.x - x, eye.y + to.y - y, eye.z + to.z - z];
        }
        const near = !stage.eye || Math.hypot(stage.eye.x - eye.x, stage.eye.height - eye.y, stage.eye.z - eye.z) < THERE;
        if (train.closing || train.doing === 'leaving') return;
        // It sets off once it is there, softly, and comes to rest in the same way.
        pace = near || pace ? Math.min(pace + 1.2 * dt, PACE, 0.05 + Math.sqrt(1.6 * left)) : 0;
        left = Math.max(0, left - pace * dt);
        if (near && !left && train.doing === 'standing' && train.since > LETS_OUT && train.opening === 1) next('in');
        const picture = look(eye, comes);
        return frame(pan({ ...picture, pitch: mix(picture.pitch, 0.06, train.doing === 'standing' ? clamp(train.since / 2) : 0) }, dt));
      }
      if (step === 'in' && since > IN[IN.length - 1][0] && train.doing === 'leaving' && train.since > SETTLES) next('sits');
      if (step === 'sits' && since > SITS[SITS.length - 1][0] && d < LEAVES[0]) {
        // The mast it has just gone by, once it is out.
        const out = d - OUTSIDE * train.speed - 2, last = mastsOf.find((mast) => mast > out) ?? Infinity;
        if (d < LEAVES[1] || (last - out > CLEAR[0] && last - out < CLEAR[1])) next('out');
      }
      if (step === 'out' && since > DONE) return;
      const key = along(step === 'in' ? IN : step === 'sits' ? SITS : OUT, since);
      // Nobody sits as still as that. It is over by the time that it moves on.
      const rest = step === 'in' ? since - IN[IN.length - 1][0] : step === 'sits' ? since - SITS[SITS.length - 1][0] : 0;
      sways += ((rest > 0 ? SWAYS * Math.sin(rest / 3.4) : 0) - sways) * toward(1.1, dt);
      key[3] += sways;
      const { x, y, z, atX, atY, atZ } = stands(train, key);
      return frame(look({ x, y, z }, { x: atX, y: atY, z: atZ }));
    },
  };
}
