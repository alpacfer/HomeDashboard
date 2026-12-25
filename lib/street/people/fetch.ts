// What has fallen off a lorry and lies in the road does not stay there. Whoever is
// nearest, out walking or behind one of the doors, comes and gets it: to the kerb,
// out between two cars, back with a crate in both arms, and off to a shop with it.
import type { Pose } from '@/lib/street/traffic';
import { POSE, isChild } from '@/lib/street/who';
import { clearLine } from './crossing';
import { nodes } from './paths';
import { DO, type Person } from './person';
import { places, spills, type Place } from './places';
import type { Scene } from './scene';
import { besides, headFor, legOf } from './way';

// Something to be fetched, who has gone for it, what they had in hand already, and
// since when they have it.
export type Loose = { load: Pose & { key: string }; since: number; worker?: Person; had?: number; carried?: number };

// How far they come for it, what it is worth to be out already, in metres on foot, and
// how long they try before they leave it to somebody else, in seconds. After a while
// they come from further off, by so many metres a second, and whoever has only been
// looking into a window goes as well, or has a bag in hand, which they keep.
const NEAR = 130, INDOORS = 6, TRIES = 20, LONG = 15, WIDER = 4;
// How long it takes to pick something up, how much of that they are bent over it, and
// how fast they walk with it.
export const LIFT = 0.9;
const BENT = 0.6;
export const LADEN = 1.2;
const AT_KERB = 0, OUT = 1, LIFTING = 2, WAITING = 3, BACK = 4;

// Whether they have it in their arms.
export const laden = (p: Person) => p.load === POSE.crate;
// How far it is on its way from the ground into their arms, from 0 to 1: they get hold
// of it first.
export const lifted = (seconds: number) => {
  const u = Math.max(0, Math.min(1, seconds / LIFT / 0.8 - 0.25));
  return u * u * (3 - 2 * u);
};
// Whether they are still bent over it.
export const heaves = (p: Person, time: number) => p.state === DO.fetch && p.phase === LIFTING && time - p.since < LIFT * BENT;

// The kerb on this side of the motorway.
export const spillAt = (x: number) => places[x < 20 ? spills[0] : spills[1]];
const sameSide = (a: number, b: number) => a < 20 === b < 20;

// Finds somebody for each thing that nobody has gone for yet: on one side of the
// motorway and then on the other. How far everybody has to come is looked up once for
// a side, and not for each of five crates.
export function askAround(people: readonly Person[], scene: Scene) {
  askOn(0, people, scene);
  askOn(40, people, scene);
}
function askOn(side: number, people: readonly Person[], { loose, time, router }: Scene) {
  let far: Float64Array | undefined;
  for (const thing of loose.values()) {
    const { x } = thing.load;
    if (thing.worker || !sameSide(x, side)) continue;
    far ??= router.distances(spillAt(x).node, time);
    const late = Math.max(0, time - thing.since - LONG);
    let best: Person | undefined, least = NEAR + WIDER * late;
    for (let i = 0; i < people.length; i++) {
      const p = people[i], indoors = p.state === DO.inside && p.goal >= 0;
      // Nor whoever has a bicycle or a car waiting: they would ride off with it.
      if (p.task || p.rides || p.leader >= 0 || p.follower >= 0 || isChild(p.who) || p.shy > time) continue;
      if (p.load && !(late > 0 && p.load === POSE.bag)) continue;
      const idles = late > 0 && p.state === DO.visit && p.goal >= 0 && p.pose !== POSE.sit && p.pose !== POSE.eat;
      if (!indoors && !idles && (p.state !== DO.walk || legOf(p)?.way !== 'walk')) continue;
      const at = indoors ? places[p.goal] : p, node = indoors || idles ? places[p.goal].node : p.route[p.leg + 1];
      if (!sameSide(at.x, x)) continue;
      const gap = far[node] + Math.hypot(at.x - nodes[node].x, at.z - nodes[node].z) + (indoors ? INDOORS : 0);
      if (gap >= least) continue;
      least = gap;
      best = p;
    }
    if (!best) continue;
    thing.worker = best;
    thing.had = best.load;
    best.task = thing;
    best.sociable = Math.max(best.sociable, time + 60);
    if (best.state === DO.visit) best.until = time;
  }
}

// Gives it up, or has brought it where it belongs.
export function letBe(p: Person, scene: Scene, done = false) {
  const { task } = p;
  if (!task) return;
  if (done) scene.loose.delete(task.load.key);
  // Whoever comes for it next has still to pick it up.
  else if (task.worker === p) task.worker = task.carried = undefined;
  p.task = undefined;
  // Whoever has brought one may go for another.
  if (!done) p.shy = scene.time + 40;
  p.load = task.had ?? POSE.walk;
}

// Where to take it: the nearest shop, or their own door if that is nearer.
export function shelf(p: Person) {
  let best = p.home, least = Infinity;
  for (let i = 0; i < places.length; i++) {
    const place = places[i];
    if (place.kind !== 'door' || !(place.offers.goods || i === p.home) || !sameSide(place.x, p.x)) continue;
    const far = Math.hypot(place.x - p.x, place.z - p.z);
    if (far >= least) continue;
    least = far;
    best = i;
  }
  return best;
}

export function begin(p: Person, scene: Scene) {
  p.state = DO.fetch;
  go(p, AT_KERB, scene.time);
}
function go(p: Person, phase: number, time: number) {
  p.phase = phase;
  p.since = time;
  p.stuck = 0;
}

// One frame of it. Returns true as soon as they are back on the pavement, with or
// without what they came for.
export function fetch(p: Person, kerb: Place, scene: Scene) {
  const { time, vehicles } = scene, { load } = p.task!, waited = time - p.since;
  switch (p.phase) {
    case AT_KERB:
      p.speed = 0;
      p.pose = POSE.look;
      p.facing = Math.atan2(load.z - p.z, load.x - p.x);
      if (!clearLine(p.x, p.z, load.x, load.z, 1.5, vehicles, waited > 8 ? 0.4 : 1.2)) return false;
      if (!besides(load, p, 0.86, scene, load.key, undefined, spot)) return waited > TRIES;
      p.spotX = spot.x;
      p.spotZ = spot.z;
      go(p, OUT, time);
      return false;
    case OUT: {
      const gap = headFor(p, p.spotX, p.spotZ, 1.6, scene);
      // Somebody has driven into it, or stands in the way.
      if (waited > TRIES || Math.hypot(p.spotX - load.x, p.spotZ - load.z) > 1.8) go(p, WAITING, time);
      else if (gap < 0.3 || (p.stuck > 1 && Math.hypot(load.x - p.x, load.z - p.z) < 1.4)) {
        p.speed = 0;
        p.facing = Math.atan2(load.z - p.z, load.x - p.x);
        p.task!.carried = time;
        p.load = POSE.crate;
        go(p, LIFTING, time);
      }
      return false;
    }
    case LIFTING:
      p.speed = 0;
      if (waited > LIFT) go(p, WAITING, time);
      return false;
    case WAITING:
      p.speed = 0;
      if (waited > 6 || clearLine(p.x, p.z, kerb.x, kerb.z, LADEN, vehicles, 1)) go(p, BACK, time);
      return false;
    default:
      return headFor(p, kerb.x, kerb.z, laden(p) ? LADEN : p.pace, scene) < 0.5 || waited > TRIES;
  }
}
const spot: Pose = { x: 0, z: 0, angle: 0 };
