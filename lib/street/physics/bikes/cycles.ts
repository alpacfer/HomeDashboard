// Bicycles that belong to somebody who lives here, and who rides one to the Lidl and home again.
// Between two rides it stands where they have left it: anywhere in their drive, the one time
// here and the next time there, or in one of the free places of the stand by the shop. How they
// get off the track and into it is ./errand, like for everybody else who rides; here is only
// where they want to go. Who they are, and when they feel like it, is up to lib/street/people.
import { townBlocks } from '@/lib/street/people/town/blocks';
import { racks } from '@/lib/street/town/carpark';
import { DRIVE, type Home } from '@/lib/street/town/homes';
import { now, wrap, type ObjectState } from '../body';
import { groundOf, type Box } from '../cars/ground';
import { change, leaveAt, sendTo, takeBack } from './errand';
import { passing, spots, type Spot } from './parking';
import { ON, chance, createCyclist, type Cyclist } from './rider';
import { GROUND, rideHome, rideOut, squareBack, squareOut } from './rides';
import { STEP, choices, type Track } from './tracks';

export type Goal = 'lidl' | 'home';
export type Cycle = {
  readonly key: string; readonly rider: Cyclist;
  // Whose drive it stands in, for those who live out here. The others come from the square.
  readonly home: Home | undefined;
  // The way there, and the way back, which depends on where it stands.
  readonly out: Track; back: Track;
  // Where it stands, or where it was last, and where they ride.
  at: Goal; to: Goal;
};

// Somebody walks up to it from behind, or from the side where there is room.
const BEHIND = 1.35, FOOT = 0.75;
const place = (kind: Spot['kind'], x: number, z: number, angle: number, things: readonly Box[], more: Partial<Spot>): Spot => ({
  index: -1, kind, line: 'east', x, z, angle: wrap(angle), lean: 0, stopX: x, stopZ: z,
  footX: x - BEHIND * Math.cos(angle), footZ: z - BEHIND * Math.sin(angle), things, ...more,
});
const beside = (x: number, z: number, reach: number) => townBlocks.filter((b) => Math.hypot(b.x - x, b.z - z) < reach);
// The places in the stand that are not always taken. They get off behind it and push it in between
// the others.
const LIFTS = 1.9;
export const stand: readonly Spot[] = racks.filter((rack) => !rack.stays).map(({ x, z, angle }) =>
  place('rack', x, z, angle, beside(x, z, 9), { stopX: x - LIFTS * Math.cos(angle), stopZ: z - LIFTS * Math.sin(angle) }));

// When it is full, there is room on the ground beside the way there. They push it in from there,
// and out again to where they turn it round, which has to be clear of the others.
const APART = 1.5, OFF = 2.2, ASLANT = -2;
export const floor: readonly Spot[] = [0, 1, 2].map((i) => {
  const stopX = GROUND.x - APART * i, stopZ = GROUND.z - 0.4, x = stopX + OFF * Math.cos(ASLANT), z = stopZ + OFF * Math.sin(ASLANT);
  return place('wall', x, z, ASLANT, beside(x, z, 9), { stopX, stopZ, turns: 0 });
});
// How far before the end of the way they look for one, how far before it they wait if they do not
// get there, since from there they still get round into it, and after how many seconds they have had enough of that.
const SEEN = 60, WAITS = 7, NEAR = 2.9, LONG = 40;
// For whoever goes back to the square: so many metres of Ellegårdsvej are left then.
const LEFT = 700;
// On along another way that runs where they ride. Returns whether it does.
function goesOn(d: Cyclist, o: ObjectState, way: Track) {
  let best = 0, least = 4;
  for (let i = 0; i < way.count; i++) {
    const far = (way.x[i] - o.x) ** 2 + (way.z[i] - o.z) ** 2;
    if (far >= least || way.c[i] * o.c + way.s[i] * o.s < 0.7) continue;
    least = far;
    best = i;
  }
  if (!best) return false;
  change(d, o, way, best * STEP);
  return true;
}
// The ways out of the square that lead there.
const west = () => [choices.west[0].way(), choices.south[1].way()];
export const westwards = (spot: Spot) => west().find((way) => passing(way, spot) > 20);
// And of those in from there the one that comes by a place near (x, z), where they live.
function homewards({ x, z }: { x: number; z: number }) {
  let best = choices.east[0].way(), least = Infinity;
  for (const { way } of choices.east) for (const spot of spots) {
    const far = Math.hypot(spot.footX - x, spot.footZ - z);
    if (far >= least || passing(way(), spot) < 0) continue;
    least = far;
    best = way();
  }
  return best;
}

// Somewhere in their drive, a little to one side and not quite straight. They stop in the middle
// of it and push it over. When they go they turn it round by hand.
export function atHome(d: Cyclist, home: Home): Spot {
  const { drive: { x, z, angle, length } } = home, c = Math.cos(angle), s = Math.sin(angle);
  const u = 1.7 + (length - 3.1) * chance(d), v = (chance(d) - 0.5) * (DRIVE - 1.7), stopX = x + u * c, stopZ = z + u * s;
  const px = stopX - v * s, pz = stopZ + v * c, side = v > 0 ? -1 : 1;
  return place('wall', px, pz, angle + 0.3 * (chance(d) - 0.5), groundOf(home).things, { stopX, stopZ, turns: wrap(angle + Math.PI), footX: px - side * FOOT * s, footZ: pz + side * FOOT * c });
}
// Right here, since there is no getting any further.
const here = ({ x, z, angle }: ObjectState) => place('wall', x, z, angle, [], {});

export class Cycles {
  readonly list: Cycle[] = [];

  // Somebody's own, in front of their house. `key` is its name.
  own(key: string, look: number, seed: number, home: Home) {
    const out = rideOut(home), rider = createCyclist(key, out, seed, 0), cycle: Cycle = { key, rider, home, out, back: rideHome(home), at: 'home', to: 'home' };
    rider.look = look;
    rider.cycle = cycle;
    leaveAt(rider, atHome(rider, home), out);
    this.list.push(cycle);
    return cycle;
  }
  // Somebody who has come out of the square and rides along Ellegårdsvej wants to go to the Lidl.
  // Returns nothing as long as they are not there yet.
  adopt(d: Cyclist): Cycle | undefined {
    const o = d.state, out = squareOut();
    if (!o || d.cycle || d.doing !== ON.ride || d.at < d.way.ends + 6 || !goesOn(d, o, out)) return undefined;
    const cycle: Cycle = { key: d.key, rider: d, home: undefined, out, back: squareBack(), at: 'home', to: 'lidl' };
    d.cycle = cycle;
    this.list.push(cycle);
    return cycle;
  }
  // And when they are on their way back along it they are riders like the others again, on the way
  // to `door` if that is where they live.
  drop(cycle: Cycle, door?: { x: number; z: number }) {
    const { rider: d } = cycle, o = d.state, on = d.doing === ON.ride && d.way === cycle.back && d.at > (d.way.count - 1) * STEP - LEFT;
    if (!d.gone && !(on && o && goesOn(d, o, door ? homewards(door) : choices.east[0].way()))) return false;
    this.list.splice(this.list.indexOf(cycle), 1);
    d.cycle = undefined;
    return true;
  }
  // At the stand there is room for one at a time to get in or out. The next one waits, with a hand
  // on their own or a little way off.
  isBusy(cycle: Cycle) {
    for (let i = 0; i < this.list.length; i++) {
      const other = this.list[i], { doing } = other.rider;
      if (other !== cycle && doing !== ON.ride && doing !== ON.away && (doing === ON.fetch || doing === ON.leave ? other.at : other.to) === 'lidl') return true;
    }
    return false;
  }
  // Somebody has a hand on it, and wants to go there.
  go(cycle: Cycle, to: Goal) {
    const { rider } = cycle;
    cycle.to = to;
    if (to === 'home') {
      const ground = floor.includes(rider.spot!);
      cycle.back = cycle.home ? rideHome(cycle.home, ground) : squareBack(ground);
    }
    rider.plan = to === 'lidl' ? cycle.out : cycle.back;
    takeBack(rider);
  }
  // Once they are on their way they look out for a place. If there is none where the way ends,
  // or no getting there, they leave it where they are.
  step(isFree: (spot: Spot) => boolean) {
    for (let i = 0; i < this.list.length; i++) {
      const cycle = this.list[i], { rider: d, home, to } = cycle;
      if (d.doing === ON.away || d.doing === ON.park) {
        cycle.at = to;
        continue;
      }
      if (d.doing !== ON.ride) continue;
      const end = (d.way.count - 1) * STEP;
      // Up to where they can still turn off to it, and there they wait until nobody is in the way.
      d.until = d.spot ? Math.max(d.at, passing(d.way, d.spot) - (to === 'lidl' ? WAITS : NEAR)) : end - 1;
      if (!d.state || end - d.at > SEEN || d.way !== (to === 'lidl' ? cycle.out : cycle.back) || (to === 'home' && !home)) continue;
      const waited = d.at > d.until - 1.5 ? d.stood : 0;
      if (to === 'lidl' && d.spot && this.isBusy(cycle)) d.ponder = 0.4;
      if (waited > LONG) {
        d.spot = here(d.state);
        d.doing = ON.park;
        d.wake = 0.7;
      } else if (!d.spot || (waited > 5 && (d.looks -= now.dt) < 0)) {
        d.looks = 5;
        const spot = to === 'home' ? atHome(d, home!) : any(stand, isFree, chance(d)) ?? any(floor, isFree, chance(d));
        if (spot && passing(d.way, spot) > d.at + 2) sendTo(d, spot);
      }
    }
  }
}
function any(spots: readonly Spot[], isFree: (spot: Spot) => boolean, luck: number) {
  const first = Math.floor(luck * spots.length);
  for (let k = 0; k < spots.length; k++) {
    const spot = spots[(first + k) % spots.length];
    if (isFree(spot)) return spot;
  }
  return undefined;
}
// What they are at, for whoever wants to know.
export const underWay = ({ rider: { doing } }: Cycle) => doing !== ON.away && doing !== ON.fetch;
export const comesTo = ({ rider: { doing, spot, at, exit } }: Cycle) => doing === ON.arrive || doing === ON.park || (doing === ON.ride && !!spot && at > exit - 12);
