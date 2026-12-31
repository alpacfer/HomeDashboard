// Who comes, and where they are going. Nothing is fixed but how many are on the road
// on average: they come one by one or in the bunches that the lights before made of
// them, for a while more of them and for a while fewer.
import { chassis, lottery } from '@/lib/street/chassis';
import { JOIN } from '@/lib/street/traffic';
import { createDriver, type Driver } from './driver';
import { alone, choices, roads, type Entry } from './network';
import { LANE, found, locate, read, here, type Way } from './ways';

const entries = Object.keys(choices) as Entry[];
// Cars a minute by each way in, when it is neither busy nor quiet. Those who come along
// Ellegårdsvej have been through the town before that: see ./commuters. Nobody comes out of
// Kongelysvej who has not driven into it: it is a dead end.
// More than this over the northern bridge would be more than its lights let through.
const flow: Partial<Record<Entry, number>> = { south: 5, north: 5, west: 3.6, farWest: 1.6 };
const edges = Object.keys(flow) as Entry[];
export const anyCar = lottery();
// More than this many at once on the square is more than the television can draw.
const MOST = 54;

// A number of its own for each question, from 0 to 1.
export class Luck {
  constructor(private state = 1) {}
  next() {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let n = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  }
}

// How busy it is at this moment: 1 is ordinary. It swells and ebbs over some minutes.
const SWELL = 210;
export function bustle(t: number, seed: number) {
  const at = t / SWELL, i = Math.floor(at), f = at - i, u = f * f * (3 - 2 * f);
  const knot = (n: number) => 0.45 + 1.35 * new Luck(Math.imul(seed + 77 + n * 131, 0x9e3779b1)).next();
  return knot(i) + (knot(i + 1) - knot(i)) * u;
}

// Which gate comes next on a way for somebody whose back axle is `d.at` along it.
export function onto(d: Driver, way: Way, at: number, lane: number) {
  d.way = way;
  d.at = at;
  d.lane = d.from = lane;
  d.gate = 0;
  while (d.gate < way.gates.length && way.gates[d.gate].clear < at - d.tail) d.gate++;
  const gate = way.gates[d.gate];
  d.going = !!gate && at + d.nose > gate.line + 0.6;
  d.blind = d.green = false;
  d.wants = 0;
}

// The road that a place is on, going the way that somebody there faces: how far along
// it is and how far aside are left in `found`.
export function roadAt(x: number, z: number, c: number, s: number, level = 0.75) {
  let best: Entry | undefined, least = 7;
  for (const entry of entries) {
    const way = alone(entry);
    // From somewhere near: the ways are nearly straight, so this lands on the spot.
    const p = locate(way, x, z, way.count / 2), i = Math.round(p.at);
    const away = Math.hypot(x - way.x[i], z - way.z[i]);
    if (Math.abs(away - Math.abs(p.off)) > 2 || way.c[i] * c + way.s[i] * s < level) continue;
    // The kerb lane belongs to the road as much as the inner one.
    const off = Math.abs(p.off - way.right[i] / 2) - way.right[i] / 2;
    if (off < least) {
      least = off;
      best = entry;
    }
  }
  if (best) {
    const way = alone(best);
    locate(way, x, z, way.count / 2);
  }
  return best;
}
const laneAt = (way: Way, at: number, off: number) => (off > LANE / 2 && way.right[Math.round(at)] > 1 ? LANE : 0);

// Put somebody on the road that they are on, straight ahead from here. Returns whether
// there is one.
export function settle(d: Driver, x: number, z: number, c: number, s: number, level?: number) {
  const { rear } = d.make, entry = roadAt(x - rear * c, z - rear * s, c, s, level);
  if (!entry) return false;
  const way = choices[entry][0].way(), { at, off } = found;
  // The hands go on from where they are now, unless that is on another lane.
  const aim = off + d.aim - d.off;
  onto(d, way, at, laneAt(way, at, off));
  // Whoever was on their way to a car park or a pump is not any more: their place and
  // the end of their errand are measured along the way they have left.
  if (d.legs) {
    d.legs = d.call = undefined;
    d.leg = 0;
  }
  d.off = off;
  d.aim = Math.abs(aim - off) < 1.5 ? aim : off;
  return true;
}
// Put somebody on this way, if the car stands on it about where they are now, or where
// they would be if both ways began together. Returns whether it does.
export function rejoin(d: Driver, way: Way, level = 0.3, guess = d.at) {
  const o = d.state;
  if (!o) return false;
  const { rear } = d.make, x = o.x - rear * o.c, z = o.z - rear * o.s;
  const { at, off } = locate(way, x, z, guess), i = Math.max(0, Math.min(way.count - 1, Math.round(at / way.step)));
  if (off < -way.left[i] - 3 || off > way.right[i] + 3 || Math.abs(Math.hypot(x - way.x[i], z - way.z[i]) - Math.abs(off)) > 2) return false;
  if (way.c[i] * o.c + way.s[i] * o.s < level) return false;
  const lane = off < -LANE / 2 && way.left[i] > 1 ? -LANE : off > LANE / 2 && way.right[i] > 1 ? LANE : 0;
  const aim = off + d.aim - d.off;
  onto(d, way, at, lane);
  d.off = off;
  d.aim = Math.abs(aim - off) < 1.5 ? aim : off;
  return true;
}
// Somebody who did not get into the lane for their turn: straight on, then.
export const giveUp = (d: Driver) => !!d.state && settle(d, d.state.x, d.state.z, d.state.c, d.state.s);

// Which of the ways from here somebody takes. `at` is where they are already.
export function pick(entry: Entry, at: number, luck: number) {
  const list = choices[entry];
  let left = luck;
  for (const one of list) if ((left -= one.share) < 0) {
    const way = one.way(), gate = way.gates.find((g) => g.turn);
    // Past the turn it is too late to want it.
    return !gate || gate.line - at > 25 ? way : list[0].way();
  }
  return list[0].way();
}

export class Journeys {
  // For each way in, when the next one comes, how many follow close behind, and how
  // many wait outside because there is no room.
  private next = new Map<Entry, { due: number; more: number }>();
  private luck = new Luck();
  private serial = 0;

  begin(t: number, seed: number) {
    this.luck = new Luck(Math.imul(seed + 1, 0x7feb352d) ^ Math.floor(t));
    this.next.clear();
    for (const entry of edges) this.next.set(entry, { due: t + this.luck.next() * 6, more: 0 });
  }

  // Somebody who is on the road already when the street is first seen.
  adopt(key: string, id: string | undefined, paint: number, x: number, z: number, angle: number, speed: number): Driver | undefined {
    const make = chassis(paint), c = Math.cos(angle), s = Math.sin(angle);
    const entry = roadAt(x - make.rear * c, z - make.rear * s, c, s);
    if (!entry) return undefined;
    const { at, off } = found;
    // Out there it is the town that is filled, not the end of the square.
    if (entry === 'east' ? at < JOIN + 6 - roads.east.first : entry === 'west' && at > -JOIN - 6 - roads.west.first) return undefined;
    const seed = Math.floor(this.luck.next() * 2 ** 31), way = pick(entry, at, this.luck.next());
    const d = createDriver(key, make, way, seed, speed);
    d.id = id;
    const straight = alone(entry), lane = laneAt(straight, at, off), base = way === choices[entry][0].way() ? 0 : way.left[Math.round(at)];
    onto(d, way, at, lane - base);
    d.off = d.aim = off - base;
    if (d.gate < way.gates.length && speed > 3 && way.gates[d.gate].line - at - d.nose < 4) d.going = true;
    return d;
  }

  // Everybody who comes in at this moment. `free` says how far the lane is empty.
  arrive(t: number, seed: number, count: number, free: (way: Way, lane: number) => number): Driver | undefined {
    if (count >= MOST) return undefined;
    for (const entry of edges) {
      const next = this.next.get(entry)!;
      if (t < next.due) continue;
      const { luck } = this, way = pick(entry, 0, luck.next()), room = way.left[0] + way.right[0] > 1;
      // Most are in the lane they need. The rest will have to see how they get there.
      const other = way.left[0] > 1 ? -LANE : LANE;
      let lane = room && luck.next() < (way === choices[entry][0].way() ? 0.42 : 0.2) ? other : 0;
      let space = free(way, lane);
      if (room && space < 25) {
        const beside = free(way, lane ? 0 : other);
        if (beside > space) {
          space = beside;
          lane = lane ? 0 : other;
        }
      }
      if (space < 13) {
        next.due = t + 0.6;
        // So full that some turn round before they get here.
        if (luck.next() < 0.02) this.schedule(entry, t, seed);
        continue;
      }
      this.schedule(entry, t, seed);
      const d = createDriver('car:' + this.serial++ + ':' + Math.floor(t), chassis(anyCar(luck.next())), way, Math.floor(luck.next() * 2 ** 31), 0);
      onto(d, way, 0.5, lane);
      d.off = d.aim = lane + d.bias;
      d.speed = Math.min(way.pace[0] * d.eager, Math.sqrt(2.4 * (space - 8)) + 2);
      // Now and then an engine gives up on the way, and an old one more often.
      const old = d.make.style === 'classic' || d.make.style === 'beetle';
      if (luck.next() < (old ? 0.05 : 0.01)) d.fails = 40 + luck.next() * (way.count * way.step - 80);
      return d;
    }
    return undefined;
  }

  private schedule(entry: Entry, t: number, seed: number) {
    const next = this.next.get(entry)!, { luck } = this;
    if (next.more > 0) {
      next.more--;
      next.due = t + 1.3 + 2 * luck.next();
      return;
    }
    // Bunches of one to seven, and the time between them so that the numbers come out.
    next.more = Math.min(6, Math.floor(-1.9 * Math.log(1 - luck.next())));
    const mean = (60 * (1 + 1.45)) / (flow[entry]! * bustle(t, seed));
    next.due = t + 2 - Math.log(1 - 0.98 * luck.next()) * Math.max(3, mean - 5);
  }
}

// Stand a car on its way, straight in the lane.
export function pose(d: Driver) {
  const p = read(d.way, d.at), { rear } = d.make;
  const x = p.x - d.off * p.s + rear * p.c, z = p.z + d.off * p.c + rear * p.s;
  here.x = x;
  here.z = z;
  return here;
}
