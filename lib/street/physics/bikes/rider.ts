// Somebody on a bicycle: who they are, where they are going, what they have seen, and
// what the bicycle under them is doing. Everything about one of them that lasts from
// frame to frame is on this record.
import { CYCLISTS } from '@/lib/street/who';
import type { ObjectState } from '../body';
import type { Cycle } from './cycles';
import type { Spot } from './parking';
import type { Track } from './tracks';

// A number from 0 to 1 that is this rider's own, and a new one every time.
export function chance(d: { luck: number }) {
  d.luck = (d.luck + 0x6d2b79f5) | 0;
  let n = Math.imul(d.luck ^ (d.luck >>> 15), 1 | d.luck);
  n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
}
// Between two numbers, and nearer the middle more often than not.
const between = (d: { luck: number }, a: number, b: number) => a + ((b - a) * (chance(d) + chance(d))) / 2;

// What a rider does about the bicycle: rides it, or has left it to lean somewhere.
export const ON = {
  // In the saddle and on the way.
  ride: 0,
  // Off the track to the place where they leave it, there with a foot on the ground, and
  // gone, with the bicycle leaning where it was left.
  arrive: 1, park: 2, away: 3,
  // Back in the saddle, and out to the track again.
  fetch: 4, leave: 5,
} as const;

export type Cyclist = ReturnType<typeof createCyclist>;
export function createCyclist(key: string, way: Track, seed: number, speed: number) {
  const d = {
    key, way, id: undefined as string | undefined, luck: seed | 0,
    // --- Who they are, filled in by `character`. ---
    // Which of the riders in ../../model/people/cyclists they look like.
    look: 0,
    // From 0, patient, to 1, not at all; and how well they pay attention, from 0 to 1.
    nerve: 0.5, care: 0.8,
    // How fast they like to go, what they pull with for each kilogram that they and the
    // bicycle weigh, how hard they like to brake, and what they ask of a bend.
    cruise: 5, watts: 2.4, gentle: 1.8, corner: 2,
    // How far behind another they ride, in seconds and in metres, and where on the track
    // they like to be, to the right of its middle.
    headway: 0.8, gap: 0.6, side: 0.2,
    // How far one turn of the pedals takes them, and which foot goes down at a light.
    gear: 4.8, foot: 1 as -1 | 1,
    // --- Where they are going. ---
    // The back wheel, along the way and to its right; where on the track they want to be,
    // and where the front wheel is aimed now.
    at: 0, off: 0, lane: 0, aim: 0, askew: 0,
    // The light in front, by its place in the list, and whether they have set out over
    // the junction.
    light: 0, going: false,
    // Where they are going to leave it, how far along the way they turn off for that, and
    // where the back wheel is to stop.
    spot: undefined as Spot | undefined, exit: Infinity, until: Infinity,
    // The ways out from there, one after the other, and which of them this is.
    legs: undefined as readonly Track[] | undefined, leg: 0,
    // The way they take from there when they know where they want to go; and when the bicycle is
    // that of somebody who lives here, whose, and how long until they look again whether they
    // get over a road (./pilot).
    plan: undefined as Track | undefined, cycle: undefined as Cycle | undefined, looks: 0,
    // Seconds before they look for a way again, and how fast they push it to the wall.
    ponder: 0, shove: 0,
    // What lib/street/people/saddle.ts keeps of them: whether they are about on foot,
    // what they are short of, where they live if that is here, where they are off to,
    // how far along the way they last thought of that, and what they have bought.
    afoot: false, needs: undefined as Float32Array | undefined, home: -1, errand: -1, asked: 0, load: 0,
    // --- What they have seen, at the last look, and when they look again. ---
    next: 0,
    // How much room there is up to whoever is in front on the line that they ride, from
    // wheel to wheel, how fast those go along it, and who it is.
    room: Infinity, pace: 0, who: undefined as ObjectState | undefined,
    // How far it is to where they have to stop for somebody who crosses, or for a light.
    halt: Infinity, held: undefined as ObjectState | undefined, line: Infinity,
    // Whether somebody stands where they would come to rest behind the next junction.
    full: false,
    // Whether a siren is near.
    siren: 0,
    // --- What they are up to. ---
    doing: ON.ride as number,
    // Whether they wait for a good reason, for how long they have not got on without
    // one, how long they have stood, and how far they still mean to push it back.
    // `pleads` is that they need room and cannot make it themselves, `vain` for how long
    // they have pushed against something without getting anywhere, and `tries` how often
    // they have gone back, last of all at `tried` metres along the way.
    // `begged` is that somebody just in front of them needs room, and `lets` for how long
    // they leave it to them once they have made it.
    waits: false, stuck: 0, stood: 0, back: 0, begged: false, lets: 0, pleads: false, vain: 0, tries: 0, tried: 0,
    // Seconds that they sit there after a blow, and before they set off again.
    dazed: 0, wake: 0,
    // --- The bicycle. Forwards and to the right, metres and seconds. ---
    speed, slip: 0, turn: 0,
    // How far it leans over to the right and how fast that changes, and how far the
    // front wheel is turned.
    lean: 0, tilt: 0, bar: 0,
    // What legs and brakes are asked for, and what they do.
    wish: 0, pull: 0,
    // How far it has rolled, how far round the pedals are, in turns, whether the legs
    // are at work, and how firmly a foot is on the ground, from 0 to 1.
    rolled: 0, crank: 0, works: true, stands: 0,
    // An arm held out to say where they are going: -1 is the left one.
    arm: 0 as -1 | 0 | 1,
    // The velocity it was given in the last frame, to see what a blow has changed.
    vx: 0, vz: 0, spun: 0,
    // Whether they have left the street.
    gone: false,
    // The record that the physics keeps of it.
    state: undefined as ObjectState | undefined,
  };
  character(d);
  return d;
}

// No two alike: some are late for work and some are out for the air. Whoever goes fast
// has the legs for it, and looks a little less where they are going.
function character(d: Cyclist) {
  const hurry = (chance(d) + chance(d)) / 2;
  d.look = Math.floor(chance(d) * CYCLISTS);
  d.nerve = Math.min(1, Math.max(0, hurry + 0.5 * (chance(d) - 0.5)));
  d.care = 1 - 0.35 * chance(d) - 0.2 * hurry;
  d.cruise = 3.7 + 3.4 * hurry + between(d, -0.3, 0.3);
  d.watts = 1.7 + 2.1 * hurry + between(d, -0.3, 0.3);
  d.gentle = 1.3 + 1.1 * d.nerve + between(d, -0.1, 0.1);
  d.corner = 1.7 + 1.3 * d.nerve;
  d.headway = 1.1 - 0.6 * d.nerve;
  d.gap = 0.9 - 0.45 * d.nerve;
  d.side = between(d, 0.02, 0.42);
  // The fast ones have the longer gear, and all of them turn the pedals about as often.
  d.gear = (d.cruise / between(d, 1, 1.3));
  d.foot = chance(d) < 0.62 ? 1 : -1;
  d.crank = chance(d);
}

// Which light comes next for somebody whose back wheel is at `d.at`.
export function look(d: Cyclist) {
  const { lights } = d.way;
  d.light = 0;
  while (d.light < lights.length && lights[d.light].clear < d.at) d.light++;
  d.going = d.light < lights.length && d.at > lights[d.light].line + 0.5;
}
// Go on by another way, from `at` so many metres along it.
export function onto(d: Cyclist, way: Track, at: number, off = d.off) {
  d.way = way;
  d.at = at;
  d.off = off;
  d.until = Infinity;
  look(d);
}
