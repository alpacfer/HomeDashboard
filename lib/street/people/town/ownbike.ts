// On to a bicycle of one's own and off it, in the drive or by the stand at the Lidl. Somebody
// walks up to it, takes it by the bar or by the saddle, and stays with it while it is pushed out
// or turned round, until they sit on it; and the same the other way about. Where it goes and how
// it gets there is lib/street/physics/bikes/cycles.ts.
import type { Cycle } from '@/lib/street/physics/bikes/cycles';
import { ON, type StreetPhysics } from '@/lib/street/physics';
import { stand } from '@/lib/street/town/carpark';
import { POSE } from '@/lib/street/who';
import { lead } from '../doors';
import { DO, type Person } from '../person';
import { places } from '../places';
import type { Stroll } from './owncar';

// How far from the middle of it they stand beside it, and behind it in the row between the others.
const ARM = 0.42, BEHIND = 1.12;
// How near it has to be to where it is going to stand, and how long they try to get it there.
const STANDS = 0.03, PATIENT = 9;
// Round the end of the row, for whoever comes from the door of the shop.
const CLEAR = { x: stand.x - 1.5, z: stand.z - 0.9 };
// And past its front wheels, for whoever has found no room in it and has left theirs beyond it.
const PAST = [{ x: stand.x + 4.4, z: stand.z + 2.8 }, { x: stand.x + 5.4, z: stand.z - 0.9 }] as const;

// With a hand on it, wherever it is by now.
function hold(p: Person, { rider: d }: Cycle, dt: number) {
  const o = d.state!, spot = d.spot;
  if (spot?.kind === 'rack' && Math.hypot(o.x - spot.stopX, o.z - spot.stopZ) > 0.5) {
    lead(p, o.x - BEHIND * o.c, o.z - BEHIND * o.s, 1, dt, o.angle);
    return;
  }
  const dx = p.x - o.x, dz = p.z - o.z, far = Math.max(0.01, Math.hypot(dx, dz));
  if (far < ARM + 0.05) p.phase = 1;
  lead(p, o.x + (dx / far) * ARM, o.z + (dz / far) * ARM, p.phase ? 0.6 : 0.9, dt, p.phase ? o.angle : undefined);
}

// The way over the ground to it from where one leaves the net, or from it back to there.
export function goOver(p: Person, { at, rider: { spot } }: Cycle, way: Stroll, into: boolean, drive: number, time: number) {
  way.count = way.next = 0;
  way.into = into;
  const put = (x: number, z: number) => {
    const next = way.by[way.count++];
    next.x = x;
    next.z = z;
  };
  if (spot?.kind === 'rack') put(CLEAR.x, CLEAR.z);
  else if (at === 'lidl') for (let i = 0; i < 2; i++) put(PAST[into ? i : 1 - i].x, PAST[into ? i : 1 - i].z);
  if (into) put(spot!.footX, spot!.footZ);
  else if (at === 'home') put(places[drive].x, places[drive].z);
  if (!way.count) return false;
  p.state = DO.roam;
  p.since = time;
  p.stuck = p.hug = 0;
  return true;
}

// Whether somebody else is about behind the row: there is room for one at a time. `list` is
// everybody, and after a while nobody waits any longer.
const ROW = { x: stand.x + 2, z: stand.z - 0.9 }, ABOUT = 4.2, WAITS = 45;
export function waits(p: Person, { at }: Cycle, list: readonly Person[], time: number) {
  if (at !== 'lidl' || time - p.since > WAITS) return false;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (o === p || Math.hypot(o.x - ROW.x, o.z - ROW.z) > ABOUT) continue;
    if (o.state !== DO.dismount && o.state !== DO.roam && !(o.state === DO.mount && o.goal < 0)) continue;
    p.speed = 0;
    p.pose = POSE.stand;
    return true;
  }
  return false;
}

// They have stopped, and stand beside it from now on.
export function alight(p: Person, cycle: Cycle, time: number) {
  const { rider: d } = cycle, o = d.state!, spot = d.spot!, dx = spot.footX - o.x, dz = spot.footZ - o.z, far = Math.max(0.01, Math.hypot(dx, dz));
  d.afoot = true;
  p.x = p.body.x = o.x + (dx / far) * 0.2;
  p.z = p.body.z = o.z + (dz / far) * 0.2;
  p.facing = o.angle;
  p.vx = p.vz = p.speed = 0;
  p.state = DO.dismount;
  p.phase = 0;
  p.since = time;
  p.body.ownerOf = d.key;
}
// Pushes it to where it is going to stand, and steps away from it. Returns whether they have.
export function leave(p: Person, cycle: Cycle, time: number, dt: number) {
  const { rider: { state: o, spot } } = cycle;
  if (!o || !spot) return true;
  if (p.phase < 2) {
    hold(p, cycle, dt);
    if (Math.hypot(o.x - spot.x, o.z - spot.z) > STANDS && time - p.since < PATIENT) return false;
    p.phase = 2;
  }
  return lead(p, spot.footX, spot.footZ, 0.9, dt);
}

// Up to it, a hand on it, and off to `to`. Returns whether they sit on it.
export function ride(p: Person, cycle: Cycle, to: Cycle['to'], physics: StreetPhysics, dt: number) {
  const { rider: d } = cycle, { cycles } = physics.riders;
  p.body.ownerOf = d.key;
  if (d.state && d.afoot) hold(p, cycle, dt);
  if (d.doing === ON.away) {
    const o = d.state, near = !o || Math.hypot(p.x - o.x, p.z - o.z) < BEHIND + 0.1;
    // There is room for one at a time to get out of the row.
    if (!near || (cycle.at === 'lidl' && cycles.isBusy(cycle))) return false;
    d.load = p.load;
    cycles.go(cycle, to);
  }
  if (d.afoot) return false;
  p.phase = 0;
  p.body.ownerOf = undefined;
  p.goal = -1;
  p.state = DO.away;
  return true;
}
