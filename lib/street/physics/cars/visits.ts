// Cars that somebody leaves here for a while, in a bay or at a pump. Any car on the road
// may become one. Whether its driver wants to stop, and where, they decide on the way
// (lib/street/people/wheel.ts), from what they are short of and what is still free. The
// way in is found when they come near, the way out when they are back at the wheel, and
// in between the driver is somebody on foot.
import { chassis } from '@/lib/street/chassis';
import type { ObjectState } from '../body';
import { advance } from './chain';
import { chance, createDriver, type Driver } from './driver';
import { giveUp, onto } from './journeys';
import { Draft, choices } from './network';
import { OVER, Planner, type Leg, type Plan } from './planner';
import type { Crowd } from './sight';
import { LANE, locate, pave, type Way } from './ways';
import { free, links, mind, reach, type Bay, type Yard } from './yards';

// On the road, on the way into a bay, there, and on the way out.
export const CAR = { ride: 0, come: 1, there: 2, leave: 3 } as const;
export type Visit = {
  key: string; driver: Driver; doing: number; bay: Bay | undefined;
  // Whether the car stands in its place, with nobody at the wheel.
  stands: boolean;
  // What the driver is short of, their own door if they live here, what they stop for,
  // where on their way they look about again, and what they have bought. See Cyclist.
  needs: Float32Array | undefined; home: number; errand: number; asked: number; load: number; afoot: boolean;
  // How empty the tank is, from 0 to 1, and who they are when they get out.
  dry: number; who: number;
  // Whether they are off to the town, and take the road there if there is one from here.
  west: boolean;
  // How far the door is open, and whether the hose hangs in the tank.
  door: number; fuels: boolean;
  // How often they have looked for a way in vain, and when they look again.
  tries: number; again: number;
  // The way that they found, until they are where it begins, and whether it leads nowhere
  // after all.
  plan: Plan | undefined; lost: boolean;
  // How often somebody had set off in the yard when they looked at it, and whether they
  // have run into something there.
  seen: number; bumped: boolean;
  readonly gone: boolean; readonly state: ObjectState | undefined;
};
export const createVisit = (d: Driver): Visit => ({
  key: d.key, driver: d, doing: CAR.ride, bay: undefined, stands: false, needs: undefined, home: -1, errand: -1, asked: 0, load: 0, afoot: false,
  dry: 0, who: -1, west: false, door: 0, fuels: false, tries: 0, again: 0, plan: undefined, lost: false,
  seen: 0, bumped: false,
  get gone() {
    return d.gone;
  },
  get state() {
    return d.state;
  },
});

// Where along a way each of the links lies, or -1 if it does not pass there, and how far
// to its right.
const passes = new WeakMap<Way, Float32Array>();
function passing(way: Way) {
  let list = passes.get(way);
  if (list) return list;
  passes.set(way, (list = new Float32Array(links.length * 2).fill(-1)));
  for (const { index, x, z, c, s } of links) {
    // Several looks, for a way that turns.
    for (let guess = 0; guess < way.count * way.step; guess += 60) {
      const { at, off } = locate(way, x, z, guess), i = Math.round(at / way.step);
      if (off < -0.6 || i >= way.count - 1 || off > way.right[i] + 0.6 || way.c[i] * c + way.s[i] * s < 0.95) continue;
      if (Math.abs(Math.hypot(x - way.x[i], z - way.z[i]) - off) > 1) continue;
      list[2 * index] = at;
      list[2 * index + 1] = off > LANE / 2 ? LANE : 0;
      break;
    }
  }
  return list;
}
// How far it still is to a yard, for somebody who has time to get into the lane for it, or -1.
const SOON = 34, LATE = 150;
export function reachOf(d: Driver, yard: Yard) {
  if (d.way.gear < 0 || d.legs || d.trip) return -1;
  const list = passing(d.way);
  for (const { index } of yard.links) {
    if (list[2 * index] < 0) continue;
    const far = list[2 * index] - d.at;
    if (far > SOON + (Math.abs(d.lane - list[2 * index + 1]) > 1 ? 45 : 0) && far < LATE) return far;
  }
  return -1;
}
// Which of the links of a yard comes next on their way, or -1 if there is none any more.
function nextLink(d: Driver, { links: list }: Yard) {
  const at = passing(d.way);
  let best = -1, least = Infinity;
  for (let i = 0; i < list.length; i++) {
    const far = at[2 * list[i].index] - d.at;
    if (at[2 * list[i].index] < 0 || far < 0 || far >= least) continue;
    least = far;
    best = i;
  }
  return best;
}
// Back at the wheel.
export function takeCarBack(v: Visit) {
  v.doing = CAR.leave;
  v.tries = v.again = 0;
}

// --- The ways, out of what has been found.

const SLOW = 3.2, BACK = 1.4, FINE = 0.5;
const put = (draft: Draft, { x, z }: Leg, limit: number) => {
  for (let i = 0; i < x.length; i++) draft.add(x[i], z[i], limit);
};
// So much of a way as it is, seen from the lane `beside` metres to its right. Who `merges` is
// in the lane itself a little further on: beside the next road there may be none.
const MERGE = { from: 8, over: 30 } as const;
function copy(draft: Draft, way: Way, from: number, to: number, beside: number, merges = false) {
  const first = Math.max(0, Math.round(from / way.step));
  for (let i = first; i < Math.min(way.count, to / way.step); i++) {
    const u = merges ? Math.max(0, Math.min(1, ((i - first) * way.step - MERGE.from) / MERGE.over)) : 0, off = beside * (1 - u * u * (3 - 2 * u));
    draft.add(way.x[i] - off * way.s[i], way.z[i] + off * way.c[i], way.pace[i], way.left[i] + off, Math.max(0, way.right[i] - off), way.over[i] + off);
  }
}
const lay = (name: string, leg: Leg) => {
  const draft = new Draft();
  put(draft, leg, leg.gear > 0 ? SLOW : BACK);
  return pave(name, draft.row, FINE, leg.gear);
};
function waysIn(d: Driver, { link, legs }: Plan, bay: Bay): Way[] | undefined {
  const [first, ...rest] = legs, off = passing(d.way)[2 * link.index + 1];
  const joint = locate(d.way, first.x[0], first.z[0], passing(d.way)[2 * link.index]).at;
  // Too late for this one.
  if (joint < d.at + 6) return undefined;
  const draft = new Draft();
  copy(draft, d.way, d.at - 12, joint - 0.5, off);
  put(draft, first, SLOW);
  const way = pave('to ' + bay.yard.name + bay.index, draft.row, FINE);
  mind(way, reach(way, first.x[0], first.z[0]) + OVER, link.turn, link.into);
  return [way, ...rest.map((leg, i) => lay('to ' + bay.yard.name + bay.index + ':' + i, leg))];
}
function waysOut(d: Driver, { link, legs }: Plan, bay: Bay): Way[] {
  const last = legs[legs.length - 1], n = last.x.length - 1, x = last.x[n], z = last.z[n];
  // On from there by any way that this lane leads to.
  const fits = choices[link.road].filter(({ way }, i) => {
    const list = passing(way()), at = list[2 * link.index], turn = way().gates.find((g) => g.turn && g.line > at);
    return at >= 0 && (!i || (list[2 * link.index + 1] === 0 && !!turn && turn.line > at + 40));
  });
  let left = chance(d) * fits.reduce((sum, one) => sum + one.share, 0);
  const west = d.visit!.west ? fits.find(({ way }) => way().onward === 'town') : undefined;
  const onward = (west ?? fits.find((one) => (left -= one.share) < 0) ?? choices[link.road][0]).way(), off = passing(onward)[2 * link.index + 1];
  const draft = new Draft();
  put(draft, last, SLOW);
  copy(draft, onward, locate(onward, x, z, passing(onward)[2 * link.index]).at + 0.6, Infinity, off, onward.onward === 'town');
  const home = pave('from ' + bay.yard.name + bay.index, draft.row, FINE);
  // Whoever leaves the square by Ellegårdsvej goes on into the town like the others.
  home.onward = onward.onward;
  mind(home, 2, link.out, link.away);
  return [...legs.slice(0, -1).map((leg, i) => lay('from ' + bay.yard.name + bay.index + ':' + i, leg)), home];
}
const endOf = (way: Way) => (way.count - 1) * way.step - OVER;

// On to the next of their ways, which begins where the last one ended.
export function nextLeg(d: Driver) {
  if (d.trip) return advance(d);
  const { state, legs } = d;
  if (!state || !legs) return;
  const { rear } = d.make, way = legs[++d.leg];
  onto(d, way, reach(way, state.x - rear * state.c, state.z - rear * state.s, 0, 40), 0);
  d.off = d.aim = 0;
  locate(way, state.x - rear * state.c, state.z - rear * state.s, d.at);
  stopAt(d, way);
}
// They stop at the end of every leg but the last one on the way out.
function stopAt(d: Driver, way: Way) {
  const v = d.visit!, last = d.leg === d.legs!.length - 1;
  if (v.doing === CAR.leave && last) d.call = undefined;
  else d.call = { at: endOf(way), since: Infinity, until: last ? Infinity : 0, stay: last ? 0 : 0.4 + 0.7 * chance(d) };
}

// Whoever stands before the turn while the driveway is taken holds up everybody behind
// them. After a minute or so they have had enough and drive on. So does whoever comes to
// the turn and is still in the wrong lane, because nobody has let them over.
const PATIENT = 45, NEAR = 8;
export function fedUp(d: Driver) {
  const gate = d.way.gates[d.gate];
  return d.visit?.doing === CAR.come && !!d.legs && d.leg === 0 && !d.broken && gate?.way === free && gate.hold - d.at - d.nose < NEAR + 4 && !d.going &&
    (Math.abs(d.off - d.lane) > 1.6 || (d.stood > PATIENT * (2 - d.nerve) && gate.hold - d.at - d.nose < NEAR));
}

// Whether they get no further on the way that they found: another one then.
function lost(d: Driver) {
  const { way, call } = d, v = d.visit!, gate = way.gates[d.gate], i = Math.max(0, Math.min(way.count - 1, Math.round(d.at / way.step)));
  if (d.broken || way.pace[i] >= 6) return false;
  // Not on the road: before they have turned in, or after they have come out.
  if (v.doing === CAR.come ? !!gate : d.gate > 0) return false;
  // Whoever touches something there backs off it first, and then looks for a way round it.
  if (d.back > 0) v.bumped = true;
  else if (v.bumped) return true;
  return d.stood >= 5 && d.ahead.gap >= 5 && !(gate && gate.hold - d.at - d.nose < 3) && !(call && call.since < Infinity);
}

// They stand still while they think.
function ponder(d: Driver, v: Visit) {
  v.lost = true;
  v.bumped = false;
  v.again = v.tries = 0;
  d.call = { at: d.at, since: Infinity, until: Infinity, stay: 0 };
}

export class Visits {
  private readonly planner = new Planner();
  // How often somebody has set off in each of the yards. A way that was found before the
  // last time is worth nothing.
  private readonly stirs = new Map<Yard, number>();
  // Those who are after a place, or in one.
  readonly live: Visit[] = [];

  begin() {
    this.live.length = 0;
    this.stirs.clear();
    this.planner.busy = undefined;
  }

  isFree(bay: Bay, crowd: Crowd) {
    const { live } = this;
    for (let i = 0; i < live.length; i++) if (live[i].bay === bay) return false;
    for (let i = 0; i < crowd.count; i++) if (crowd.who[i].kind !== 'walker' && Math.hypot(crowd.x[i] - bay.x, crowd.z[i] - bay.z) < 2.2) return false;
    return true;
  }
  send(d: Driver, v: Visit, bay: Bay) {
    v.bay = bay;
    v.doing = CAR.come;
    v.tries = v.again = 0;
    d.visit = v;
    this.live.push(v);
  }
  // A car that somebody has left there before anybody looked.
  park(key: string, bay: Bay, paint: number, seed: number) {
    const make = chassis(paint), c = Math.cos(bay.angle), s = Math.sin(bay.angle), draft = new Draft();
    for (let u = -6; u <= OVER; u += FINE) draft.add(bay.x + (u - make.rear) * c, bay.z + (u - make.rear) * s, SLOW);
    const way = pave('in ' + bay.yard.name + bay.index, draft.row, FINE), d = createDriver(key, make, way, seed, 0), v = (d.visit = createVisit(d));
    d.bias = 0;
    onto(d, way, endOf(way), 0);
    d.off = d.aim = 0;
    d.legs = [way];
    d.call = { at: endOf(way), since: -Infinity, until: Infinity, stay: 0 };
    v.bay = bay;
    v.doing = CAR.there;
    v.stands = true;
    this.live.push(v);
    return d;
  }

  // Whether the ground of a yard is somebody's to move about on: one at a time.
  private clear(v: Visit) {
    const { live } = this;
    for (let i = 0; i < live.length; i++) {
      const o = live[i];
      if (o !== v && o.bay?.yard === v.bay!.yard && o.driver.legs && (o.doing === CAR.come || o.doing === CAR.leave) && !o.stands) return false;
    }
    return true;
  }
  private stirred(v: Visit) {
    return (this.stirs.get(v.bay!.yard) ?? 0) !== v.seen;
  }
  // They have thought better of it, or it did not work out.
  private cancel(v: Visit) {
    if (this.planner.busy === v) this.planner.busy = undefined;
    v.bay = v.plan = undefined;
    v.errand = -1;
    v.doing = CAR.ride;
    v.stands = v.lost = v.bumped = false;
    v.asked = v.driver.at + 60;
  }

  update(time: number, crowd: Crowd) {
    const { live, planner } = this;
    let n = 0;
    for (let i = 0; i < live.length; i++) {
      const v = live[i];
      if (v.driver.gone) this.cancel(v);
      else this.act(v, time, crowd);
      if (v.bay) live[n++] = v;
    }
    live.length = n;
    // So many thoughts a frame, for everybody together.
    if (planner.busy && planner.step(THOUGHTS)) {
      const v = planner.busy as Visit;
      planner.busy = undefined;
      this.answer(v, planner.found, time);
    }
  }

  private act(v: Visit, time: number, crowd: Crowd) {
    const { planner } = this, d = v.driver, bay = v.bay!, o = d.state;
    if (v.doing === CAR.come) {
      if (d.legs) {
        const { call } = d;
        if (fedUp(d)) giveUp(d);
        else if (lost(d)) {
          // It does not fit after all. Out again, from where they stand.
          v.doing = CAR.leave;
          ponder(d, v);
        }
        else if (d.leg === d.legs.length - 1 && call && call.since < Infinity) {
          v.doing = CAR.there;
          v.stands = true;
        }
        return;
      }
      // Something has taken them off their way: a blow, or somebody who would not let them in.
      if (v.tries < 0 || d.chased > 0) return this.cancel(v);
      const list = passing(d.way);
      const near = nextLink(d, bay.yard), far = near < 0 ? -1 : list[2 * bay.yard.links[near].index] - d.at;
      const gate = d.way.gates[d.gate], lights = !!gate && gate.line < d.at + far;
      if (v.plan && !d.broken) {
        // Across the junction they go like everybody else, and only then their own way, once
        // nobody else is on the move there.
        if (far < 5) return this.cancel(v);
        if (lights || !this.clear(v)) return;
        const { plan } = v;
        v.plan = undefined;
        if (!this.stirred(v)) return this.answer(v, plan, time);
      }
      if (far < 22 || d.broken) return this.cancel(v);
      // They think about it while they wait at the lights.
      if (far > 95 || planner.busy || time < v.again || !this.clear(v)) return;
      this.look(v, bay.x, bay.z, bay.angle, crowd, o);
    } else if (v.doing === CAR.leave) {
      if (d.legs && !v.stands && !v.lost) {
        if (lost(d)) ponder(d, v);
        // Out on the road again, and it is a journey like any other.
        if (d.leg === d.legs.length - 1 && d.at > (d.way.gates[0]?.clear ?? 20) + 8) {
          d.legs = undefined;
          d.leg = 0;
          this.cancel(v);
        } else if (!d.legs.length) this.cancel(v);
      } else if (!d.legs) this.cancel(v);
      else if (!planner.busy && time >= v.again && o && !d.broken && this.clear(v)) this.look(v, o.x, o.z, o.angle, crowd, o);
    }
  }
  private look(v: Visit, x: number, z: number, angle: number, crowd: Crowd, o: ObjectState | undefined) {
    const { make } = v.driver, c = Math.cos(angle), s = Math.sin(angle);
    const { yard } = v.bay!, into = v.doing === CAR.come;
    v.seen = this.stirs.get(yard) ?? 0;
    // On the way in it is the road they are on. On the way out, whichever they like.
    this.planner.first = into ? Math.max(0, nextLink(v.driver, yard)) : Math.floor(chance(v.driver) * yard.links.length);
    this.planner.only = into;
    this.planner.begin(v, yard, make, x - make.rear * c, z - make.rear * s, angle, into, crowd, o);
  }
  private answer(v: Visit, plan: Plan | undefined, time: number) {
    const d = v.driver, bay = v.bay;
    if (!bay || d.gone) return;
    if (plan && v.doing === CAR.come) {
      const gate = d.way.gates[d.gate];
      if (gate && gate.line < d.at + 95 && gate.line < passing(d.way)[2 * plan.link.index]) {
        v.plan = plan;
        return;
      }
    }
    // Somebody else has set off meanwhile.
    if (this.stirred(v) || !this.clear(v)) {
      v.again = time + 1;
      return;
    }
    const legs = plan && (v.doing === CAR.come ? waysIn(d, plan, bay) : v.doing === CAR.leave ? waysOut(d, plan, bay) : undefined);
    if (!legs) {
      // Later perhaps, when somebody has got out of the way.
      v.tries++;
      v.again = time + 1.5;
      if (v.doing === CAR.come && v.tries > 2) this.cancel(v);
      else if (v.lost && v.tries > 3) {
        // There is none from here. They go on with the old one, for a little.
        v.lost = false;
        stopAt(d, d.way);
      }
      return;
    }
    d.legs = legs;
    this.stirs.set(bay.yard, v.seen + 1);
    // However long they have stood here, it was not because they could not get on.
    d.stood = d.stuck = 0;
    if (v.doing === CAR.leave) {
      d.leg = -1;
      v.stands = v.lost = false;
      nextLeg(d);
      return;
    }
    v.tries = -1;
    d.leg = 0;
    // Where they are on the new way, which runs along the lane that they need.
    const off = passing(d.way)[2 * plan!.link.index + 1], lane = d.lane - off, aim = d.aim - off, place = d.off - off;
    const i = Math.round(d.at / d.way.step), x = d.way.x[i] - off * d.way.s[i], z = d.way.z[i] + off * d.way.c[i];
    onto(d, legs[0], reach(legs[0], x, z, 0, 40), lane);
    d.off = place;
    d.aim = aim;
    stopAt(d, legs[0]);
  }
}
const THOUGHTS = 45;
