// What a driver sees on a look at the road, which is not often: every few tenths of a
// second, and less so when their mind is elsewhere. What they saw is on their record,
// and they drive by that until they look again. What they do about it is in ./pilot
// and ./lanes.
//
// Everybody is placed on the way ahead first, so that a car round the next corner is
// ahead and one in the street beside is not.
import type { StreetEvents } from '@/lib/street/events';
import { now, type ObjectState } from '../body';
import { ON } from '../bikes/rider';
import { chance, nextGate, strays, type Driver, type Neighbour } from './driver';
import { joins, joint, trails } from './joins';
import { towards, veer } from './motion';
import { bystanders, outline, touch } from './outline';
import { forget, lies, mounts, passages, solids } from './passage';
import { LANE, locate, type Foe, type Gate } from './ways';
import { free } from './yards';
import { givesWay, line } from './zebras';

// Half of the longest there is on the road, and a little.
const LONGEST = 12;
// Everybody on the road in this frame, and where, in flat arrays, in the order in which
// ../sweep has them: so whoever looks goes only through those from one side of what they
// can see to the other (`from`, `edge`), and not through the whole street and the town.
export class Crowd {
  count = 0;
  readonly who: ObjectState[] = [];
  // Those that everybody hears, or knows from afar: sirens and the police.
  readonly loud: ObjectState[] = [];
  // Walls, posts and railings, which stand where they stood.
  solid: readonly ObjectState[] = [];
  x = new Float64Array(256);
  z = new Float64Array(256);
  // Where each of them begins, along z or along x.
  edge = new Float64Array(256);
  north = false;

  // The first of those who may be further on than this.
  from(start: number) {
    let a = 0, b = this.count;
    while (a < b) {
      const middle = (a + b) >> 1;
      if (this.edge[middle] < start - LONGEST) a = middle + 1;
      else b = middle;
    }
    return a;
  }

  gather(movers: ObjectState[], solid: readonly ObjectState[], north: boolean) {
    this.solid = solid;
    this.north = north;
    if (this.x.length < movers.length) {
      this.x = new Float64Array(movers.length * 2);
      this.z = new Float64Array(movers.length * 2);
      this.edge = new Float64Array(movers.length * 2);
    }
    let n = 0, loud = 0;
    for (let i = 0; i < movers.length; i++) {
      const o = movers[i];
      if (o.driver?.duty && (o.urgent || o.driver.duty.role === 'police')) this.loud[loud++] = o;
      if (o.kind === 'wall' || o.kind === 'pole' || o.lift > 1.8) continue;
      this.x[n] = o.x;
      this.z[n] = o.z;
      this.edge[n] = o.edge;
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
  if (who.disabled || who.kind === 'parked' || who.cyclist?.doing === ON.away) return true;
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
// wheel leads and the car follows, the later the faster it goes. As far as the bow it is
// where the car points already.
function sideways(d: Driver, ahead: number) {
  const goal = d.lane + d.nudge + d.bias - d.off, speed = Math.abs(d.speed), to = Math.sign(goal);
  const slant = 0.78 * Math.min(0.8, 1.45 / Math.max(0.1, speed)), late = 2.6 + 0.98 * speed;
  const begun = Math.max(0, Math.min(1, (to * d.askew) / slant));
  const turned = to * d.askew * Math.max(0, Math.min(ahead, d.nose));
  return d.off + to * Math.min(Math.abs(goal), Math.max(turned, slant * Math.max(0, ahead - late * (1 - begun))));
}

export function look(o: ObjectState, d: Driver, crowd: Crowd, events: StreetEvents) {
  const { way } = d, speed = Math.abs(d.speed), { c, s, x, z } = o;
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
  d.halt = d.beyond = d.faces = Infinity;
  d.returns = way.gear > 0 && d.lane > d.off + 1.8 && d.off < -way.left[at(d, d.nose)] - 0.9;
  d.held = d.last = undefined;
  solids.list = crowd.solid;
  forget();
  d.on = d.by;
  d.taken = 0;
  d.busy = d.flanked = d.hemmed = false;
  // Not everybody judges a distance well, and nobody the same way twice.
  const yard = !!d.legs && way.pace[Math.max(0, Math.min(way.count - 1, Math.round(d.at / way.step)))] < 6;
  const guess = 1 + (chance(d) - 0.5) * 0.24 * (1.15 - d.care);
  let still = false;
  const end = (crowd.north ? z : x) + range + 0.01;
  for (let i = crowd.from(end - 2 * range); i < crowd.count && crowd.edge[i] < end; i++) {
    const dx = crowd.x[i] - x, dz = crowd.z[i] - z;
    if (Math.abs(dx) > range || Math.abs(dz) > range) continue;
    const b = crowd.who[i], ahead = (dx * c + dz * s) * way.gear;
    if (b === o || ahead < -34 || b.ownerOf === d.key) continue;
    // Off the road they have thought about whatever stands there (./planner).
    if (yard && (b.kind === 'parked' ? !b.vx && !b.vz : b.driver?.visit?.stands)) continue;
    const p = locate(way, crowd.x[i], crowd.z[i], d.at + ahead);
    if (Math.abs(p.off) > 14) continue;
    place(d, b, p.at, p.off, front, rear, wide);
    // In a slow queue there is room for somebody who has long wanted to come out of a yard.
    if (b.driver?.emerges && speed < 5 && seen.gap > 2 && seen.gap < 14 && now.time > d.enough && seen.off > d.lane - 6 && seen.off < d.lane + 8) nearer(d.merging, seen.gap - 1, b);
    if (way.town && b.driver) {
      if (joins(d, b, p.at, p.off, front)) nearer(d.ahead, joint.gap, b);
      still ||= !!gate && trails(gate, b);
    }
    if (b.kind === 'walker') person(d, b, front, middle, o.length, guess);
    else if (seen.level * seen.level > 0.3 || Math.abs(b.vx) + Math.abs(b.vz) < 0.7) along(d, b, middle, gate, guess);
    else crosses(d, b, front, middle, o.length, 0.3);
    if (gate && gate.turn >= 0 && !gate.way.north && b.kind !== 'walker' && (events.dark(gate.side) || d.duty?.urgent || d.chased) && box(gate, b)) d.busy = true;
  }
  for (let i = 0; i < crowd.loud.length; i++) if (crowd.loud[i] !== o) hear(d, o, crowd.loud[i]);
  d.emerges = (gate?.way === free || !!gate?.way.mouth) && (d.emerges || d.stood > 5) && gate.hold - front < 3;
  if (gate && gate.foes.length && gate.hold - front < 26 && front < gate.hold + 1.6 && !d.blind) {
    for (let k = 0; k < gate.foes.length; k++) {
      const who = comes(d, gate.foes[k], crowd, front);
      if (who) {
        halt(d, Math.max(0, gate.hold - front), who);
        break;
      }
    }
  }
  if (way.zebras.length) {
    const who = givesWay(d, crowd, front);
    if (who) halt(d, line.gap, who);
  }
  d.climbs = mounts(d);
  passages(d, front);
  // Where two lanes become one they go one and one, as before a lane that is shut.
  if (way.town) d.shut = Math.min(d.shut, laneEnds(d));
  // Whoever is off the beaten track looks out for what stands there.
  if (d.back > 0 || (!yard && (d.by || Math.abs(d.off - d.lane) > 1.2 || Math.abs(d.nudge) > 0.3 || (d.stuck > 1 && d.ahead.gap > 5)))) feel(d, o, crowd.solid);
  if ((d.legs || d.minds) && d.back <= 0 && outline(d, o, crowd)) {
    seen.along = 0;
    nearer(d.ahead, touch.gap, touch.who!);
  }
  if (d.trip && d.legs && bystanders(d, o, crowd)) halt(d, touch.gap, touch.who!);
  d.full = !!gate && !d.going && (still || d.beyond - d.taken < gate.clear + d.nose + d.tail + 0.6);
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
  const { at, half, off, gap, back, clear, level } = seen, opposed = level < -0.5 && seen.along < -0.5;
  const before = at > middle, room = seen.wide + d.make.width / 2, stands = forGood(b);
  // What they are still beside counts as well, until the tail is past it.
  if (stands && back < 0.3) lies(d, b, at, half, off, seen.wide, 0.3);
  if (before && level < -0.5 && gap > -1 && Math.abs(off - d.off) < room) d.faces = Math.min(d.faces, gap);
  if (before) {
    // Whoever is beside already can stay there, however close that is. And who goes round
    // something looks closely, and is content with less the slower they go. Around a cyclist who
    // has stopped half way over a junction the bow swings wide.
    const margin = b.cyclist?.going && gap > -0.4 && Math.abs(d.speed) < 5 ? 0.7 : gap < -0.4 ? 0.03 : stands && d.by ? 0.1 + 0.035 * Math.abs(d.speed) : seen.along > 1 ? 0.18 : 0.24 + 0.012 * Math.abs(d.speed);
    if (clear < margin) {
      if (opposed) nearer(d.oncoming, gap * guess, b);
      else nearer(d.ahead, gap > 6 ? gap * guess : gap, b);
    } else {
      // Close beside, but not in the way: a little to the other side is enough.
      // Whoever is on the wrong side wants back in, even if they would rather go on just now.
      const his = b.driver, over = !his ? 0 : his.returns || (his.stood > 2 && strays(his)) ? 1 : his.wants;
      if (over && level > 0.9 && Math.abs(off + over * LANE - d.lane) < 1.3 && gap > -3 && gap < 22) nearer(d.merging, gap, b);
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
  if (gap < 0.5 && Math.abs(off - d.lane) < room + 0.1) {
    if (back < 0.5) d.flanked = true;
    if (d.returns && back < 9) d.hemmed = true;
  }
  // Those who stand there are counted together: see `passages`.
  if (before && stands) return;
  if (Math.abs(off - d.lane + LANE) < room + 0.2) {
    nearer(before ? d.leftAhead : d.leftBehind, before ? gap : back, b);
  }
  if (Math.abs(off - d.lane - LANE) < room + 0.2) {
    nearer(before ? d.rightAhead : d.rightBehind, before ? gap : back, b);
  }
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

// How much room it takes to get from one side of the road to the other, from a standstill,
// and from how near on two of them stand nose to nose, and one has to go back.
export const TURNS = 7, FACES = TURNS + 2;
// Whether everybody waits for the next one, and the last of them for this driver. Nobody
// in such a ring gets anywhere until somebody makes room.
const waitsFor = (d: Driver) => (d.halt < d.ahead.gap && d.held ? d.held : d.ahead.gap < (d.faces < FACES ? FACES : 6) ? d.ahead.who : d.full && d.waits ? d.last : undefined);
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
  if (still && (d.stood > 8 || d.on)) lies(d, b, seen.at, seen.half, seen.off, seen.wide, 0.4);
}

// Whether one of those who have the right of way gets to `foe` too soon.
function comes(d: Driver, foe: Foe, crowd: Crowd, front: number) {
  // Out in the town the two meet at a sharper angle, and are in each other's way for longer.
  const speed = Math.abs(d.speed), far = foe.at - d.at + d.tail + (d.way.town ? 3.5 : 1.4), near = Math.max(0, foe.at - front - 1.4);
  if (far < 0) return undefined;
  // Out of the way after this long, and in it after that.
  const pull = 1.9, { way } = d;
  let gone = (Math.sqrt(speed * speed + 2 * pull * far) - speed) / pull;
  // The crossings out there are twice as wide, so it counts that nobody goes faster in the
  // bend than it allows, and that whoever sets off over there does not stay that slow.
  if (way.town) gone = Math.max(gone, far / Math.max(speed, way.pace[Math.round(foe.at / way.step)]));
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
      soon = way.town && pace < 9 ? (Math.sqrt(pace * pace + 3.4 * Math.max(0, left - b.length / 2)) - pace) / 1.7 : (left - b.length / 2) / pace;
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

// How far it is to where the lane they are in comes to an end.
export function laneEnds({ way, at, nose, lane }: Driver) {
  if (lane > -0.6 && lane < 0.6) return Infinity;
  const from = Math.round((at + nose) / way.step), to = Math.min(way.count - 1, from + Math.ceil(60 / way.step));
  for (let i = from; i < to; i += 2) {
    if (lane < -way.over[i] - 0.6 || lane > way.right[i] + 0.6) return (i - from) * way.step;
  }
  return Infinity;
}

// The point of the way that is so far ahead of the back axle.
const at = ({ way, at }: Driver, ahead: number) => Math.max(0, Math.min(way.count - 1, Math.round((at + ahead) / way.step)));
// Whether the car would touch something fixed on the next few metres, forwards or, if it
// backs, backwards, on the bend that they mean to take. For a wall the corners are what
// matters. A post fits between them, and between two looks at the road, so where that
// stands is measured.
const FEELS = 4.6;
// A post, or anything else as small. What is longer runs beside the road.
const SMALL = 1.8;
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
