// The 164 out in the town: at which stops it calls between the square and the end of the
// map, and back. It halts where somebody on board has pressed the button, and where
// somebody waits: those say so by `asked` (../../people/boarding). The stop on the square is on
// the board and is always called at, which is in ./buses.
import { haltOf, stops, type StopName } from '@/lib/street/town';
import type { Bus, TownRun } from '@/lib/street/traffic';
import type { Driver } from './driver';
import { coachWay, reaches } from './town';
import { found, locate } from './ways';

// The front of the bus halts `at` so far along the way, and so far beside it.
type Halt = { stop: StopName; at: number; aside: number };
const laid: Halt[][] = [];
export function haltsOf(home: boolean): readonly Halt[] {
  return (laid[home ? 1 : 0] ??= (home ? ['stationEast', 'ellemosevej'] as const : ['kærvangen', 'stationWest', 'lidl'] as const).map((stop) => {
    const way = coachWay(home), { x, z } = haltOf(stops[stop]);
    locate(way, x, z, reaches(way, x, z));
    return { stop, at: found.at, aside: found.off };
  }));
}

// How long the doors are open at the least, how hard the bus brakes for a stop, and how far
// before it the driver steers over to the kerb.
const STAY = 9, BRAKES = 1.1, OVER = 19;
export const townRun = (key: string, home: boolean): TownRun =>
  ({ key, home, next: haltsOf(home)[0].stop, left: Infinity, asked: undefined, at: undefined, opens: 0, closes: 0, entry: 0, exit: 0 });

// One frame of a bus between two stops, or at one. `now` is the time of day in milliseconds.
// Returns whether there is a stop to come yet.
export function calls(d: Driver, trip: Bus, t: number, now: number) {
  const run = trip.town!, halts = haltsOf(run.home);
  let k = 0;
  while (k < halts.length && halts[k].stop !== run.next) k++;
  if (k === halts.length) return false;
  const halt = halts[k], left = (run.left = halt.at - d.at - d.nose), speed = Math.abs(d.speed), { call } = d;
  if (call?.town) {
    if (left < OVER) d.bias = halt.aside;
    if (call.since < Infinity) {
      run.at = halt.stop;
      run.opens = now + (call.since - t) * 1000;
      run.closes = now + (call.until - t) * 1000;
    }
    return true;
  }
  if (run.at || left < -3) {
    // On to the next one.
    run.at = run.asked = undefined;
    run.next = halts[k + 1]?.stop;
    run.left = Infinity;
    d.bias = 0;
    return k + 1 < halts.length;
  }
  if (run.asked === halt.stop && !call && left < 14 + (speed * speed) / (2 * BRAKES) && (speed * speed) / (2 * Math.max(0.5, left)) < 2.4)
    d.call = { at: halt.at - d.nose, since: Infinity, until: 0, stay: STAY, town: true };
  return true;
}
