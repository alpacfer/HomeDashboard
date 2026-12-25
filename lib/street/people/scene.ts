// What everybody on foot needs to know of the street: the time, who and what is
// about, which doors are taken, and which buses came. One for each population, filled
// in afresh for a frame by ../people.
import type { ObjectState } from '@/lib/street/physics';
import type { Direction } from '@/lib/street/traffic';
import { Ground } from './ground';
import { Router } from './paths';
import { places } from './places';
import type { Other } from './steer';

// A bus at its stop: which one, how many still get out, when the next steps through
// each of its doors, and when it was last seen.
export type Call = { due: number; line: string; out: number; exit: number; entry: number; seen: number };
// Who has the word just now, whom they say it to, both by their number, and until when the two of
// them stay for it. `last` is whether there is nothing to come after it.
export type Talk = { speaker: number; listener: number; until: number; last: boolean };
// Where there is no block to ask, they walk as high as on a pavement.
const PAVED = 0.15;
const createCall = (): Call => ({ due: 0, line: '', out: 0, exit: 0, entry: 0, seen: -Infinity });

export class Scene {
  time = 0;
  // The same by the clock of the lights, and since the last frame.
  lights = 0;
  dt = 0;
  // How many seconds it is until the next 164 to the Lidl leaves the square, and whether the
  // shop is open then.
  expected = Infinity;
  trading = true;
  // How high the ground is.
  surface: (x: number, z: number) => number = () => PAVED;
  night = false;
  wet = false;
  // Which sides have no lights at the moment.
  darkWest = false;
  darkEast = false;
  // Everything on wheels that is not parked, and everybody on foot.
  readonly vehicles: ObjectState[] = [];
  readonly crowd: Other[] = [];
  readonly ground = new Ground();
  readonly router = new Router();
  // How many are at each place or on their way there, who is on its threshold, and
  // how far its door is open.
  readonly taken = new Uint8Array(places.length);
  readonly busy = new Int16Array(places.length).fill(-1);
  // Who is let through each door before anybody else.
  readonly first = new Int16Array(places.length).fill(-1);
  readonly openings = new Float64Array(places.length);
  // Whether a bus is to be expected, and the one that is there.
  readonly service: Record<Direction, boolean> = { north: false, south: false, west: false, east: false };
  readonly calls: Record<Direction, Call> = { north: createCall(), south: createCall(), west: createCall(), east: createCall() };
  // What the camera listens in on: see lib/street/talk/voices.ts.
  talk?: Talk;
  private state = 1;

  // Chance, the same for the same seed.
  readonly random = () => {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  constructor(seed: number) {
    this.state = Math.imul(seed + 77, 0x9e3779b1) | 0;
  }
}
