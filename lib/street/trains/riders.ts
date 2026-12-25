// Who is at the station: how many come at which hour, and what is known of each of them.
import { POSE } from '../who';
import type { Train } from './run';
import { chance, type Way } from './timetable';

// Where somebody is on their way between the town and a train.
export type Zone = 'hall' | 'stairs' | 'platform' | 'passage' | 'cage' | 'door' | 'train';
// What they are about. Who `waits` is on the platform until their train comes, and who
// `boards` has seen it stand and is on the way to one of its doors.
export type Aim = 'arrives' | 'waits' | 'boards' | 'rides' | 'alights' | 'leaves';
export type Rider = {
  // Their number in lib/street/who.ts, and one that is theirs alone.
  who: number;
  id: number;
  way: Way;
  aim: Aim;
  zone: Zone;
  // Along the line and to the right of it, and which way they face, from the way it runs.
  d: number;
  off: number;
  angle: number;
  speed: number;
  walked: number;
  // Where they are walking to on the platform, and the way they take there right now.
  toD: number;
  toOff: number;
  heading: number;
  steer: number;
  side: number;
  held: number;
  stop: boolean;
  // How fast they walk, and whether they run.
  pace: number;
  hurry: boolean;
  lift: boolean;
  // Seconds until they look about them again. What they do with themselves meanwhile, and
  // where they look: an angle.
  think: number;
  pose: number;
  look: number;
  // The seat they have or are going to, or -1, and how far they have come with it: on the
  // way there, 0, sitting down, sitting, or getting up again.
  seat: number;
  sits: 0 | 1 | 2 | 3;
  // Their train, once they are in it or on the way in, its car, and the place in there:
  // ahead of the middle of the car, and from the middle of the track towards the platform.
  train?: Train;
  car: number;
  ahead: number;
  aside: number;
  slot: number;
};

let made = 0;
export function createRider(who: number, way: Way, aim: Aim, zone: Zone, d: number, off: number, pace: number): Rider {
  return {
    who, id: made++, way, aim, zone, d, off, angle: 0, speed: 0, walked: 0, toD: d, toOff: off, heading: 0, steer: 0, side: 1, held: 0, stop: false,
    pace, hurry: false, lift: false, think: 0, pose: POSE.stand, look: 0, seat: -1, sits: 0, train: undefined, car: 0, ahead: 0, aside: 0, slot: -1,
  };
}

// So many come to the platform in a minute at this hour, for the trains one way: into town
// in the morning, and home from there in the afternoon.
export function comers(way: Way, minute: number, day: number) {
  const hour = minute / 60, work = day < 5;
  if (hour < 5) return 0.12;
  if (hour < 6.5) return way < 0 ? 0.5 : 0.2;
  if (work && hour < 9.2) return way < 0 ? 1.1 : 0.5;
  if (work && hour >= 14.8 && hour < 18) return way < 0 ? 0.6 : 0.8;
  if (hour < 20) return way < 0 ? 0.6 : 0.45;
  return 0.22;
}
// And so many get off one train, about.
export function leavers(way: Way, minute: number, day: number) {
  const hour = minute / 60, work = day < 5;
  if (hour < 6) return 1.2;
  if (work && hour < 9.2) return way < 0 ? 3 : 4;
  if (work && hour >= 14.8 && hour < 18.5) return way > 0 ? 8 : 3;
  if (hour < 20) return way > 0 ? 4 : 2.5;
  return way > 0 ? 2.5 : 1;
}
// About `mean` of them: a number that is another one for every train, but the same again
// for the same.
export function howMany(mean: number, id: number, salt: number) {
  let left = Math.exp(-mean), n = 0, luck = chance(id, salt);
  for (let share = left; luck > share && n < 14; n++) {
    luck -= share;
    left = share = (left * mean) / (n + 1);
  }
  return n;
}
