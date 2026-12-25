// Letting others go first, for whoever crosses a pavement, a cycle track or a road where there
// is no light: out of a drive and into one, backwards or not, out of a bay, and out of the
// car park of the Lidl.
//
// A driver who stands there looks how everybody about moves, and goes when none of them would
// be where they want to be themselves meanwhile. The others keep to their own ways, and those
// bend as much as this one does. So both are followed along them, a few seconds ahead.
import { now, type ObjectState } from '../body';
import type { Approach } from '../junctions';
import type { Cyclist } from '../bikes/rider';
import type { Driver } from './driver';
import { BEHIND, seenFrom } from './ground';
import { nearest } from '@/lib/street/town';
import type { Home } from '@/lib/street/town/homes';
import { found, locate, read, type Gate, type Way } from './ways';

// A place where one waits for that, and how far along the way it has to be free before they go.
const mouth = (): Approach => ({ x: 0, z: 0, c: 1, s: 0, outC: 1, outS: 0, stop: 0, far: 0, deck: false, north: true, east: false, open: false, mouth: true });
// The end that goes first stops `at` metres along the way, whichever that is.
export function wait(way: Way, at: number, upTo: number, turn: Gate['turn'], { nose, tail }: Pick<Driver, 'nose' | 'tail'>) {
  const line = way.gear > 0 ? at : at - tail + nose;
  // Past it once they have gone on by a foot's breadth.
  const gate: Gate = { line, hold: line, clear: line - nose + 0.7 - tail, turn, way: mouth(), side: 0, foes: [] };
  way.gates.push(gate);
  way.gates.sort((a, b) => a.line - b.line);
  frees.set(gate, upTo);
}
const frees = new WeakMap<Gate, number>();
export const upTo = (gate: Gate) => frees.get(gate) ?? gate.clear;

// How far short of a kerb or of the back of the pavement a bumper stays.
const SHORT = 0.35;
// The places to wait at on a way between a road and the drive of a house, from `from` metres on
// up to `to`: before the pavement, before the road, and before the lane of the others.
export function courtesies(way: Way, home: Home, from: number, to: number, turn: Gate['turn'], d: Pick<Driver, 'nose' | 'tail'>) {
  const { road, at } = home, first = way.gear > 0 ? d.nose : d.tail, begin = Math.max(0, from), stops: number[] = [];
  // 0 in the garden, 1 on the pavement and the track, 2 on this half of the road and 3 on the other.
  const zone = (s: number) => {
    const p = read(way, s), x = p.x + way.gear * first * p.c, z = p.z + way.gear * first * p.s, { u } = seenFrom(home, x, z);
    if (u > 0) return 0;
    if (u > -BEHIND) return 1;
    return nearest(road, x, z, Math.max(0, Math.floor(at / 2) - 20), Math.min(road.count, Math.ceil(at / 2) + 20)).off * home.side > 0 ? 2 : 3;
  };
  let was = zone(begin), done = way.gear < 0 && was > 1;
  // Backwards off a road where they have just stopped: a look first.
  if (done) stops.push(begin + 0.3);
  for (let s = begin + 0.25; s < to && !done; s += 0.25) {
    const now = zone(s);
    // Out of the garden, and then onto the road. Or off it, over the middle of it first if they
    // are on the other side. On the road nobody waits a second time.
    if (now > was || now === was - 1 && now) stops.push(Math.max(begin + 0.1, s - SHORT));
    done = now !== was && (now > 1 || now === 1 && was > 1);
    was = now;
  }
  stops.forEach((s, i) => wait(way, s + first, i < stops.length - 1 ? stops[i + 1] + 0.5 : to, turn, d));
}

// How often they look, in seconds of the way of both, how long they take to set off, how hard
// they pull away, and how much room they leave.
const EVERY = 0.4, SLOW = 0.4, PULL = 1.3, ROOM = 0.35, FAR = 80, MOST = 40;
const spot = { x: 0, z: 0, c: 1, s: 0, v: 0 };
const others: ObjectState[] = [];
const BICYCLE = { rear: 0.54, length: 1.8, width: 0.6 };
// Where somebody is after so many seconds, if they go on as they do, and how fast they go then.
function later(o: ObjectState, t: number) {
  const way = o.driver?.way ?? o.cyclist?.way, v = Math.hypot(o.vx, o.vz);
  if (!way || o.driver?.back || o.kind === 'walker') {
    spot.x = o.x + o.vx * t;
    spot.z = o.z + o.vz * t;
    spot.c = v > 0.3 ? o.vx / v : o.c;
    spot.s = v > 0.3 ? o.vz / v : o.s;
    spot.v = v;
    return;
  }
  const { at, off } = o.driver ?? o.cyclist!, picks = o.driver && v < 7 ? 1.1 : 0;
  let far = v * t + (picks * t * t) / 2;
  // No faster than the bends on the way there allow.
  const pace = way.pace[Math.max(0, Math.min(way.count - 1, Math.round((at + 0.7 * far) / way.step)))];
  if (pace * t < far) far = (Math.min(v, pace) + pace) * 0.5 * t;
  const p = read(way, at + far), rear = o.driver ? o.driver.make.rear : 0.5;
  spot.x = p.x - off * p.s + rear * p.c;
  spot.z = p.z + off * p.c + rear * p.s;
  spot.c = p.c * way.gear;
  spot.s = p.s * way.gear;
  spot.v = v + picks * t;
}
// Whether they would stay where they are: they wait themselves, or somebody has left it there.
// Those who come go before those who leave, who stand well where they are. And a cyclist who has
// stopped in the middle of a road because of a car wants to get off it.
const rests = (o: ObjectState, leaves: boolean) => Math.abs(o.vx) + Math.abs(o.vz) < 0.4 && !o.cyclist?.going &&
  (!o.driver || o.disabled || !!o.driver.visit?.stands || (o.driver.waits && !(leaves && o.driver.trip?.doing === 'parks')) || o.driver.dazed > 0);

// But not those who wait for a light that changes meanwhile, or for the same one.
const starts = ({ driver: d, disabled }: ObjectState, light?: Approach) => {
  const gate = d && !disabled && !d.dazed && !d.visit?.stands ? d.way.gates[d.gate] : undefined;
  return !!gate && gate.line - d!.at < 40 && (gate.way === light || !!gate.way.soon);
};

// Whether somebody stands there because of `o`, or of others who do.
function behind(who: Driver, o: ObjectState) {
  let one: Driver | undefined = who;
  for (let n = 0; one && n < 9; n++) {
    if (one.stood < 1.5) return false;
    const next: ObjectState | undefined = one.ahead.gap < 6 ? one.ahead.who : one.halt < 6 ? one.held : undefined;
    if (next === o) return true;
    one = next?.driver;
  }
  return false;
}
// Whether somebody is behind this driver on the same way, and waits for the same thing. Or holds
// back for them, and looks this way, or stands there because of them.
const follows = ({ way, at, state }: Driver | Cyclist, o: ObjectState) => {
  const his = o.driver;
  if (o.cyclist && !state!.driver) return o.cyclist.stood > 1 || (Math.hypot(o.x - state!.x, o.z - state!.z) < 9 && (o.x - state!.x) * state!.c + (o.z - state!.z) * state!.s < 0);
  if (!his) return false;
  if (his.merging.who === state && his.polite > 0.3 && now.time > his.enough && Math.abs(his.speed) < 1.5) return true;
  if (behind(his, state!)) return true;
  if (way.gear < 0) return false;
  locate(way, o.x, o.z, at - Math.hypot(o.x - state!.x, o.z - state!.z));
  return found.at > 0 && found.at < at - 1 && Math.abs(found.off) < 1.5 && o.c * way.c[Math.round(found.at / way.step)] + o.s * way.s[Math.round(found.at / way.step)] > 0.7;
};

// Whether nobody comes by while they drive on `until` that place along their way. Whoever has
// waited for long is content with less.
// Whoever goes when a light turns green reckons with those who stand at the same one.
export function isFree(d: Driver | Cyclist, until: number, crowd: { count: number; who: readonly ObjectState[]; x: Float64Array; z: Float64Array }, light?: Approach) {
  const { way, state } = d, drives = 'make' in d ? d : undefined, make = drives?.make ?? BICYCLE, me = read(way, d.at), x = me.x, z = me.z;
  others.length = 0;
  for (let i = 0; i < crowd.count && others.length < MOST; i++) {
    const o = crowd.who[i];
    if (o === state || Math.abs(crowd.x[i] - x) > FAR || Math.abs(crowd.z[i] - z) > FAR || o.kind === 'parked' || (rests(o, drives?.trip?.doing === 'leaves') && !starts(o, light)) || follows(d, o)) continue;
    if (o.kind === 'walker' && Math.hypot(crowd.x[i] - x, crowd.z[i] - z) > 22) continue;
    others.push(o);
  }
  if (!others.length) return true;
  const hurry = Math.max(0.25, 1.15 - 0.5 * d.nerve - Math.max(0, d.stood - 12) / 45), size = make.width / 2 + ROOM, quarter = make.length / 4;
  let s = d.at, v = Math.abs(d.speed);
  for (let t = SLOW, more = 0; more < 3; t += EVERY) {
    if (s >= until) more++;
    v = Math.min(v + PULL * EVERY, way.pace[Math.min(way.count - 1, Math.round(s / way.step))]);
    s += v * EVERY;
    const { x: ax, z: az, c, s: sn } = read(way, s), mx = ax + make.rear * c, mz = az + make.rear * sn;
    for (let i = 0; i < others.length; i++) {
      const o = others[i];
      later(o, t);
      // They are somewhere on this stretch: from a little behind to as far as they need to stop
      // for somebody who is in front of them all at once.
      const walks = o.kind === 'walker', long = o.length / 2 - o.width / 2, before = long + spot.v * 0.3 * hurry;
      const beyond = long + hurry * (walks ? 0.9 * spot.v : spot.v * 0.7 + Math.max(0, spot.v - v) ** 2 / 7), wide = size + o.width / 2 + (walks ? 0.3 : 0);
      for (let end = -1; end < 2; end += 2) {
        const dx = mx + end * quarter * c - spot.x, dz = mz + end * quarter * sn - spot.z, along = dx * spot.c + dz * spot.s, aside = dz * spot.c - dx * spot.s;
        const past = along > beyond ? along - beyond : along < -before ? along + before : 0;
        if (past * past + aside * aside < wide * wide) return false;
      }
    }
  }
  return true;
}
