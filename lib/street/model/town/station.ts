// Vangede station, which stands across its own railway like a bridge: the low dark building,
// the car park behind and the offices beside it, and the bridge that Vangedevej goes over the
// railway by. The tracks under all of it are in ./tunnel, the platform is in ./platform.
import { Model } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { along, halfAt, roads, TRACK, WALK } from '@/lib/street/town/roads';
import { ordinary } from '@/lib/street/town/places';
import { FLOOR, house, locate, STAIRS, TUNNEL } from '@/lib/street/town/rail';
import { HALL } from '@/lib/street/trains/places';
import { distantCars, motorwayCars } from '../vehicles';
import { asphalt, brick, dark, glass, lamp, letters, metal, paving, PI, reflection, white, windows } from '../materials';
import type { Tree } from '@/lib/street/town/tiles';
import { woods } from './gardens';
import { lay, type Here } from './ground';
import type { Work } from './railway';
import { put } from './kerbside';
import { platform } from './platform';

// Its walls stand on what is over the railway: see ./tunnel. Along x is its front, and its
// depth is towards the platform, where the stairs come up.
const DOOR = { from: 16.4, to: 19 } as const, HALLWAY = { to: 23.6, deep: 3.1, high: 2.6 } as const;
function building(m: Model, night: boolean) {
  const p = m.level(FLOOR).at(house.x, 0, house.z, house.angle), { long: w, deep: d } = house, h = 4.2, lit = night ? 0x1f6e3b4 : glass;
  const BRICK = 0x7d6a5c, FRAME = 0x33363f, low = TUNNEL.high - FLOOR;
  const front = p.at(w, 0, 0, PI), back = p.at(0, 0, d);
  // A wall, but for the opening that one walks through.
  const side = (q: Model, from: number, to: number, under: number, over: number) => {
    q.wall(0, under, 0, from, h - under, BRICK, brick);
    q.wall(to, under, 0, w - to, h - under, BRICK, brick);
    q.wall(from, over, 0, to - from, h - over, BRICK, brick);
    // Glass on either side of it, in panes.
    for (const [a, b] of [[6, from - 0.25], [to + 0.25, 28]]) {
      const count = Math.round((b - a) / 2.4), pane = (b - a) / count;
      q.wall(a, 0.1, 0.04, b - a, 3.2, dark);
      for (let i = 0; i < count; i++) q.wall(a + i * pane + 0.08, 0.2, 0.07, pane - 0.16, 3, lit, reflection);
    }
    q.box(5.9, 3.32, 0, 22.2, 0.72, 0.24, FRAME);
    q.wall(11.2, 3.4, 0.3, 11.6, 0.55, night ? 0x1fff6da : white, letters('VANGEDE STATION'), true);
  };
  const stairs = STAIRS.off - locate(back.x, back.z).off;
  side(front, w - DOOR.to, w - DOOR.from, -0.6, HALLWAY.high);
  side(back, stairs - STAIRS.half, stairs + STAIRS.half, low, HALL.high);
  for (const q of [p.at(0, 0, 0, PI / 2), p.at(w, 0, d, -PI / 2)]) q.wall(0, -4, 0, d, h + 4, BRICK, brick);
  p.box(-1.2, h, -1.6, w + 2.4, 0.55, d + 3.2, FRAME);
  // What one sees of the inside from the street: a way in that turns a corner.
  const light = night ? 0x1c9b48e : 0xb9ab92, { to, deep, high } = HALLWAY, wide = to - DOOR.from + 1;
  const q = p.at(DOOR.from - 1, 0, 0.1);
  q.floor(0, 0.03, -0.1, wide, deep, night ? 0x18a7f70 : 0x8a7f70);
  q.floor(0, high, 0, wide, deep, light);
  q.wall(0, 0, deep, wide, high, light);
  for (const x of [0, wide]) q.at(x, 0, 0, PI / 2).wall(0, 0, 0, deep, high, light);
  // The red sign of the S-train.
  const sign = m.at(-737, 0, -676.5, house.angle + PI / 2);
  sign.box(-0.07, 0, -0.07, 0.14, 4.4, 0.14, metal);
  for (const turned of [0, PI]) {
    const f = sign.at(0, 0, 0, turned);
    f.face(Array.from({ length: 6 }, (_, i): [number, number, number] => [0.75 * Math.cos((-i * PI) / 3), 4.5 + 0.75 * Math.sin((-i * PI) / 3), 0.09]), night ? 0x1d8232a : 0xc8202a);
    f.wall(-0.3, 4.12, 0.11, 0.6, 0.76, white, letters('S'), true);
  }
  // Bicycles, as everywhere at a station.
  const row = m.at(-750, 0.02, -669.4, house.angle);
  for (let i = 0; i < 16; i++) {
    row.box(i * 0.75, 0, 0, 0.05, 0.7, 0.9, metal);
    if (i % 5 !== 2) row.box(i * 0.75 + 0.22, 0.3, -0.3, 0.06, 0.55, 1.6, [0x2f5f8a, 0xa53b32, 0x31463f, 0x222334, 0xc9a43c][i % 5]);
  }
}

// Between the building and the pavement of the bridge it is all slabs, and behind it one parks.
const area = (m: Model, list: readonly (readonly [number, number])[], y: number, colour: number, stuff = asphalt) => lay(m, list.map(([x, z]) => [x, y, z]), colour, stuff);
const slabs = (m: Model) => area(m, [[-776, -654.5], [-716, -686.5], [-713, -674], [-728.2, -667], [-758.8, -650.8]], 0.035, 0xb9b2a2, paving);
function yard(m: Model) {
  area(m, [[-783, -634], [-758, -640], [-751.5, -637], [-733, -604], [-721, -574], [-750.9, -557.8], [-783, -607.7]], 0.04, 0x837e80);
  parkedThere(m, () => true, true);
}
function parkedThere(m: Model, here: Here, lines: boolean) {
  const p = m.at(-756, 0, -634, 1.065);
  for (let i = 0; i < 24; i++) for (const z of [-0.5, 16]) {
    if (lines) {
      p.floor(4 + i * 2.5, 0.045, z, 0.1, 4.8, white);
      continue;
    }
    const make = (i * 5 + z * 2) % 7;
    if (make < 3) {
      const u = 5.3 + i * 2.5, v = z + 2.4, x = p.x + p.c * u - p.s * v, w = p.z + p.s * u + p.c * v;
      if (here(x, w)) put(m, (z < 0 ? motorwayCars : distantCars)[ordinary[(i * 3 + Math.round(z + 1)) % ordinary.length]], x, 0.04, w, 1.065 + (z < 0 ? -PI / 2 : PI / 2));
    }
  }
}

function offices(m: Model, night: boolean) {
  const p = m.level(land(-692, -645)).at(-714.5, 0, -670.2, Math.atan2(59.5, 35.4)), long = 73.5, deep = 10.3;
  // Along x, with its depth towards the road on the side of -z.
  p.box(0, -3, -deep, long, 12.2, deep, 0x8a5a48, windows);
  p.box(-0.3, 9.2, -deep - 0.3, long + 0.6, 0.4, deep + 0.6, metal);
  for (const x of [10, 32, 54]) p.box(x, 9.6, -7, 5, 1.8, 4, 0x6f7278);
  p.box(-0.05, 0, -deep - 0.06, 8, 3, 0.08, night ? lamp : glass, reflection);
}

// One side of the bridge: what carries it, and a railing of blue-grey steel.
const bridge = (side: 1 | -1) => (m: Model) => {
  const road = roads.bridge;
  for (let d = 22; d < 78; d += 7) {
    const [a, b] = [d, d + 7].map((at) => along(road, at, side * (halfAt(road, at) + TRACK + WALK + 0.1)));
    const p = m.at(a.x, 0, a.z, Math.atan2(b.z - a.z, b.x - a.x)), long = Math.hypot(b.x - a.x, b.z - a.z);
    p.box(0, -1.3, -0.15, long, 1.45, 0.3, 0x9b978f);
    p.box(0, 1.1, -0.05, long, 0.09, 0.1, 0x6f8494);
    p.box(0, 0.6, -0.03, long, 0.05, 0.06, 0x6f8494);
    for (let u = 0; u < long; u += 1.75) p.box(u, 0.15, -0.04, 0.08, 1, 0.08, 0x6f8494);
  }
};

// The old pines on the corner across from the Lidl, and the mast that stands among them.
const pines: Tree[] = [[-787, -689, 15], [-781, -696, 17], [-776, -688.5, 14], [-790, -699, 16], [-770, -694, 12], [-795, -708, 13], [-764, -701, 11], [-783, -706, 14]]
  .map(([x, z, height]) => ({ x, z, height, kind: 'pine' }));
function corner(m: Model) {
  woods(m, pines);
  const mast = m.at(-774, 0, -703);
  mast.box(-0.22, 0, -0.22, 0.44, 26, 0.44, 0x9aa0a6);
  mast.wire([0, 0, 0], [0, 28, 0], 0x9aa0a6);
  for (const [i, y] of [22.5, 22.5, 22.5, 18.6].entries()) mast.at(0, 0, 0, i * 2.1).box(-0.16, y, 0.4, 0.32, 2.3, 0.16, 0xe3e2dc);
}

// All of it, in pieces that are built one after the other, each with the place that its middle
// is on.
const at = (x: number, z: number, draw: (m: Model, night: boolean) => void): Work => (m, here, night) => {
  if (here(x, z)) draw(m, night);
};
export const station: readonly Work[] = [
  (m, here) => parkedThere(m, here, false),
  at(-780, -698, corner), at(-752, -600, yard), ...platform, at(-690, -645, offices),
  at(house.x, house.z, slabs), at(house.x, house.z, bridge(-1)), at(house.x, house.z, bridge(1)), at(house.x, house.z, building),
];
