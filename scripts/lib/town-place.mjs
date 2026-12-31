// Where a place on the map is in the street of the display, and what is near what there.
// Part of `npm run town:build`: see scripts/build-town.mjs.
import { EDGE } from '../../lib/street/land.ts';
import { decks } from '../../lib/street/plan/paving.ts';
import { halfAt, nearest, roads, TRACK, WALK } from '../../lib/street/town/roads.ts';
import * as deadEnd from '../../lib/street/plan/kongelysvej.ts';
import { byCreek } from '../../lib/street/town/creek.ts';
import { byRailway, underpass } from '../../lib/street/town/rail.ts';
import { roadPose } from '../../lib/street/traffic.ts';

export const AREA = '55.7343,12.5165,55.7425,12.5445';
// Found by laying the 279 houses that were in the street already over the same ones on
// the map: 4 cm off on average, 7 at the most.
const LAT = 55.7378, LON = 12.5385, TURN = 0.547505969, X = -38.60881, Z = -9.95133;
const NORTH = 111320, EAST = NORTH * Math.cos((LAT * Math.PI) / 180), C = Math.cos(TURN), S = Math.sin(TURN);
export function toWorld(lat, lon) {
  const x = (lon - LON) * EAST, y = (LAT - lat) * NORTH;
  return [x * C - y * S + X, x * S + y * C + Z];
}
export function toMap(x, z) {
  const u = x - X, v = z - Z;
  return [LAT - (v * C - u * S) / NORTH, LON + (u * C + v * S) / EAST];
}

// How far from the roads the houses are taken along. Behind those there is only haze.
export const REACH = 215;
const main = Object.values(roads);
// The road that is nearest, and how far it is to the back of its pavement.
export function road(x, z) {
  let best, least = Infinity;
  for (const one of main) {
    const at = nearest(one, x, z), edge = at.away - halfAt(one, at.d) - TRACK - WALK;
    if (edge < least) { least = edge; best = { road: one, ...at, edge }; }
  }
  return best;
}
// Round the square one can see further to the west. As far as the allotments beyond the creek
// the hedges and the trees are measured, on a picture from the air (data/street-gardens.json):
// nothing is made up there.
export const measured = (x, z) => x > -400 && z > -320 && z < 272;
export const inTown = (x, z, reach = REACH) => x < EDGE && (road(x, z).edge < reach || measured(x, z));

export function toLine(line, x, z) {
  let least = Infinity, at;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, far = dx * dx + dz * dz;
    const t = far ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / far)) : 0, px = ax + t * dx, pz = az + t * dz;
    const away = Math.hypot(x - px, z - pz);
    if (away < least) { least = away; at = [px, pz]; }
  }
  return { away: least, at };
}
// The streets of the square go on past the edge of it, and Kongelysvej is none of the roads
// above: how far it is to the back of the pavement of the nearest, and which way leads off.
const ours = decks.map(({ north, from, to, edge }) => ({ edge, line: [from, to].map((at) => roadPose(at, 0, north)).map((p) => [p.x, p.z]) }));
export const ofSquare = (x, z) => ours.map(({ line, edge }) => {
  const { away, at } = toLine(line, x, z);
  return { edge: away - edge, u: (x - at[0]) / (away || 1), v: (z - at[1]) / (away || 1) };
}).reduce((a, b) => (a.edge < b.edge ? a : b));
// Whether it is on the railway or on its slopes, or on the path that goes under it.
const { west, steps, path } = underpass;
export const byRail = (x, z, margin = 1) => byRailway(x, z, margin) || [west, steps, path].some((line) => toLine(line, x, z).away < underpass.half + 1.2 + margin);

export function inside(line, x, z) {
  let odd = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, az] = line[i], [bx, bz] = line[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
}
// What has a model of its own, and the ground that goes with it: nothing else is put there.
export const reserved = [
  // The Lidl and the shops beside it, with their car park, Dalstrøget along the south of it, and
  // the kindergarten across that.
  [[-897, -615], [-886, -611], [-889, -596], [-891, -553], [-852, -540], [-811.5, -542], [-811.5, -563], [-801, -566], [-803, -583], [-803, -690], [-812, -694], [-828, -698.5], [-843, -720], [-852.5, -712], [-852.5, -703], [-878, -659.5]],
  // The station with the car park and the office block beside it.
  [[-706, -560], [-664, -612], [-706, -690], [-726, -684], [-783, -655], [-783, -604], [-785.5, -575.5], [-767.5, -570], [-757, -564], [-752, -552], [-716, -570]],
  // The two crossings.
  [[-690, -684], [-684, -724], [-706, -734], [-734, -712], [-724, -682]],
  [[-776, -650], [-778, -684], [-806, -694], [-822, -664], [-812, -632], [-780, -632]],
];
// Whether an outline is that of a house which has a model of its own at the end of Kongelysvej.
export const known = (line) => line.filter(([x, z]) => deadEnd.onBlock(x, z, 2)).length * 2 > line.length;
export const special = new Set([225921313, 224752536, 258623030]);
// A street goes over the creek, which is in a pipe there. Everything else keeps off it.
export const taken = (x, z, margin = 0, street = false) => (!street && byCreek(x, z, margin)) || deadEnd.taken(x, z, margin) || reserved.some((line) => inside(line, x, z) || (margin && toLine([...line, line[0]], x, z).away < margin));

// A number from 0 to 1 that always is the same for a place and a question.
export function chance(x, z, salt = 0) {
  let n = Math.imul(Math.round(x * 10), 0x9e3779b1) ^ Math.imul(Math.round(z * 10) + salt * 7919, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 15), 0xc2b2ae35);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
