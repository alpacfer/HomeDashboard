// When one can cross: how long the green man still lets people set off, and whether
// anything on wheels would get to a crossing before they are over it.
import type { ObjectState } from '@/lib/street/physics';
import { townWalk, townWindow } from '@/lib/street/traffic/lights';
import { nodes, type Lights, type Link } from './paths';

const cycle = (t: number) => t - Math.floor(t / 60) * 60;
// From when to when people set off, in a round of the lights of sixty seconds, by
// the clock of `signal` and `northSignal` in lib/street/traffic.ts. The last to go
// are over before the cars get theirs.
const windowOf = ({ side, north, arm }: Lights) =>
  north ? (arm ? [0.6, 4] : [13, side > 0 ? 24 : 42]) : [1, 8.5];
const phaseOf = ({ side, north, arm }: Lights, t: number) => cycle(t - (north ? (side < 0 ? 29 : 28) : arm ? 30 : 0));

// For how many seconds yet somebody may set off, or less than 0 if it is red.
export function green(lights: NonNullable<Link['lights']>, t: number) {
  if ('crossing' in lights) return townWalk(lights.crossing, lights.road, t);
  const [from, to] = windowOf(lights), phase = phaseOf(lights, t);
  return phase < from ? -1 : to - phase;
}

// How long it is green for by which everybody has seen that it is, the slowest last.
export const seen = (lights: NonNullable<Link['lights']>) => ('crossing' in lights ? townWindow(lights.crossing, lights.road) - 0.1 : 7.4);
// Whether a light is lit at all. Those of the town are never out.
export const isLit = (lights: NonNullable<Link['lights']>, darkWest: boolean, darkEast: boolean) =>
  'crossing' in lights || lights.north || !(lights.side > 0 ? darkWest : darkEast);

// How near a car may be to have passed, and how much time there has to be to spare.
const SIDE = 2, SPARE = 1.3, FAR = 60;
// Whether somebody who sets off along a link now, `from` one end of it, meets nobody
// on the way. `pace` is how fast they go, `spare` the time that has to be left over.
export function clear(link: Link, from: number, pace: number, vehicles: readonly ObjectState[], spare = SPARE) {
  const a = nodes[from], b = nodes[link.from === from ? link.to : link.from];
  return clearLine(a.x, a.z, b.x, b.z, pace, vehicles, spare, link.way === 'track');
}
// The same from any place to any other.
export function clearLine(
  fromX: number, fromZ: number, toX: number, toZ: number, pace: number, vehicles: readonly ObjectState[], spare = SPARE, track = false,
) {
  const length = Math.hypot(toX - fromX, toZ - fromZ), u = (toX - fromX) / length, w = (toZ - fromZ) / length;
  for (let i = 0; i < vehicles.length; i++) {
    const o = vehicles[i];
    if (track && o.kind !== 'bike') continue;
    const x = o.x - fromX, z = o.z - fromZ;
    // Along the crossing, and away from it.
    const on = x * u + z * w, off = z * u - x * w, reach = o.length / 2 + 0.6;
    if (Math.abs(off) > FAR || on < -FAR || on > length + FAR) continue;
    const speedOn = o.vx * u + o.vz * w, speedOff = o.vz * u - o.vx * w;
    if (Math.abs(speedOff) < 0.4) {
      // It stands on the crossing, or goes along it. The first one can go round.
      if (Math.abs(off) < reach && Math.abs(speedOn) > 1 && on > -8 && on < length + 8) return false;
      continue;
    }
    // When it gets to the crossing, when it has left it, and whereabouts.
    const near = (-off - Math.sign(speedOff) * reach) / speedOff, far = (-off + Math.sign(speedOff) * reach) / speedOff;
    if (far < 0) continue;
    const at = on + speedOn * Math.max(0, (near + far) / 2);
    if (at < -SIDE || at > length + SIDE) continue;
    if ((at - SIDE) / pace < far + spare / 2 && (at + SIDE) / pace > near - spare) return false;
  }
  return true;
}
