// On and off a bus. On the square whoever gets on is out of town, and whoever has been away
// for longest gets off. The 164 is another matter: those who go somewhere with it have a
// `fare`, sit in it until it is there, press the button before that, and get off.
import { ENTRY, EXIT, localPose, platform } from '@/lib/street/platform';
import type { Bus, Halt, Pose, TownRun } from '@/lib/street/traffic';
import { POSE } from '@/lib/street/who';
import { lead } from './doors';
import { DO, type Person } from './person';
import { places, wants } from './places';
import type { Scene } from './scene';
import { headFor } from './way';

// Where somebody wants to get off: at a stop out in the town, at the one on the square, or
// not at all, since the bus takes them out of the picture. `run` is the bus that they are on,
// and `lost` for how long nothing has been seen of it.
export type Fare = { to: Halt | 'square' | 'end'; run: TownRun | undefined; lost: number };
export const fareTo = (to: Fare['to']): Fare => ({ to, run: undefined, lost: 0 });

const AWAY = wants.indexOf('away');
// Seconds between two on the same step.
const PER_STEP = 1.05;
const spot: Pose = { x: 0, z: 0, angle: 0 };
const state: ReturnType<typeof platform> = { opening: 0, until: 0, docked: false };
// Beside the doors on the kerb, and inside them.
const OUT = 2.05, IN = 0.72;
// From how far off a driver sees that somebody waits.
const SEEN = 14;

// Whether this is the stop of the bus that stands there, or that comes to it next.
const isAt = (p: Person, bus: Bus, halt: Halt | undefined) => {
  if (p.goal < 0) return false;
  const place = places[p.goal];
  return halt ? place.halt === halt : place.stop === bus.direction;
};

export function buses(people: readonly Person[], trips: readonly Bus[], now: number, scene: Scene) {
  const { time, random, service, calls } = scene;
  for (const direction of ['north', 'south', 'west', 'east'] as const) service[direction] = time - calls[direction].seen < 420;
  for (let i = 0; i < trips.length; i++) {
    const bus = trips[i], call = calls[bus.direction], run = bus.town;
    call.seen = time;
    if (run) ride(people, bus, run);
    const { opening, until, docked } = platform(bus, now, state);
    if (!docked) continue;
    const halt = run?.at, steps = halt ? run! : call;
    if (!halt && (call.due !== bus.due || call.line !== bus.line)) {
      call.due = bus.due;
      call.line = bus.line;
      call.out = Math.floor(random() * 3.2);
      call.exit = call.entry = 0;
    }
    if (opening > 0.9 && until > 2.6 && time >= steps.exit) {
      // Those who want to be here first.
      let who = run && rider(people, run, halt ?? 'square');
      if (!who && !halt && call.out > 0) {
        who = longestAway(people);
        call.out--;
        call.exit = time + PER_STEP * 1.25;
      }
      if (who) {
        steps.exit = time + PER_STEP * 1.25;
        getOff(who, bus, time);
      }
    }
    // Too late for whoever is still on it, and they ride on.
    const late = run && until < 0.5 && rider(people, run, halt ?? 'square');
    if (late) late.fare!.to = 'end';
    for (let k = 0; k < people.length; k++) {
      const p = people[k];
      if (isAt(p, bus, halt)) getOn(p, bus, opening, until, steps, scene);
    }
  }
}

// Those on the bus go where it goes, and have it halt where they want to get off, or where
// somebody waits for it.
function ride(people: readonly Person[], bus: Bus, run: TownRun) {
  let wanted = false;
  for (let k = 0; k < people.length; k++) {
    const p = people[k];
    if (p.state === DO.ride) {
      if (p.fare?.run !== run) continue;
      p.x = bus.x;
      p.z = bus.z;
      p.fare.lost = 0;
      wanted ||= p.fare.to === run.next;
    } else if (run.next && p.fare && isAt(p, bus, run.next)) {
      wanted ||= p.state === DO.visit || p.state === DO.board || (p.state === DO.walk && Math.hypot(places[p.goal].x - p.x, places[p.goal].z - p.z) < SEEN);
    }
  }
  if (wanted && !run.at) run.asked = run.next;
}
function rider(people: readonly Person[], run: TownRun, to: Fare['to']) {
  for (let k = 0; k < people.length; k++) if (people[k].state === DO.ride && people[k].fare!.run === run && people[k].fare!.to === to) return people[k];
}
function longestAway(people: readonly Person[]) {
  let who: Person | undefined;
  for (let k = 0; k < people.length; k++) {
    const p = people[k];
    if (p.state === DO.away && !p.town && !p.rides && p.leader < 0 && p.follower < 0 && (!who || p.since < who.since)) who = p;
  }
  return who;
}

function getOff(p: Person, bus: Bus, time: number) {
  localPose(bus, EXIT, IN, Math.PI / 2, spot);
  p.x = spot.x;
  p.z = spot.z;
  p.facing = spot.angle;
  localPose(bus, EXIT, OUT, 0, spot);
  p.spotX = spot.x;
  p.spotZ = spot.z;
  p.state = DO.alight;
  // They have been somewhere, and do not take the next one.
  if (p.fare) p.need[AWAY] = 0;
  p.fare = undefined;
  p.goal = -1;
  p.since = time;
}

function getOn(p: Person, bus: Bus, opening: number, until: number, steps: { entry: number }, scene: Scene) {
  const { time, dt, random } = scene;
  if (p.state === DO.board) {
    if (p.tries < 0) {
      // On the step. The driver waits for that.
      localPose(bus, ENTRY, IN, 0, spot);
      if (!lead(p, spot.x, spot.z, 1.25, dt)) return;
      p.since = time;
      if (p.fare && bus.town) board(p, bus.town);
      else {
        p.state = DO.away;
        p.until = time + 70 + random() * 90;
      }
      return;
    }
    localPose(bus, ENTRY, OUT, 0, spot);
    const gap = headFor(p, spot.x, spot.z, 1.5, scene);
    if (until < 1.9 || p.stuck > 3) {
      p.state = DO.walk;
      p.since = time;
    } else if (gap < 0.5 && opening > 0.85 && time >= steps.entry) {
      p.tries = -1;
      if (p.fare) p.fare.run = bus.town;
      steps.entry = time + PER_STEP;
    }
  } else if (opening > 0.5 && until > 4 && (p.state === DO.visit || p.state === DO.walk) && p.pose !== POSE.sit) {
    localPose(bus, ENTRY, OUT, 0, spot);
    // Only from the stop itself. Whoever is further off keeps to the pavement and
    // perhaps runs for it, and the driver of a bus does not see them.
    if (p.leg + 2 < p.count || Math.hypot(p.x - spot.x, p.z - spot.z) > Math.min(14, (until - 2.2) * 1.4)) return;
    p.state = DO.board;
    p.stuck = p.tries = 0;
    p.pose = POSE.stand;
  }
}
// In their seat, wherever they got on.
export function board(p: Person, run: TownRun) {
  p.state = DO.ride;
  p.fare!.run = run;
  p.fare!.lost = 0;
  p.speed = 0;
}

// Nobody stays on the step of a bus that has gone: they were on it.
export function departed(p: Person, trips: readonly Bus[], time: number) {
  for (let i = 0; i < trips.length; i++) if (platform(trips[i], 0, state).docked && isAt(p, trips[i], trips[i].town?.at)) return;
  if (p.tries < 0 && p.fare?.run) board(p, p.fare.run);
  else p.state = p.tries < 0 ? DO.away : DO.walk;
  p.since = time;
  p.until = time + 90;
}
