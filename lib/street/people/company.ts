// What people have to do with each other: those who walk together, those who meet and
// stop for a chat, and those who stay to look at what has happened.
import type { ObjectState } from '@/lib/street/physics';
import { POSE } from '@/lib/street/who';
import { DO, type Person } from './person';
import type { Scene } from './scene';
import { legOf, remaining } from './way';

// How much of their pace somebody takes, so that a pair stays together: the one in
// front dawdles, and the one behind steps on it.
export function together(p: Person, people: readonly Person[], dt: number) {
  const share = shareOf(p, people);
  // After a while they do not wait any longer: the other one knows the way too.
  p.waited = share < 0.1 ? p.waited + dt : Math.max(0, p.waited - dt * 0.4);
  return share < 0.1 && p.waited > PATIENCE ? 0.6 : share;
}
const PATIENCE = 9;
function shareOf(p: Person, people: readonly Person[]) {
  const other = people[p.leader >= 0 ? p.leader : p.follower];
  if (!other || other.goal < 0) return 1;
  const busy = other.state === DO.leave || other.state === DO.rise || other.state === DO.kerb;
  if (other.state !== DO.walk && !busy) return 1;
  const ahead = remaining(other) - remaining(p);
  if (other.state === DO.kerb || other.state === DO.leave) return ahead > 1.5 ? 0 : 1;
  return Math.max(ahead > 7 ? 0 : 0.35, Math.min(1.3, 1 - (ahead - (p.leader < 0 ? 0.4 : 0)) * 0.22));
}

// Room to stand and talk: on a pavement, not in the road, and not in a crossing.
const mayStop = (p: Person) => {
  const link = legOf(p);
  return p.state === DO.walk && !!link && link.way === 'walk' && link.room >= 0.3 && p.leg + 1 < p.count && Math.abs(p.speed) > 0.2;
};
const NEAR = 2.6, APART = 0.95;
export function meet(people: readonly Person[], { time, wet, random }: Scene) {
  for (let i = 0; i < people.length; i++) {
    const a = people[i];
    if (!mayStop(a) || a.sociable > time) continue;
    for (let k = i + 1; k < people.length; k++) {
      const b = people[k];
      if (b.sociable > time || a.leader === k || b.leader === i || !mayStop(b)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, gap = Math.hypot(dx, dz);
      if (gap > NEAR || gap < 0.6) continue;
      // They have to see each other: neither has the other behind them.
      if (a.vx * dx + a.vz * dz < 0 || b.vx * dx + b.vz * dz > 0) continue;
      const know = a.circle === b.circle;
      a.sociable = b.sociable = time + 14 + 30 * random();
      if (!know && random() > 0.12) continue;
      // Those who know each other stay and talk, the others only nod.
      const lasts = know && !wet && random() < 0.75 ? 7 + 13 * random() : 1.5;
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

// One moment of a chat. Whoever is not talking listens, and they part with a wave.
export function converse(p: Person, people: readonly Person[], time: number) {
  const other = people[p.friend];
  const dx = other.x - p.x, dz = other.z - p.z, gap = Math.hypot(dx, dz);
  p.facing = Math.atan2(dz, dx);
  const left = p.until - time, first = p.index < p.friend;
  p.pose = left < 1.2 ? POSE.wave : (Math.floor((time - p.since) / 2.6) & 1) === (first ? 0 : 1) ? POSE.tell : POSE.listen;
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
