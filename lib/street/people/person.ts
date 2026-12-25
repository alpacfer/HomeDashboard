// What is kept of somebody who lives here or comes by. Everybody lasts for as long
// as the street does: who is not in the picture is indoors, on a bus or out of town,
// and comes back from there.
import { createBody, type Cyclist, type Visit } from '@/lib/street/physics';
import { POSE, isChild, isSenior } from '@/lib/street/who';
import type { Fare } from './boarding';
import { wants, type Place } from './places';
import { APART, type Stepper } from './steer';
import type { Outing } from './town/outing';
import type { Home } from '@/lib/street/town/homes';

// What somebody is about at the moment.
export const DO = {
  // On the way, at a kerb, in front of a door, and on the way through it.
  walk: 0, kerb: 1, queue: 2, enter: 3, inside: 4, leave: 5,
  // Sitting down or stepping up, being there, and getting up again.
  settle: 6, visit: 7, rise: 8,
  // With somebody they know, and looking at what has happened.
  chat: 9, watch: 10,
  // To the door of a bus and in, away, and out of one.
  board: 11, away: 12, alight: 13,
  // A step back, to let a car go that they are in the way of.
  aside: 14,
  // Off a bicycle or out of a car, and back again: ./saddle and ./wheel.
  dismount: 17, mount: 18,
  // Filling up at a pump.
  fuel: 19,
  // On a bus from one stop to another, with a `fare`.
  ride: 20,
  // Over the railing, back to the pavement: the way out for whoever landed behind it.
  over: 15,
  // Knocked over by a car, and waiting at the kerb for somebody to see to them.
  hurt: 16,
  // Off the net, across a garden or the car park, to a car or a bicycle of their own.
  roam: 21,
} as const;

// Whoever has more to do out there than to walk about says at each step what the next one is, and
// how they get out of what they came with and back into it.
export type Host = {
  // Where to next, as an index in `places`; how long they stay there; and how long at a stop.
  next(p: Person): number;
  stay(place: Place, p: Person): number;
  patience(): number;
  // One frame of getting out or off, and of the way across the ground. True when they go on from
  // there by the net of ways.
  dismount(p: Person): boolean;
  roam(p: Person): boolean;
  mount(p: Person): unknown;
  // Keeps the account of their trip. False when it is over.
  watch(p: Person): boolean;
};

export type Person = Stepper & {
  index: number;
  who: number;
  body: ReturnType<typeof createBody>;
  state: number;
  // Until when it lasts, in seconds, and since when.
  until: number;
  since: number;
  // Where they are going or what they are at, as an index in `places`, and the last few.
  goal: number;
  last: number;
  before: number;
  home: number;
  // The way there: nodes of the net, how many, which leg of it, and how far it is
  // from the end of each leg.
  route: Int16Array;
  rest: Float32Array;
  count: number;
  leg: number;
  // Where they stand at a kerb or a stop, once they have chosen.
  spotX: number;
  spotZ: number;
  // Whom they walk with, and whom they talk to: indices, or -1.
  leader: number;
  follower: number;
  friend: number;
  // Whom they know.
  circle: number;
  pace: number;
  lane: number;
  nerve: number;
  taste: number;
  // How much of each thing in `wants` they miss, and how fast.
  need: Float32Array;
  rate: Float32Array;
  // What they carry, as the first picture of a walk in `POSE`, and what they do.
  load: number;
  pose: number;
  // How fast they mean to go.
  speed: number;
  facing: number;
  thinkAt: number;
  // For how long they have been getting nowhere, and how often they gave up a way.
  stuck: number;
  tries: number;
  // For how long yet they squeeze by, and when they last turned back.
  slim: number;
  turnAt: number;
  // How near they have come to where they are going, and when that was.
  near: number;
  nearAt: number;
  // For how long they have been waiting for whoever they walk with.
  waited: number;
  // Whether they stay on this side of a road until the other one is there too.
  held: boolean;
  // Not before then do they stop for a chat, or to look at something.
  sociable: number;
  level: number;
  // How far they are with getting on or off, in or out, or with filling up.
  phase: number;
  // Whether they are one of those who come by bicycle or by car, and what is theirs now.
  rides: boolean;
  bike?: Cyclist;
  car?: Visit;
  // Whether they are one of those out in the town (./town/folk), where they take the bus to,
  // and how far they are if they are on the way to the Lidl or back.
  town: boolean;
  // The house out there that is theirs, if they are one of ./town/neighbours.
  house?: Home;
  // Who says what they do next, for those out there who have more to do than to walk about.
  host?: Host;
  fare?: Fare;
  outing?: Outing;
};

// As many nodes as the way from the far end of the square to that of the town has, and more.
export const LONGEST = 128;
export function createPerson(index: number, who: number, random: () => number): Person {
  const body = createBody('person:' + index, 'walker', 0.44, 0.5);
  body.look = who;
  body.step = POSE.stand;
  body.led = body.minded = true;
  const need = new Float32Array(wants.length), rate = new Float32Array(wants.length);
  for (let i = 0; i < wants.length; i++) {
    need[i] = random();
    rate[i] = (0.6 + random()) / 240;
  }
  return {
    index, who, body, state: DO.inside, until: 0, since: 0, goal: -1, last: -1, before: -1, home: -1,
    x: 0, z: 0, vx: 0, vz: 0, turned: 0, hug: 0, hand: 1, side: 0, walled: false, apart: APART,
    route: new Int16Array(LONGEST), rest: new Float32Array(LONGEST), count: 0, leg: 0, spotX: 0, spotZ: 0,
    leader: -1, follower: -1, friend: -1, circle: 0,
    pace: isSenior(who) ? 0.92 + random() * 0.16 : isChild(who) ? 1.32 : 1.18 + random() * 0.42,
    lane: 0.2 + random() * 0.75, nerve: random(), taste: random() * 9, need, rate, load: POSE.walk, pose: POSE.stand,
    aimX: 1, aimZ: 0, speed: 0, facing: 0, thinkAt: 0, stuck: 0, tries: 0, slim: 0, turnAt: 0, near: Infinity, nearAt: 0, waited: 0, held: false, sociable: random() * 40, level: 0.15,
    phase: 0, rides: false, bike: undefined, car: undefined,
    town: false, house: undefined, host: undefined, fare: undefined, outing: undefined,
  };
}

// Whether they are in the picture, and whether anything can stand in their way.
export const outdoors = (p: Person) => p.state !== DO.inside && p.state !== DO.away && p.state !== DO.ride;
export const guided = (p: Person) =>
  p.state === DO.enter || p.state === DO.leave || p.state === DO.settle || p.state === DO.rise || p.state === DO.alight || p.state === DO.over || p.state === DO.dismount || p.state === DO.mount || p.state === DO.fuel ||
  (p.state === DO.board && p.tries < 0) || (p.state === DO.visit && p.pose === POSE.sit);
