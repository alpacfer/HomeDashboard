// The roads from the square to the Lidl in Vangede: where their middle runs, how wide
// they are, and how they meet. Whoever lays the asphalt and whoever drives on it read
// the same lines. The middles are off the map (© OpenStreetMap contributors, ODbL), the
// widths from pictures taken in the street.
//
// All of it goes on from Ellegårdsvej as lib/street/traffic.ts has it, which ends at JOIN.
import { JOIN, roadPose, type Pose } from '../traffic';

// A place on the middle of a road, how far it is from there to the kerb, and to the edge
// of whatever lies between the two directions.
type Knot = readonly [x: number, z: number, half: number, gap?: number];
export type Road = {
  readonly name: RoadName;
  // Places every STEP metres, with the way the road runs there.
  readonly count: number;
  readonly length: number;
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly c: Float64Array;
  readonly s: Float64Array;
  readonly half: Float64Array;
  readonly gap: Float64Array;
  // How much of each end belongs to a junction.
  readonly trim: readonly [number, number];
};
export const STEP = 2;

const joint = roadPose(JOIN, 0), later = roadPose(JOIN - 13, 0);
export const crossings = {
  // Where Ellegårdsvej comes to Vangedevej, and across the railway where that turns off.
  station: { x: -706, z: -707 },
  lidl: { x: -796, z: -656 },
} as const;
const { station, lidl } = crossings;

const knots = {
  avenue: [
    [joint.x, joint.z, 6.62], [later.x, later.z, 6.62], [-200, -70.9, 5], [-254.8, -88, 5], [-269.1, -93.4, 5], [-280, -99.2, 5], [-290.6, -104.9, 5], [-302.6, -111.3, 5],
    [-338.9, -131.3, 5], [-380.1, -156.5, 5], [-407, -172.8, 5.4, 1], [-418, -182, 5.7, 1.4], [-431.6, -194, 5.8, 1.6], [-445, -212, 5.7, 1.5],
    [-470, -258.8, 5, 0.6], [-486.3, -285.4, 5], [-506.5, -326.6, 5], [-515.6, -345.7, 5], [-550.7, -409.3, 5], [-588.2, -478.6, 5],
    [-607.6, -519.5, 5], [-648.9, -597.9, 5], [-656.6, -614.4, 5], [-673.3, -646.1, 5.4], [-689.1, -675.1, 7, 0.6], [station.x, station.z, 8, 0.8],
  ],
  north: [
    [station.x, station.z, 8, 0.8], [-697.5, -722, 8, 0.8], [-689.5, -737.5, 7.6, 0.8], [-681.5, -752, 7, 0.6], [-671, -770.5, 5.4], [-664.8, -781.5, 4.8],
    [-641.2, -826.3, 4.6], [-630.6, -846.2, 4.6], [-600.2, -903.8, 4.6], [-586, -931, 4.6],
  ],
  bridge: [
    [station.x, station.z, 8.6, 0.8], [-722, -698.4, 8.6, 0.8], [-740.5, -687, 8.4, 0.8], [-760, -676.4, 8.4, 0.8], [-778, -665.6, 8.4, 0.8], [lidl.x, lidl.z, 8.6, 0.8],
  ],
  allé: [
    [lidl.x, lidl.z, 7.4, 0.6], [-800.6, -668, 7.2, 0.6], [-810, -685.6, 5.8, 0.2], [-821, -705, 4.9], [-855, -764.6, 4.7], [-889.9, -825.4, 4.7],
    [-926.1, -885.4, 4.7], [-949.2, -923.8, 4.7],
  ],
  south: [
    [lidl.x, lidl.z, 8.4, 1], [-793.4, -640, 8.4, 1], [-793.4, -618, 7.4, 1], [-793.4, -597, 6.6, 1], [-794.4, -572, 5.8, 0.8], [-798, -550, 5.2, 0.6],
    [-808.4, -517.4, 4.7], [-816.5, -494.3, 4.7], [-835.8, -455.2, 4.7], [-849, -429.7, 4.7], [-876, -379.6, 4.7],
  ],
} satisfies Record<string, readonly Knot[]>;
export type RoadName = keyof typeof knots;
const trims: Record<RoadName, readonly [number, number]> = {
  avenue: [0, 17], north: [16, 0], bridge: [17, 15], allé: [13, 0], south: [15, 0],
};

// The corners of the map are sharp and a road is not: each place is the middle of what
// lies around it, so many metres to either side.
const ROUND = 9;
function lay(name: RoadName): Road {
  const line: readonly Knot[] = knots[name], at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = at[at.length - 1];
  const sharp = (d: number, k: 0 | 1 | 2 | 3) => {
    // Straight on at either end, or the ends would creep in.
    const v = (i: number) => line[i][k] ?? 0, last = line.length - 1;
    if (k < 2 && d < 0) return v(0) + ((v(1) - v(0)) * d) / at[1];
    if (k < 2 && d > total) return v(last) + ((v(last) - v(last - 1)) * (d - total)) / (total - at[last - 1]);
    let i = 1;
    while (i < last && at[i] < d) i++;
    const f = Math.min(1, Math.max(0, (d - at[i - 1]) / (at[i] - at[i - 1])));
    return v(i - 1) + f * (v(i) - v(i - 1));
  };
  const soft = (d: number, k: 0 | 1 | 2 | 3) => {
    let sum = 0, all = 0;
    for (let u = -ROUND; u <= ROUND; u++) {
      const share = 1 - Math.abs(u) / (ROUND + 1);
      sum += share * sharp(d + u, k);
      all += share;
    }
    return sum / all;
  };
  const count = Math.round(total / STEP) + 1, list = () => new Float64Array(count);
  const road = { name, count, length: 0, x: list(), z: list(), c: list(), s: list(), half: list(), gap: list(), trim: trims[name] };
  for (let i = 0; i < count; i++) {
    const d = (i * total) / (count - 1);
    road.x[i] = soft(d, 0);
    road.z[i] = soft(d, 1);
    road.half[i] = soft(d, 2);
    road.gap[i] = soft(d, 3);
  }
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1), b = Math.min(count - 1, i + 1), dx = road.x[b] - road.x[a], dz = road.z[b] - road.z[a], far = Math.hypot(dx, dz);
    road.c[i] = dx / far;
    road.s[i] = dz / far;
    if (i) road.length += Math.hypot(road.x[i] - road.x[i - 1], road.z[i] - road.z[i - 1]);
  }
  return road;
}
export const roads = Object.fromEntries((Object.keys(knots) as RoadName[]).map((name) => [name, lay(name)])) as Record<RoadName, Road>;

// Where one is so many metres along a road, and so far to the right of its middle.
// `angle` is the way the road runs. Beyond its ends it goes straight on.
export function along(road: Road, d: number, off: number, out: Pose = { x: 0, z: 0, angle: 0 }): Pose {
  const { count, length, x, z, c, s } = road, f = (d / length) * (count - 1), i = Math.max(0, Math.min(count - 2, Math.floor(f))), t = f - i;
  const inside = Math.max(0, Math.min(1, t));
  const u = c[i] + inside * (c[i + 1] - c[i]), v = s[i] + inside * (s[i + 1] - s[i]), size = 1 / Math.sqrt(u * u + v * v);
  out.x = x[i] + t * (x[i + 1] - x[i]) - off * v * size;
  out.z = z[i] + t * (z[i + 1] - z[i]) + off * u * size;
  out.angle = Math.atan2(v, u);
  return out;
}
// How far it is from the middle of the road to its kerb there, and to the edge of what
// lies between the two directions.
const read = (list: Float64Array, road: Road, d: number) => {
  const f = Math.max(0, Math.min(road.count - 1.001, (d / road.length) * (road.count - 1))), i = Math.floor(f);
  return list[i] + (f - i) * (list[i + 1] - list[i]);
};
export const halfAt = (road: Road, d: number) => read(road.half, road, d);
export const gapAt = (road: Road, d: number) => read(road.gap, road, d);

// The other way about: how far along a road a place is, and how far to the right of it.
// Whoever knows which stretch of it is near looks at that alone, from one of its points up to
// another, and may lend the object for the answer.
export function nearest(road: Road, x: number, z: number, from = 0, to = road.count, out = { d: 0, off: 0, away: 0 }) {
  let best = from, least = Infinity;
  for (let i = from; i < to; i++) {
    const away = (road.x[i] - x) ** 2 + (road.z[i] - z) ** 2;
    if (away < least) {
      least = away;
      best = i;
    }
  }
  const dx = x - road.x[best], dz = z - road.z[best], c = road.c[best], s = road.s[best];
  out.d = (best * road.length) / (road.count - 1) + dx * c + dz * s;
  out.off = dz * c - dx * s;
  out.away = Math.sqrt(least);
  return out;
}

// Beside every one of these roads is a cycle track, a kerb higher than the road, and a
// pavement behind that.
export const TRACK = 1.9, WALK = 2.2;
// The middle of the lane next to the middle, and from there to the next one, where there
// are two: on the bridge, and in front of the lights at either end of it.
export const LANE = 1.75, NEXT = 3.4;
