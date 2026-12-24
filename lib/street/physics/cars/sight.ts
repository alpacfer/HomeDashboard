// What a driver sees on a look at the road, which is not often: every few tenths of a
// second, and less so when their mind is elsewhere. What they saw is on their record,
// and they drive by that until they look again. What they do about it is in ./pilot
// and ./lanes.
//
// Everybody is placed on the way ahead first, so that a car round the next corner is
// ahead and one in the street beside is not.
import type { StreetEvents } from '@/lib/street/events';
import { originX, originZ } from '@/lib/street/events';
import { now, type ObjectState } from '../body';
import { chance, nextGate, type Driver, type Neighbour } from './driver';
import { towards, veer } from './motion';
import { LANE, locate, type Foe, type Gate } from './ways';
import { free } from './yards';

// Everybody on the road in this frame, and where, in flat arrays: each driver goes
// through all of them, and most are too far away to matter.
export class Crowd {
  count = 0;
  readonly who: ObjectState[] = [];
  // Those that everybody hears, or knows from afar: sirens and the police.
  readonly loud: ObjectState[] = [];
  // Walls, posts and railings, which stand where they stood.
  solid: readonly ObjectState[] = [];
  x = new Float64Array(256);
  z = new Float64Array(256);

  gather(movers: ObjectState[], solid: readonly ObjectState[]) {
    this.solid = solid;
    if (this.x.length < movers.length) {
      this.x = new Float64Array(movers.length * 2);
      this.z = new Float64Array(movers.length * 2);
    }
    let n = 0, loud = 0;
    for (let i = 0; i < movers.length; i++) {
      const o = movers[i];
      if (o.driver?.duty && (o.urgent || o.driver.duty.role === 'police')) this.loud[loud++] = o;
      if (o.kind === 'wall' || o.kind === 'pole' || o.lift > 1.8) continue;
      this.x[n] = o.x;
      this.z[n] = o.z;
      this.who[n++] = o;
    }
    this.count = n;
    this.loud.length = loud;
  }
}

export const isFixed = (who: ObjectState | undefined) => who?.kind === 'wall' || who?.kind === 'pole';
// Whether whoever stands there is going to stay. A queue moves on by itself.
export function forGood(who: ObjectState | undefined) {
  if (!who || Math.abs(who.vx) + Math.abs(who.vz) > 0.4) return false;
  if (isFixed(who)) return true;
  if (who.disabled || who.kind === 'parked' || who.kind === 'crate') return true;
  const his = who.driver;
  if (!his) return who.kind === 'car' && !who.waits;
  return his.dazed > 0 || his.stalled > 0 || his.stuck > 7 || (!!his.call && his.call.since < Infinity);
}

// A car, as seen by the one looking. Handing these over one by one would allocate.
const seen = { at: 0, off: 0, gap: 0, back: 0, wide: 0, half: 0, along: 0, across: 0, level: 0, mine: 0, clear: 0 };

const clearOf = (n: Neighbour) => {
  n.gap = Infinity;
  n.speed = 0;
  n.who = undefined;
};
function nearer(n: Neighbour, gap: number, who: ObjectState) {
  if (gap >= n.gap) return;
  n.gap = gap;
  n.speed = seen.along;
  n.who = who;
}

// How far to the side the car will be `ahead` metres on, on its way into its lane. The
// wheel leads and the car follows, the later the faster it goes.
function sideways(d: Driver, ahead: number) {
  const goal = d.lane + d.nudge + d.bias - d.off, speed = Math.abs(d.speed), to = Math.sign(goal);
  const slant = 0.78 * Math.min(0.8, 1.45 / Math.max(0.1, speed)), late = 2.6 + 0.98 * speed;
  const begun = Math.max(0, Math.min(1, (to * d.askew) / slant));
  return d.off + to * Math.min(Math.abs(goal), slant * Math.max(0, ahead - late * (1 - begun)));
}

export function look(o: ObjectState, d: Driver, crowd: Crowd, events: StreetEvents) {
  const { way } = d, speed = Math.abs(d.speed), dir = towards(d), { c, s, x, z } = o;
  const front = d.at + (way.gear > 0 ? d.nose : d.tail), rear = d.at - (way.gear > 0 ? d.tail : d.nose);
  const middle = (front + rear) / 2, wide = o.width / 2;
  const gate = nextGate(d);
  // Whoever means to go round something by the lane of the others looks a long way ahead,
  // and at a junction they look right across it, however slowly they go.
  const across = gate && gate.line - front < 40 ? gate.clear - d.at + 18 : 0;
  const range = forGood(d.ahead.who) ? 130 : Math.max(across, Math.min(90, 26 + 2.4 * speed + (speed * speed) / 5));
  clearOf(d.ahead);
  clearOf(d.oncoming);
  clearOf(d.merging);
  clearOf(d.facing);
  clearOf(d.behind);
  clearOf(d.leftAhead);
  clearOf(d.leftBehind);
  clearOf(d.rightAhead);
  clearOf(d.rightBehind);
  d.halt = d.beyond = Infinity;
  d.held = d.last = undefined;
  posts = crowd.solid;
  d.on = d.by;
  d.by = 0;
  beside.gap = 24;
  d.taken = 0;
  d.busy = false;
  // Not everybody judges a distance well, and nobody the same way twice.
  const guess = 1 + (chance(d) - 0.5) * 0.24 * (1.15 - d.care);
  for (let i = 0; i < crowd.count; i++) {
    const dx = crowd.x[i] - x, dz = crowd.z[i] - z;
    if (Math.abs(dx) > range || Math.abs(dz) > range) continue;
    const b = crowd.who[i], ahead = (dx * c + dz * s) * way.gear;
    if (b === o || ahead < -34 || b.ownerOf === d.key) continue;
    if (b.body.planned && b.kind === 'parked') continue;
    const p = locate(way, crowd.x[i], crowd.z[i], d.at + ahead);
    if (Math.abs(p.off) > 14) continue;
    place(d, b, p.at, p.off, front, rear, wide);
    // In a slow queue there is room for somebody who has long wanted to come out of a yard.
    if (b.driver?.emerges && speed < 5 && seen.gap > 2 && seen.gap < 14 && now.time > d.enough && seen.off > d.lane - 6 && seen.off < d.lane + 8) nearer(d.merging, seen.gap - 1, b);
    if (b.kind === 'walker') person(d, b, front, middle, o.length, guess);
    else if (seen.level * seen.level > 0.3 || Math.abs(b.vx) + Math.abs(b.vz) < 0.7) along(d, b, middle, gate, guess);
    else crosses(d, b, front, middle, o.length, 0.3);
    if (gate && gate.turn >= 0 && !gate.way.north && b.kind !== 'walker' && (events.dark(gate.side) || d.duty?.urgent || d.chased) && box(gate, b)) d.busy = true;
  }
  for (let i = 0; i < crowd.loud.length; i++) if (crowd.loud[i] !== o) hear(d, o, crowd.loud[i]);
  d.emerges = gate?.way === free && (d.emerges || d.stood > 5) && gate.hold - front < 3;
  if (gate && gate.foes.length && gate.hold - front < 26 && front < gate.hold + 1.6 && !d.blind) {
    for (let k = 0; k < gate.foes.length; k++) {
      const who = comes(d, gate.foes[k], crowd, front);
      if (who) {
        halt(d, Math.max(0, gate.hold - front), who);
        break;
      }
    }
  }
  // Whoever is off the beaten track looks out for what stands there.
  if (d.by || d.back > 0 || Math.abs(d.off - d.lane) > 1.2 || Math.abs(d.nudge) > 0.3 || (d.stuck > 1 && d.ahead.gap > 5)) feel(d, o, crowd.solid);
  if (events.ramp && d.nerve < 0.5 && dir > 0) ramp(d, front, events.ramp);
  d.full = !!gate && !d.going && d.beyond - d.taken < gate.clear + d.nose + d.tail + 0.6;
  d.ringed = d.stood > 2 && ring(d);
}

// Where `b` is on the way, how big it is as seen along it, and how it moves.
function place(d: Driver, b: ObjectState, at: number, off: number, front: number, rear: number, wide: number) {
  const { way } = d, i = Math.max(0, Math.min(way.count - 1, Math.round(at / way.step))), c = way.c[i] * way.gear, s = way.s[i] * way.gear;
  const alike = b.c * c + b.s * s, askew = Math.abs(b.s * c - b.c * s);
  seen.level = alike;
  seen.half = (Math.abs(alike) * b.length + askew * b.width) / 2;
  seen.wide = (askew * b.length + Math.abs(alike) * b.width) / 2;
  seen.at = at;
  seen.off = off;
  seen.gap = at - seen.half - front;
  seen.back = rear - at - seen.half;
  seen.along = b.vx * c + b.vz * s;
  seen.across = (b.vz * c - b.vx * s) * way.gear;
  // From where the bow gets to them until the tail is past.
  const from = sideways(d, Math.max(0, seen.gap + front - d.at)), to = sideways(d, Math.max(0, seen.gap + 2 * seen.half + front - rear));
  seen.mine = from;
  seen.clear = ((off - from) * (off - to) <= 0 ? 0 : Math.min(Math.abs(off - from), Math.abs(off - to))) - seen.wide - wide;
}

// Somebody who drives along the same road, or stands on it.
function along(d: Driver, b: ObjectState, middle: number, gate: Gate | undefined, guess: number) {
  const { at, off, gap, back, clear, level } = seen, opposed = level < -0.5 && seen.along < -0.5;
  const before = at > middle, room = seen.wide + d.make.width / 2;
  if (before) {
    if (gap < beside.gap && !opposed && forGood(b)) squeeze(d, b, room + 0.3);
    // Whoever is beside already can stay there, however close that is.
    const margin = gap < -0.4 ? 0.03 : seen.along > 1 ? 0.18 : 0.24 + 0.012 * Math.abs(d.speed);
    if (clear < margin) {
      if (opposed) nearer(d.oncoming, gap * guess, b);
      else nearer(d.ahead, gap > 6 ? gap * guess : gap, b);
    } else {
      // Close beside, but not in the way: a little to the other side is enough.
      const his = b.driver;
      if (his && his.wants && his.way === d.way && Math.abs(his.lane + his.wants * LANE - d.lane) < 1 && gap > -3 && gap < 22) nearer(d.merging, gap, b);
    }
    if (gate && !opposed && clear < 0.5 && at - seen.half > gate.line - 1) {
      // Whoever goes slowly there will soon stand, a little further on.
      if (seen.along < 4) {
        const end = at - seen.half + 0.8 * Math.max(0, seen.along);
        if (end < d.beyond) {
          d.beyond = end;
          d.last = b;
        }
      } else if (at < gate.clear + 30) d.taken += 2 * seen.half + 2;
    }
  } else if (clear < 0.4) nearer(d.behind, back, b);
  if (opposed) {
    if (before && Math.abs(off - d.lane + 3.5) < room + 0.4) nearer(d.facing, gap, b);
    return;
  }
  // A lane in which there is a way round them is as good as one where they are further on.
  const stands = before && forGood(b);
  if (Math.abs(off - d.lane + LANE) < room + 0.2) {
    nearer(before ? d.leftAhead : d.leftBehind, before ? gap + (stands && past(d, b, d.lane - LANE, room + 0.3) ? 15 : 0) : back, b);
  }
  if (Math.abs(off - d.lane - LANE) < room + 0.2) {
    nearer(before ? d.rightAhead : d.rightBehind, before ? gap + (stands && past(d, b, d.lane + LANE, room + 0.3) ? 15 : 0) : back, b);
  }
}

// How far to the side of the middle of a lane somebody has to keep to get by whoever
// stands there, between them and the edge of the road. NaN if there is no room, and 0 if
// the lane is free anyway.
function past(d: Driver, b: ObjectState, lane: number, room: number) {
  const { way, bias } = d, { off, at } = seen, own = d.make.width / 2, middle = lane + bias;
  if (Math.abs(off - middle) > room) return 0;
  const i = Math.max(0, Math.min(way.count - 1, Math.round(at / way.step)));
  // Two wheels on the kerb, if it is a wreck and not only somebody who has stopped, and
  // never between a bus and those who get off.
  const kerb = b.disabled || d.on || d.stood > 12 ? 1 : 0.1;
  const left = off - room, right = off + room;
  let by = Infinity;
  if (left > -Math.max(way.left[i], way.over[i]) - LANE / 2 + own - kerb / 2) by = left - middle;
  if (b.kind !== 'bus' && right < way.right[i] + LANE / 2 - own + kerb && right - middle < Math.abs(by)) by = right - middle;
  return Math.abs(by) > 1.8 ? NaN : by;
}
// Whether a post, or anything else as small, stands where somebody would drive who keeps
// so far to the side from here to `until`. What is longer runs beside the road.
const SMALL = 1.8;
let posts: readonly ObjectState[] = [];
export function posted(d: Driver, by: number, until: number) {
  const { way, make } = d, o = d.state!, reach = until - d.at + 3;
  for (let i = 0; i < posts.length; i++) {
    const w = posts[i], dx = w.x - o.x, dz = w.z - o.z;
    if (w.length > SMALL || w.width > SMALL || Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const p = locate(way, w.x, w.z, d.at + (dx * o.c + dz * o.s) * way.gear);
    if (p.at > d.at + make.rear && p.at < until && Math.abs(p.off - d.lane - d.bias - by) < make.width / 2 + Math.max(w.length, w.width) / 2 + 0.15) return true;
  }
  return false;
}
// The nearest of those who stand in the way is who matters.
const beside = { gap: 24 };
function squeeze(d: Driver, b: ObjectState, room: number) {
  const by = past(d, b, d.lane, room), n = by < 0 ? d.leftBehind : d.rightBehind;
  if (!by) return;
  beside.gap = seen.gap;
  if (by && posted(d, by, seen.at + seen.half + 3)) {
    d.by = 0;
    return;
  }
  // Not into those who drive beside, but whoever is out there already goes on.
  if (Math.abs(d.bias + by) + d.make.width / 2 > LANE / 2 + 0.2 && n.gap < 1.5) d.by = d.on;
  else d.by = by || 0;
}

// Somebody who crosses the way, and whether both would be there at once.
function crosses(d: Driver, b: ObjectState, front: number, middle: number, length: number, margin: number) {
  const { at, off, half, across } = seen;
  if (at < middle) return false;
  const gap = Math.max(0, seen.gap), speed = Math.max(Math.abs(d.speed), 2.5);
  const from = gap / speed, to = (gap + 2 * half + length) / speed;
  const aside = off - seen.mine, reach = seen.wide + d.make.width / 2 + margin;
  if (Math.abs(across) < 0.15) {
    // They stand beside the road, or in it.
    if (Math.abs(aside) > reach - 0.35) return false;
  } else {
    const a = (-reach - aside) / across, b = (reach - aside) / across;
    if (Math.max(a, b) < Math.max(0, from - 0.6) || Math.min(a, b) > to + 0.4) return false;
  }
  halt(d, Math.max(0, seen.gap - 0.9), b);
  return true;
}
function halt(d: Driver, gap: number, who: ObjectState) {
  if (gap >= d.halt) return;
  d.halt = gap;
  d.held = who;
}

// Whether everybody waits for the next one, and the last of them for this driver. Nobody
// in such a ring gets anywhere until somebody makes room.
const waitsFor = (d: Driver) => (d.halt < d.ahead.gap && d.held ? d.held : d.ahead.gap < 6 ? d.ahead.who : d.full && d.waits ? d.last : undefined);
function ring(d: Driver) {
  let at = waitsFor(d)?.driver;
  for (let n = 0; at && n < 40; n++) {
    if (at === d) return true;
    if (Math.abs(at.speed) > 0.3) return false;
    at = waitsFor(at)?.driver;
  }
  return false;
}

// On foot. A driver leaves them more room, and stops for those about to step out. Whoever
// still stands there after a while is waiting for something else, at a bus stop perhaps,
// and to get by without touching them is enough.
function person(d: Driver, b: ObjectState, front: number, middle: number, length: number, guess: number) {
  const { gap } = seen;
  if (gap < -1.2 || gap > 8 + 3.2 * Math.abs(d.speed) * guess) return;
  const still = Math.abs(b.vx) + Math.abs(b.vz) < (d.on ? 3 : 0.2);
  crosses(d, b, front, middle, length, still && (d.stood > 3 || d.on) ? 0.4 : 0.5);
  // In the end they drive round them, and do not change their mind half way, even if the
  // other takes a step back.
  if (still && (d.stood > 8 || d.on) && gap > 0 && gap < beside.gap) squeeze(d, b, seen.wide + d.make.width / 2 + 0.4);
}

// Whether one of those who have the right of way gets to `foe` too soon.
function comes(d: Driver, foe: Foe, crowd: Crowd, front: number) {
  const speed = Math.abs(d.speed), far = foe.at - d.at + d.tail + 1.4, near = Math.max(0, foe.at - front - 1.4);
  if (far < 0) return undefined;
  // Out of the way after this long, and in it after that.
  const pull = 1.9, gone = (Math.sqrt(speed * speed + 2 * pull * far) - speed) / pull;
  const there = (Math.sqrt(speed * speed + 2 * pull * near) - speed) / pull;
  // Nobody waits for the perfect gap for ever.
  const margin = 1.5 - 1.2 * d.nerve - Math.min(1.2, Math.max(0, d.stood - 30) / 60);
  for (let i = 0; i < crowd.count; i++) {
    const b = crowd.who[i], bike = b.kind === 'bike';
    if ((foe.bikes ? !bike : b.kind !== 'car' && b.kind !== 'bus') || b.disabled || b === d.state) continue;
    // They hold back, and look this way.
    if (b.driver && b.driver.merging.who === d.state && b.driver.polite > 0.3 && now.time > b.driver.enough && b.driver.speed < 1.5) continue;
    const dx = foe.x - crowd.x[i], dz = foe.z - crowd.z[i], left = dx * foe.c + dz * foe.s;
    if (left > 62 || left < -b.length / 2 - 0.5 || Math.abs(dz * foe.c - dx * foe.s) > (bike ? 1.7 : 1.5)) continue;
    if (b.c * foe.c + b.s * foe.s < 0.7) continue;
    const pace = b.vx * foe.c + b.vz * foe.s;
    let soon, late;
    if (pace < 0.7) {
      // It stands. When it may go it soon will, unless it waits for somebody itself.
      if (!foe.gate?.open || left > 24 || b.driver?.dazed) continue;
      soon = 0.8 + Math.sqrt((2 * Math.max(0, left - b.length / 2)) / 1.7);
      late = Infinity;
    } else {
      soon = (left - b.length / 2) / pace;
      late = (left + b.length / 2) / pace;
    }
    if (soon < gone + margin && late > there - 0.4) return b;
  }
  return undefined;
}

// Whether `b` is on the junction, and not on the way of those who wait here.
function box({ way }: Gate, b: ObjectState) {
  const dx = b.x - way.x, dz = b.z - way.z;
  return dx * dx + dz * dz < 150 && Math.abs(b.c * way.c + b.s * way.s) < 0.7 && Math.abs(b.vx) + Math.abs(b.vz) > 0.6;
}

// The point of the way that is so far ahead of the back axle.
const at = ({ way, at }: Driver, ahead: number) => Math.max(0, Math.min(way.count - 1, Math.round((at + ahead) / way.step)));
// Whether the car would touch something fixed on the next few metres, forwards or, if it
// backs, backwards, on the bend that they mean to take. For a wall the corners are what
// matters. A post fits between them, and between two looks at the road, so where that
// stands is measured.
const FEELS = 4.6;
const close: ObjectState[] = [];
function feel(d: Driver, o: ObjectState, solid: readonly ObjectState[]) {
  let n = 0;
  for (let i = 0; i < solid.length; i++) {
    const b = solid[i];
    if (Math.abs(b.x - o.x) < b.spanX + 8 && Math.abs(b.z - o.z) < b.spanZ + 8) close[n++] = b;
  }
  close.length = n;
  if (!n) return;
  // `dir` is which end of the car goes first, and `on` whether that is along the way.
  // Then they go along it, on the slant that takes them into their lane, or wherever the
  // wheel takes somebody who stands across it.
  const { way, make } = d, dir = towards(d), on = d.back <= 0, half = make.width / 2 + 0.1, bend = veer(d, o.angle, dir);
  const straight = on && o.c * way.c[at(d, 0)] + o.s * way.s[at(d, 0)] > 0.85, bow = dir > 0 ? d.nose : d.tail;
  const sees = on ? d.ahead : d.behind, near = on ? 0.6 * d.gap : 0;
  seen.along = 0;
  // Neither sets off, so they drive up to it.
  for (let k = 0; k < n; k++) {
    const w = close[k], size = Math.max(w.length, w.width) / 2;
    if (size > SMALL / 2) continue;
    let ahead, aside;
    if (straight && Math.abs(d.speed) > 2) {
      const p = locate(way, w.x, w.z, d.at + bow);
      ahead = p.at - d.at - bow;
      aside = p.off - sideways(d, bow + ahead);
    } else {
      const dx = w.x - o.x, dz = w.z - o.z, a = dx * o.c + dz * o.s;
      ahead = dir * a - make.length / 2;
      // The back axle rolls along the bend, and the bumper swings out before it.
      const goes = Math.max(0, ahead);
      aside = dz * o.c - dx * o.s - bend * goes * (goes / 2 + bow);
    }
    if (ahead > -0.5 && ahead < FEELS && Math.abs(aside) < half + size) nearer(sees, Math.max(0, ahead - size) - 0.2 + near, w);
  }
  for (let ahead = 0.2; ahead < FEELS; ahead += 0.7) {
    const a = dir * (make.length / 2 + ahead), i = at(d, bow + ahead), lies = sideways(d, bow + ahead);
    for (let side = -1; side < 2; side += 2) {
      const b = 0.5 * bend * a * a + side * half, off = lies + side * half;
      const x = straight ? way.x[i] - off * way.s[i] : o.x + a * o.c - b * o.s;
      const z = straight ? way.z[i] + off * way.c[i] : o.z + a * o.s + b * o.c;
      for (let k = 0; k < n; k++) {
        const w = close[k], dx = x - w.x, dz = z - w.z;
        if (Math.abs(dx * w.c + dz * w.s) > w.length / 2 || Math.abs(dz * w.c - dx * w.s) > w.width / 2) continue;
        nearer(sees, ahead - 0.4 + near, w);
        return;
      }
    }
  }
}

// The police, whom nobody wants to meet at the wrong moment, and sirens: from behind, from
// the front in the same street, and across the next junction.
function hear(d: Driver, o: ObjectState, b: ObjectState) {
  const dx = b.x - o.x, dz = b.z - o.z, ahead = dx * o.c + dz * o.s, side = dz * o.c - dx * o.s;
  const level = o.c * b.c + o.s * b.s;
  if (Math.abs(ahead) + Math.abs(side) > 95) return;
  if (b.driver!.duty!.role === 'police' && Math.abs(side) < 16 && Math.abs(ahead) < 60) d.watched = 4;
  if (!b.urgent || d.duty?.urgent) return;
  if (level > 0.6 && ahead < 2 && ahead > -70 && Math.abs(side) < 6.5) {
    if (b.body.pursuit === d.key) d.chased = 2.5;
    else d.siren = 1.2;
  } else if (level < -0.6 && ahead > 0 && ahead < 60 && Math.abs(side) < 6.5) d.siren = 1.2;
  else if (Math.abs(level) <= 0.6 && ahead > 0 && ahead < 45 && Math.abs(side) < 60 && b.vx * dx + b.vz * dz < -1) d.heeds = 1;
}

// The ramp in the lane beside the motorway. To those who would rather not, it is
// somebody who drives very slowly.
function ramp(d: Driver, front: number, side: number) {
  const x = originX(side), z = originZ(side) + 18 * side;
  const p = locate(d.way, x, z, d.at + 30);
  if (!Number.isFinite(p.off) || Math.abs(p.off - d.lane) > 1.5) return;
  const gap = p.at - front;
  if (gap < -2 || gap > 55 || gap > d.ahead.gap) return;
  d.ahead.gap = gap + 4;
  d.ahead.speed = 4.5;
  d.ahead.who = undefined;
}
