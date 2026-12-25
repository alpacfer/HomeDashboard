// Which houses of the town somebody lives in who comes and goes: those beside the main roads
// with a drive that a car fits into, and a front door that one can walk to from there. It is
// read off the map, and written down in lib/street/town/homes.ts, because the television has
// better things to do than to look for them.
//
//   npm run town:homes      writes the table afresh, after the map or a front has changed
import { readFileSync, writeFileSync } from 'node:fs';
import { fenceSize, frontOf } from '../lib/street/town/fronts.ts';
import { land } from '../lib/street/land.ts';
import { chances, dropAt, plotOf, seedOf } from '../lib/street/town/plots.ts';
import { stops } from '../lib/street/town/places.ts';
import { halfAt, nearest, roads, TRACK, WALK } from '../lib/street/town/roads.ts';
import { keys, tileOf } from '../lib/street/town/tiles.ts';

// How much of the width of a drive a car needs, from its middle.
const CAR = 1.05;
// The shortest that is any use, and how far the door may be from it.
const SHORT = 5.4, FAR = 13;
// How near to something one walks, and how far to the side of the middle of the drive.
const SHY = 0.42, BESIDE = [1.85, 1.6, 1.25, 0.9];
// How high a doorstep may be above the ground in front of it: one that is under it is no way in.
const LOW = 0.04, HIGH = 1;
// How far from where a bus halts, which would stand across it.
const BUS = 20;
// How many there are. More would be more to find a way between.
const MOST = 26;

// What is in the way: walls, what runs along the gardens with half its thickness, and trunks.
const outside = (o, x, z) => {
  const c = Math.cos(o.angle), s = Math.sin(o.angle), dx = x - o.x, dz = z - o.z;
  const u = Math.abs(dx * c + dz * s) - o.w / 2, v = Math.abs(dz * c - dx * s) - o.d / 2;
  return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v);
};
// Whether the walls of a house end above the ground at one of its corners, as they do on a slope.
const WALLS = 0.68;
const floats = (o) => [-o.w / 2, o.w / 2].some((u) => [-o.d / 2, o.d / 2].some((v) => land(o.x, o.z) - land(o.x + Math.cos(o.angle) * u - Math.sin(o.angle) * v, o.z + Math.sin(o.angle) * u + Math.cos(o.angle) * v) > WALLS));
// How far a place is from the nearest wall, hedge or trunk.
function gap({ houses, hedges, trees }, x, z) {
  let least = Infinity;
  for (const o of houses) least = Math.min(least, outside(o, x, z));
  for (const o of hedges) {
    const t = Math.max(0, Math.min(o.length, (x - o.x) * o.c + (z - o.z) * o.s));
    least = Math.min(least, Math.hypot(x - o.x - t * o.c, z - o.z - t * o.s) - o.half);
  }
  for (const o of trees) least = Math.min(least, Math.hypot(x - o.x, z - o.z) - (o.kind === 'bush' || o.kind === 'column' || o.kind === 'spruce' ? o.height * 0.2 : 0.25));
  return least;
}
const clear = (near, a, b, room) => {
  const far = Math.hypot(b.x - a.x, b.z - a.z);
  for (let d = 0; d <= far; d += 0.25) if (gap(near, a.x + ((b.x - a.x) * d) / far, a.z + ((b.z - a.z) * d) / far) < room) return false;
  return true;
};

// Where a drive comes out, if that is right behind the pavement of one of the main roads.
function mouth(d) {
  for (const road of Object.values(roads)) {
    const { d: at, off } = nearest(road, d.x, d.z), side = off > 0 ? 1 : -1;
    if (at > road.trim[0] + 24 && at < road.length - road.trim[1] - 24 && Math.abs(Math.abs(off) - halfAt(road, at) - TRACK - WALK) < 0.6 && !Object.values(stops).some((o) => o.road === road && o.side === side && Math.abs(o.at - at) < BUS)) return { road, at, side };
  }
}
const row = (o) => ({ x: o.x, z: o.z, c: Math.cos(o.angle), s: Math.sin(o.angle), length: o.length, half: Math.max(0.08, fenceSize(frontOf(o).kind)[1] / 2) });
function lay(d, all) {
  const where = mouth(d);
  if (!where || d.length < SHORT) return;
  const c = Math.cos(d.angle), s = Math.sin(d.angle), on = (t, off) => ({ x: d.x + t * c - off * s, z: d.z + t * s + off * c });
  const close = (o, reach) => Math.hypot(o.x - d.x, o.z - d.z) < reach;
  const near = { houses: all.houses.filter((o) => close(o, 45)), hedges: all.hedges.filter((o) => close(o, 18 + o.length)).map(row), trees: all.trees.filter((o) => close(o, 30)) };
  // For as far as there is nothing in the way of a car.
  let length = 0;
  for (let t = 0.75; t <= d.length; t += 0.25) {
    if ([-CAR, 0, CAR].some((off) => {
      const p = on(t, off);
      return gap(near, p.x, p.z) < 0.08;
    })) break;
    length = t;
  }
  if (length < SHORT) return;
  let best, least = FAR;
  for (const o of near.houses) {
    if (o.style === 'shed' || o.style === 'garage') continue;
    const { door, foot, like } = plotOf(o);
    if (!door || floats(o) || ['garages', 'carport', 'hut', 'fuel'].includes(like.shape)) continue;
    const hc = Math.cos(o.angle), hs = Math.sin(o.angle), out = (v) => ({ x: o.x + hc * door.x - hs * v, z: o.z + hs * door.x + hc * v });
    const front = o.d / 2, high = foot + dropAt(o, door.x), sill = out(front), before = out(front + 1.5 + 1.8 * Math.max(high, foot)), t = (before.x - d.x) * c + (before.z - d.z) * s, off = (before.z - d.z) * c - (before.x - d.x) * s;
    if (Math.abs(off) >= least || t < 0.4 || t > length + 6 || high < LOW || high > HIGH) continue;
    const hand = off < 0 ? -1 : 1, turns = Math.max(1.6, Math.min(t, length));
    for (const aside of BESIDE) {
      const walk = [on(-0.3, hand * 0.8), on(1.4, hand * Math.min(aside, Math.abs(off))), on(turns, hand * Math.min(aside, Math.abs(off))), before].filter((p, i, list) => !i || Math.hypot(p.x - list[i - 1].x, p.z - list[i - 1].z) > 0.5);
      if (!walk.every((p, i) => !i || clear(near, walk[i - 1], p, SHY))) continue;
      best = { house: o, ...where, drive: { x: d.x, z: d.z, angle: d.angle, length }, door: { ...sill, angle: o.angle + Math.PI / 2, foot: high }, walk };
      least = Math.abs(off);
      break;
    }
  }
  return best;
}

export function findHomes() {
  const tiles = keys.map(tileOf), all = { houses: tiles.flatMap((t) => t.houses), hedges: tiles.flatMap((t) => t.hedges), trees: tiles.flatMap((t) => t.trees) };
  const found = tiles.flatMap((t) => t.drives).map((d) => lay(d, all)).filter((o) => !!o);
  // One drive a house: the one that is nearer to its door.
  const far = ({ walk }) => walk.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - walk[i - 1].x, p.z - walk[i - 1].z) : 0), 0);
  const list = found.filter((a) => !found.some((b) => b !== a && b.house === a.house && far(b) < far(a)));
  // Those along the way first, and of too many every so many are left out.
  const luck = (o) => chances(seedOf(o.house)).rng();
  while (list.length > MOST) list.splice(list.indexOf(list.reduce((a, b) => (luck(b) < luck(a) ? b : a))), 1);
  return list.map((o, index) => ({ index, ...o }));
}

// One line for each of them, as homes.ts has it.
const n = (v) => String(Math.round(v * 100) / 100);
export const lineOf = ({ road, at, side, house, drive, door, walk }) =>
  `  ['${road.name}', ${n(at)}, ${side}, ${n(house.x)}, ${n(house.z)}, [${[drive.x, drive.z, drive.angle, drive.length].map(n).join(', ')}], [${[door.x, door.z, door.angle, door.foot].map(n).join(', ')}], [${walk.map((p) => `[${n(p.x)}, ${n(p.z)}]`).join(', ')}]],`;

if (process.argv[1]?.endsWith('build-homes.mjs')) {
  const file = new URL('../lib/street/town/homes.ts', import.meta.url), text = readFileSync(file, 'utf8'), list = findHomes();
  const begin = "const table: readonly Line[] = [\n", end = "];\nexport const homes", from = text.indexOf(begin) + begin.length;
  writeFileSync(file, text.slice(0, from) + list.map((o) => lineOf(o) + "\n").join("") + text.slice(text.indexOf(end, from)));
  console.log(list.length + ' homes in lib/street/town/homes.ts');
}
