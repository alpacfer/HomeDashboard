import { STOPS, norm, type Bus, type Pose } from './traffic';
import { walkOf, walkRoute } from './drives';
import { grownUp } from './who';

export const ENTRY = 4.94,
  EXIT = -1.63;
type Passenger = Pose & {
  index: number;
  step: number;
  who: number;
  action: 'wait' | 'board' | 'exit';
  height: number;
};
const ease = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

// `out` may be the origin itself.
export function localPose(origin: Pose, x: number, z: number, angle = 0, out: Pose = { x: 0, z: 0, angle: 0 }): Pose {
  const c = Math.cos(origin.angle),
    s = Math.sin(origin.angle);
  out.x = origin.x + x * c - z * s;
  out.z = origin.z + x * s + z * c;
  out.angle = origin.angle + angle;
  return out;
}

// How those waiting go to the front doors, the first in the queue first, and
// how the others leave by the centre doors and turn away from that line. On the
// bridge there is a cycle track between the shelter and the kerb.
const approachOf = (i: number) => 2.1 + 0.6 * i;
const walks = [2.04, 3.05].map((lane, west) => ({
  board: [0, 1, 2, 3].map((i) => {
    const waitX = 4.83 - i * 0.94, approach = approachOf(i);
    return walkOf(
      [-18 + i * 1.4, 10 + i * 0.78, lane],
      [-12 + i * 1.4, waitX, lane],
      [0, waitX, lane],
      [approach - 0.94, ENTRY, lane],
      [approach, ENTRY, 1.97],
      [approach + 0.92, ENTRY, 0.84],
    );
  }),
  leave: walkOf(
    [0, EXIT, 1.08],
    [1, EXIT, 2.1],
    [2, EXIT - 1, west ? 4.1 : 2.36],
    [6, -8, west ? 4.1 : 2.36],
    [15, -21, west ? 4.1 : 6],
  ),
}));
const stride = { x: 0, z: 0, distance: 0, speed: 0, angle: 0 };
const createPassenger = (): Passenger => ({ x: 0, z: 0, angle: 0, index: 0, step: 0, who: 0, action: 'wait', height: 0 });
type Boarding = { opening: number; people: Passenger[]; until: number };

// Every passenger belongs to one departure. Only the bus alongside the
// platform opens its doors, even if a second bus is waiting behind it.
// What is in `out`, if anything, is filled in again for this bus.
export function platform(bus: Bus, now: number, seed = 0, out: Boarding = { opening: 0, people: [], until: 0 }) {
  const stop = STOPS[bus.direction],
    west = bus.direction === 'west';
  const until = ((bus.departure ?? bus.due) - now) / 1000;
  const arrived = (bus.dwell ?? 12) - until;
  const docked = norm(bus.x - stop.x, bus.z - stop.z) < 0.01;
  out.until = until;
  out.opening = docked ? ease(arrived / 0.55) * ease((until - 0.18) / 0.58) : 0;
  const { people } = out;
  const key = (Math.imul(Math.floor(bus.due / 1000) + seed, 1664525) + Number.parseInt(bus.line) * 31) >>> 0;
  const kerb = west ? 0.17 : 0.11;
  const { board, leave } = walks[west ? 1 : 0];
  let places = 0;
  function person(index: number, action: Passenger['action']) {
    const p = stride;
    const waiting = action === 'wait' && p.speed < 0.08;
    const one = (people[places++] ??= createPassenger());
    localPose(stop, p.x, p.z, waiting ? -Math.PI / 2 + 0.21 * Math.sin(index + until * 0.56) : p.angle, one);
    one.index = index;
    one.action = action;
    one.who = grownUp(key + index * 5);
    one.height = kerb + 0.27 * ease((1.85 - p.z) / 0.57);
    one.step = waiting ? (index % 2 ? 9 : 8) : Math.floor(p.distance * 5.6) & 7;
  }
  const count = 2 + (key % 3);
  for (let i = 0; i < count; i++) {
    const time = docked ? 9.9 - until - i * 1.28 : -7;
    if (until <= 0 || time > approachOf(i) + 0.92 || arrived < -18 + i * 1.4) continue;
    walkRoute(board[i], arrived < -7 ? arrived : Math.max(-7, time), stride);
    if (stride.z < 1.12) continue;
    person(i, time > 0 ? 'board' : 'wait');
  }
  // Step out at the centre doors and turn away from the boarding line.
  for (let i = 0; i < 1 + ((key >> 4) & 1); i++) {
    const t = arrived - 0.58 - i * 1.28;
    if (t < 0 || t > 15 || (!docked && t < 1)) continue;
    walkRoute(leave, t, stride);
    person(i + 6, 'exit');
  }
  if (people.length !== places) people.length = places;
  return out;
}
