// Somebody at the wheel: what kind of driver they are, what they have seen, what they
// are up to, and what their car is doing. Everything about one car that lasts from
// frame to frame is on this record, and nothing that another car could look up.
import { garage, type Make } from '@/lib/street/chassis';
import type { ObjectState } from '../body';
import type { Duty, Service } from './duty';
import type { Trip } from './trips';
import type { Visit } from './visits';
import type { Gate, Way } from './ways';

export type Temper = 'cautious' | 'steady' | 'impatient' | 'reckless';

// A number from 0 to 1 that is this driver's own, and a new one every time.
export function chance(d: Driver) {
  d.luck = (d.luck + 0x6d2b79f5) | 0;
  let n = Math.imul(d.luck ^ (d.luck >>> 15), 1 | d.luck);
  n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
}
// Between two numbers, and nearer the middle more often than not.
export const between = (d: Driver, a: number, b: number) => a + ((b - a) * (chance(d) + chance(d))) / 2;

// One of the neighbours in a lane: how much room there is up to them, bumper to
// bumper, and how fast they go along it. No room at all is less than 0.
export type Neighbour = { gap: number; speed: number; who: ObjectState | undefined };
const nobody = (): Neighbour => ({ gap: Infinity, speed: 0, who: undefined });

// The vehicles that somebody can send for, by their paint.
const roles = new Map<number, Service>();
for (const role in garage) for (const paint of garage[role as Service]) roles.set(paint, role as Service);

export type Driver = ReturnType<typeof createDriver>;
export function createDriver(key: string, make: Make, way: Way, seed: number, pace: number) {
  const d = {
    key, paint: make.paint, make, way, id: undefined as string | undefined,
    luck: seed | 0,
    // --- Who they are, filled in by `character`. ---
    temper: 'steady' as Temper,
    // From 0, patient, to 1, not at all; and how well they pay attention, from 0 to 1.
    nerve: 0.5, care: 0.8,
    // How far behind they drive, in seconds and in metres; how hard they pull away and
    // like to brake; how fast they drive for a road that allows 1; what they ask of the
    // tyres in a bend; how soon they notice; how much they mind holding up somebody.
    headway: 1.2, gap: 2, lively: 1.8, gentle: 2, eager: 1, corner: 3, slow: 0.5, polite: 0.4,
    // Where they like to be in a lane, and how far short of a line they stop.
    bias: 0, short: 0.6,
    // A lane that they keep to unless they have to leave it, as buses do.
    home: undefined as number | undefined,
    // --- Where they are going. ---
    // The back axle, along the way and to its right; the lane they want to be in and
    // where in it the wheel is aimed now, both to the right of the way.
    at: 0, off: 0, lane: 0, from: 0, aim: 0, nudge: 0, askew: 0,
    // From the back axle to the nose and to the tail.
    nose: make.rear + make.length / 2, tail: make.length / 2 - make.rear,
    // The gate in front, and whether they have decided to drive through it.
    gate: 0, going: false, blind: false, green: false,
    // -1 left, 1 right.
    signal: 0 as -1 | 0 | 1, signalled: 0, forgets: false,
    // --- What they have seen, at `seen`, and look again at `next`. ---
    seen: 0, next: 0, dreams: 0,
    ahead: nobody(), oncoming: nobody(), halt: Infinity,
    // Somebody beside who wants to come in here, and the first who comes along the
    // lane of the others.
    merging: nobody(), facing: nobody(),
    // Whether they have stood at the mouth of a side road for a while, wanting to come out,
    // for how long they have kept a gap open for one of those, and until when they have
    // done enough of that themselves.
    emerges: false, gave: 0, enough: -Infinity,
    // Whether they wait for a gap in the lane beside, because this one is shut; and whom they
    // let in themselves from one that is, for as long as that takes.
    joins: false, zips: undefined as ObjectState | undefined,
    // On the wrong side of the road, on the way back in; how far it is to somebody there
    // who looks this way; and whether their own lane is taken from beside them back.
    returns: false, faces: Infinity, hemmed: false,
    // There is a way round it, and they wait until those beside them have gone by.
    bides: false,
    leftAhead: nobody(), leftBehind: nobody(), rightAhead: nobody(), rightBehind: nobody(), behind: nobody(),
    // The end of the queue on the far side of the junction, how much of the room before it
    // is spoken for, who is the last in it, and whether there is too little left.
    beyond: Infinity, taken: 0, last: undefined as ObjectState | undefined, full: false,
    // How far to the side they get by whoever stands in the way, without leaving the lane.
    // And what that was at the last look.
    by: 0, on: 0,
    // How far it is to where this lane is shut by something that stands there for good, and
    // the ones to its left and right; and whether they would go round it over the kerb.
    shut: Infinity, shutLeft: Infinity, shutRight: Infinity, climbs: false,
    // Whether somebody is beside them in the lane that they are in, or on their way into;
    // and how far they get straight on from here.
    flanked: false, straight: Infinity,
    // Whether somebody crosses the junction where the lights are out.
    busy: false,
    // For whom they stop at `halt`, if it is for somebody, and whether that one waits for
    // the next, and so on round to themselves.
    held: undefined as ObjectState | undefined, ringed: false,
    // --- What they are up to. ---
    // The next time they think about the lane, and since when they want another; whether
    // they stand for a good reason, for how long without one, and in all; how far they
    // still mean to back, whether they turn the nose away from something meanwhile, and
    // whether they would back if those behind made room.
    think: 0, wants: 0, changed: -Infinity, waits: false, stuck: 0, stood: 0, back: 0, swings: false, pleads: false,
    // For how long the car has not moved although the engine pulls.
    vain: 0,
    // For how long yet they let the others go first, after making room for them.
    lets: 0,
    // Seconds that they sit there after a blow, or with a stalled engine, or before
    // the foot goes down once the road is free.
    dazed: 0, stalled: 0, wake: -1,
    // A siren near, one that is about to cross, the police after this very car, and the
    // police anywhere near.
    siren: 0, heeds: 0, chased: 0, watched: 0,
    // When they last did what the police would like to have seen, and what sort of duty
    // they have themselves.
    sinned: -Infinity, duty: undefined as Duty | undefined,
    // --- The car. Forwards and to the right of its nose, metres and seconds. ---
    speed: pace, slip: 0, turn: 0, wheel: 0,
    // What the pedals ask for and what the car does about it.
    pace: 0, slowing: false, wish: 0, pull: 0, shift: 0, gear: 0, brakes: false,
    pitch: 0, dive: 0, roll: 0, sway: 0, rolled: 0,
    // How high the wheels stand and which way the ground under them slopes, for as long as
    // the car is beside the lanes; and how much harder it has to pull to get up a kerb.
    wheels: undefined as { height: number; nose: number; side: number } | undefined, steep: 0,
    // The velocity it was given in the last frame, to see what a blow has changed.
    vx: 0, vz: 0, spun: 0,
    // Whether it will not go any more, how often it has been like that, and where on the
    // way the engine is going to give up, if it is. `gone` when it has left the street.
    broken: false, woes: 0, fails: Infinity, gone: false,
    // Where the rope of a recovery truck pulls it, while one does.
    cable: undefined as { x: number; z: number } | undefined,
    // Whether somebody else puts the car into the picture: a bus, or one with its driver
    // on foot beside it.
    apart: false,
    // The record that the physics keeps of it.
    state: undefined as ObjectState | undefined,
    // --- An errand on the way, if there is one, and the ways of which this is one. ---
    visit: undefined as Visit | undefined,
    // What they are about if it is their own car, and they live here: see ./trips. And whether
    // they are going to back somewhere, so that whoever is behind them leaves the room for it; and
    // whether they are where everybody turns off, and mind every corner of whoever stands there.
    trip: undefined as Trip | undefined, backs: false, minds: false,
    call: undefined as Call | undefined, legs: undefined as readonly Way[] | undefined, leg: 0,
  };
  character(d);
  const role = roles.get(make.paint);
  if (role) d.duty = { role, urgent: false, pursuit: undefined, busy: false };
  return d;
}
// A place on the way where the back axle is to stand for `stay` seconds, and not leave
// before `until`. `since` is when the car came to rest there. `town` is for a stop that
// is not on the board.
export type Call = { at: number; since: number; until: number; stay: number; near?: number; town?: boolean };
export const nextGate = (d: Driver): Gate | undefined => d.way.gates[d.gate];
// Whether they are on the wrong side of the road, where they went to pass somebody. They
// still are when they mean to go back and nobody has made room yet.
export const strays = ({ way, at, nose, lane, off }: Driver) =>
  Math.min(lane, off + 0.6) < -way.left[Math.max(0, Math.min(way.count - 1, Math.round((at + nose) / way.step)))] - 0.6;

// Four tempers, as in ../../agents/temper, and no two drivers alike within one.
const tempers: Record<Temper, {
  nerve: [number, number]; headway: [number, number]; gap: [number, number]; lively: [number, number]; gentle: [number, number];
  eager: [number, number]; corner: [number, number]; care: [number, number]; polite: [number, number];
}> = {
  cautious: { nerve: [0, 0.25], headway: [1.5, 2.1], gap: [2, 3.2], lively: [1.1, 1.5], gentle: [1.4, 1.9], eager: [0.8, 0.94], corner: [1.9, 2.5], care: [0.8, 1], polite: [0.5, 1] },
  steady: { nerve: [0.25, 0.6], headway: [1.05, 1.6], gap: [1.5, 2.5], lively: [1.5, 2.1], gentle: [1.7, 2.4], eager: [0.92, 1.06], corner: [2.4, 3.2], care: [0.65, 1], polite: [0.25, 0.6] },
  impatient: { nerve: [0.6, 0.85], headway: [0.75, 1.1], gap: [1.1, 1.8], lively: [2, 2.7], gentle: [2.1, 3], eager: [1.05, 1.22], corner: [3, 3.8], care: [0.5, 0.9], polite: [0, 0.25] },
  reckless: { nerve: [0.85, 1], headway: [0.5, 0.8], gap: [0.8, 1.4], lively: [2.6, 3.5], gentle: [2.6, 3.8], eager: [1.18, 1.42], corner: [3.8, 5], care: [0.35, 0.75], polite: [0, 0.1] },
};
function character(d: Driver) {
  const { habit, power, mass } = d.make, luck = chance(d);
  d.temper = habit ?? (luck < 0.22 ? 'cautious' : luck < 0.72 ? 'steady' : luck < 0.92 ? 'impatient' : 'reckless');
  const t = tempers[d.temper], pick = ([a, b]: [number, number]) => between(d, a, b);
  d.nerve = pick(t.nerve);
  d.care = pick(t.care);
  d.headway = pick(t.headway);
  d.gap = pick(t.gap);
  // Whoever has little power for the weight pulls away like it.
  const strong = Math.max(0.62, Math.min(1.3, Math.sqrt((1000 * power) / mass / 70)));
  d.lively = pick(t.lively) * strong;
  d.gentle = pick(t.gentle);
  d.eager = pick(t.eager);
  // Nobody takes a corner in a tall van as in a coupé.
  d.corner = pick(t.corner) * (mass > 2100 ? 0.8 : 1);
  d.polite = pick(t.polite);
  d.slow = between(d, 0.25, 0.65) + 0.3 * (1 - d.care);
  d.bias = between(d, -0.28, 0.28);
  d.short = between(d, 0.2, 1.5);
  d.forgets = chance(d) > d.care + 0.15;
}
