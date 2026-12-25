// Whole rides of those who have a bicycle of their own: from the drive of a house in the town
// to the stand by the Lidl and back again, and there from the square and back. They go by the
// cycle tracks, on the right like everybody else, and so somebody whose track is on the other
// side has a road to get over first. Where there is no light for that they stop, look, and go
// when nobody comes.
import { along, halfAt, TRACK, type Road } from '@/lib/street/town';
import { racks, wayIn, wayOut } from '@/lib/street/town/carpark';
import type { Home } from '@/lib/street/town/homes';
import { crossable, groundOf } from '../cars/ground';
import { Draft } from '../cars/network';
import { wrap } from '../body';
import { approachOf } from '../crossings';
import type { Approach } from '../junctions';
import { armOf, aside, BESIDE, comes, goes, LINE, MIDDLE } from './mouths';
import { lay, NOSE, STEP, TAIL, type Track } from './tracks';

type Spot = { x: number; z: number };
// A corner of the way: how fast they go up to it, and how much of either side the bend takes.
// Somebody stops there with the front wheel, if it says so: for a light, or to look, or both,
// and is through at `past`.
type Node = Spot & { limit: number; cut: number; wide: number };
type Stop = { at: Spot; past: Spot; way: Approach | undefined; looks: boolean };

// On the track, over a road, and in a garden or among the cars, in metres a second.
const TRACKS = 9, OVER = 3.4, SLOW = 2;
const EDGE = TRACK / 2 - 0.3;
const always: Approach = { x: 0, z: 0, c: 1, s: 0, outC: 1, outS: 0, stop: 0, far: 0, deck: false, north: true, east: false, open: true };

class Ride {
  private nodes: Node[] = [];
  private stops: Stop[] = [];
  to({ x, z }: Spot, limit = OVER, cut = 1.6, wide = 0.15) {
    this.nodes.push({ x, z, limit, cut, wide });
    return this;
  }
  stop(at: Spot, past: Spot, way?: Approach, looks = true) {
    this.stops.push({ at, past, way, looks });
    return this;
  }
  // Beside a road the way it is ridden there, from one place to another.
  beside(road: Road, dir: 1 | -1, from: number, to: number) {
    for (let d = from; (to - d) * dir > 0.5; d += 2 * dir) this.to(track(road, d, dir), TRACKS, 1.2, EDGE);
    return this.to(track(road, to, dir), TRACKS, 1.2, EDGE);
  }
  // After what `draft` has already.
  lay(name: string, draft = new Draft()): Track {
    const { nodes } = this;
    nodes.forEach((node, i) => {
      const { x, z, limit, cut, wide } = node, last = nodes[i - 1], next = nodes[i + 1];
      if (!last || !next) {
        draft.add(x, z, limit, wide, wide);
        return;
      }
      const into = Math.atan2(z - last.z, x - last.x), turn = wrap(Math.atan2(next.z - z, next.x - x) - into);
      if (Math.abs(turn) < 0.12) {
        draft.add(x, z, limit, wide, wide);
        return;
      }
      const size = Math.min(cut, 0.48 * Math.hypot(x - last.x, z - last.z), 0.48 * Math.hypot(next.x - x, next.z - z));
      draft.add(x - size * Math.cos(into), z - size * Math.sin(into), limit, wide, wide);
      draft.bend(into, turn, size, Math.min(limit, next.limit));
      draft.add(x + size * Math.cos(into + turn), z + size * Math.sin(into + turn), next.limit, wide, wide);
    });
    const ride = lay(name, draft);
    ride.lights = ride.lights.filter(({ way }) => !('crossing' in way));
    for (const { at, past, way, looks } of this.stops) {
      const line = nearest(ride, at) - NOSE, clear = nearest(ride, past) + TAIL;
      ride.lights.push({ line, clear, way: way ?? always, side: 0, box: false, looks });
    }
    ride.lights.sort((a, b) => a.line - b.line);
    return ride;
  }
}
function nearest(way: Track, { x, z }: Spot) {
  let best = 0, least = Infinity;
  for (let i = 0; i < way.count; i++) {
    const far = (way.x[i] - x) ** 2 + (way.z[i] - z) ** 2;
    if (far >= least) continue;
    least = far;
    best = i;
  }
  return best * STEP;
}
const track = (road: Road, d: number, side: number) => along(road, d, side * (halfAt(road, d) + MIDDLE));

const INSIDE = -0.6;
const station = { avenue: armOf('station', 'avenue'), north: armOf('station', 'north'), bridge: armOf('station', 'bridge') };
const lidl = { bridge: armOf('lidl', 'bridge'), allé: armOf('lidl', 'allé') };
const starts = (road: Road) => road.trim[0], ends = (road: Road) => road.length - road.trim[1];

// Up the avenue and over the mouth of the road north, in two goes, as one turns left here. Or
// from the north, where it is only round the corner.
function toBridge(ride: Ride, from: 'avenue' | 'north') {
  const { avenue, north, bridge } = station;
  if (from === 'avenue') {
    ride.stop(comes(avenue, LINE), goes(north, INSIDE), approachOf('station', 'avenue'), false);
    ride.to(goes(north, INSIDE), OVER, 1.6).to(comes(north, INSIDE), OVER, 1.6);
    const a = goes(north, INSIDE), b = comes(north, INSIDE), far = Math.hypot(b.x - a.x, b.z - a.z);
    ride.stop({ x: a.x + (1.4 * (b.x - a.x)) / far, z: a.z + (1.4 * (b.z - a.z)) / far }, b);
  } else ride.stop(comes(north, LINE), comes(north, INSIDE), approachOf('station', 'north'), false);
  return ride.to(goes(bridge, 0), OVER, 2).beside(bridge.road, 1, starts(bridge.road) + 1, ends(bridge.road));
}
// The bicycles by the door stand side by side. Behind them goes a way along the row, `off`
// metres from it.
const row = (n: number, off: number) => {
  const { x, z, angle } = racks[n];
  return { x: x - off * Math.cos(angle), z: z - off * Math.sin(angle) };
};
const beyond = (a: Spot, b: Spot, by: number) => {
  const far = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: b.x + (by * (b.x - a.x)) / far, z: b.z + (by * (b.z - a.z)) / far };
};
const FAR = 5.1, BACK = 3.6, last = racks.length - 1;
// They come round the outside of those who leave, and nobody has to wait for anybody else.
export const ENTER = { x: -821, z: -658.2 };
const LEAVE = { x: -819, z: -652.4 };
function toStand(ride: Ride) {
  return ride.to(aside(wayIn, BESIDE), OVER, 2.4).to(ENTER, SLOW + 1, 3)
    .to(beyond(row(0, FAR), row(last, FAR), 3), SLOW, 2.4).to(beyond(row(last, FAR), row(0, FAR), 3), SLOW);
}
// Beside the way in there is room on the ground for some more. Whoever leaves from there turns it
// round and rides out before the others.
export const GROUND = { x: ENTER.x - 2.4, z: ENTER.z - 1.86 };
function fromStand(past: Spot, ground: boolean) {
  const gate = aside(wayOut, BESIDE), ride = new Ride();
  if (ground) ride.to({ x: GROUND.x - 6, z: GROUND.z }, SLOW).to({ x: GROUND.x + 2.2, z: GROUND.z }, SLOW, 2);
  else ride.to(beyond(row(last, BACK), row(0, BACK), 2.6), SLOW).to(beyond(row(0, BACK), row(last, BACK), 1.8), SLOW, 1.8);
  return ride.to(LEAVE, SLOW, 3).to(gate, SLOW + 1, 1.6).stop(aside(wayOut, BESIDE, -0.6), past);
}

// Between the drive of a house and the track. From `u` metres inside it to the pavement.
const inside = ({ drive: { x, z, angle } }: Home, u: number) => ({ x: x + u * Math.cos(angle), z: z + u * Math.sin(angle) });
const DEEP = 0.7;
// Which way along the road the Lidl is.
const towards = ({ road }: Home) => (road.name === 'avenue' ? 1 : -1) as 1 | -1;
// Whether one gets from there to the Lidl on the tracks. Beside the road south it is round the
// corner, and on the wrong side.
export const rideable = (home: Home) => home.road.name !== 'south' && crossable(home);

// Straight over the road from the track on the far side, or at a slant where a car stands at the
// kerb there: how many metres along the road that is, the way `dir` goes.
const SLANTS = [0, 3, -3, 5.5, -5.5, 8, -8], CLEAR = 0.62;
function slant(home: Home, dir: number) {
  const { road, at } = home, to = inside(home, 0), { things } = groundOf(home);
  const free = ({ x, z }: Spot) => {
    for (let u = 0; u <= 1; u += 0.03) {
      const px = x + u * (to.x - x), pz = z + u * (to.z - z);
      for (const b of things) {
        const c = Math.cos(b.angle), s = Math.sin(b.angle), dx = px - b.x, dz = pz - b.z;
        if (Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - b.length / 2), Math.max(0, Math.abs(dz * c - dx * s) - b.width / 2)) < CLEAR) return false;
      }
    }
    return true;
  };
  return SLANTS.find((by) => free(track(road, at + by * dir, dir))) ?? 0;
}
function leaves(home: Home) {
  const { road, side, drive } = home, dir = towards(home), ride = new Ride();
  const at = home.at + (side === dir ? 0 : dir * slant(home, dir)), join = track(road, at, dir);
  ride.to(inside(home, drive.length - DEEP), SLOW).to(inside(home, -0.3), SLOW, 0.5).to(join, side === dir ? SLOW : OVER, 1.7);
  // A look before the pavement, and up to where they are out of everybody's way again.
  return ride.stop(inside(home, 0.1), track(road, at + 3.5 * dir, dir)).beside(road, dir, at + 4 * dir, dir > 0 ? ends(road) : starts(road));
}
function arrives(ride: Ride, home: Home) {
  const { road, side, drive } = home, dir = -towards(home) as 1 | -1, at = home.at + (side === dir ? 0 : dir * slant(home, dir));
  ride.beside(road, dir, dir > 0 ? starts(road) + 1 : ends(road) - 1, at - 4 * dir).to(track(road, at, dir), TRACKS, 1.7);
  if (side !== dir) ride.stop(track(road, at - 1.9 * dir, dir), inside(home, 0.5));
  return ride.to(inside(home, -0.3), side === dir ? SLOW : OVER, 0.5).to(inside(home, drive.length - DEEP), SLOW);
}

const laid = new Map<string, Track>();
const once = (name: string, make: (name: string) => Track) => {
  let way = laid.get(name);
  if (!way) laid.set(name, (way = make(name)));
  return way;
};
// From the square to the Lidl and back, for whoever is out in the town already.
export const squareOut = () => once('ride out square', (name) => {
  const { avenue } = station, ride = new Ride().beside(avenue.road, 1, starts(avenue.road) + 1, ends(avenue.road));
  return toStand(toBridge(ride, 'avenue').stop(comes(lidl.bridge, LINE), aside(wayIn, BESIDE, 1), approachOf('lidl', 'bridge'))).lay(name);
});
export const squareBack = (ground = false) => once('ride home square' + (ground ? ' ground' : ''), (name) => {
  const { road } = station.avenue;
  return overBridge('avenue', ground).beside(road, -1, ends(road) - 1, starts(road) + 1).lay(name);
});
// Out of the car park and over the bridge.
function overBridge(to: 'avenue' | 'north', ground: boolean) {
  const arm = station[to], { road } = lidl.bridge;
  return fromStand(goes(lidl.bridge, 1), ground).to(goes(lidl.bridge, 0), OVER, 2).beside(road, -1, ends(road) - 1, starts(road))
    .stop(comes(station.bridge, LINE), goes(arm, 1), approachOf('station', 'bridge'), to === 'north').to(goes(arm, 0), OVER, 2.4);
}
// From a house to the Lidl, and from there home: `ground` is for whoever has found no place in the
// row.
export const rideOut = (home: Home) => once('ride out ' + home.index, (name) => {
  const ride = leaves(home), { bridge, allé } = lidl, from = home.road.name;
  if (from === 'allé') return toStand(ride.stop(comes(allé, LINE), comes(allé, INSIDE), approachOf('lidl', 'allé'), false).to(comes(allé, INSIDE), OVER, 1.6)).lay(name);
  toBridge(ride, from === 'avenue' ? 'avenue' : 'north').stop(comes(bridge, LINE), aside(wayIn, BESIDE, 1), approachOf('lidl', 'bridge'));
  return toStand(ride).lay(name);
});
export const rideHome = (home: Home, ground = false) => once('ride home ' + home.index + (ground ? ' ground' : ''), (name) => {
  const { allé } = lidl, from = home.road.name;
  if (from === 'allé') return arrives(fromStand(goes(allé, 1), ground).to(goes(allé, 0), OVER, 2), home).lay(name);
  return arrives(overBridge(from === 'avenue' ? 'avenue' : 'north', ground), home).lay(name);
});
