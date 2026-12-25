// How one gets from where a car stands onto a road beside it, or from the road to there: in as
// many moves as it takes, forwards and backwards, past whatever stands about at this moment.
//
// It is thought out from the place where the car stands, exactly as it stands there, until a
// bend leads onto the line that one drives along on the road, exactly along that. Driven the
// other way round, what leads out is a way in. So nothing has to be put right at either end.
//
// Thinking takes a few steps a frame, for one driver at a time.
import type { Make } from '@/lib/street/chassis';
import { wrap, type ObjectState } from '../body';
import { rolled, type Arc } from './arcs';
import type { Box, Ground } from './ground';
import { found as beside, here, locate, read, type Way } from './ways';

// The road, and between which places along it the back axle may leave it or come onto it.
export type Line = { way: Way; from: number; to: number };
export type Plan = { arcs: Arc[]; at: number };
export type Task = {
  ground: Ground; make: Make; line: Line;
  // The back axle, and where the nose points.
  x: number; z: number; a: number;
  // Whether it is to be driven the other way round, how much room is left on every side, and
  // how far they turn the wheel for it, as an angle.
  into: boolean; spare: number; lock: number; persists?: boolean;
  // Everybody about, and which of them this is.
  crowd: { count: number; who: readonly ObjectState[] }; self: ObjectState | undefined;
  // Where others are about to be.
  claimed: readonly Box[];
};

// How far one roll goes, and what is held against a way: each metre, backwards some more,
// each stop to change gear, turning the wheel, and standing on a road to do any of that.
const ROLL = 0.9, BACKWARDS = 1.3, CHANGE = 3.2, TURN = 0.35, STANDS = 2.5;
// Which bends they try: as far round as they turn the wheel, a little, and none. A little is for
// a drive that is hardly wider than the car.
const BENDS = [0, -1, 1];
// After so many steps there is none, or for somebody who has tried before after so many. And so
// many more they give it once they know of one.
const ENOUGH = 650, PERSISTS = 1600, BETTER = 60, MOST = 6 * PERSISTS + 8;
// The ground that has been looked at: this far around, in squares of so much.
const AROUND = 26, CELL = 0.25, SIDE = Math.ceil((2 * AROUND) / CELL);
// How near to each other two places are one and the same.
const PLACE = 0.4, ANGLES = 36, BITS = 13, TABLE = 1 << BITS;

// Whether they are going to stay where they are. And somebody who has got stuck in the middle of
// a manoeuvre may well.
const STUCK = 12;
export const stays = (o: ObjectState) => Math.abs(o.vx) + Math.abs(o.vz) < 0.3 &&
  (o.kind === 'parked' || o.kind === 'crate' || o.disabled || !!o.driver?.visit?.stands || (!!o.driver?.trip && !!o.driver.legs && o.driver.stood > STUCK) || !!o.cyclist?.afoot);

const blank = (length = 0): Arc => ({ x: 0, z: 0, a: 0, gear: 1, bend: 0, length });
const rolls = blank(ROLL), bows = [blank(), blank()], ends = { at: 0 };

export class Search {
  // Who it is that thinks, and what has come of it.
  busy: unknown;
  found: Plan | undefined;
  steps = 0;
  private task!: Task;
  // Every place that has been thought of: the back axle, how it was got to, and from where.
  private readonly x = new Float64Array(MOST);
  private readonly z = new Float64Array(MOST);
  private readonly a = new Float64Array(MOST);
  private readonly cost = new Float64Array(MOST);
  private readonly bend = new Float64Array(MOST);
  private readonly gear = new Int8Array(MOST);
  private readonly from = new Int16Array(MOST);
  private count = 0;
  // Those not looked at yet, the best one first.
  private readonly heap = new Int16Array(MOST);
  private readonly worth = new Float64Array(MOST);
  private waiting = 0;
  // Which places are done with, by a number for each, and where one can drive.
  private readonly done = new Int32Array(TABLE);
  private readonly floor = new Uint8Array(SIDE * SIDE);
  // What stands about, by half its size.
  private boxes = 0;
  private box = new Float64Array(64 * 7);
  private spare = 0;
  private bends = 0;
  // The best that leads all the way, from which place on, where on the road, and by what bend.
  private best = Infinity;
  private last = -1;
  private enough = ENOUGH;
  private at = 0;
  private bow: Arc[] = [];
  // Where on the road they were last.
  private guess = 0;

  begin(owner: unknown, task: Task) {
    const { ground, make, x, z, a, lock, line, crowd, self, claimed, into } = task, long = make.length / 2, wide = make.width / 2, c = Math.cos(a), s = Math.sin(a);
    this.busy = owner;
    this.task = task;
    this.found = undefined;
    this.steps = this.count = this.waiting = this.boxes = 0;
    this.best = Infinity;
    this.last = -1;
    this.enough = task.persists ? PERSISTS : ENOUGH;
    this.bends = Math.tan(lock) / (make.rear + make.front);
    this.done.fill(0);
    this.floor.fill(0);
    for (const { x, z, angle, length, width } of ground.things) this.put(x, z, angle, length, width);
    for (const { x, z, angle, length, width } of claimed) this.put(x, z, angle, length, width);
    for (let i = 0; i < crowd.count; i++) {
      const o = crowd.who[i];
      if (o !== self && stays(o)) this.put(o.x, o.z, o.angle, o.length, o.width);
    }
    // Whoever stands closer to something than they like leaves it that much room and no more.
    this.spare = task.spare;
    const mx = x + make.rear * c, mz = z + make.rear * s;
    for (let i = 0; i < this.boxes; i++) this.spare = Math.min(this.spare, this.apart(i, mx, mz, c, s, long, wide) - 0.02);
    // Somebody has got there first.
    if (into && this.spare < 0) return;
    this.guess = (line.from + Math.min(line.to, (line.way.count - 1) * line.way.step)) / 2;
    this.add(x, z, a, 0, 0, 0, -1, 0);
  }

  private put(x: number, z: number, angle: number, length: number, width: number) {
    const { task } = this, size = Math.hypot(length, width) / 2, k = 7 * this.boxes;
    if (Math.hypot(x - task.x, z - task.z) > AROUND + size) return;
    if (this.box.length < k + 7) {
      const more = new Float64Array(this.box.length * 2);
      more.set(this.box);
      this.box = more;
    }
    const { box } = this;
    this.boxes++;
    box[k] = x;
    box[k + 1] = z;
    box[k + 2] = Math.cos(angle);
    box[k + 3] = Math.sin(angle);
    box[k + 4] = length / 2;
    box[k + 5] = width / 2;
    box[k + 6] = size;
  }
  // How far apart a car and one of these are, by the sides of either: less than nothing is
  // inside.
  private apart(i: number, x: number, z: number, c: number, s: number, long: number, wide: number) {
    const { box } = this, k = 7 * i, dx = box[k] - x, dz = box[k + 1] - z;
    const bc = box[k + 2], bs = box[k + 3], l = box[k + 4], w = box[k + 5], alike = Math.abs(c * bc + s * bs), askew = Math.abs(c * bs - s * bc);
    return Math.max(
      Math.abs(dx * c + dz * s) - long - l * alike - w * askew, Math.abs(dz * c - dx * s) - wide - l * askew - w * alike,
      Math.abs(dx * bc + dz * bs) - l - long * alike - wide * askew, Math.abs(dz * bc - dx * bs) - w - long * askew - wide * alike,
    );
  }
  private open(x: number, z: number) {
    const { task, floor } = this, i = Math.floor((x - task.x + AROUND) / CELL), j = Math.floor((z - task.z + AROUND) / CELL);
    if (i < 0 || j < 0 || i >= SIDE || j >= SIDE) return false;
    const k = i * SIDE + j;
    if (!floor[k]) floor[k] = task.ground.open(x, z) ? 1 : 2;
    return floor[k] === 1;
  }
  // Whether the car can stand like this: on the ground there is, and beside whatever is there.
  private fits(x: number, z: number, a: number) {
    const { make } = this.task, c = Math.cos(a), s = Math.sin(a), mx = x + make.rear * c, mz = z + make.rear * s, long = make.length / 2, wide = make.width / 2;
    for (let end = -1; end < 2; end += 2) for (let side = -1; side < 2; side += 2) {
      const u = end * long, v = side * wide;
      if (!this.open(mx + u * c - v * s, mz + u * s + v * c)) return false;
    }
    const { box, spare } = this, reach = long + wide + spare;
    for (let i = 0; i < this.boxes; i++) {
      const dx = box[7 * i] - mx, dz = box[7 * i + 1] - mz, far = reach + box[7 * i + 6];
      if (dx * dx + dz * dz < far * far && this.apart(i, mx, mz, c, s, long, wide) < spare) return false;
    }
    return true;
  }
  // The same all along a bit of a way.
  private goes(arc: Arc, every: number) {
    const steps = Math.ceil(arc.length / every);
    for (let i = 1; i <= steps; i++) {
      const p = rolled(arc, (arc.length * i) / steps);
      if (!this.fits(p.x, p.z, p.a)) return false;
    }
    return true;
  }

  // `left` is about how far it still is from there.
  private add(x: number, z: number, a: number, gear: number, bend: number, cost: number, from: number, left: number) {
    if (this.count >= MOST) return;
    const i = this.count++, { heap, worth } = this;
    this.x[i] = x;
    this.z[i] = z;
    this.a[i] = a;
    this.gear[i] = gear;
    this.bend[i] = bend;
    this.cost[i] = cost;
    this.from[i] = from;
    worth[i] = cost + left;
    let k = this.waiting++;
    for (; k; k = (k - 1) >> 1) {
      const up = heap[(k - 1) >> 1];
      if (worth[up] <= worth[i]) break;
      heap[k] = up;
    }
    heap[k] = i;
  }
  private next() {
    const { heap, worth } = this, first = heap[0], last = heap[--this.waiting];
    let k = 0;
    for (;;) {
      let down = 2 * k + 1;
      if (down >= this.waiting) break;
      if (down + 1 < this.waiting && worth[heap[down + 1]] < worth[heap[down]]) down++;
      if (worth[heap[down]] >= worth[last]) break;
      heap[k] = heap[down];
      k = down;
    }
    heap[k] = last;
    return first;
  }
  // Whether somebody has been here before, as good as.
  private known(x: number, z: number, a: number, gear: number) {
    const { task, done } = this, i = Math.round((x - task.x) / PLACE) + 80, j = Math.round((z - task.z) / PLACE) + 80;
    const turn = ((Math.round((a * ANGLES) / (2 * Math.PI)) % ANGLES) + ANGLES) % ANGLES, name = 1 + (((i * 160 + j) * ANGLES + turn) * 3 + gear + 1);
    let k = Math.imul(name, 0x9e3779b1) >>> (32 - BITS);
    while (done[k] && done[k] !== name) k = (k + 1) % TABLE;
    if (done[k]) return true;
    done[k] = name;
    return false;
  }

  // Returns whether they have made up their mind. The way is `found` then, if there is one.
  step(thoughts: number) {
    for (let n = 0; n < thoughts; n++) {
      if (!this.waiting || this.steps++ > this.enough || this.worth[this.heap[0]] >= this.best) {
        this.found = this.last < 0 ? undefined : { arcs: this.trace(), at: this.at };
        return true;
      }
      const i = this.next(), x = this.x[i], z = this.z[i], a = this.a[i], gear = this.gear[i];
      if (this.known(x, z, a, gear)) continue;
      this.lead(i, x, z, a);
      this.roll(i, x, z, a, gear);
    }
    return false;
  }
  private roll(i: number, x: number, z: number, a: number, gear: number) {
    // As seen from the road there.
    const { x: px, z: pz, c, s } = here, along = Math.atan2(s, c);
    for (let dir = -1; dir < 2; dir += 2) for (let k = 0; k < BENDS.length; k++) {
      rolls.x = x;
      rolls.z = z;
      rolls.a = a;
      rolls.gear = dir as 1 | -1;
      rolls.bend = BENDS[k] * this.bends;
      if (!this.goes(rolls, ROLL / 2)) continue;
      const p = rolled(rolls, ROLL), change = gear && dir !== gear ? CHANGE : 0, wheel = TURN * Math.min(1, Math.abs(rolls.bend - this.bend[i]) / this.bends);
      const cost = this.cost[i] + ROLL * (dir < 0 !== this.task.into ? BACKWARDS : 1) + change + wheel;
      this.add(p.x, p.z, p.a, dir, rolls.bend, cost, i, 0.9 * Math.abs((p.z - pz) * c - (p.x - px) * s) + 1.2 * Math.abs(wrap(p.a - along)));
    }
  }

  // Straight on from here and then round one bend onto the road, if that works out. Leaves in
  // `here` where the road is.
  private lead(i: number, x: number, z: number, a: number) {
    const { line, into } = this.task, gear = this.gear[i];
    this.guess = locate(line.way, x, z, this.guess).at;
    for (let dir = -1; dir < 2; dir += 2) {
      const change = gear && dir !== gear ? CHANGE : 0;
      // On the way in with this gear they have stopped in the road first, and on the way out
      // with the other one they do.
      const stands = dir > 0 === into ? STANDS : 0;
      for (let tight = 0; tight < 2; tight++) {
        if (!this.meet(x, z, a, dir as 1 | -1, tight > 0)) break;
        const cost = this.cost[i] + change + stands + TURN + (bows[0].length + bows[1].length) * (dir < 0 !== into ? BACKWARDS : 1);
        if (cost >= this.best || !this.goes(bows[0], ROLL / 2) || !this.goes(bows[1], ROLL / 2)) continue;
        if (this.last < 0) this.enough = Math.min(this.enough, this.steps + BETTER);
        this.best = cost;
        this.last = i;
        this.at = ends.at;
        this.bow = bows.filter(({ length }) => length > 1e-3).map((bow) => ({ ...bow }));
        break;
      }
    }
    read(line.way, this.guess);
  }
  // Fills in `bows`: so far straight on, and round. The bend is as wide as there is room for
  // it, or as tight as they get it.
  private meet(x: number, z: number, a: number, gear: 1 | -1, tight: boolean) {
    const { line } = this.task, least = 1 / this.bends, [on, round] = bows;
    let at = this.guess;
    // The road may bend a little on the way there, so once more from where that ends.
    for (let look = 0; look < 3; look++) {
      const { x: px, z: pz, c, s } = read(line.way, at), turn = wrap(Math.atan2(s, c) - a), off = (z - pz) * c - (x - px) * s;
      if (Math.abs(turn) > 2.5) return false;
      const half = Math.tan(Math.abs(turn) / 2), ahead = Math.abs(turn) < 0.02 ? (Math.abs(off) < 0.06 ? 0 : -1) : off / (gear * Math.sin(turn));
      if (ahead < 0 || ahead > 18 || ahead < least * half - 1e-6) return false;
      const radius = tight || half < 1e-3 ? least : Math.max(least, Math.min(2.2 * least, ahead / half));
      on.x = x;
      on.z = z;
      on.a = a;
      on.gear = round.gear = gear;
      on.bend = 0;
      on.length = Math.max(0, ahead - radius * half);
      const from = rolled(on, on.length);
      round.x = from.x;
      round.z = from.z;
      round.a = a;
      round.bend = (gear * Math.sign(turn)) / radius;
      round.length = radius * Math.abs(turn);
      const to = rolled(round, round.length);
      locate(line.way, to.x, to.z, at);
      if (beside.off === Infinity) return false;
      at = beside.at;
    }
    ends.at = at;
    return at >= line.from && at <= line.to && Math.abs(beside.off) < 0.12;
  }

  // The whole of it, with what goes on in the same bend in one piece.
  private trace() {
    const back: number[] = [], arcs: Arc[] = [];
    for (let i = this.last; this.from[i] >= 0; i = this.from[i]) back.push(i);
    for (const i of back.reverse()) {
      const from = this.from[i], last = arcs[arcs.length - 1], gear = this.gear[i] as 1 | -1, bend = this.bend[i];
      if (last && last.gear === gear && Math.abs(last.bend - bend) < 1e-9) last.length += ROLL;
      else arcs.push({ x: this.x[from], z: this.z[from], a: this.a[from], gear, bend, length: ROLL });
    }
    for (const bow of this.bow) {
      const last = arcs[arcs.length - 1];
      if (last && !last.bend && !bow.bend && last.gear === bow.gear) last.length += bow.length;
      else arcs.push(bow);
    }
    return arcs;
  }
}
