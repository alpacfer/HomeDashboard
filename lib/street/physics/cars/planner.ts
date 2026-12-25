// How a driver finds the way into a bay and out again. Nobody has laid one out. From the
// bay they think of everything the car could do next, a metre forwards or back with the
// wheel this way or that, always going on from what looks best, until it can be steered
// onto the road from there in one bend. What stands in the way counts as it stands now,
// so it is another way when somebody else has parked badly. (A search like this is known
// as a hybrid A*.) The way in is found the same way, from the bay backwards.
//
// It takes too long for one frame, so a little of it is done in each.
import { wrap, type ObjectState } from '../body';
import type { Make } from '@/lib/street/chassis';
import type { Pose } from '@/lib/street/traffic';
import type { Crowd } from './sight';
import type { Link, Yard } from './yards';

// One part of the way, from one change of gear to the next: places of the back axle.
export type Leg = { gear: 1 | -1; x: number[]; z: number[] };
// In the order in which they are driven. The first one of a way in begins on the lane, and
// the last one of a way out ends on it.
export type Plan = { link: Link; legs: Leg[] };

// Metres of a step, the tightest that anybody turns here, how near to something they dare
// to come, and how much room they like to have. Then what backing costs, a change of
// gear, turning the wheel, and every metre right beside something.
const STEP = 1.1, TIGHT = 5.2, SPARE = 0.2, ROOM = 0.55;
const BACKING = 2.2, CHANGE = 5, STEERING = 0.4, SQUEEZE = 2;
// After so many thoughts they take a corner however little room it leaves.
const LONG = 1200;
const curves = [0, -0.5 / TIGHT, 0.5 / TIGHT, -1 / TIGHT, 1 / TIGHT];
const MOST = 24000, CELL = 0.5, TURNS = 36, WIDEST = 170;

// What has been thought of: where the car is then, what it has cost to get there, and what
// it came from. All of it belongs to one planner, since a search goes on over many frames
// and there may be another street in the same program.
class Thoughts {
  readonly px = new Float32Array(MOST);
  readonly pz = new Float32Array(MOST);
  readonly pa = new Float32Array(MOST);
  readonly cost = new Float32Array(MOST);
  readonly hope = new Float32Array(MOST);
  readonly before = new Int32Array(MOST);
  readonly gears = new Int8Array(MOST);
  readonly bends = new Float32Array(MOST);
  // Whether a place has been thought of in this search, which has a number of its own.
  readonly seen = new Uint8Array(WIDEST * WIDEST * TURNS * 2);
  turn = 0;
  // Those not gone on from yet, the best one first.
  private readonly heap = new Int32Array(MOST);
  size = 0;
  made = 0;

  clear() {
    if (++this.turn > 255) {
      this.seen.fill(0);
      this.turn = 1;
    }
    this.size = this.made = 0;
  }
  push(n: number) {
    const { heap, hope } = this;
    let i = this.size++;
    while (i) {
      const up = (i - 1) >> 1;
      if (hope[heap[up]] <= hope[n]) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = n;
  }
  pop() {
    const { heap, hope } = this, top = heap[0], size = --this.size, last = heap[size];
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= size) break;
      if (k + 1 < size && hope[heap[k + 1]] < hope[heap[k]]) k++;
      if (hope[heap[k]] >= hope[last]) break;
      heap[i] = heap[k];
      i = k;
    }
    heap[i] = last;
    return top;
  }
}

// What stands about, and how far it is from the middle of each square to the nearest of
// it, once somebody has asked.
const BLOCKS = 120, FINE = 0.5, GRID = 170;
class Obstacles {
  private readonly bx = new Float64Array(BLOCKS);
  private readonly bz = new Float64Array(BLOCKS);
  private readonly bc = new Float64Array(BLOCKS);
  private readonly bs = new Float64Array(BLOCKS);
  private readonly bl = new Float64Array(BLOCKS);
  private readonly bw = new Float64Array(BLOCKS);
  readonly known = new Float32Array(GRID * GRID);
  private count = 0;

  clear() {
    this.count = 0;
    this.known.fill(NaN);
  }
  note(o: ObjectState, [x0, z0, x1, z1]: Yard['box']) {
    const { bx, bz, bc, bs, bl, bw, count } = this;
    if (count >= BLOCKS || o.x < x0 - o.radius || o.x > x1 + o.radius || o.z < z0 - o.radius || o.z > z1 + o.radius) return;
    bx[count] = o.x;
    bz[count] = o.z;
    bc[count] = o.c;
    bs[count] = o.s;
    bl[count] = o.length / 2;
    bw[count] = o.width / 2;
    this.count++;
  }
  gap(x: number, z: number) {
    const { bx, bz, bc, bs, bl, bw, count } = this;
    let least = 9;
    for (let i = 0; i < count; i++) {
      const dx = x - bx[i], dz = z - bz[i];
      const u = Math.abs(dx * bc[i] + dz * bs[i]) - bl[i], v = Math.abs(dz * bc[i] - dx * bs[i]) - bw[i];
      const far = u <= 0 || v <= 0 ? Math.max(u, v) : Math.sqrt(u * u + v * v);
      if (far < least) least = far;
    }
    return least;
  }
}
// The squares of the ground, and how many of them there are to a side.
const WIDE = 1, SIDE = 85;

export class Planner {
  private readonly thoughts = new Thoughts();
  private readonly obstacles = new Obstacles();
  // How far it is from each square to where one comes in, round whatever stands there and
  // not through it. That is what the search goes by. The squares still to be done stand in
  // a row, the nearest first.
  private readonly away = new Float32Array(SIDE * SIDE);
  private readonly row = new Int32Array(SIDE * SIDE * 4);
  private next = 0;
  private last = 0;
  private yard!: Yard;
  private into = false;
  private start: Pose = { x: 0, z: 0, angle: 0 };
  // The car, as so many circles along its middle.
  private readonly along = [0, 0, 0, 0];
  private round = 1;
  // How much is wanted now, how much there is where the car stands, and how much there was
  // where it was looked at last.
  private spare = SPARE;
  private tight = SPARE;
  private room = 0;
  private base = 2.6;
  private wheel = 0.8;
  // Whom it is for, while somebody is.
  busy: object | undefined;
  tried = 0;
  found: Plan | undefined;

  // `angle` is where the nose points in the bay, and `x` and `z` are the back axle.
  begin(who: object, yard: Yard, make: Make, x: number, z: number, angle: number, into: boolean, crowd: Crowd, self?: ObjectState) {
    this.busy = who;
    this.yard = yard;
    this.into = into;
    this.found = undefined;
    this.base = make.rear + make.front;
    this.wheel = make.track;
    const { start, along, obstacles, away, row } = this, tail = make.length / 2 - make.rear, piece = make.length / 4;
    for (let i = 0; i < 4; i++) along[i] = piece * (i + 0.5) - tail;
    this.round = Math.hypot(piece / 2, make.width / 2);
    start.x = x;
    start.z = z;
    start.angle = angle;
    obstacles.clear();
    for (let i = 0; i < crowd.solid.length; i++) obstacles.note(crowd.solid[i], yard.box);
    for (let i = 0; i < crowd.count; i++) {
      const o = crowd.who[i];
      if (o !== self && o.kind !== 'walker' && Math.abs(o.vx) + Math.abs(o.vz) < 0.3 && !(o.driver && !o.driver.visit?.stands && !o.disabled)) obstacles.note(o, yard.box);
    }
    away.fill(Infinity);
    this.next = this.last = 0;
    for (const m of yard.mouths) {
      const k = Math.floor((m.x - yard.box[0]) / WIDE) * SIDE + Math.floor((m.z - yard.box[1]) / WIDE);
      away[k] = 0;
      row[this.last++] = k;
    }
    this.thoughts.clear();
    this.tried = 0;
    // Whoever stands closer than that to something already gets out of it all the same.
    this.tight = Math.min(SPARE, this.least(x, z, angle) - 0.02);
  }

  // The next squares of the ground, from the way in outwards. Returns whether all are done.
  private spread(count: number) {
    const { away, row, obstacles } = this, { box, open } = this.yard;
    for (let k = 0; k < count && this.next < this.last; k++) {
      const at = row[this.next++], gx = Math.floor(at / SIDE), gz = at % SIDE;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
        const u = gx + i, v = gz + j, next = u * SIDE + v, far = away[at] + WIDE * (i && j ? 1.41 : 1);
        if ((!i && !j) || u < 0 || v < 0 || u >= SIDE || v >= SIDE || away[next] <= far || this.last >= row.length) continue;
        const x = box[0] + (u + 0.5) * WIDE, z = box[1] + (v + 0.5) * WIDE;
        if (away[next] === Infinity && (!open(x, z) || obstacles.gap(x, z) < 0.75)) continue;
        away[next] = far;
        row[this.last++] = next;
      }
    }
    return this.next >= this.last;
  }

  // How far the nearest thing is from the car there.
  private least(x: number, z: number, angle: number) {
    const c = Math.cos(angle), s = Math.sin(angle);
    let least = 9;
    for (const at of this.along) least = Math.min(least, this.obstacles.gap(x + at * c, z + at * s) - this.round);
    return least;
  }
  private fits(x: number, z: number, angle: number) {
    const { open, box } = this.yard, { along, round, spare, base, wheel, obstacles } = this, { known } = obstacles, c = Math.cos(angle), s = Math.sin(angle);
    // All four wheels.
    const u = wheel * s, v = wheel * c, bx = x + base * c, bz = z + base * s;
    if (!open(x + u, z - v) || !open(x - u, z + v) || !open(bx + u, bz - v) || !open(bx - u, bz + v)) return false;
    this.room = ROOM;
    for (let i = 0; i < 4; i++) {
      const u = x + along[i] * c, v = z + along[i] * s;
      const gx = Math.floor((u - box[0]) / FINE), gz = Math.floor((v - box[1]) / FINE);
      if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return false;
      const k = gx * GRID + gz;
      let near = known[k];
      if (near !== near) near = known[k] = obstacles.gap(box[0] + (gx + 0.5) * FINE, box[1] + (gz + 0.5) * FINE);
      // Only where it is close does it have to be measured exactly.
      if (near > round + ROOM + 0.3) continue;
      if (near < round + spare - 0.3) return false;
      const left = obstacles.gap(u, v) - round;
      if (left < spare) return false;
      if (left < this.room) this.room = left;
    }
    return true;
  }
  private add(x: number, z: number, angle: number, spent: number, from: number, gear: number, bend: number) {
    const { thoughts, away } = this, { px, pz, pa, cost, before, gears, bends } = thoughts;
    if (thoughts.made >= MOST) return;
    const n = thoughts.made++;
    thoughts.seen[this.cell(x, z, angle, gear)] = thoughts.turn;
    px[n] = x;
    pz[n] = z;
    pa[n] = angle;
    cost[n] = spent;
    before[n] = from;
    gears[n] = gear;
    bends[n] = bend;
    const { box } = this.yard, k = Math.floor((x - box[0]) / WIDE) * SIDE + Math.floor((z - box[1]) / WIDE), far = away[k];
    // Downhill is the way to go, and it takes a few metres to turn round.
    const du = (away[k - SIDE] < 200 ? away[k - SIDE] : far) - (away[k + SIDE] < 200 ? away[k + SIDE] : far);
    const dv = (away[k - 1] < 200 ? away[k - 1] : far) - (away[k + 1] < 200 ? away[k + 1] : far);
    const slope = Math.hypot(du, dv), dir = this.into ? -1 : 1;
    const wrong = slope > 0.1 && far > 3 ? 1 - (dir * (du * Math.cos(angle) + dv * Math.sin(angle))) / slope : 0;
    // Where the squares are too coarse to say, as if it were a long way.
    thoughts.hope[n] = spent + 1.2 * (far < 200 ? far : 60) + 4.5 * wrong;
    thoughts.push(n);
  }

  // Which of all the places, and of the ways to stand there, this is.
  private cell(x: number, z: number, angle: number, gear: number) {
    const { box } = this.yard, part = Math.floor((wrap(angle) / (2 * Math.PI) + 0.5) * TURNS) % TURNS;
    return ((Math.floor((x - box[0]) / CELL) * WIDEST + Math.floor((z - box[1]) / CELL)) * TURNS + part) * 2 + (gear < 0 ? 1 : 0);
  }

  // Think of so many more. Returns whether it is over, and `found` says how it went.
  step(count: number) {
    if (!this.busy) return true;
    const dir = this.into ? -1 : 1, { thoughts } = this, { px, pz, pa, cost, before, gears, bends, seen, turn } = thoughts;
    if (!thoughts.made) {
      if (this.spread(4 * count)) this.add(this.start.x, this.start.z, this.start.angle, 0, -1, 0, 0);
      return false;
    }
    for (let k = 0; k < count; k++) {
      if (!thoughts.size || thoughts.made >= MOST - 12) return true;
      const n = thoughts.pop(), x = px[n], z = pz[n], angle = pa[n], was = gears[n];
      this.tried++;
      if (this.joins(n)) return true;
      // Nobody shunts a metre one way and a metre back: it would hardly turn the car.
      const brief = before[n] >= 0 && gears[before[n]] !== was;
      for (let g = 1; g > -2; g -= 2) if (!brief || g === was) for (let b = 0; b < curves.length; b++) {
        // What is a step onwards here is one back in time on a way in.
        const move = g * dir * STEP, bend = curves[b], next = angle + move * bend, middle = angle + (move * bend) / 2;
        const u = x + move * Math.cos(middle), v = z + move * Math.sin(middle);
        this.spare = Math.hypot(u - this.start.x, v - this.start.z) < 2.6 ? this.tight : SPARE;
        if (seen[this.cell(u, v, next, g)] === turn || !this.fits(u, v, next)) continue;
        const spent = STEP * (g > 0 ? 1 : BACKING) * (1 + 0.12 * Math.abs(bend) * TIGHT) + (was && was !== g ? CHANGE : 0) + STEERING * Math.abs(bend - bends[n]) * TIGHT +
          STEP * SQUEEZE * (1 - this.room / ROOM);
        this.add(u, v, next, cost[n] + spent, n, g, bend);
      }
    }
    return false;
  }

  // Whether one bend takes the car from here onto a road, or from the road to here.
  private joins(n: number) {
    const { px, pz, pa, gears } = this.thoughts;
    // Nobody backs onto a road, or off it.
    if (gears[n] < 0 || !gears[n]) return false;
    const dir = this.into ? -1 : 1, { links } = this.yard, c = Math.cos(pa[n]), s = Math.sin(pa[n]);
    // Not always the same road, where there are two.
    for (let k = 0; k < (this.only ? 1 : links.length); k++) {
      const link = links[(k + this.first) % links.length], across = c * link.s - s * link.c;
      if (Math.abs(across) < 0.35) continue;
      const dx = link.x - px[n], dz = link.z - pz[n], far = (dx * link.s - dz * link.c) / across, ahead = far * dir;
      if (ahead < 2 || ahead > 26) continue;
      const turn = dir * wrap(Math.atan2(link.s, link.c) - pa[n]), round = Math.tan(Math.abs(turn) / 2) * TIGHT * 1.22;
      if (Math.abs(turn) > 2.4 || ahead < round) continue;
      const cut = Math.min(ahead, round * 1.25), cx = px[n] + far * c, cz = pz[n] + far * s;
      const at = link.at + (cx - link.x) * link.c + (cz - link.z) * link.s + dir * cut;
      if (at < link.from || at > link.to) continue;
      const ends = this.bend(n, cx, cz, cut, link, dir);
      if (!ends) continue;
      this.found = this.trace(n, link, ends);
      return true;
    }
    return false;
  }
  // The road to begin with, and whether it has to be that one.
  first = 0;
  only = false;

  // The corner itself, cut by `cut` metres on both sides, as points from here to the lane.
  private bend(n: number, cx: number, cz: number, cut: number, link: Link, dir: number) {
    const { px, pz, pa } = this.thoughts, x: number[] = [], z: number[] = [], c = Math.cos(pa[n]) * dir, s = Math.sin(pa[n]) * dir;
    const straight = Math.hypot(cx - px[n], cz - pz[n]) - cut;
    for (let d = 0.5; d < straight; d += 0.5) {
      x.push(px[n] + d * c);
      z.push(pz[n] + d * s);
    }
    const ax = cx - cut * c, az = cz - cut * s, ex = cx + cut * link.c * dir, ez = cz + cut * link.s * dir;
    // Halfway between a parabola and a sharper corner: the wheel goes over and comes back.
    const q = 0.62, parts = Math.max(6, Math.ceil(cut * 2.4));
    for (let i = 0; i <= parts; i++) {
      const t = i / parts, r = 1 - t, k1 = 3 * r * r * t, k2 = 3 * r * t * t;
      x.push(r * r * r * ax + k1 * (ax + (cx - ax) * q) + k2 * (ex + (cx - ex) * q) + t * t * t * ex);
      z.push(r * r * r * az + k1 * (az + (cz - az) * q) + k2 * (ez + (cz - ez) * q) + t * t * t * ez);
    }
    this.spare = this.tried < LONG ? ROOM / 2 : SPARE;
    for (let i = 1; i < x.length; i++) if (!this.fits(x[i], z[i], Math.atan2((z[i] - z[i - 1]) * dir, (x[i] - x[i - 1]) * dir))) return undefined;
    return { x, z };
  }

  // Back from there to the bay, and the whole of it in the order in which it is driven.
  private trace(n: number, link: Link, ends: { x: number[]; z: number[] }): Plan {
    const { px, pz, pa, before, gears, bends } = this.thoughts, chain: number[] = [];
    for (let k = n; k >= 0; k = before[k]) chain.push(k);
    chain.reverse();
    const legs: Leg[] = [];
    let leg: Leg | undefined;
    const dir = this.into ? -1 : 1;
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1], b = chain[i], gear = gears[b] as 1 | -1;
      if (leg?.gear !== gear) legs.push((leg = { gear, x: [px[a]], z: [pz[a]] }));
      const middle = pa[a] + (gear * dir * STEP * bends[b]) / 4;
      leg.x.push(px[a] + ((gear * dir * STEP) / 2) * Math.cos(middle), px[b]);
      leg.z.push(pz[a] + ((gear * dir * STEP) / 2) * Math.sin(middle), pz[b]);
    }
    leg!.x.push(...ends.x);
    leg!.z.push(...ends.z);
    for (const one of legs) {
      this.smooth(one, one.gear * dir);
      // A little further at both ends, for whoever looks that far.
      lengthen(one);
      if (dir > 0) continue;
      one.x.reverse();
      one.z.reverse();
    }
    if (dir < 0) legs.reverse();
    return { link, legs };
  }

  // As round as it can be without touching anything. `way` is whether the nose is ahead.
  private smooth(leg: Leg, way: number) {
    const x = leg.x.slice(), z = leg.z.slice();
    for (const times of [12,6,3]) {
      soften(leg, times);
      let fits = true;
      for (let i = 1; fits && i < x.length; i++) {
        const dx = leg.x[i] - leg.x[i - 1], dz = leg.z[i] - leg.z[i - 1];
        this.spare = Math.hypot(leg.x[i] - this.start.x, leg.z[i] - this.start.z) < 2.6 ? this.tight - 0.03 : 0.16;
        fits = this.fits(leg.x[i], leg.z[i], Math.atan2(dz * way, dx * way));
      }
      if (fits) return;
      leg.x = x.slice();
      leg.z = z.slice();
    }
  }
}

const KEPT = 5;
// The hands do not turn the wheel at a stroke. Takes the corners off a leg, but leaves the
// first and the last two metres of it as they are: after a change of gear the car stands the
// way it came.
function soften({ x, z }: Leg, times: number) {
  for (let k = 0; k < times; k++) {
    let wasX = x[KEPT - 1], wasZ = z[KEPT - 1];
    for (let i = KEPT; i < x.length - KEPT; i++) {
      const u = x[i], v = z[i];
      x[i] += 0.5 * ((wasX + x[i + 1]) / 2 - u);
      z[i] += 0.5 * ((wasZ + z[i + 1]) / 2 - v);
      wasX = u;
      wasZ = v;
    }
  }
}
// How far a leg goes on after the place where the car stops.
export const OVER = 2.5;
function lengthen({ x, z }: Leg) {
  on(x, z);
  x.reverse();
  z.reverse();
  on(x, z);
  x.reverse();
  z.reverse();
}
// The bend that it ends in goes on. Whoever sets off has the wheel over from the start.
function on(x: number[], z: number[]) {
  const n = x.length - 1, k = Math.max(0, n - 2), h = Math.max(0, n - 4);
  const angle = Math.atan2(z[n] - z[k], x[n] - x[k]), far = Math.hypot(x[n] - x[k], z[n] - z[k]);
  const was = h < k ? Math.atan2(z[k] - z[h], x[k] - x[h]) : angle, most = 1 / TIGHT;
  const bend = Math.max(-most, Math.min(most, wrap(angle - was) / Math.max(0.5, far)));
  let turned = angle + (bend * far) / 2;
  for (let d = 0.5; d <= OVER; d += 0.5) {
    turned += bend * 0.5;
    x.push(x[x.length - 1] + 0.5 * Math.cos(turned));
    z.push(z[z.length - 1] + 0.5 * Math.sin(turned));
  }
}
