// The drivers out in the town: those who come in at its far ends, and those who leave the
// square by Ellegårdsvej. Where the ways of the square and of the town run side by side
// each of them is put on the next one, and decides there where to go from it.
import { chassis } from '@/lib/street/chassis';
import { createDriver, type Driver } from './driver';
import { anyCar, bustle, Luck, onto, pick, pose, rejoin } from './journeys';
import { townWay, type Route } from './town';
import { onward } from './trips';
import type { Way } from './ways';

// With so many out there nobody else comes in at the ends of the map. Those from the square
// come anyway. About sixteen is ordinary: four a minute each way between the square and the
// far ends, for two minutes each.
export const TOWN_CARS = 24;
// How many there are when the street is first seen.
const FIRST = 11;

type End = 'north' | 'south' | 'allé';
const ends: readonly End[] = ['north', 'south', 'allé'];
// Cars a minute by each way in, when it is neither busy nor quiet, and where they go. Most
// are on their way to the square, about as many as used to come from there.
const flow: Record<End, number> = { north: 1.9, south: 1.8, allé: 1.3 };
type Share = readonly [route: Route, share: number];
const routes: Record<End | 'avenue', readonly Share[]> = {
  north: [['north-avenue', 0.72], ['north-south', 0.18], ['north-allé', 0.1]],
  south: [['south-avenue', 0.72], ['south-north', 0.2], ['south-allé', 0.08]],
  allé: [['allé-avenue', 0.72], ['allé-north', 0.18], ['allé-south', 0.1]],
  avenue: [['avenue-north', 0.4], ['avenue-south', 0.33], ['avenue-allé', 0.27]],
};
function choose(from: End | 'avenue', luck: number): Way {
  let left = luck;
  for (const [route, share] of routes[from]) if ((left -= share) < 0) return townWay(route);
  return townWay(routes[from][0][0]);
}

// How far from its end somebody leaves a way for the next one: as soon as both are there,
// and with some road left to try again if they stand across it.
const HANDOVER = { town: 157, square: 63 } as const;

export class Commuters {
  private luck = new Luck();
  private readonly due: Record<End, number> = { north: 0, south: 0, allé: 0 };
  private serial = 0;

  begin(t: number, seed: number) {
    this.luck = new Luck(Math.imul(seed + 5, 0x4cf5ad43) ^ Math.floor(t));
    for (const end of ends) this.due[end] = t + 3 + this.luck.next() * 14;
  }

  // Those who are under way already when the street is first seen, well apart.
  fill(drivers: Driver[]) {
    const { luck } = this;
    for (let n = 0; n < FIRST * 3 && this.serial < 1e9; n++) {
      if (drivers.reduce((count, d) => count + (d.way.town ? 1 : 0), 0) >= FIRST) return;
      const from = luck.next() < 0.45 ? 'avenue' : ends[Math.floor(luck.next() * 3)], way = choose(from, luck.next());
      const at = 90 + luck.next() * (way.count * way.step - 200);
      if (way.gates.some((g) => at > g.line - 30 && at < g.clear + 12) || way.zebras.some((z) => Math.abs(z.line - at) < 14)) continue;
      const d = this.make(way, at), here = pose(d), { x, z } = here;
      if (drivers.some((o) => {
        const p = o.state ?? pose(o);
        return Math.hypot(p.x - x, p.z - z) < 24;
      })) continue;
      d.speed = way.pace[Math.round(at)] * Math.min(1, d.eager);
      drivers.push(d);
    }
  }
  private make(way: Way, at: number) {
    const { luck } = this, d = createDriver('town:' + this.serial++, chassis(anyCar(luck.next())), way, Math.floor(luck.next() * 2 ** 31), 0);
    onto(d, way, at, 0);
    settleIn(d);
    d.off = d.aim = d.bias;
    return d;
  }

  // Put whoever has come to the end of the square, or back to it, on their next way.
  handOver(d: Driver, luck = this.luck.next()) {
    const { way } = d, leads = way.onward, left = (way.count - 1) * way.step - d.at;
    if (!leads || left > HANDOVER[leads] || d.call || (d.legs && d.leg < d.legs.length - 1)) return;
    const town = leads === 'town', next = town ? d.trip ? onward(d.trip, luck) : choose('avenue', luck) : pick('east', 0, luck);
    // Either ends as far past the other's beginning as that.
    if (!rejoin(d, next, 0.3, 166 - left)) return;
    d.legs = undefined;
    d.leg = 0;
    d.id = undefined;
    if (town) settleIn(d);
    return true;
  }

  // Everybody who comes in at this moment. `count` is how many are out there already.
  arrive(t: number, seed: number, count: number, free: (way: Way, lane: number) => number): Driver | undefined {
    for (const end of ends) {
      if (t < this.due[end]) continue;
      const { luck } = this, way = choose(end, luck.next()), space = free(way, 0);
      if (count >= TOWN_CARS || space < 13) {
        this.due[end] = t + 1.5;
        continue;
      }
      const mean = 60 / (flow[end] * bustle(t, seed + ends.indexOf(end)));
      this.due[end] = t + 2.5 - Math.log(1 - 0.98 * luck.next()) * Math.max(3, mean - 2.5);
      const d = this.make(way, 0.5);
      d.speed = Math.min(way.pace[0] * d.eager, Math.sqrt(2.4 * (space - 8)) + 2);
      return d;
    }
  }
}

// Between parked cars and those who come the other way everybody keeps to the middle of the
// lane, and even those in a hurry do not race. And nobody's engine gives up out there, where
// no truck would come for it.
function settleIn(d: Driver) {
  d.bias = Math.max(-0.12, Math.min(0.12, d.bias));
  d.eager = Math.min(1.2, d.eager);
  d.fails = Infinity;
}
