// What people have to do with each other: those who walk together, those who meet and
// stop for a chat, those who stay to look at what has happened, and those it has
// happened to.
import type { ObjectState } from '@/lib/street/physics';
import { POSE, isChild } from '@/lib/street/who';
import { DO, outdoors, type Person } from './person';
import type { Scene, Talk } from './scene';
import { headFor, legOf, pavement, remaining } from './way';

// How much of their pace somebody takes, so that a pair stays together: the one in
// front dawdles, and the one behind steps on it.
export function together(p: Person, people: readonly Person[], dt: number) {
  const other = people[p.leader >= 0 ? p.leader : p.follower];
  if (!other) return 1;
  const share = shareOf(p, other);
  // After a while they do not wait any longer: the other one knows the way too. Unless
  // it is a child, who does not go on alone, and is not left behind.
  p.waited = share < 0.1 ? p.waited + dt : Math.max(0, p.waited - dt);
  return share < 0.1 && !isChild(p.who) && p.waited > (isChild(other.who) ? PATIENCE * 9 : PATIENCE) ? 0.6 : share;
}
const PATIENCE = 9;
function shareOf(p: Person, other: Person) {
  if (other.goal < 0) return 1;
  const busy = other.state === DO.leave || other.state === DO.rise || other.state === DO.kerb;
  // Beside whoever has stopped for something.
  if (other.state === DO.chat || other.state === DO.watch || other.state === DO.aside || other.state === DO.hurt || other.state === DO.over)
    return Math.hypot(other.x - p.x, other.z - p.z) < 2.2 || remaining(other) > remaining(p) ? 0 : 1;
  if (other.state !== DO.walk && !busy) return 1;
  const ahead = remaining(other) - remaining(p);
  if (other.state === DO.kerb || other.state === DO.leave) return ahead > 1.5 ? 0 : 1;
  return Math.max(ahead > 7 ? 0 : 0.35, Math.min(1.3, 1 - (ahead - (p.leader < 0 ? 0.4 : 0)) * 0.22));
}

// Whether somebody at a kerb has to wait for the other: a child for whoever it is with,
// who goes first, and they for the child.
export function waitsFor(p: Person, people: readonly Person[], time: number) {
  const other = people[p.leader >= 0 ? p.leader : p.follower];
  if (!other) return false;
  // A child that is still in the doorway behind them, after they have thought better of it.
  if (p.leader < 0 && isChild(other.who) && (other.state === DO.inside || other.state === DO.leave || other.state === DO.visit) && Math.hypot(other.x - p.x, other.z - p.z) < 12)
    return p.state !== DO.kerb || time - p.since < 40;
  if (!outdoors(other) || other.goal !== p.goal) return false;
  const behind = remaining(other) - remaining(p);
  if (p.leader >= 0) return other.state !== DO.walk ? behind > -4 : behind > 1;
  return behind > 3.5 && behind < 30 && (p.state !== DO.kerb || time - p.since < 40);
}

// Whether whoever a child is with has just stepped off the same kerb: then it goes along, by
// the hand, and does not look for itself. It would be left at a light that has turned red.
export function goesAlong(p: Person, people: readonly Person[]) {
  const other = people[p.leader];
  return !!other && isChild(p.who) && other.state === DO.walk && legOf(other) === legOf(p) && Math.hypot(other.x - p.x, other.z - p.z) < 5;
}

// Room to stand and talk: on a pavement, not in the road, and not in a crossing.
const mayStop = (p: Person) => {
  const link = legOf(p);
  return p.state === DO.walk && p.leader < 0 && !!link && link.way === 'walk' && link.room >= 0.3 && p.leg + 1 < p.count && Math.abs(p.speed) > 0.2;
};
const NEAR = 2.6, APART = 0.95;
// How many of those who have never met say hello, and how many of the others have the time.
const GREETS = 0.3, STOPS = 0.9;
export function meet(people: readonly Person[], { time, wet, random }: Scene) {
  for (let i = 0; i < people.length; i++) {
    const a = people[i];
    if (!mayStop(a) || a.sociable > time) continue;
    for (let k = i + 1; k < people.length; k++) {
      const b = people[k];
      if (b.sociable > time || !mayStop(b)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, gap = Math.hypot(dx, dz);
      if (gap > NEAR || gap < 0.6) continue;
      // They have to see each other: neither has the other behind them.
      if (a.vx * dx + a.vz * dz < 0 || b.vx * dx + b.vz * dz > 0) continue;
      const know = a.circle === b.circle;
      a.sociable = b.sociable = time + 12 + 22 * random();
      if (!know && random() > GREETS) continue;
      // Those who know each other stay and talk, the others only nod, unless somebody listens.
      const lasts = know && !wet && random() < STOPS ? 7 + 13 * random() : 1.5;
      a.friend = k;
      b.friend = i;
      for (const p of [a, b]) {
        p.state = DO.chat;
        p.since = time;
        p.until = time + lasts;
        p.stuck = 0;
        p.need[3] = Math.max(0, p.need[3] - lasts * 0.03);
      }
      break;
    }
  }
}

// Whether somebody is one of the two who are heard just now.
export const has = (p: Person, talk?: Talk) => !!talk && (talk.speaker === p.index || talk.listener === p.index);

// One moment of a chat. Whoever is not talking listens, and they part with a wave.
export function converse(p: Person, people: readonly Person[], { time, talk }: Scene) {
  const other = people[p.friend];
  const dx = other.x - p.x, dz = other.z - p.z, gap = Math.hypot(dx, dz);
  p.facing = Math.atan2(dz, dx);
  // As long as there is something to say they stay for it, and then they wave.
  const says = has(p, talk);
  if (says) p.until = talk!.last ? talk!.until : Math.max(p.until, talk!.until);
  const left = p.until - time, first = p.index < p.friend;
  p.pose = left < 1.2 ? POSE.wave : (says ? talk!.speaker === p.index : (Math.floor((time - p.since) / 2.6) & 1) === (first ? 0 : 1)) ? POSE.tell : POSE.listen;
  // A step nearer, for as long as they are not close enough to talk.
  p.aimX = dx / Math.max(0.01, gap);
  p.aimZ = dz / Math.max(0.01, gap);
  p.speed = gap > APART + 0.25 && left > 1.2 ? 0.7 : 0;
  return left < 0 || other.state !== DO.chat || other.friend !== p.index || gap > 4.5;
}

// Whether there is something to stop for: a car that has broken down, or somebody
// who needs help, close by. Some film it.
export function gape(p: Person, road: readonly ObjectState[], scene: Scene) {
  const { random } = scene;
  if (p.sociable > scene.time || p.state !== DO.walk || legOf(p)?.way !== 'walk') return false;
  for (let i = 0; i < road.length; i++) {
    const o = road[i];
    if (!o.disabled && o.shock < 0.3) continue;
    const dx = o.x - p.x, dz = o.z - p.z, gap = dx * dx + dz * dz;
    if (gap > 196 || gap < 6) continue;
    p.sociable = scene.time + 45;
    if (random() > 0.45 + 0.4 * p.need[3]) return false;
    p.state = DO.watch;
    p.since = scene.time;
    p.until = scene.time + 5 + 9 * random();
    p.facing = Math.atan2(dz, dx);
    p.pose = p.nerve > 0.5 ? POSE.phone : POSE.stand;
    p.speed = 0;
    return true;
  }
  return false;
}

// Somebody whom a car has knocked over gets up, goes to the side of the road, and stands
// there until the medic has seen to them, or until it is plain that nobody comes.
const HARD = 0.45, WAITS = 26, COMES = 110, CARE = 3.2;
export function struck(p: Person, scene: Scene) {
  const { reaction, shock = 0 } = p.body;
  if (reaction !== 'impact' || shock < HARD || p.state === DO.hurt || p.state === DO.over) return;
  p.state = DO.hurt;
  p.since = scene.time;
  p.until = scene.time + WAITS;
  p.waited = 0;
  p.speed = p.stuck = 0;
  pavement(p, Infinity);
}
// One of these by name, for the medic who is looking for them.
export function patientOf(key: string, { crowd }: Scene) {
  for (let i = 0; i < crowd.length; i++) {
    const p = crowd[i] as Partial<Person>;
    if (p.state === DO.hurt && p.body?.key === key) return p as Person;
  }
}
// Returns true when they can go on.
export function recover(p: Person, scene: Scene) {
  const { time, dt, vehicles, crowd } = scene;
  // They lie there for a moment first.
  if (time - p.since < 1.6) {
    p.speed = 0;
    p.pose = POSE.stand;
    return false;
  }
  const gap = p.waited || time - p.since > 14 ? 0 : headFor(p, p.spotX, p.spotZ, 0.95, scene);
  if (gap > 0.5) return false;
  p.speed = 0;
  p.pose = p.nerve > 0.5 ? POSE.stand : POSE.phone;
  // One is on its way, or stands there already.
  for (let i = 0; i < vehicles.length; i++) {
    if (vehicles[i].body.service === 'ambulance' && time - p.since < COMES) p.until = Math.max(p.until, time + 2);
  }
  for (let i = 0; i < crowd.length; i++) {
    const { x, z, key } = crowd[i];
    if (!key?.startsWith('medic') || Math.hypot(x - p.x, z - p.z) > 1.8) continue;
    p.facing = Math.atan2(z - p.z, x - p.x);
    p.pose = POSE.listen;
    p.waited += dt;
  }
  return p.waited > CARE || time > p.until;
}
