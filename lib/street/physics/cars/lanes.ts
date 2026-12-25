// Which lane to be in. Nobody is told: a driver changes over when there is more to be
// had from the lane beside than from this one, and when those who are in it already
// do not have to stand on their brakes for it. A turn ahead, a bus at its stop and a
// car that has broken down all come out of that same sum. So does a mistake.
import { now } from '../body';
import { chance, nextGate, type Driver, type Neighbour } from './driver';
import { corridor } from './duty';
import { follow } from './gap';
import { barred } from './passage';
import { forGood } from './sight';
import { LANE } from './ways';

// Whether there is a lane so far to the right of the way at this point of it.
function exists(d: Driver, lane: number, at: number) {
  const { way } = d, i = Math.max(0, Math.min(way.count - 1, Math.round(at / way.step)));
  return lane > -way.left[i] - 0.6 && lane < way.right[i] + 0.6;
}
// For how many metres yet.
const FAR = 140;
function lasts(d: Driver, lane: number) {
  // A lane that something stands in is a lane that ends there, once that is near enough to
  // mind. Nobody creeps over behind a queue for what is still a street away.
  const stands = lane < d.lane - 1 ? d.shutLeft : lane > d.lane + 1 ? d.shutRight : d.shut, shut = stands < 24 + 3 * Math.abs(d.speed) ? stands : Infinity;
  for (let ahead = 0; ahead < FAR && ahead < shut; ahead += 7) if (!exists(d, lane, d.at + d.nose + ahead)) return ahead;
  return Math.max(0, Math.min(FAR, shut));
}

// What somebody who comes up behind in the other lane would have to do about it.
function bothers(d: Driver, behind: Neighbour) {
  if (behind.gap > 60) return 0;
  const closing = behind.speed - Math.abs(d.speed), room = Math.max(0.3, behind.gap - 1 - 0.5 * behind.speed * (1 - 0.5 * d.nerve));
  return closing <= 0 ? (behind.gap < 1 ? 9 : behind.gap < 2.5 && behind.speed > 1 ? 2 : 0) : (closing * closing) / (2 * room);
}

export function choose(d: Driver) {
  const { time } = now, speed = Math.abs(d.speed);
  d.think = time + 0.45 + 0.4 * chance(d);
  if (d.back > 0 || d.dazed > 0 || d.way.gear < 0) return;
  if (d.duty?.urgent && corridor(d)) {
    indicate(d);
    return;
  }
  // The lights are off, and they are still between the lanes: back into their own, on a
  // junction as well, where nobody changes lanes otherwise.
  if (Math.abs(d.lane) === LANE / 2) d.lane = d.from = 0;
  const front = d.at + d.nose, gate = nextGate(d), moving = Math.abs(d.off - d.lane - d.bias) > 1.1;
  // There is a lane beside that goes on for longer than this one.
  d.joins = d.shut < 60 && ((d.shutLeft > d.shut + 8 && exists(d, d.lane - LANE, front)) || (d.shutRight > d.shut + 8 && exists(d, d.lane + LANE, front)));
  // Somebody is there after all. Back, if there is time.
  if (moving && d.lane !== d.from) {
    const there = Math.abs(d.off - d.lane) > 2, was = d.lane < d.from ? d.shutRight : d.shutLeft;
    if (there && d.flanked && was > 12 && exists(d, d.from, front)) {
      d.lane = d.from;
      d.wants = 0;
      d.signal = 0;
    }
    return;
  }
  const lasting = lasts(d, d.lane), borrowed = !exists(d, d.lane, front);
  // Not on the junction, nor right before it, unless there is no way round it.
  const stands = forGood(d.ahead.who), must = lasting < FAR && !borrowed;
  if (gate && front > gate.line - 9 && front < gate.clear && !(stands && speed < 1.5)) {
    settle(d, 0);
    return;
  }
  // `changed` is still to come when they have just backed away from something over there.
  if (!borrowed && !must && (time < d.changed || (!stands && d.home === undefined && time < d.changed + 2.5 + 3 * (1 - d.nerve)))) return;
  const here = follow(d, d.ahead.gap, d.ahead.speed);
  let best = 0.55 - 0.35 * d.nerve, way = 0;
  for (let dir = -1; dir < 2; dir += 2) {
    const lane = borrowed ? 0 : d.lane + dir * LANE;
    if (borrowed ? dir < 0 : !exists(d, lane, front) || !exists(d, lane, front + 12)) continue;
    const a = dir < 0 ? d.leftAhead : d.rightAhead, b = dir < 0 ? d.leftBehind : d.rightBehind;
    let gain = follow(d, a.gap, a.speed) - here + (dir > 0 ? 0.12 : 0);
    if (borrowed) gain += 6;
    if (d.home !== undefined) gain += d.lane === d.home ? -3 : lane === d.home ? 4 : 0;
    // The closer the turn, the more the lane for it is worth.
    const then = lasts(d, lane);
    if (then !== lasting && !borrowed) gain += (then > lasting ? 7 : -7) * (1 - Math.min(then, lasting) / FAR);
    if (gain <= best) continue;
    gain -= d.polite * Math.min(3, bothers(d, b));
    if (gain <= best) continue;
    best = gain;
    way = dir;
  }
  if (!way && stands && !borrowed && overtakes(d)) return;
  settle(d, way);
  if (!way || time < d.signalled + 0.5 + 0.7 * (1 - d.nerve)) return;
  const a = way < 0 ? d.leftAhead : d.rightAhead, b = way < 0 ? d.leftBehind : d.rightBehind;
  // The mirror, and whoever does not look in it.
  const looks = chance(d) < 0.965 + 0.05 * d.care;
  if (looks && (bothers(d, b) > 1.8 + 2.4 * d.nerve || b.gap < 0.8)) return;
  if (a.gap < 1 + 0.25 * Math.max(0, speed - a.speed) * speed) return;
  // Nor into a gap that is too short to get straight again in it, with the tail across
  // both lanes, unless they have to.
  if (speed < 6 && a.gap + 2.5 * a.speed < (must ? 4 : 8) * (1.2 - 0.4 * d.nerve)) return;
  // Out from behind somebody who stands close there is no way without backing first.
  if (speed < (stands ? 1.5 : 0.6) && (stands ? d.straight : d.ahead.gap) < room(d)) return;
  d.from = d.lane;
  d.lane = borrowed ? 0 : d.lane + way * LANE;
  d.wants = 0;
  d.changed = time;
}
// How much room it takes to steer round whoever stands ahead, from a standstill. Nothing
// that can be gone round is wider than a bus, and a wall may be as long as the street.
export const room = ({ make, ahead }: Driver) => 3 + 1.2 * Math.max(0, Math.min(2.8, ahead.who?.width ?? 0) - 1.8) + Math.max(0, make.rear + make.front - 2.9);

// Want to go over to this side, and say so.
function settle(d: Driver, way: number) {
  if (d.wants !== way) d.signalled = now.time;
  d.wants = way;
}

// Round something that stands there, by the lane of those who come the other way.
function overtakes(d: Driver) {
  const { way } = d, long = (d.ahead.who?.length ?? 4) + 16, step = 6;
  if (d.ahead.gap > 24 || d.ahead.gap < room(d)) return false;
  // Nor to end up at a red light on the wrong side of the road, unless they have stood
  // there for so long that they no longer care.
  const gate = nextGate(d), left = gate ? gate.line - d.at - d.nose : Infinity;
  if (left > -1 && left < d.ahead.gap + long - 6 && d.stood < 20) return false;
  const borrow = -LANE + 0.05;
  for (let ahead = 0; ahead < d.ahead.gap + long; ahead += step) {
    const i = Math.min(way.count - 1, Math.round((d.at + d.nose + ahead) / way.step));
    if (way.over[i] < LANE - 0.2) return false;
  }
  // Not across the posts of a traffic island.
  if (barred(d, borrow, d.at + d.nose + d.ahead.gap, d.at + d.nose + d.ahead.gap + long - 8)) return false;
  // The time it takes, and somebody who comes meanwhile.
  const needs = (d.ahead.gap + long) / 5 + 1.5 - d.nerve;
  if (d.facing.gap < 14 + needs * (5 * 0.5 - d.facing.speed)) return false;
  if (d.leftBehind.gap < 1) return false;
  settle(d, -1);
  if (now.time < d.signalled + 0.6) return true;
  d.from = d.lane;
  d.lane = borrow;
  d.wants = 0;
  d.changed = now.time;
  return true;
}

// The indicators: for the lane they want, and for a turn soon enough before it.
export function indicate(d: Driver) {
  const gate = nextGate(d);
  let signal: -1 | 0 | 1 = 0;
  if (d.wants) signal = d.wants < 0 ? -1 : 1;
  else if (Math.abs(d.off - d.lane - d.bias) > 0.9 && d.lane !== d.from) signal = d.lane < d.from ? -1 : 1;
  if (gate?.turn && d.at + d.nose > gate.line - 42 && d.at < gate.clear) signal = gate.turn;
  d.signal = d.forgets && !d.make.habit ? 0 : signal;
}
