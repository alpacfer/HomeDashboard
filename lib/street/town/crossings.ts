// The two crossings on the way: in front of the station and in front of the Lidl. Where the
// arms of each end, the pieces of ground between them, and where one waits and walks over.
import { LEVEL } from '../plan/paving';
import { area, half, inner, type Corner } from '../plan/clip';
import { along, crossings, gapAt, halfAt, nearest, roads, TRACK, WALK, type Road, type RoadName } from './roads';

// `end` is the end of the road that lies at the crossing: 1 for its last metre. Going away
// from the crossing, `hand` 1 is on the right.
export type Arm = { road: Road; end: 0 | 1; heading: number };
export type CrossingName = keyof typeof crossings;
const arm = (name: RoadName, end: 0 | 1): Arm => {
  const road = roads[name], { angle } = along(road, end ? road.length - road.trim[1] : road.trim[0], 0);
  return { road, end, heading: end ? Math.atan2(-Math.sin(angle), -Math.cos(angle)) : angle };
};
const byHeading = (arms: Arm[]) => arms.sort((a, b) => a.heading - b.heading);
export const arms: Record<CrossingName, readonly Arm[]> = {
  station: byHeading([arm('avenue', 1), arm('north', 0), arm('bridge', 0)]),
  lidl: byHeading([arm('bridge', 1), arm('allé', 0), arm('south', 0)]),
};
// A place on an arm: so far beyond where the crossing ends, and so far to the right of the
// middle for somebody who goes away from it.
export function onArm({ road, end }: Arm, out: number, off: number) {
  const d = end ? road.length - road.trim[1] - out : road.trim[0] + out;
  return along(road, d, end ? -off : off);
}
export const armHalf = ({ road, end }: Arm, out: number) => halfAt(road, end ? road.length - road.trim[1] - out : road.trim[0] + out);
export const armGap = ({ road, end }: Arm, out: number) => gapAt(road, end ? road.length - road.trim[1] - out : road.trim[0] + out);
// How far out on every arm the middle of the zebra is, how wide it is, and where one stops.
export const ZEBRA = 2.6, ZEBRA_WIDTH = 3.4, STOP = 5.4;

// The ground of the crossings, each piece convex, its corners going round with x towards z.
export type Piece = { kind: 'road' | 'track' | 'walk' | 'drop'; corners: Corner[] };
const levels = { road: LEVEL.road, track: LEVEL.track, walk: LEVEL.pavement, drop: LEVEL.drop } as const;
// Where cars come out of the car park of the Lidl, between the road south and the allé.
export const ENTRY = { from: 0.34, to: 0.74 } as const;
function piecesOf(name: CrossingName): Piece[] {
  const all = arms[name], centre = crossings[name], list: Piece[] = [];
  const put = (kind: Piece['kind'], points: readonly { x: number; z: number }[]) =>
    list.push({ kind, corners: points.map(({ x, z }) => [x, levels[kind], z]) });
  for (const [i, a] of all.entries()) {
    const b = all[(i + 1) % all.length], one = armHalf(a, 0), two = armHalf(b, 0);
    const at = (off: number) => [onArm(a, 0, one + off), onArm(b, 0, -two - off)] as const;
    put('road', [centre, onArm(a, 0, -one), onArm(a, 0, one)]);
    const [p, q] = at(0), [r, s] = at(TRACK), [u, v] = at(TRACK + WALK);
    put('road', [centre, p, q]);
    if (name === 'lidl' && a.road === roads.south) {
      const part = (from: { x: number; z: number }, to: { x: number; z: number }, f: number) => ({ x: from.x + f * (to.x - from.x), z: from.z + f * (to.z - from.z) });
      for (const [f, g, kind] of [[0, ENTRY.from, ''], [ENTRY.from, ENTRY.to, 'drop'], [ENTRY.to, 1, '']] as const) {
        put(kind || 'track', [part(p, q, f), part(r, s, f), part(r, s, g), part(p, q, g)]);
        put(kind || 'walk', [part(r, s, f), part(u, v, f), part(u, v, g), part(r, s, g)]);
      }
    } else {
      put('track', [p, r, s, q]);
      put('walk', [r, u, v, s]);
    }
  }
  return list;
}
export const pieces: Record<CrossingName, readonly Piece[]> = { station: piecesOf('station'), lidl: piecesOf('lidl') };

// How high somebody stands above the land: on the asphalt, on the track, on the pavement or
// on the island in the middle. Which roads are near is worked out once for every square.
const CELL = 8, REACH = 18;
type Near = { roads: Road[]; pieces: Piece[] } | undefined;
const cells = new Map<number, Near>();
function near(i: number, j: number): Near {
  const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
  const found = Object.values(roads).filter((road) => nearest(road, x, z).away < REACH);
  const around = (['station', 'lidl'] as const).flatMap((name) => Math.hypot(crossings[name].x - x, crossings[name].z - z) < 40 ? pieces[name] : []);
  const square = [[x - 4, 0, z - 4], [x + 4, 0, z - 4], [x + 4, 0, z + 4], [x - 4, 0, z + 4]];
  const here = around.filter(({ corners }) => {
    let part: Corner[] = square;
    for (let k = 0; k < corners.length && part.length; k++) part = half(part, corners[k], corners[(k + 1) % corners.length], 1);
    return part.length > 2 && area(part) > 1e-6;
  });
  return found.length || here.length ? { roads: found, pieces: here } : undefined;
}
export function floor(x: number, z: number) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = i * 4096 + j;
  let here = cells.get(key);
  if (here === undefined && !cells.has(key)) cells.set(key, (here = near(i, j)));
  if (!here) return 0;
  for (const { corners, kind } of here.pieces) if (corners.every((p, k) => inner(p, corners[(k + 1) % corners.length], x, z) >= 0)) return levels[kind];
  let highest = 0;
  for (const road of here.roads) {
    const { d, off } = nearest(road, x, z), away = Math.abs(off), edge = halfAt(road, d);
    if (d < road.trim[0] || d > road.length - road.trim[1] || away > edge + TRACK + WALK) continue;
    const gap = gapAt(road, d);
    const level = away > edge + TRACK ? LEVEL.pavement : away > edge ? LEVEL.track : gap >= ISLAND && away < gap ? LEVEL.island : LEVEL.road;
    if (level > highest) highest = level;
  }
  return highest;
}
// From this on, what lies between the two directions is an island. Less is a line of paint.
export const ISLAND = 0.4;
