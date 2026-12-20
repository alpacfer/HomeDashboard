import { STOPS, type Bus, type Pose } from './street-traffic';
import { walkRoute } from './street-drives';

export const ENTRY = 4.94,
  EXIT = -1.63;
type Passenger = Pose & {
  index: number;
  step: number;
  outfit: number;
  action: 'wait' | 'board' | 'exit';
  height: number;
};
const ease = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

export function localPose(origin: Pose, x: number, z: number, angle = 0): Pose {
  const c = Math.cos(origin.angle),
    s = Math.sin(origin.angle);
  return { x: origin.x + x * c - z * s, z: origin.z + x * s + z * c, angle: origin.angle + angle };
}

// Every passenger belongs to one departure. Only the bus alongside the
// platform opens its doors, even if a second bus is waiting behind it.
export function platform(bus: Bus, now: number, seed = 0) {
  const stop = STOPS[bus.direction],
    west = bus.direction === 'west';
  const until = ((bus.departure ?? bus.due) - now) / 1000;
  const arrived = (bus.dwell ?? 12) - until;
  const docked = Math.hypot(bus.x - stop.x, bus.z - stop.z) < 0.01;
  const opening = docked ? ease(arrived / 0.55) * ease((until - 0.18) / 0.58) : 0;
  const people: Passenger[] = [];
  const key = (Math.imul(Math.floor(bus.due / 1000) + seed, 1664525) + Number.parseInt(bus.line) * 31) >>> 0;
  const kerb = west ? 0.17 : 0.11;
  function person(index: number, p: ReturnType<typeof walkRoute>, action: Passenger['action']) {
    const waiting = action === 'wait' && p.speed < 0.08;
    const outfit = (key + index * 5) % 12;
    people.push({
      ...localPose(stop, p.x, p.z, waiting ? -Math.PI / 2 + 0.21 * Math.sin(index + until * 0.56) : p.angle),
      index,
      action,
      outfit,
      height: kerb + 0.27 * ease((1.85 - p.z) / 0.57),
      step: waiting ? (index % 2 ? 9 : 8) : Math.floor(p.distance * 5.6) & 7,
    });
  }
  const count = 2 + (key % 3);
  for (let i = 0; i < count; i++) {
    const time = docked ? 9.9 - until - i * 1.28 : -7;
    const lane = west ? 3.05 : 2.04;
    const waitX = 4.83 - i * 0.94;
    const approach = 2.1 + 0.6 * i;
    if (until <= 0 || time > approach + 0.92 || arrived < -18 + i * 1.4) continue;
    const p = walkRoute(
      [
        [-18 + i * 1.4, 10 + i * 0.78, lane],
        [-12 + i * 1.4, waitX, lane],
        [0, waitX, lane],
        [approach - 0.94, ENTRY, lane],
        [approach, ENTRY, 1.97],
        [approach + 0.92, ENTRY, 0.84],
      ],
      arrived < -7 ? arrived : Math.max(-7, time),
    );
    if (p.z < 1.12) continue;
    person(i, p, time > 0 ? 'board' : 'wait');
  }
  // Step out at the centre doors and turn away from the boarding line.
  for (let i = 0; i < 1 + ((key >> 4) & 1); i++) {
    const t = arrived - 0.58 - i * 1.28;
    if (t < 0 || t > 15 || (!docked && t < 1)) continue;
    const lane = west ? 4.1 : 2.36;
    const p = walkRoute(
      [
        [0, EXIT, 1.08],
        [1, EXIT, 2.1],
        [2, EXIT - 1, lane],
        [6, -8, lane],
        [15, -21, west ? 4.1 : 6],
      ],
      t,
    );
    person(i + 6, p, 'exit');
  }
  return { opening, people, until };
}
