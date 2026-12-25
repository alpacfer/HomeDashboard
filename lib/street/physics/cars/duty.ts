// Those with a duty: police cars, ambulances and recovery trucks. They are in the
// traffic like everybody else, and anybody may meet one that is just passing. What is
// different is what they do with the lights on, and that somebody can send for them.
import { chassis, garage } from '@/lib/street/chassis';
import { now } from '../body';
import type { Driver } from './driver';
import { createDriver } from './driver';
import { onto } from './journeys';
import { choices, type Entry } from './network';
import { LANE, type Way } from './ways';
import { reach } from './yards';

export type Service = keyof typeof garage;
// Whether the blue lights are on, whom they are after, and whether they are on a job.
export type Duty = { role: Service; urgent: boolean; pursuit: string | undefined; busy: boolean };

// How far to the right of the last lane somebody may be, on the cycle track or at the kerb.
const KERB = 8;
// Where a place is beside a way: how far along, or -1 for one that is not on its road.
function beside(way: Way, x: number, z: number, from: number) {
  const at = reach(way, x, z, from), i = Math.round(at / way.step);
  const off = (z - way.z[i]) * way.c[i] - (x - way.x[i]) * way.s[i];
  const past = (x - way.x[i]) * way.c[i] + (z - way.z[i]) * way.s[i];
  return Math.abs(past) > 2 * way.step || off < -way.left[i] - 2.4 || off > way.right[i] + KERB ? -1 : at;
}

// Send one to a place where the road runs along `c` and `s`. If one of them is on the
// way there already it takes the job, and otherwise one comes in from the edge of the map.
// `sent` counts those of one street. A name gives its driver a temper, so a count that
// two streets shared would let the one change what happens in the other.
export function send(
  role: Service, x: number, z: number, c: number, s: number, luck: number, drivers: Driver[],
  free: (way: Way, lane: number) => number, sent: { count: number },
): Driver | undefined {
  for (const d of drivers) {
    if (d.duty?.role !== role || d.duty.busy || d.broken || d.gone || d.way.gear < 0) continue;
    if (beside(d.way, x, z, d.at) - d.at < 20) continue;
    d.duty.busy = true;
    return d;
  }
  let best: Way | undefined, side = 0, least = Infinity;
  // Not out of the town, where that would be in the middle of the road.
  for (const entry in choices) if (entry !== 'east') for (const { way: get, share } of choices[entry as Entry]) {
    const way = get(), at = beside(way, x, z, 0), i = Math.round(at / way.step);
    if (at < 40 || at > way.count * way.step - 25) continue;
    // Rather in the direction of the traffic there, and by the shortest way.
    const cost = at + (way.c[i] * c + way.s[i] * s < 0.3 ? 160 : 0) + 30 * (1 - share);
    if (cost >= least) continue;
    const other = way.left[0] > 1 ? -LANE : way.right[0] > 1 ? LANE : 0, lane = free(way, 0) > 16 ? 0 : other;
    if (free(way, lane) < 16) continue;
    best = way;
    side = lane;
    least = cost;
  }
  if (!best) return undefined;
  const list = garage[role], make = chassis(list[Math.floor(luck * list.length)]);
  const d = createDriver(role + ':' + ++sent.count, make, best, Math.floor(luck * 2 ** 31), 0);
  onto(d, best, 1, side);
  d.off = d.aim = side;
  d.speed = Math.min(best.pace[0], 9);
  d.duty!.busy = true;
  drivers.push(d);
  return d;
}

// Whether somebody means to get away from the police behind them.
export const flees = (d: Driver) => d.chased > 0 && d.nerve > 0.8;

// With the lights on, and everybody in front of them slow: between the two lanes, or
// between theirs and that of those who come the other way, where all make room. Returns
// whether that is where they are.
export function corridor(d: Driver) {
  const { way } = d, i = Math.max(0, Math.min(way.count - 1, Math.round((d.at + d.nose) / way.step)));
  const between = way.left[i] > 1 || way.right[i] < 1 ? -LANE / 2 : LANE / 2;
  const open = between > 0 ? way.right[i] > 1 : way.over[i] > LANE - 0.3;
  const slow = d.ahead.gap < 32 && d.ahead.speed < 6, was = d.lane % LANE !== 0;
  if (was) {
    // Back into a lane of their own, which `choose` sees to.
    if (d.lane !== between || !open || (d.ahead.gap > 45 && now.time > d.changed + 4)) d.lane = d.from = 0;
    return d.lane !== 0;
  }
  // On the last metres to the place, straight behind it.
  if (!slow || !open || (d.call && d.call.at - d.at < 25)) return false;
  d.from = d.lane;
  d.lane = between;
  d.changed = now.time;
  d.wants = 0;
  return true;
}
