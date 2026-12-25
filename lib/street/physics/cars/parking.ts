// Where somebody leaves the car. There are no numbers for it: whoever gets somewhere looks at
// the ground there and at what stands on it now, thinks of a good many places and ways to stand,
// and takes the one that they like best. How far it is to the door counts, how easily one gets
// in, how much room there is to whoever stands beside and to open one's own door, whether it is
// in anybody's way, and what they are like: some always back in, some stand crooked and over the
// line, some go round once more for a better place, and some take the first.
//
// The bays that are painted somewhere are a hint and no more than that.
import type { Make } from '@/lib/street/chassis';
import { along, halfAt, zebras, stops } from '@/lib/street/town';
import { lidl } from '@/lib/street/town/places';
import { lidlBays } from '@/lib/street/town/carpark';
import { homes, type Home } from '@/lib/street/town/homes';
import type { ObjectState } from '../body';
import { chance, type Driver } from './driver';
import { groundOf, lot, type Box, type Ground } from './ground';
import { lapOf } from './lot';
import { stays } from './manoeuvre';
import { found, locate, type Way } from './ways';

// The middle of the car, and where its nose points. `worse` is what speaks against it, and
// `at` how far along the way one passes it.
export type Place = { x: number; z: number; angle: number; worse: number; at: number };

// What somebody is like when it comes to that, from 0 to 1: how much they would rather back in
// than out, how close to the house they drive up, how crooked they leave it, how far they mind
// walking, how much they mind having somebody beside them, and how little they look about. And
// whether they would as soon stand at the kerb, and where in a car park they always go first.
export type Habits = { backs: number; deep: number; crooked: number; lazy: number; shy: number; hurry: number; kerb: number; row: number };
const habits = new WeakMap<Driver, Habits>();
export function habitsOf(d: Driver): Habits {
  let own = habits.get(d);
  if (!own) {
    // Of their own chance, but without spending any of it: the same car parks the same way
    // whenever it comes back.
    const one = { luck: Math.imul(d.paint + 11, 0x9e3779b1) ^ hash(d.key.split('#')[0]) } as Driver, next = () => chance(one);
    habits.set(d, (own = { backs: next() < 0.3 ? 0.8 + 0.2 * next() : 0.5 * next(), deep: next(), crooked: next() ** 2, lazy: next(), shy: next(), hurry: 0.4 * d.nerve + 0.6 * next(), kerb: next() < 0.2 ? 1 : 0.3 * next(), row: next() }));
  }
  return own;
}
function hash(key: string) {
  let n = 7;
  for (let i = 0; i < key.length; i++) n = Math.imul(n ^ key.charCodeAt(i), 16777619);
  return n;
}

export type Crowd = { count: number; who: readonly ObjectState[] };
// How far apart two of them are, by the sides of either.
export function between(a: Box, b: Box) {
  let most = -Infinity;
  for (let k = 0; k < 4; k++) {
    const turn = (k < 2 ? a : b).angle + ((k & 1) * Math.PI) / 2, c = Math.cos(turn), s = Math.sin(turn);
    const wide = (o: Box) => (Math.abs(Math.cos(o.angle) * c + Math.sin(o.angle) * s) * o.length + Math.abs(Math.sin(o.angle) * c - Math.cos(o.angle) * s) * o.width) / 2;
    most = Math.max(most, Math.abs((a.x - b.x) * c + (a.z - b.z) * s) - wide(a) - wide(b));
  }
  return most;
}
const frame: Box = { x: 0, z: 0, angle: 0, length: 0, width: 0 }, wing: Box = { x: 0, z: 0, angle: 0, length: 1.3, width: 0.55 }, strip: Box = { x: 0, z: 0, angle: 0, length: 0, width: 0.66 };
// Beside a car, where its driver walks from the door to either end of it. They sit on the left.
function walk(o: Box) {
  const c = Math.cos(o.angle), s = Math.sin(o.angle), v = -(o.width + strip.width) / 2;
  strip.x = o.x - v * s;
  strip.z = o.z + v * c;
  strip.angle = o.angle;
  strip.length = o.length + 1.5;
  return strip;
}
// How much room is left round a car that stands like that, less than nothing if it cannot; whether
// its driver gets out; and whether they and those of the cars beside it can walk to and from their
// doors. `claimed` is where others are on their way to.
export const room = { gap: 0, door: true, walk: true };
export function roomAt(ground: Ground, make: Make, { x, z, angle }: { x: number; z: number; angle: number }, crowd: Crowd, self: ObjectState | undefined, claimed: readonly Box[]) {
  const c = Math.cos(angle), s = Math.sin(angle);
  room.gap = 2;
  room.door = room.walk = true;
  for (let end = -1; end < 2; end += 2) for (let side = -1; side < 2; side += 2) {
    const u = (end * make.length) / 2, v = (side * make.width) / 2;
    if (ground.open(x + u * c - v * s, z + u * s + v * c)) continue;
    room.gap = -1;
    return room;
  }
  frame.x = x;
  frame.z = z;
  frame.angle = wing.angle = angle;
  frame.length = make.length;
  frame.width = make.width;
  // The driver sits on the left.
  const v = -(make.width + wing.width) / 2;
  wing.x = x + 0.1 * c - v * s;
  wing.z = z + 0.1 * s + v * c;
  const look = (o: Box) => {
    if (Math.hypot(o.x - x, o.z - z) > (make.length + Math.max(o.length, o.width)) / 2 + 2.5) return;
    room.gap = Math.min(room.gap, between(frame, o));
    if (room.door && between(wing, o) < 0) room.door = false;
    if (room.walk && between(walk(frame), o) < 0) room.walk = false;
  };
  const beside = (o: Box) => {
    look(o);
    if (room.walk && Math.hypot(o.x - x, o.z - z) < 7 && between(walk(o), frame) < 0) room.walk = false;
  };
  for (const o of ground.things) look(o);
  for (const o of claimed) beside(o);
  for (let i = 0; i < crowd.count && room.gap > 0; i++) if (crowd.who[i] !== self && stays(crowd.who[i])) (crowd.who[i].driver ? beside : look)(crowd.who[i]);
  return room;
}

// Whether somebody on wheels who goes faster than `least` is at a place, or will be in a moment.
const SOON = 2.1, coming: Box = { x: 0, z: 0, angle: 0, length: 0, width: 0 };
export function soonAt(place: Box, o: ObjectState, among: readonly ObjectState[], least: number) {
  for (const q of among) {
    if (q === o || q.kind === 'walker' || Math.abs(q.x - o.x) > 30 || Math.abs(q.z - o.z) > 30 || Math.hypot(q.vx, q.vz) < least) continue;
    coming.angle = q.angle;
    coming.length = q.length;
    coming.width = q.width;
    for (let after = 0; after <= SOON; after += SOON / 3) {
      coming.x = q.x + after * q.vx;
      coming.z = q.z + after * q.vz;
      if (between(place, coming) < 0) return true;
    }
  }
  return false;
}
// The same all along the side of a car that stands, where its driver gets out.
export const comesPast = (o: ObjectState, among: readonly ObjectState[]) => soonAt(walk(o), o, among, 0.4);

// How far along the way one next comes by a place after `from`, no further from it than
// `reach`, or Infinity. A way may come by more than once.
export function comesBy(way: Way, x: number, z: number, from: number, reach: number) {
  let least = reach, at = Infinity;
  for (let i = Math.max(0, Math.ceil(from / way.step)); i < way.count; i++) {
    const far = Math.hypot(way.x[i] - x, way.z[i] - z);
    if (far < least) [least, at] = [far, i * way.step];
    else if (at < Infinity && far > least + 3) break;
  }
  return at;
}

const pick = (d: Driver, a: number, b: number) => a + (b - a) * chance(d);
// How much there is to be thought of before somebody has looked at everything.
export const thoughts = (home: Home | undefined) => (home ? 14 : lidlBays.length + 12);
// What nobody may stand nearer to than this is the way round, and how soon one can still turn off it.
const SIDE = 1.35, PAST = 6;
// The `n`th place that comes to somebody's mind who gets home, or to the Lidl. Returns nothing
// if one cannot stand there.
export function think(n: number, d: Driver, home: Home | undefined, way: Way, crowd: Crowd, claimed: readonly Box[], out: Place): Place | undefined {
  return home ? byHouse(n, d, home, way, crowd, claimed, out) : byShop(n, d, way, crowd, claimed, out);
}

function byHouse(n: number, d: Driver, home: Home, way: Way, crowd: Crowd, claimed: readonly Box[], out: Place) {
  const { make } = d, { drive, road, at, side } = home, own = habitsOf(d), ground = groundOf(home), c = Math.cos(drive.angle), s = Math.sin(drive.angle);
  const door = home.door;
  let worse = 0;
  if (n > (own.kerb === 1 ? 6 : 10) && road.count > 300) {
    // At the kerb of Ellegårdsvej, between those who always stand there: on the side that one
    // comes by, and not before a drive, a zebra or a stop.
    const place = at + pick(d, -26, 26), dir = locate(way, along(road, place, 0).x, along(road, place, 0).z, d.at + 40).at > 0 && facing(way, road, place) > 0 ? 1 : -1;
    if (dir !== side || homes.some((o) => o.road === road && o.side === side && Math.abs(o.at - place) < make.length / 2 + 2.4)) return undefined;
    if (zebras.some((z) => Math.abs(z - place) < 11) || Object.values(stops).some((o) => o.road === road && o.side === side && Math.abs(o.at - place) < 22)) return undefined;
    const p = along(road, place, side * (halfAt(road, place) - make.width / 2 - 0.12 - 0.2 * own.crooked * chance(d)));
    out.x = p.x;
    out.z = p.z;
    out.angle = p.angle + (side > 0 ? 0 : Math.PI) + 0.05 * own.crooked * (chance(d) - 0.5);
    worse = 3 - 3.4 * own.kerb + 0.04 * Math.abs(place - at);
  } else {
    // On the drive, as far in as there is room and they like to go.
    const back = chance(d) < 0.25 + 0.5 * own.backs, first = make.length / 2 + 0.25, last = drive.length - make.length / 2 - 0.05, wide = 1.36 - make.width / 2;
    if (last < first) return undefined;
    // With a little more room on the side of their own door. And as crooked as they came in at
    // the gate: straight from there to where they stand, and so straight out again.
    const u = pick(d, first, last), aside = () => Math.max(-wide, Math.min(wide, (back ? -1 : 1) * 0.12 + (chance(d) - 0.5) * (0.12 + 0.6 * own.crooked))), v = aside();
    out.x = drive.x + u * c - v * s;
    out.z = drive.z + u * s + v * c;
    out.angle = drive.angle + (back ? Math.PI : 0) + Math.atan((v - aside()) / (u + make.length / 2));
    worse = 0.35 * Math.abs(u - (first + (last - first) * own.deep)) + (back ? 1.8 - 3.4 * own.backs : 0);
  }
  if (!judge(out, d, ground, crowd, claimed)) return undefined;
  out.worse = worse + (room.door ? 0 : 4) + 0.05 * Math.hypot(out.x - door.x, out.z - door.z) + 0.8 * chance(d);
  out.at = d.at;
  return out;
}
const facing = (way: Way, road: Home['road'], place: number) => {
  const p = along(road, place, 0), i = Math.min(way.count - 1, Math.round(found.at / way.step));
  return way.c[i] * Math.cos(p.angle) + way.s[i] * Math.sin(p.angle);
};
// How much they leave to whoever stands beside.
const judge = (place: Place, { make, state }: Driver, ground: Ground, crowd: Crowd, claimed: readonly Box[]) => roomAt(ground, make, place, crowd, state, claimed).gap > 0.18;

// Whether one can still stand there, now that they have made up their minds: somebody else may
// have thought of the same place meanwhile.
export const fits = (place: Place, d: Driver, home: Home | undefined, crowd: Crowd, claimed: readonly Box[]) =>
  judge(place, d, home ? groundOf(home) : lot, crowd, claimed) && (!!home || room.walk);

function byShop(n: number, d: Driver, way: Way, crowd: Crowd, claimed: readonly Box[], out: Place) {
  const { make } = d, own = habitsOf(d), lap = lapOf(way);
  if (!lap) return undefined;
  const bay = lidlBays[n], back = chance(d) < 0.12 + 0.75 * own.backs;
  let worse = 0;
  if (bay) {
    if (bay.make !== undefined) return undefined;
    // Not all in the middle of it, nor quite as far in as the next one.
    const c = Math.cos(bay.angle), s = Math.sin(bay.angle), u = pick(d, -0.35, 0.3) * (0.4 + own.crooked), v = (chance(d) - 0.5) * (0.25 + 0.9 * own.crooked);
    out.x = bay.x + u * c - v * s;
    out.z = bay.z + u * s + v * c;
    out.angle = bay.angle + (back ? Math.PI : 0) + (chance(d) - 0.5) * (0.05 + 0.24 * own.crooked);
    worse = back ? 1.7 - 3.2 * own.backs : 0;
  } else {
    // Anywhere else where there is room: beside a hedge, at the end of a row, across two bays.
    const near = lidlBays[Math.floor(chance(d) * lidlBays.length)], c = Math.cos(near.angle), s = Math.sin(near.angle), u = pick(d, -3, 3), v = pick(d, -4.5, 4.5);
    out.x = near.x + u * c - v * s;
    out.z = near.z + u * s + v * c;
    out.angle = near.angle + (chance(d) < 0.5 ? 0 : Math.PI / 2) + (back ? Math.PI : 0) + (chance(d) - 0.5) * 0.3 * own.crooked;
    worse = 2.2 + 3.5 * (1 - d.nerve);
    for (const o of lidlBays) if (Math.abs(o.x - out.x) < 2.6 && Math.abs(o.z - out.z) < 2.2) worse += 0.4;
  }
  if (!judge(out, d, lot, crowd, claimed) || !room.walk) return undefined;
  const { gap, door } = room;
  // Nobody can get by where the round of it is.
  const c = Math.cos(out.angle), s = Math.sin(out.angle), long = make.length / 2 + SIDE, wide = make.width / 2 + SIDE;
  for (let i = Math.floor(lap.enters / way.step); i < Math.min(way.count, (lap.to + 14) / way.step); i++) {
    const dx = way.x[i] - out.x, dz = way.z[i] - out.z;
    if (Math.abs(dx * c + dz * s) < long && Math.abs(dz * c - dx * s) < wide) return undefined;
  }
  // Those they are past already they come by again, if they drive round once more.
  const ahead = comesBy(way, out.x, out.z, Math.max(d.at + PAST, lap.from - 4), 9) - d.at;
  if (ahead === Infinity) return undefined;
  out.at = d.at + ahead;
  worse += 0.055 * (0.5 + own.lazy) * Math.hypot(out.x - lidl.door.x, out.z - lidl.door.z) + (door ? 0 : 3) + Math.max(0, 0.9 - gap) * (0.8 + 2.4 * own.shy);
  // Whoever is in a hurry takes what comes first.
  worse += 0.035 * own.hurry * ahead + (bay && Math.abs((n + 0.5) / lidlBays.length - own.row) < 0.14 ? 0 : 1.2);
  out.worse = worse + 1.8 * chance(d);
  return out;
}
