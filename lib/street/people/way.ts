// How somebody follows their way over the net: leg after leg, a little to the right
// of its middle, round what is there, and by another way if it does not go on.
import { clear, green, isLit, seen } from './crossing';
import { linkBetween, links, nodes } from './paths';
import { away } from './ground';
import { DO, type Person } from './person';
import { places } from './places';
import type { Scene } from './scene';
import type { Pose } from '@/lib/street/traffic';
import { APART, bend, beyond, corner, look, roomAt, step, taken, way, type Stepper } from './steer';

// Whoever is on foot, and what they see of the street: somebody who lives here, or one
// of those who come to help (lib/street/services/crew.ts).
export type Walker = Stepper & Pick<Person, 'body' | 'speed' | 'thinkAt' | 'turnAt' | 'stuck'>;
export type Around = Pick<Scene, 'time' | 'dt' | 'ground' | 'vehicles' | 'crowd'>;

// How far ahead they look for where to go, how near is near enough, and how often
// they make up their mind about the next step, in metres and seconds.
// How much of a turn they make each time.
const AHEAD = 2.2, THERE = 0.42, OFTEN = 0.09, TURNS = 0.5;
const at = { x: 0, z: 0, u: 1, w: 0, on: 0, off: 0, length: 1 };

// The leg from the node `leg` of their way to the next.
export const legOf = (p: Person, leg = p.leg) =>
  leg + 1 < p.count ? links[linkBetween(p.route[leg], p.route[leg + 1])] : undefined;
function measure(p: Person) {
  const a = nodes[p.route[p.leg]], b = nodes[p.route[p.leg + 1]];
  at.length = Math.hypot(b.x - a.x, b.z - a.z);
  at.u = (b.x - a.x) / at.length;
  at.w = (b.z - a.z) / at.length;
  at.on = (p.x - a.x) * at.u + (p.z - a.z) * at.w;
  at.off = (p.z - a.z) * at.u - (p.x - a.x) * at.w;
}
// How far it still is, along the way.
export function remaining(p: Person) {
  const place = places[p.goal];
  if (p.leg + 1 >= p.count) return Math.hypot(place.x - p.x, place.z - p.z);
  measure(p);
  return p.rest[p.leg] + at.length - at.on;
}

// Finds the way to a place. Returns whether there is one.
export function setOut(p: Person, goal: number, scene: Scene, from: number) {
  const place = places[goal];
  const count = scene.router.find(from, place.node, p.route, scene.time, p.taste);
  if (!count) return false;
  p.goal = goal;
  p.count = count;
  p.leg = 0;
  p.state = DO.walk;
  p.since = scene.time;
  p.stuck = p.hug = p.tries = 0;
  p.near = Infinity;
  p.nearAt = scene.time;
  p.rest[count - 1] = p.rest[Math.max(0, count - 2)] = Math.hypot(place.x - nodes[place.node].x, place.z - nodes[place.node].z);
  for (let i = count - 3; i >= 0; i--) p.rest[i] = p.rest[i + 1] + legOf(p, i + 1)!.length;
  return true;
}

// A place to stand at the kerb: beside the others who wait there.
function kerb(p: Person, scene: Scene) {
  const a = nodes[p.route[p.leg]], b = nodes[p.route[p.leg + 1]], length = Math.hypot(b.x - a.x, b.z - a.z);
  const u = (b.x - a.x) / length, w = (b.z - a.z) / length;
  const right = (p.z - a.z) * u - (p.x - a.x) * w > 0 ? 1 : -1;
  for (let i = 0; i < 10; i++) {
    const side = right * (i % 5 & 1 ? 1 : -1) * Math.ceil((i % 5) / 2) * 0.72, back = 0.1 + 0.8 * Math.floor(i / 5);
    const x = a.x - u * back - w * side, z = a.z - w * back + u * side;
    if (i < 9 && taken(x, z, 0.64, scene.ground, scene.crowd, p)) continue;
    p.spotX = x;
    p.spotZ = z;
    break;
  }
  p.state = DO.kerb;
  p.since = scene.time;
  p.facing = Math.atan2(w, u);
}

// Whether they can cross the next leg now, as far as they can see from the kerb.
export function mayCross(p: Person, scene: Scene) {
  if (p.held) return false;
  const link = legOf(p)!, from = p.route[p.leg], pace = Math.max(1.35, p.pace);
  if (link.lights && isLit(link.lights, scene.darkWest, scene.darkEast)) {
    const left = green(link.lights, scene.lights);
    // It takes a moment to see that it is green, and some do not wait for that.
    if (left > 0) return left < seen(link.lights) - p.nerve * 1.1 || p.nerve > 0.7;
    // Over the wide roads of the town nobody goes on red.
    return !('crossing' in link.lights) && p.nerve > 0.86 && p.follower < 0 && p.leader < 0 && scene.time - p.since > 9 && clear(link, from, 1.7, scene.vehicles, 4);
  }
  return clear(link, from, pace, scene.vehicles, scene.time - p.since > 25 ? 0.7 : 1.3 + 0.7 * (1 - p.nerve));
}

// Heads for a point, past whatever is there. On the way to somewhere else, along
// (u, w), any point beyond will do as well.
export function headFor(p: Walker, x: number, z: number, pace: number, scene: Around, u = 0, w = 0) {
  let gap = Math.hypot(x - p.x, z - p.z);
  p.thinkAt -= scene.dt;
  if (gap < 0.06) {
    p.speed = 0;
    return gap;
  }
  if (p.thinkAt <= 0) {
    p.thinkAt = OFTEN;
    look(p, scene.ground, scene.vehicles, scene.crowd, undefined, p.body.key);
    const more = u || w ? beyond(x, z, u, w) : 0;
    if (more) {
      x += u * more;
      z += w * more;
      gap = Math.hypot(x - p.x, z - p.z);
    }
    // Round the corner of what is in between, if anything is.
    const far = corner(p, x, z, gap);
    step(p, bend.x, bend.z, Math.max(0.6, pace), far);
    p.speed = pace * way.share;
    // To and fro looks lost. After turning back they stay with it, or stand.
    const back = way.x * p.aimX + way.z * p.aimZ < -0.2;
    if (back && scene.time < p.turnAt) p.speed = 0;
    else if (back && p.speed) p.turnAt = scene.time + 1.7;
    if (p.speed) {
      // Two ways that are as good as each other take turns. Their feet go in between.
      const share = back ? 1 : TURNS, turnX = p.aimX + (way.x - p.aimX) * share, turnZ = p.aimZ + (way.z - p.aimZ) * share;
      const length = Math.hypot(turnX, turnZ);
      p.aimX = turnX / length;
      p.aimZ = turnZ / length;
    }
  }
  if (gap < 0.5) p.speed = Math.min(p.speed, 0.35 + gap * 1.6);
  const speed = Math.hypot(p.vx, p.vz), held = p.body.reaction === 'brake' || p.body.reaction === 'watch';
  p.stuck = Math.max(0, p.stuck + (held ? 0 : speed < 0.22 ? scene.dt : -scene.dt * 2));
  return gap;
}

// One step along the way. Returns true when they are where they were going.
export function goOn(p: Person, scene: Scene, share: number) {
  const place = places[p.goal];
  if (p.leg + 1 >= p.count) {
    const gap = headFor(p, place.x, place.z, p.pace * share, scene);
    return gap < THERE || (gap < 1.1 && p.stuck > 1.4);
  }
  measure(p);
  const link = legOf(p)!, last = p.leg + 2 >= p.count;
  const { u, w, length, on } = at;
  if (last && link.way === 'walk') {
    // The place may be beside the last leg, short of its end.
    const ends = (place.x - nodes[p.route[p.leg]].x) * u + (place.z - nodes[p.route[p.leg]].z) * w;
    if (on > Math.min(length, ends) - 1.4) {
      p.leg = p.count;
      return false;
    }
  }
  const next = legOf(p, p.leg + 1);
  if (on > length - (next && next.way !== 'walk' ? 0.95 : 0.55)) {
    p.leg++;
    if (next && next.way !== 'walk') {
      p.since = scene.time;
      if (!mayCross(p, scene)) kerb(p, scene);
    }
    return false;
  }
  // Ahead on the leg, or round the corner and on the next one.
  const a = nodes[p.route[p.leg]], reach = Math.max(0, on) + AHEAD;
  let side = link.way === 'walk' ? link.room * p.lane : 0.75 * (p.lane * 2.1 - 1.1);
  let alongX = u, alongZ = w;
  let x = a.x + u * Math.min(reach, length) - w * side, z = a.z + w * Math.min(reach, length) + u * side;
  if (reach > length && next && next.way === 'walk') {
    const b = nodes[p.route[p.leg + 1]], c = nodes[p.route[p.leg + 2]], more = Math.min(reach - length, next.length);
    const nu = (c.x - b.x) / next.length, nw = (c.z - b.z) / next.length;
    // In a sharp corner they are on the next leg before the end of this one.
    const past = (p.x - b.x) * nu + (p.z - b.z) * nw, beside = (p.z - b.z) * nu - (p.x - b.x) * nw;
    if (past > 0.3 && Math.abs(beside) < 0.7) {
      p.leg++;
      return false;
    }
    side = next.room * p.lane;
    x = b.x + nu * more - nw * side;
    z = b.z + nw * more + nu * side;
    alongX = nu;
    alongZ = nw;
  }
  let pace = p.pace * share;
  // Nobody dawdles in the road, and the later it is the faster they go.
  if (link.way !== 'walk') {
    pace = Math.max(1.35, p.pace);
    if (link.lights && green(link.lights, scene.lights) < 1) pace = Math.max(pace, 1.75);
  }
  headFor(p, x, z, pace, scene, alongX, alongZ);
  return false;
}

// Whoever is held up at a car that cannot get on either steps back from it, and waves
// it on. Returns whether there is one.
const BACK = 1.3;
function stepBack(p: Person, scene: Scene) {
  const { vehicles, ground, crowd, time } = scene;
  for (let i = 0; i < vehicles.length; i++) {
    const o = vehicles[i], dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
    if (d > o.radius + 1.3 || o.disabled || o.kind === 'crate' || Math.abs(o.vx) + Math.abs(o.vz) > 1) continue;
    for (let k = 0; k < 7; k++) {
      const turn = 0.45 * (k & 1 ? -1 : 1) * Math.ceil(k / 2), c = Math.cos(turn), s = Math.sin(turn);
      const x = p.x + ((dx * c - dz * s) / d) * BACK, z = p.z + ((dx * s + dz * c) / d) * BACK;
      if (taken(x, z, 0.62, ground, crowd, p)) continue;
      p.spotX = x;
      p.spotZ = z;
      p.state = DO.aside;
      p.since = time;
      p.until = time + 3 + 3 * p.nerve;
      p.facing = Math.atan2(-dz, -dx);
      return true;
    }
  }
  return false;
}

// Whoever has landed on the wrong side of a railing or a hedge, knocked there by a car,
// climbs back over it to the pavement. Returns whether that is what they have to do.
const LOW = 0.2, STEP = 6;
function climb(p: Person, { ground, time }: Scene) {
  const least = pavement(p, STEP);
  if (least >= STEP || least < 0.5) return false;
  // Only over what is low and thin, and only if there is something to climb over.
  let over = false;
  const near = ground.around(p.x, p.z);
  for (let i = 0; i < near.length; i++) {
    for (let k = 0; k <= least * 8; k++) {
      const share = k / (least * 8);
      if (away(near[i], p.x + (p.spotX - p.x) * share, p.z + (p.spotZ - p.z) * share) > 0) continue;
      if (Math.min(near[i].width, near[i].length) > LOW) return false;
      over = true;
    }
  }
  if (!over) return false;
  p.state = DO.over;
  p.since = time;
  p.until = time + least / 0.7;
  return true;
}
// The nearest spot on a pavement, not further off than `most`, for them to go to.
// Returns how far it is.
export function pavement(p: Person, most: number) {
  let least = most;
  for (let i = 0; i < links.length; i++) {
    const { from, to, length, way } = links[i], a = nodes[from], b = nodes[to];
    if (way !== 'walk') continue;
    const u = (b.x - a.x) / length, w = (b.z - a.z) / length;
    const on = Math.max(0, Math.min(length, (p.x - a.x) * u + (p.z - a.z) * w));
    const x = a.x + u * on, z = a.z + w * on, gap = Math.hypot(x - p.x, z - p.z);
    if (gap >= least) continue;
    least = gap;
    p.spotX = x;
    p.spotZ = z;
  }
  return least;
}

// Somebody who does not get on squeezes by, or tries the other side, then steps back,
// then takes another way, and in the end goes somewhere else. Returns true for that
// last one. `waits` is whether they stand there because they want to.
const PATIENT = 0.7;
export function getUnstuck(p: Person, scene: Scene, waits: boolean) {
  const { time, dt } = scene;
  if (p.hug > 0) p.hug -= dt;
  if (p.slim > 0 && (p.slim -= dt) <= 0) p.apart = APART;
  // Waiting for a car is not being stuck, unless there is no end to it.
  if (p.body.reaction === 'brake' || p.body.reaction === 'watch') p.nearAt += PATIENT * dt;
  if (waits) {
    p.nearAt += dt;
    p.stuck = 0;
    return false;
  }
  const still = remaining(p);
  if (still < p.near - 0.4) {
    p.near = still;
    p.nearAt = time;
    if (p.tries && p.stuck < 0.1) p.tries--;
  }
  // Somebody in the way goes away again, or lets them by, and a wall does not. Nor
  // does it help to go to and fro.
  if (p.stuck < (p.walled ? 1.3 : 2) && time - p.nearAt < 4.5) return false;
  p.stuck = 0;
  p.nearAt = time;
  p.tries++;
  // Shoulder first, and then with an elbow. That is also how they get out from between
  // two bicycles.
  p.slim = 2.5;
  p.apart = p.tries < 3 ? 0.36 : 0.2;
  if (p.tries % 3 === 2 && stepBack(p, scene)) return false;
  if (!p.walled && p.tries < 3) return false;
  p.hand = p.tries === 1 ? (p.turned > 0 ? -1 : 1) : -p.hand;
  p.hug = 1.2 + p.nerve;
  if (p.tries < 4) return false;
  if (climb(p, scene)) return false;
  const link = legOf(p);
  if (link && link.way !== 'walk') {
    // Back from the kerb if there is no getting off it, but not from the middle of a road.
    measure(p);
    if (at.on > 2) return false;
  }
  if (p.tries > 7) return true;
  if (link) {
    scene.router.blocked[linkBetween(p.route[p.leg], p.route[p.leg + 1])] = time + 40;
    const from = p.route[p.leg], tries = p.tries;
    if (setOut(p, p.goal, scene, from)) {
      p.tries = tries;
      p.near = remaining(p);
    }
  }
  return false;
}

// A place beside somebody or something on the ground, as near to whoever goes there
// as there is room for it. With `other` it is not to be the one that `out` has now.
export function besides(at: { x: number; z: number }, from: { x: number; z: number }, near: number, scene: Around, own: string | undefined, self: string | undefined, out: Pose, other = false) {
  let least = Infinity;
  const lastX = out.x, lastZ = out.z;
  look(at, scene.ground, scene.vehicles, scene.crowd, own, self);
  for (let i = 0; i < 24; i++) {
    const ring = near + 0.7 * Math.floor(i / 8), turn = (i % 8) * (Math.PI / 4), x = at.x + ring * Math.cos(turn), z = at.z + ring * Math.sin(turn);
    const gap = Math.hypot(x - from.x, z - from.z) + 4 * Math.floor(i / 8);
    if (gap >= least || roomAt(x, z) < 0.3 || (other && Math.hypot(x - lastX, z - lastZ) < 0.6)) continue;
    least = gap;
    out.x = x;
    out.z = z;
    out.angle = turn + Math.PI;
  }
  return least < Infinity;
}
