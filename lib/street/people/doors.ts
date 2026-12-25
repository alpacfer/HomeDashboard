// In and out: through a door, onto a bench, and on and off a bus. Here there is one
// way and room for one at a time, so they are taken along it to the centimetre, and
// nobody is ever gone before they are behind the door.
import { ENTRY, EXIT, localPose, platform } from '@/lib/street/platform';
import type { Bus, Pose } from '@/lib/street/traffic';
import { POSE } from '@/lib/street/who';
import { DO, type Person } from './person';
import { places } from './places';
import type { Scene } from './scene';
import { headFor } from './way';

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
// Turns somebody, quickly but not at once. Returns how far it was still to go.
export function face(p: Pick<Person, 'facing'>, angle: number, dt: number) {
  const off = wrap(angle - p.facing), most = 6 * dt;
  p.facing += Math.max(-most, Math.min(most, off * Math.min(1, 9 * dt)));
  return off;
}
// Whoever is led from now on does not stop dead for it: they are led on at their pace.
export function carryOn(p: Pick<Person, 'x' | 'z' | 'vx' | 'vz' | 'speed'>, dt: number) {
  const speed = Math.hypot(p.vx, p.vz), share = Math.min(1, 1.6 / Math.max(0.01, speed));
  p.x += p.vx * share * dt;
  p.z += p.vz * share * dt;
  p.speed = speed * share;
}
// Takes somebody straight to a point, turning as they go. Returns whether they are there.
export function lead(p: Pick<Person, 'x' | 'z' | 'facing' | 'speed'>, x: number, z: number, pace: number, dt: number, facing?: number) {
  const dx = x - p.x, dz = z - p.z, gap = Math.hypot(dx, dz);
  // They turn first, and then go.
  const off = face(p, facing ?? (gap > 0.02 ? Math.atan2(dz, dx) : p.facing), dt), share = Math.max(0, Math.min(1, 2.5 * Math.cos(off) - 1.5));
  // Nobody is at full pace at once, or stops from it.
  const wish = Math.min(pace * share, 0.25 + Math.sqrt(6 * gap));
  p.speed = Math.max(Math.min(wish, p.speed + 4.5 * dt), p.speed - 9 * dt);
  const most = p.speed * dt;
  if (gap <= most) {
    p.x = x;
    p.z = z;
    return true;
  }
  p.x += (dx / gap) * most;
  p.z += (dz / gap) * most;
  return false;
}

// A door slides or swings open for whoever comes near it, and closes behind them.
export function doors(people: readonly Person[], { busy, first, openings, dt }: Scene) {
  first.fill(-1);
  for (let i = 0; i < openings.length; i++) openings[i] = Math.max(0, openings[i] - dt * 1.9);
  for (let i = 0; i < people.length; i++) {
    const p = people[i];
    if (p.state !== DO.enter && p.state !== DO.leave && p.state !== DO.queue) continue;
    const place = places[p.goal];
    if (p.state === DO.queue && p.leader >= 0 && people[p.leader].state === DO.inside) first[p.goal] = p.index;
    if (p.state === DO.queue && busy[p.goal] !== p.index) continue;
    const reach = Math.hypot(place.x - place.inX, place.z - place.inZ);
    if (Math.hypot(p.x - place.inX, p.z - place.inZ) < reach + 0.7)
      openings[p.goal] = Math.min(1, openings[p.goal] + dt * 4.4);
  }
  // Whoever has gone elsewhere does not keep a door.
  for (let i = 0; i < busy.length; i++) {
    const p = people[busy[i]];
    if (p && (p.goal !== i || (p.state !== DO.enter && p.state !== DO.leave && p.state !== DO.queue))) busy[i] = -1;
  }
}
// Takes a door, or says that somebody else is in it. A child whose mother or father is
// inside already is let through before anybody else.
export function claim(p: Person, { busy, first }: Scene) {
  if (busy[p.goal] >= 0 && busy[p.goal] !== p.index) return false;
  if (busy[p.goal] < 0 && first[p.goal] >= 0 && first[p.goal] !== p.index) return false;
  busy[p.goal] = p.index;
  return true;
}
export function letGo(p: Person, { busy }: Scene) {
  if (busy[p.goal] === p.index) busy[p.goal] = -1;
}

// Whether somebody else who waits at this door has the spot beside it already, or is
// nearer to it. Then they stop where they are, unless that is before the door.
const BESIDE = 0.85, CLOSE = 0.8;
export function taken(p: Person, x: number, z: number, people: readonly Person[]) {
  const own = Math.hypot(p.x - x, p.z - z);
  if (own > BESIDE) return false;
  for (let i = 0; i < people.length; i++) {
    const b = people[i];
    if (b === p || b.state !== DO.queue || b.goal !== p.goal) continue;
    if (Math.hypot(b.x - x, b.z - z) < own && Math.hypot(b.x - p.x, b.z - p.z) < CLOSE) return true;
  }
  return false;
}

// Seconds between two on the same step.
const PER_STEP = 1.05;
const spot: Pose = { x: 0, z: 0, angle: 0 };
const state: ReturnType<typeof platform> = { opening: 0, until: 0, docked: false };
// Beside the doors on the kerb, and inside them.
const OUT = 2.05, IN = 0.72;

export function buses(people: readonly Person[], trips: readonly Bus[], now: number, scene: Scene) {
  const { time, dt, random, service, calls } = scene;
  for (const direction of ['north', 'south', 'west'] as const) service[direction] = time - calls[direction].seen < 420;
  for (let i = 0; i < trips.length; i++) {
    const bus = trips[i], call = calls[bus.direction];
    call.seen = time;
    const { opening, until, docked } = platform(bus, now, state);
    if (!docked) continue;
    if (call.due !== bus.due || call.line !== bus.line) {
      call.due = bus.due;
      call.line = bus.line;
      call.out = Math.floor(random() * 3.2);
      call.exit = call.entry = 0;
    }
    if (call.out > 0 && opening > 0.9 && until > 2.6 && time >= call.exit) {
      // Whoever has been away for longest.
      let who: Person | undefined;
      for (let k = 0; k < people.length; k++) {
        const p = people[k];
        if (p.state === DO.away && !p.rides && p.leader < 0 && p.follower < 0 && (!who || p.since < who.since)) who = p;
      }
      call.out--;
      call.exit = time + PER_STEP * 1.25;
      if (who) {
        localPose(bus, EXIT, IN, Math.PI / 2, spot);
        who.x = spot.x;
        who.z = spot.z;
        who.facing = spot.angle;
        localPose(bus, EXIT, OUT, 0, spot);
        who.spotX = spot.x;
        who.spotZ = spot.z;
        who.state = DO.alight;
        who.goal = -1;
        who.since = time;
      }
    }
    for (let k = 0; k < people.length; k++) {
      const p = people[k];
      if (p.goal < 0 || places[p.goal].stop !== bus.direction) continue;
      if (p.state === DO.board) {
        if (p.tries < 0) {
          // On the step. The driver waits for that.
          localPose(bus, ENTRY, IN, 0, spot);
          if (lead(p, spot.x, spot.z, 1.25, dt)) {
            p.state = DO.away;
            p.since = time;
            p.until = time + 70 + random() * 90;
          }
          continue;
        }
        localPose(bus, ENTRY, OUT, 0, spot);
        const gap = headFor(p, spot.x, spot.z, 1.5, scene);
        if (until < 1.9 || p.stuck > 3) {
          p.state = DO.walk;
          p.since = time;
        } else if (gap < 0.5 && opening > 0.85 && time >= call.entry) {
          p.tries = -1;
          call.entry = time + PER_STEP;
        }
      } else if (opening > 0.5 && until > 4 && (p.state === DO.visit || p.state === DO.walk) && p.pose !== POSE.sit) {
        localPose(bus, ENTRY, OUT, 0, spot);
        // Only from the stop itself. Whoever is further off keeps to the pavement and
        // perhaps runs for it, and the driver of a bus does not see them.
        if (p.leg + 2 < p.count || Math.hypot(p.x - spot.x, p.z - spot.z) > Math.min(14, (until - 2.2) * 1.4)) continue;
        p.state = DO.board;
        p.stuck = p.tries = 0;
        p.pose = POSE.stand;
      }
    }
  }
}
// Nobody stays on the step of a bus that has gone: they were on it.
export function departed(p: Person, trips: readonly Bus[], time: number) {
  for (let i = 0; i < trips.length; i++) if (trips[i].direction === places[p.goal].stop && platform(trips[i], 0, state).docked) return;
  p.state = p.tries < 0 ? DO.away : DO.walk;
  p.since = time;
  p.until = time + 90;
}
