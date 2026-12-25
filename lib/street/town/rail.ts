// The S-train line that Ellegårdsvej runs beside and Vangedevej crosses, with Vangede
// station: where the two tracks, the platform between them, the tunnel and the stairs are.
// The tracks are off the map (© OpenStreetMap contributors, ODbL), the height of the rails
// off a laser scan (© Mapterhorn, terrain of Denmark). See docs/RAILWAY.md.
//
// All of it is measured along one line, the middle between the two tracks: `d` is how far
// along it a place is, from the city to Farum, and `off` how far to the right of it, going
// that way. The track to Farum is on the right, at `halfAt(d)`, and the one into town at
// minus that. So a train, somebody on the platform and the edge they stand at are told by
// the same two numbers, however the line bends.
import { land } from '../land';

// What the lie of the land was made with (scripts/lib/town-terrain.mjs): places on the track
// to Farum, how high the rails are there, and from where to where they are in a cutting,
// which is no part of that ground. A change here changes the ground for everybody.
export const rail: readonly (readonly [x: number, z: number, y: number])[] = [
  [-453.3, 182.7, -4.3], [-454.9, 120.9, -4.4], [-461.4, 44.8, -4.5], [-473.5, -35.3, -4.5], [-489.6, -111.2, -4.1], [-513.2, -194.4, -3.3],
  [-536.4, -260.5, -2.6], [-568, -336.3, -1.8], [-586.8, -375.3, -1.4], [-637, -474.6, -0.7], [-688.6, -577.8, -0.3], [-712.4, -621.8, 0],
  [-754.6, -694.6, 0], [-792, -765, -0.4], [-828.9, -835.3, -0.9], [-889.8, -948.8, -1.6],
];
export const CUTTING = { from: -478, to: -835 } as const;
// From a track to the foot of the slope beside it, and to the top of the widest one.
export const BED = 2.9, BRINK = 8.3;

type Knot = readonly [x: number, z: number];
const farum: readonly Knot[] = [
  [-468.5, 358.2], [-461, 305.3], [-456.7, 272.8], [-454.7, 252.2], [-452.4, 218.7], [-451.7, 182.7], [-452.3, 146.6], [-453.4, 120.9], [-455, 95.7], [-457.1, 70.3],
  [-459.9, 44.8], [-463.2, 18.1], [-467.2, -8.6], [-472, -35.3], [-477.1, -61.9], [-482.3, -86.5], [-488.1, -111.2], [-495.3, -138.9], [-503, -166.1], [-511.7, -194.4],
  [-520.9, -222.6], [-527.8, -241.5], [-534.9, -260.5], [-542.1, -279], [-549, -296.2], [-557.7, -316.4], [-566.5, -336.3], [-575.5, -355.8], [-584.9, -374.6],
  [-686.5, -577.1], [-693.3, -590], [-701.5, -605], [-710.4, -620.8], [-719.9, -636.7], [-752.6, -693.6], [-826.9, -834.3], [-856.5, -890.1], [-887.8, -947.8], [-921.7, -1009.4],
  [-955.2, -1070.2],
];
const city: readonly Knot[] = [
  [-481, 363.7], [-470.5, 303.6], [-465.4, 272.2], [-462.5, 251.7], [-459, 217.9], [-456.8, 182.1], [-456.8, 146.8], [-457.8, 121.4], [-459.5, 96.2], [-461.6, 70.6], [-464.3, 45.2],
  [-467.8, 18.6], [-471.7, -8], [-476.2, -34.5], [-481.3, -60.9], [-486.3, -85.5], [-492.1, -109.9], [-499.3, -137.6], [-507, -164.7], [-515.8, -193.1], [-524.9, -221.1],
  [-531.9, -240.1], [-539, -259.2], [-546, -277.3], [-552.8, -294.3], [-561.6, -314.6], [-570.4, -334.6], [-579.4, -353.6], [-588.8, -373], [-597.9, -390.9], [-612.7, -419.3],
  [-627.8, -447.3], [-637.9, -465.5], [-648.2, -483.5], [-706.3, -582.4], [-715.1, -597.8], [-723.6, -613.4], [-732, -630], [-760.4, -689.5], [-776.7, -725.3], [-789.6, -752.7],
  [-802.9, -779.7], [-830.6, -832.2], [-860.7, -888.9], [-892, -946.6], [-925.8, -1007.6], [-959, -1067.8],
];

// A line without corners through these places, a point every STEP metres. Each is the middle
// of what lies up to ROUND metres to either side, as with the roads.
const STEP = 4, ROUND = 26;
function smooth(line: readonly Knot[]) {
  const at = [0], places: [number, number][] = [];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const last = line.length - 1, total = at[last], points: number[][] = [];
  for (let d = -ROUND, i = 1; d <= total + ROUND; d += 2) {
    while (i < last && at[i] < d) i++;
    const f = (d - at[i - 1]) / (at[i] - at[i - 1]);
    points.push([0, 1].map((k) => line[i - 1][k] + f * (line[i][k] - line[i - 1][k])));
  }
  const reach = ROUND / 2;
  for (let i = reach; i < points.length - reach; i += STEP / 2) {
    let x = 0, z = 0, all = 0;
    for (let k = -reach; k <= reach; k++) {
      const share = 1 - Math.abs(k) / (reach + 1);
      x += share * points[i + k][0];
      z += share * points[i + k][1];
      all += share;
    }
    places.push([x / all, z / all]);
  }
  return places;
}
// The place on a line that is nearest to another, looking on from `from`.
function nearestOn(line: readonly (readonly number[])[], x: number, z: number, from = 1) {
  let least = Infinity, best = from, share = 0;
  for (let i = Math.max(1, from); i < line.length && i < from + 60; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), away = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (away < least) [least, best, share] = [away, i, t];
  }
  return { i: best, share, away: least };
}

// The middle of the line, every STEP metres from the south of the net of the ground to its
// north: x, z, the way it runs, how high the rails are and how far off each track is.
const NORTH = -1022, SOUTH = 318;
const line = (() => {
  const right = smooth(farum), left = smooth(city), middle: number[][] = [];
  let i = 1;
  for (const [x, z] of right) {
    const near = nearestOn(left, x, z, i - 2), [a, b] = [left[near.i - 1], left[near.i]];
    i = near.i;
    const u = a[0] + near.share * (b[0] - a[0]), v = a[1] + near.share * (b[1] - a[1]);
    if (z < SOUTH && z > NORTH) middle.push([(x + u) / 2, (z + v) / 2, near.away / 2]);
  }
  const count = middle.length, list = () => new Float64Array(count), all = { count, x: list(), z: list(), y: list(), c: list(), s: list(), half: list() };
  // They are STEP metres apart to a few millimetres, and that is what `d` counts.
  const raw: number[] = [];
  let k = 1;
  for (const [x, z] of middle) {
    const near = nearestOn(rail, x, z, k), [a, b] = [rail[near.i - 1], rail[near.i]];
    // Past the ends of what was measured it goes on level.
    k = near.i;
    raw.push(a[2] + near.share * (b[2] - a[2]));
  }
  middle.forEach(([x, z, half], n) => {
    const a = middle[Math.max(0, n - 1)], b = middle[Math.min(count - 1, n + 1)], far = Math.hypot(b[0] - a[0], b[1] - a[1]);
    all.x[n] = x;
    all.z[n] = z;
    all.half[n] = half;
    all.c[n] = (b[0] - a[0]) / far;
    all.s[n] = (b[1] - a[1]) / far;
    let sum = 0, share = 0;
    for (let u = Math.max(0, n - 6); u <= Math.min(count - 1, n + 6); u++) {
      sum += raw[u];
      share++;
    }
    all.y[n] = sum / share;
  });
  return all;
})();
export const LENGTH = (line.count - 1) * STEP;

// A place by the line, and how high the rails are there: above the sea, not above the land.
export type Spot = { x: number; y: number; z: number; angle: number };
export function spotAt(d: number, off: number, out: Spot = { x: 0, y: 0, z: 0, angle: 0 }): Spot {
  const { x, z, y, c, s } = line, f = d / STEP, i = f < 0 ? 0 : f >= line.count - 1 ? line.count - 2 : Math.floor(f), t = f - i;
  const u = c[i] + t * (c[i + 1] - c[i]), v = s[i] + t * (s[i + 1] - s[i]);
  out.x = x[i] + t * (x[i + 1] - x[i]) - off * v;
  out.z = z[i] + t * (z[i + 1] - z[i]) + off * u;
  out.y = y[i] + t * (y[i + 1] - y[i]);
  out.angle = Math.atan2(v, u);
  return out;
}
export function halfAt(d: number) {
  const f = d / STEP, i = f < 0 ? 0 : f >= line.count - 1 ? line.count - 2 : Math.floor(f), t = f < 0 ? 0 : Math.min(1, f - i);
  return line.half[i] + t * (line.half[i + 1] - line.half[i]);
}
export function railAt(d: number) {
  const f = d / STEP, i = f < 0 ? 0 : f >= line.count - 1 ? line.count - 2 : Math.floor(f), t = f < 0 ? 0 : Math.min(1, f - i);
  return line.y[i] + t * (line.y[i + 1] - line.y[i]);
}
// The other way about. It goes through all of the line, so it is not for every frame.
export function locate(x: number, z: number) {
  let best = 0, least = Infinity;
  for (let i = 0; i < line.count; i++) {
    const away = (line.x[i] - x) ** 2 + (line.z[i] - z) ** 2;
    if (away < least) [least, best] = [away, i];
  }
  const dx = x - line.x[best], dz = z - line.z[best], c = line.c[best], s = line.s[best];
  return { d: best * STEP + dx * c + dz * s, off: dz * c - dx * s };
}
// The same with the way it runs there, for a camera beside it.
export const trackAt = (x: number, z: number) => {
  const { d, off } = locate(x, z), i = Math.max(0, Math.min(line.count - 1, Math.round(d / STEP)));
  return { d, off, angle: Math.atan2(line.s[i], line.c[i]) };
};
// How far from the line the ground beside it begins: on the right, 1, or on the left, -1.
// Where the rails are deep the slope up to it is wide, and nowhere is it over BRINK.
export function brinkAt(d: number, side: 1 | -1) {
  const half = halfAt(d), at = spotAt(d, side * (half + BED + 3)), deep = Math.abs(land(at.x, at.z) - at.y);
  return half + BED + Math.max(1.4, Math.min(BRINK - BED, 1.25 * deep));
}
// What stands within so many metres of the slopes, for `npm run town:build`.
export const byRailway = (x: number, z: number, margin = 0) => {
  const { d, off } = locate(x, z);
  return d > -20 && d < LENGTH + 20 && Math.abs(off) < brinkAt(Math.max(0, Math.min(LENGTH, d)), off > 0 ? 1 : -1) + margin;
};

// The station house stands across the line: its corner, and the way its front runs. The way
// in from the street is in the middle of that, and the stairs go down on the other side.
export const house = { x: -758.8, z: -652.8, angle: -0.487, long: 34.5, deep: 17.8 } as const;
const inHouse = (u: number, v: number) => {
  const c = Math.cos(house.angle), s = Math.sin(house.angle);
  return { x: house.x + c * u - s * v, z: house.z + s * u + c * v };
};
export const FLOOR = land(-740, -662);
// Where one goes in from the street, how far the door is open for them, and which way one
// faces coming out.
export const stationDoor = { ...inHouse(17.7, 0), angle: house.angle - Math.PI / 2, in: inHouse(17.7, 2.2), out: inHouse(17.7, -1.6) } as const;

// The line goes on under the house, the forecourt and the road: from the back of the house to
// the far edge of the bridge. How high it is in there, above the rails.
export const TUNNEL = { from: locate(inHouse(20.5, house.deep).x, inHouse(20.5, house.deep).z).d, to: locate(-756.1, -693.4).d, high: 5.15 } as const;
// And at its far end under another road, where it leaves the picture.
export const GATE = { from: LENGTH - 17, to: LENGTH - 2, high: 5.4 } as const;

// The platform: from its end towards the city to the foot of the stairs, and beside those a
// way on to the lift. It is as wide as the tracks leave room for, so far from the middle of
// each, and this high above the rails.
const foot = locate(-727.2, -632.7);
export const PLATFORM = { from: locate(-644.8, -485.4).d, to: foot.d } as const;
export const GAP = 1.86, DECK = 0.98;
export const edgeAt = (d: number) => halfAt(d) - GAP;
// The stairs: from their foot, `from`, up to the floor of the house, `to`, with a landing half
// way. `off` is their middle and `half` how far it is from there to the walls.
export const STAIRS = { from: foot.d, to: TUNNEL.from + 0.2, off: foot.off - 0.3, half: 1.9, step: 0.17, landing: 1.5 } as const;
// The lift is in the wall under the house, beside the stairs. One comes to it along them.
export const LIFT = { d: TUNNEL.from, off: STAIRS.off + STAIRS.half + 1.9, half: 0.75 } as const;

// The way for people under the tracks, further back towards the square: the top and the foot
// of its steps, the other end of the tunnel, and where the path comes up to the road. Its
// floor is so high at the steps, and falls by so much on the way through.
export const underpass = {
  steps: [[-549.1, -235.5], [-541.9, -236.7]], tunnel: [[-541.9, -236.7], [-514.7, -244.4]], path: [[-514.7, -244.4], [-486, -251.6], [-474.6, -254.4]],
  west: [[-585, -226.2], [-549.1, -235.5]], half: 1.5, floor: -5.35, fall: 0.6,
} as const satisfies Record<string, unknown>;
