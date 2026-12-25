// The way round whatever stands in the road for good: a wreck, the crates off a lorry, a
// delivery van. A driver sees all of it at once and not one thing after the other, and
// looks for one line that is clear of everything in it. If their lane has none it is shut
// from there on, which ./lanes knows what to do about.
//
// A place to the side is that of the middle of the car, to the right of the way.
import { now, type ObjectState } from '../body';
import type { Driver, Neighbour } from './driver';
import { LANE, locate, type Way } from './ways';

// What lies ahead, the nearest first: where it begins and ends along the way, and between
// which places the car would touch it. One list, for whoever is looking.
const MOST = 32;
const lying = { count: 0, who: [] as ObjectState[], from: new Float64Array(MOST), to: new Float64Array(MOST), left: new Float64Array(MOST), right: new Float64Array(MOST) };
export const forget = () => {
  lying.count = 0;
};
// `margin` is how much room it takes beside it.
export function lies(d: Driver, who: ObjectState, at: number, half: number, off: number, wide: number, margin: number) {
  const { from, to, left, right } = lying, room = wide + d.make.width / 2 + margin;
  let i = lying.count;
  if (i === MOST) return;
  lying.count++;
  for (; i && from[i - 1] > at - half; i--) {
    lying.who[i] = lying.who[i - 1];
    from[i] = from[i - 1];
    to[i] = to[i - 1];
    left[i] = left[i - 1];
    right[i] = right[i - 1];
  }
  lying.who[i] = who;
  from[i] = at - half;
  to[i] = at + half;
  left[i] = off - room;
  right[i] = off + room;
}

// How much further on something may stand and still be got round in one go: there is no
// room in between to come back in and out again.
const TOGETHER = 11;
// How far to the side somebody goes without leaving their lane, and how far over a kerb.
export const ASIDE = 1.8;
const OVER = 3.4;
// Higher than this is no road any more.
const UP = 0.05;
const index = (way: Way, at: number) => Math.max(0, Math.min(way.count - 1, Math.round(at / way.step)));

// How far over the edge of the road, on the right. Two wheels on the kerb are for a wreck
// and not for somebody who has only stopped, and all four for when there is nothing else
// left. Never between a bus and those who get off.
function verge(d: Driver, who: ObjectState) {
  if (who.kind === 'bus') return -Infinity;
  // There are cars parked at the kerb.
  if (d.way.town) return -0.4;
  return d.climbs ? OVER : who.disabled || who.kind === 'crate' || d.on || d.stood > 12 ? 1 : 0.1;
}
// Whether the car can be so far to the side beside this.
function fits(d: Driver, i: number, place: number) {
  const { way } = d, own = d.make.width / 2, over = verge(d, lying.who[i]);
  for (let end = 0; end < 2; end++) {
    const k = index(way, end ? lying.to[i] : lying.from[i]);
    if (place < -Math.max(way.left[k], way.over[k]) - LANE / 2 + own - (over > 0.5 ? 0.5 : 0.05)) return false;
    if (place > way.right[k] + LANE / 2 - own + over) return false;
  }
  return true;
}

// The first of them that is in the way of somebody in the middle of a lane, or -1, and the
// end of all that has to be got round together with it.
let first = -1, last = -1, end = 0;
function meets(middle: number) {
  const { count, from, to, left, right } = lying;
  first = last = -1;
  for (let i = 0; i < count; i++) {
    if (first < 0 ? middle > left[i] && middle < right[i] : from[i] < end + TOGETHER) {
      if (first < 0) first = i;
      last = i;
      end = Math.max(first === i ? 0 : end, to[i]);
    } else if (first >= 0) break;
  }
  return first;
}

// How far to the side of the middle of `lane` somebody has to keep to get by everything
// that stands there: 0 if it is free anyway, and NaN if there is no way through.
export function through(d: Driver, lane: number) {
  const middle = lane + d.bias, { left, right } = lying;
  if (meets(middle) < 0) return 0;
  let by = NaN, least = Infinity;
  for (let k = 0; k <= last; k++) for (let side = 0; side < 2; side++) {
    const place = side ? right[k] : left[k], shift = place - middle;
    if (Math.abs(shift) > (shift > 0 && d.climbs ? OVER + 0.6 : ASIDE)) continue;
    // Rather the way they are going already, than there and back.
    const cost = Math.abs(shift) - (lane === d.lane && d.on * shift > 0 ? 0.7 : 0);
    if (cost >= least) continue;
    let free = true;
    for (let i = 0; i <= last && free; i++) free = (place <= left[i] + 1e-6 || place >= right[i] - 1e-6) && (i < first || fits(d, i, place));
    if (!free || (lane === d.lane && barred(d, place, lying.from[first], end + 3))) continue;
    by = shift;
    least = cost;
  }
  return by;
}

const shut = (n: Neighbour, gap: number, who: ObjectState) => {
  if (gap >= n.gap) return;
  n.gap = gap;
  n.speed = 0;
  n.who = who;
};
// What all of it means for somebody whose nose is at `front`: how far to the side they get
// by in their own lane, where that is shut, and where the ones beside it are.
export function passages(d: Driver, front: number) {
  d.shut = d.shutLeft = d.shutRight = Infinity;
  d.by = 0;
  d.bides = false;
  d.straight = Infinity;
  if (!lying.count) return;
  // The margin is for driving by, and not for steering out from beside it.
  for (let i = 0; i < lying.count && d.straight === Infinity; i++)
    if (d.off > lying.left[i] + 0.25 && d.off < lying.right[i] - 0.25) d.straight = lying.from[i] - front;
  const by = through(d, d.lane);
  if (by !== by) d.shut = lying.from[first] - front;
  else if (by) {
    // Not into those who drive beside, but whoever is out there already goes on. Over the
    // kerb there may be a cyclist, who comes along faster than that.
    const n = by < 0 ? d.leftBehind : d.rightBehind, out = Math.abs(d.bias + by) + d.make.width / 2 > LANE / 2 + 0.2;
    d.bides = out && n.gap < (by > ASIDE && d.on <= 0 ? 7 : 1.5);
    d.by = d.bides ? d.on : by;
  }
  for (let dir = -1; dir < 2; dir += 2) {
    const n = dir < 0 ? d.leftAhead : d.rightAhead, there = through(d, d.lane + dir * LANE);
    if (!there && there === there) continue;
    const gap = Math.max(0, lying.from[first] - front);
    // A lane in which there is a way round them is as good as one where they are further on.
    shut(n, there ? gap + 15 : gap, lying.who[first]);
    if (there === there) continue;
    if (dir < 0) d.shutLeft = gap;
    else d.shutRight = gap;
  }
}

// Whether something fixed stands on the line of a car that goes over to `place`, is there
// from `from` until `until`, and then comes back in. Between the lanes there are only the
// posts of the islands, and beside them hedges, benches and bus shelters.
const EASED = 8;
const about: ObjectState[] = [];
export const solids = { list: [] as readonly ObjectState[] };
export function barred(d: Driver, place: number, from: number, until: number) {
  const { way, make, state: o } = d, own = make.width / 2 + 0.12, back = until + EASED, reach = back - d.at + 4;
  if (!o) return false;
  const beside = Math.max(Math.abs(place - d.lane), 1) + 3;
  let n = 0;
  for (let i = 0; i < solids.list.length; i++) {
    const w = solids.list[i];
    if (Math.abs(w.x - o.x) > reach + w.spanX || Math.abs(w.z - o.z) > reach + w.spanZ) continue;
    const small = w.length < 1.8 && w.width < 1.8;
    if (small && Math.abs(locate(way, w.x, w.z, d.at + (w.x - o.x) * o.c + (w.z - o.z) * o.s).off - d.lane) > beside) continue;
    // What is long runs beside the road, where only somebody over the kerb gets to.
    if (!small && Math.abs(place - d.lane) < ASIDE) continue;
    about[n++] = w;
  }
  about.length = n;
  if (!n) return false;
  const out = Math.max(d.at + make.rear, from - EASED);
  for (let at = Math.max(out, d.at + d.nose); at < back; at += 0.6) {
    const goes = at < from ? (at - out) / Math.max(1, from - out) : at > until ? 1 - (at - until) / EASED : 1;
    const start = at < from ? d.off : d.lane, off = start + (place - start) * Math.min(1, Math.max(0, goes));
    const i = index(way, at), c = way.c[i], s = way.s[i];
    for (let k = 0; k < n; k++) {
      const w = about[k], dx = w.x - (way.x[i] - off * s), dz = w.z - (way.z[i] + off * c);
      const level = Math.abs(w.c * c + w.s * s), askew = Math.abs(w.s * c - w.c * s);
      // The slice of the car at this place, against the box it stands in.
      if (Math.abs(dx * c + dz * s) < 0.3 + (level * w.length + askew * w.width) / 2 &&
          Math.abs(dz * c - dx * s) < own + (askew * w.length + level * w.width) / 2) return true;
    }
  }
  return false;
}

// Whether nothing is left but to go over the kerb: they are in the lane along it, all else
// is shut, and they have stood there for as long as they have patience.
export function mounts(d: Driver) {
  if (d.make.mass > 6000 || d.way.town || d.way.gear < 0 || d.way.right[index(d.way, d.at + d.nose)] > d.lane + 1) return false;
  // Whoever has begun goes on with it until they are down again.
  if (d.climbs && (d.on > ASIDE || (d.wheels && d.wheels.height > UP))) return true;
  // Nobody goes by a queue that way, but only whoever is at the head of it.
  const { who } = d.ahead, his = who?.driver;
  if (his && !who.disabled && !(his.call && his.call.since < Infinity)) return false;
  return d.shut < 14 && !d.joins && d.stood > (d.duty?.urgent ? 1.5 : 5 + 9 * (1 - d.nerve)) && now.time > d.changed + 2;
}
