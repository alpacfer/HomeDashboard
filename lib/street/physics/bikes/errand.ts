// Off the track and into a place where the bicycle can be left, and later out again.
// Where that is, and whether at all, is up to the rider (lib/street/people/saddle.ts),
// who is somebody on foot in between. The way there is found when they get near it, and
// found again if something has got into it (./pathfinder).
import { clamp, now, wrap, type ObjectState } from '../body';
import type { Crowd } from '../cars/sight';
import { found as place, locate } from '../cars/ways';
import { passing, type Spot } from './parking';
import { begins, found, wayIn, wayOut } from './pathfinder';
import { ON, chance, onto, type Cyclist } from './rider';
import { REAR, choices, onward, type Track } from './tracks';

// How long it takes to get off, and on again, in seconds, and how often they look for a
// way when there was none.
const MOUNTS = 0.7, AGAIN = 0.3;
// How far it leans on what it stands against, and on its own stand.
const LEANS = 0.15, STANDS = 0.06;

// Whether there is still time to leave it at a place, for somebody who rides along `way`
// and is at `at`: as far as that is, or -1.
export function ahead(way: Track, at: number, spot: Spot) {
  const pass = passing(way, spot);
  return pass - at > 17 ? pass - at : -1;
}
export function sendTo(d: Cyclist, spot: Spot) {
  d.spot = spot;
  d.exit = passing(d.way, spot) - 7;
  d.ponder = 0;
}
// Stand a bicycle there that somebody has left before anybody looked.
export function leaveAt(d: Cyclist, spot: Spot, way = choices[spot.line][0].way()) {
  d.spot = spot;
  d.doing = ON.away;
  d.afoot = true;
  d.speed = 0;
  onto(d, way, 0, 0);
  prop(d, 1);
}
// Pushed up to the wall or away from it, by whoever has a hand on it. If something has
// knocked it over there in the meantime, it stays where it lies.
const PUSHES = 0.55;
function push(d: Cyclist, o: ObjectState, x: number, z: number) {
  const dx = x - o.x, dz = z - o.z, far = Math.hypot(dx, dz), { dt } = now;
  if (far < 0.004 || far > (d.spot!.things ? 2.6 : 0.9) || o.vx || o.vz) {
    d.shove = 0;
    return true;
  }
  // Up to a stroll, and gently up to where it is going to stand.
  d.shove = Math.min(PUSHES, d.shove + 1.6 * dt, 0.03 + Math.sqrt(1.6 * far));
  const share = Math.min(1, (d.shove * dt) / far);
  o.x += dx * share;
  o.z += dz * share;
  return share === 1;
}
// Round on the spot, with the front wheel off the ground.
const SWINGS = 1.3;
function swing(o: ObjectState, angle: number, dt: number) {
  const left = wrap(angle - o.angle);
  o.angle = wrap(o.angle + clamp(left, SWINGS * dt));
  o.c = Math.cos(o.angle);
  o.s = Math.sin(o.angle);
  return Math.abs(left) < 0.02;
}
function prop(d: Cyclist, share: number) {
  const { kind, lean } = d.spot!;
  d.lean += ((lean ? lean * LEANS : -STANDS) - d.lean) * share;
  d.bar += ((kind === 'rack' ? 0.04 : 0.42 * (lean || 1)) - d.bar) * share;
  d.stands = 0;
}
// Somebody has come back for it.
export function takeBack(d: Cyclist) {
  d.doing = ON.fetch;
  d.wake = MOUNTS;
  d.dazed = d.stuck = d.stood = d.ponder = 0;
}

// Go on by another way from wherever the back wheel is now.
export function change(d: Cyclist, o: ObjectState, way: Track, guess: number) {
  locate(way, o.x - REAR * o.c, o.z - REAR * o.s, guess);
  onto(d, way, place.at, Number.isFinite(place.off) ? place.off : 0);
  d.aim = d.off;
  d.lane = 0;
  d.next = 0;
}
// Out of there and on, from wherever they are now. Returns whether there is a way.
function setOff(d: Cyclist, o: ObjectState, crowd: Crowd) {
  if ((d.ponder -= now.dt) > 0) return false;
  d.ponder = AGAIN + 0.5 * chance(d);
  const legs = wayOut(d, o, d.spot!, crowd);
  if (!legs) return false;
  d.legs = legs;
  d.leg = 0;
  d.back = d.stuck = 0;
  change(d, o, legs[0], 0);
  d.doing = ON.leave;
  return true;
}

// On with the ride from where they are, if the track is no more than `far` metres away,
// and which way that goes is for them to say.
function rideOn(d: Cyclist, o: ObjectState, far: number) {
  const spot = d.spot!, joins = passing(d.plan ?? choices[spot.line][0].way(), spot) + (spot.turns === undefined ? 10 : 0), way = d.plan ?? onward(spot.line, joins, chance(d));
  locate(way, o.x - REAR * o.c, o.z - REAR * o.s, joins);
  if (!(Math.abs(place.off) < far)) return false;
  change(d, o, way, joins);
  d.legs = d.spot = d.plan = undefined;
  d.errand = -1;
  d.back = d.stuck = 0;
  d.until = Infinity;
  d.doing = ON.ride;
  return true;
}
// How long they try to get out the way they meant to, and from how near they give it up.
const TRIES = 16, NEAR = 5, HALF = 8, LAST = 30;

// One frame of the errand, if there is one. Returns whether somebody is in the saddle
// who has to do the riding.
export function errand(d: Cyclist, o: ObjectState, crowd: Crowd) {
  const { spot } = d, { dt } = now;
  if (!spot) return true;
  switch (d.doing) {
    case ON.ride: {
      const left = passing(d.way, spot) - d.at;
      if (left > begins(d) || (d.ponder -= dt) > 0) return true;
      d.ponder = AGAIN;
      const into = wayIn(d, o, spot, crowd);
      if (into) {
        change(d, o, into, 1);
        d.doing = ON.arrive;
        d.exit = Infinity;
        d.until = found.ends;
      } else if (left < 3) {
        // No getting there. Perhaps there is something further on.
        d.spot = undefined;
        d.exit = Infinity;
      }
      return true;
    }
    case ON.arrive:
      if (d.at > d.until - 0.5 && d.speed < 0.08) {
        d.doing = ON.park;
        d.wake = MOUNTS;
      } else if (d.stuck > 2.5 && (d.ponder -= dt) <= 0) {
        // Something stands in the way that was not there. Round it, or away again.
        d.ponder = 1.2;
        const into = wayIn(d, o, spot, crowd, true);
        if (into) {
          change(d, o, into, 0);
          d.until = found.ends;
          d.stuck = 0;
        } else if (d.stuck > 9) {
          d.ponder = 0;
          setOff(d, o, crowd);
        }
      }
      return true;
    case ON.park:
      if ((d.wake -= dt) > 0) return true;
      d.doing = ON.away;
      d.speed = d.wish = d.pull = 0;
      d.id = undefined;
      return false;
    case ON.away:
      // Between two others it has to be straight.
      if (d.afoot && spot.things && !o.vx && !o.vz) swing(o, spot.angle, 0.4 * dt);
      if (d.afoot && push(d, o, spot.x, spot.z)) prop(d, 1 - Math.exp(-6 * dt));
      return false;
    case ON.fetch:
      // Up with it, and a look over the shoulder.
      d.lean -= clamp(d.lean, 0.5 * dt);
      // If something stands in the way of turning it round, half round has to do.
      if (!push(d, o, spot.stopX, spot.stopZ) || (spot.turns !== undefined && !swing(o, spot.turns, dt) && (d.ponder += dt) < HALF) || (d.wake -= dt) > 0) return false;
      // Whoever finds no way out for long wheels it over to theirs, wherever that is.
      if (!(spot.turns === undefined ? setOff(d, o, crowd) || (d.wake < -LAST && !!d.plan && rideOn(d, o, 14)) : rideOn(d, o, d.wake < -LAST ? 14 : 2))) return false;
      d.afoot = false;
      d.stands = 1;
      return true;
    default: {
      const { way, legs } = d, end = (way.count - 1) * way.step;
      if (way.gear < 0) d.back = Math.max(0.01, end - d.at);
      // The last metres of the way out run along the track.
      if (d.at < end - (way.gear < 0 ? 0.15 : 2.5)) {
        // Knocked into the road, say, with something behind them.
        if (d.stood > TRIES && !d.waits && rideOn(d, o, NEAR)) return true;
        d.until = way.gear > 0 && d.at < merges(way) && comes(way, o, crowd) ? merges(way) : Infinity;
        if (d.stuck > 4) setOff(d, o, crowd);
        return true;
      }
      d.back = 0;
      const next = legs![++d.leg];
      if (next) {
        change(d, o, next, 0);
        return true;
      }
      rideOn(d, o, Infinity);
      return true;
    }
  }
}

// Where a way out comes onto the track: up to there one can wait beside it.
const joins = new WeakMap<Track, number>();
function merges(way: Track) {
  let at = joins.get(way);
  if (at === undefined) {
    const last = way.count - 1, { x, z, c, s } = way;
    let i = last;
    while (i > 0 && Math.abs((z[i] - z[last]) * c[last] - (x[i] - x[last]) * s[last]) < 1.7) i--;
    joins.set(way, (at = Math.max(0, i * way.step - 1.4)));
  }
  return at;
}
// Whether somebody rides along the track and would be there at the same time.
function comes(way: Track, o: ObjectState, crowd: Crowd) {
  const last = way.count - 1, x = way.x[last], z = way.z[last], c = way.c[last], s = way.s[last];
  const own = (o.x - x) * c + (o.z - z) * s;
  for (let i = 0; i < crowd.count; i++) {
    const b = crowd.who[i];
    if (b.kind !== 'bike' || b === o) continue;
    const dx = crowd.x[i] - x, dz = crowd.z[i] - z, v = b.vx * c + b.vz * s, ahead = dx * c + dz * s - own;
    if (v > 1 && Math.abs(dz * c - dx * s) < 1.3 && ahead < 4 && ahead > -3 - 4 * v) return true;
  }
  return false;
}
