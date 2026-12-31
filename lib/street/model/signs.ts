// Road signs: what is on each, and the posts they hang on. Most hang on a street
// lamp, as they do in Denmark, so they need no post of their own and nothing new
// stands in the way of anybody.
//
// A sign is larger here than on the street, or it would be three pixels wide. It
// is told by its outline and its colours, so those are right and the rest is left
// out. Every one faces local -z: who drives by a lamp on their right sees it.
//
// A new sign is a function in `faces`, and a line in `hung` or `signPosts` to put
// it somewhere.

import { Model, solid, type Mesh, type Point } from '@/lib/street/render';
import { CUT, EAST, islands, streetLights } from '@/lib/street/traffic';
import { PI, turn, white, dark, metal, gold, letters } from './materials';
import { model } from './shapes';
import { type Actor, asset } from './actor';
import { cycleStencil } from './markings';

const blue = 0x2262a8, red = 0xd2352c, black = 0x25232c, steel = 0x7f8790, motorway = 0x1c5c9e;

// A disc is eight-sided: at the size it is seen, that is a disc. `a` is where its
// first corner is.
function disc(p: Model, r: number, d: number, colour: number, a = PI / 8) {
  p.face(Array.from({ length: 8 }, (_, i): Point => [r * Math.cos(a + (i * PI) / 4), r * Math.sin(a + (i * PI) / 4), d]), colour);
}
function polygon(p: Model, d: number, colour: number, corners: [x: number, y: number][]) {
  p.face(corners.map(([x, y]): Point => [x, y, d]), colour);
}
// Signs shine back at whoever looks, so no side of one is in the shade.
function slab(p: Model, w: number, h: number, d: number, colour: number, x = 0, y = 0, tex = solid) {
  const left = x - w / 2, right = x + w / 2, top = y + h / 2, low = y - h / 2;
  p.face([[left, top, d], [right, top, d], [right, low, d], [left, low, d]], colour, tex, 1, true);
}
const words = (p: Model, text: string, w: number, h: number, d: number, colour: number, x = 0, y = 0) =>
  slab(p, w, h, d, colour, x, y, letters(text));

// Each on its own middle, facing +z, with a grey back.
const faces = {
  speed(p: Model) {
    disc(p, 0.42, 0, red);
    disc(p, 0.31, 0.02, white);
    words(p, '50', 0.46, 0.34, 0.04, black);
  },
  noStopping(p: Model) {
    disc(p, 0.42, 0, red);
    disc(p, 0.33, 0.02, blue);
    for (const s of [-1, 1]) polygon(p, 0.04, red, [[-0.26, s * 0.18], [-0.18, s * 0.26], [0.26, s * -0.18], [0.18, s * -0.26]]);
  },
  // Pass on this side.
  keepRight(p: Model) {
    disc(p, 0.36, 0, white);
    disc(p, 0.33, 0.02, blue);
    polygon(p, 0.04, white, [[-0.2, 0.13], [-0.13, 0.2], [0.09, -0.02], [0.02, -0.09]]);
    polygon(p, 0.04, white, [[0.2, -0.2], [0.17, 0.08], [-0.08, -0.17]]);
  },
  cycles(p: Model) {
    disc(p, 0.42, 0, white);
    disc(p, 0.39, 0.02, blue);
    slab(p, 0.66, 0.54, 0.04, white, 0, 0, cycleStencil);
  },
  // A path for those on foot and on bicycles together, a bicycle under somebody walking.
  shared(p: Model) {
    disc(p, 0.42, 0, white);
    disc(p, 0.39, 0.02, blue);
    slab(p, 0.42, 0.34, 0.04, white, 0, -0.14, cycleStencil);
    slab(p, 0.08, 0.09, 0.04, white, 0, 0.28);
    slab(p, 0.09, 0.13, 0.04, white, 0, 0.16);
    slab(p, 0.44, 0.03, 0.04, white, 0, 0.04);
  },
  // Where a signed way for bicycles goes.
  route(p: Model) {
    slab(p, 1.3, 0.34, 0, white);
    slab(p, 1.25, 0.29, 0.02, blue);
    slab(p, 0.34, 0.27, 0.04, white, -0.42, 0, cycleStencil);
    words(p, 'EMDRUP', 0.8, 0.2, 0.04, white, 0.2);
  },
  yield(p: Model) {
    polygon(p, 0, red, [[-0.5, 0.4], [0.5, 0.4], [0, -0.46]]);
    polygon(p, 0.02, white, [[-0.29, 0.28], [0.29, 0.28], [0, -0.22]]);
  },
  parking(p: Model) {
    slab(p, 0.8, 0.8, 0, white);
    slab(p, 0.74, 0.74, 0.02, blue);
    words(p, 'P', 0.4, 0.54, 0.04, white);
  },
  crossing(p: Model) {
    slab(p, 0.84, 0.84, 0, blue);
    polygon(p, 0.02, white, [[-0.36, -0.32], [0.36, -0.32], [0, 0.34]]);
    // Somebody walking over it: a head, a body and two legs.
    slab(p, 0.09, 0.1, 0.04, black, 0, 0.09);
    slab(p, 0.1, 0.16, 0.04, black, 0, -0.05);
    for (const s of [-1, 1]) polygon(p, 0.04, black, [[-0.03, -0.11], [0.03, -0.11], [s * 0.12 + 0.03, -0.29], [s * 0.12 - 0.03, -0.29]]);
  },
  // Where the lanes go, before a junction: for those who drive south, and north.
  south: (p: Model) => directions(p, ['KØBENHAVN', 'GENTOFTE', 'VANGEDE']),
  north: (p: Model) => directions(p, ['LYNGBY', 'VANGEDE', 'GENTOFTE']),
  street(p: Model) {
    slab(p, 2.5, 0.56, 0, white);
    slab(p, 2.44, 0.5, 0.02, blue);
    words(p, 'LYNGBYVEJ', 2.2, 0.38, 0.04, white);
  },
  ownStreet(p: Model) {
    slab(p, 2.7, 0.56, 0, white);
    slab(p, 2.62, 0.48, 0.02, blue);
    words(p, 'KONGELYSVEJ', 2.4, 0.36, 0.04, white);
  },
  // No way through: a road that ends at a red bar.
  deadEnd(p: Model) {
    slab(p, 0.8, 0.8, 0, white);
    slab(p, 0.74, 0.74, 0.02, blue);
    slab(p, 0.14, 0.44, 0.04, white, 0, -0.1);
    slab(p, 0.46, 0.14, 0.05, red, 0, 0.18);
  },
  noEntry(p: Model) {
    disc(p, 0.42, 0, white);
    disc(p, 0.4, 0.02, red);
    slab(p, 0.56, 0.15, 0.04, white);
  },
  // To the next part of town, with a red point on the side it lies.
  vangede(p: Model) {
    slab(p, 1.7, 0.42, 0, white, -0.12);
    polygon(p, 0, red, [[0.72, -0.21], [1.05, 0], [0.72, 0.21]]);
    words(p, 'VANGEDE', 1.4, 0.28, 0.02, red, -0.14);
  },
};
export type Sign = keyof typeof faces;
export const kinds = Object.keys(faces) as Sign[];
// How far each reaches from its middle: across, and up or down.
const sizes: Record<Sign, [number, number]> = {
  speed: [0.42, 0.42], noStopping: [0.42, 0.42], keepRight: [0.36, 0.36], cycles: [0.42, 0.42], shared: [0.42, 0.42], route: [0.65, 0.17], yield: [0.5, 0.46],
  parking: [0.4, 0.4], crossing: [0.42, 0.42], south: [1.3, 0.86], north: [1.3, 0.86], street: [1.25, 0.28], ownStreet: [1.35, 0.28],
  deadEnd: [0.4, 0.4], noEntry: [0.42, 0.42], vangede: [0.95, 0.21],
};

// Straight on, to the left and to the right.
function directions(p: Model, places: string[]) {
  slab(p, 2.6, 1.72, 0, white);
  slab(p, 2.52, 1.64, 0.02, blue);
  for (const [i, name] of places.entries()) {
    const y = 0.5 - i * 0.5, w = 0.21 * name.length;
    words(p, name, w, 0.38, 0.04, white, w / 2 - 0.68, y);
    arrow(p.at(-0.96, y, 0), [0, turn, -turn][i]);
  }
}

// An arrow pointing up, turned by `a` against the clock.
function arrow(p: Model, a: number, size = 1) {
  const c = size * Math.cos(a), s = size * Math.sin(a);
  const at = (corners: [number, number][]) => corners.map(([x, y]): [number, number] => [x * c - y * s, x * s + y * c]);
  polygon(p, 0.04, white, at([[-0.045, -0.17], [0.045, -0.17], [0.045, 0.03], [-0.045, 0.03]]));
  polygon(p, 0.04, white, at([[-0.15, 0.02], [0.15, 0.02], [0, 0.19]]));
}

// A sign with its middle at y, in front of a post that is `d` thick from its
// middle, and the same shape in grey for whoever comes from behind.
export function sign(m: Model, kind: Sign, y: number, d = 0.1) {
  const [w, h] = sizes[kind];
  faces[kind](m.at(0, y, -d - 0.03, PI));
  const back = m.at(0, y, -d + 0.01);
  if (kind === 'yield') polygon(back, 0, steel, [[-0.5, 0.4], [0.5, 0.4], [0, -0.46]]);
  else if (h === w && kind !== 'parking' && kind !== 'crossing' && kind !== 'deadEnd') disc(back, w, 0, steel);
  else slab(back, 2 * w, 2 * h, 0, steel);
  m.box(-0.12, y - 0.05, -d, 0.24, 0.1, 2 * d + 0.03, steel);
}

// From across the square: the plate and what is largest on it, without the black figure of
// a crossing, the second bar of a cross and the bracket. The boards are read from there.
export function farSign(m: Model, kind: Sign, y: number, d = 0.1) {
  const from = m.mesh.length, [w, h] = sizes[kind];
  faces[kind](m.at(0, y, -d - 0.03, PI));
  const small = w < 1, back = small ? 1.8 : 2;
  if (small) m.mesh.length = Math.min(m.mesh.length, from + 3);
  slab(m.at(0, y, -d + 0.01), back * w, back * h, 0, steel);
}

// Which lamps carry what, highest first, each with the height of its middle. By
// the side of the motorway, and where along the road: z on Lyngbyvej, and the
// distance from the west service road on the bridge.
const hung: { side: number; z?: number; x?: number; signs: [Sign, number][] }[] = [
  { side: 1, z: -147, signs: [['speed', 2.75]] },
  // The car park is round the next corner.
  { side: 1, z: -118, signs: [['parking', 2.75]] },
  { side: 1, z: -78, signs: [['cycles', 2.75]] },
  { side: 1, z: -52, signs: [['noStopping', 2.75]] },
  { side: 1, z: -28, signs: [['south', 4.25]] },
  { side: 1, z: 23, signs: [['street', 3.4], ['speed', 2.72]] },
  { side: 1, z: 39, signs: [['cycles', 2.75]] },
  { side: 1, z: 88, signs: [['noStopping', 2.75]] },
  { side: 1, z: 143, signs: [['speed', 2.75]] },
  { side: -1, z: -118, signs: [['noStopping', 2.75]] },
  { side: -1, z: -52, signs: [['cycles', 2.75]] },
  { side: -1, z: 88, signs: [['north', 4.25]] },
  { side: -1, z: 143, signs: [['speed', 2.75]] },
  { side: 1, x: -66, signs: [['noStopping', 2.75]] },
  { side: 1, x: -31, signs: [['crossing', 2.75]] },
  { side: -1, x: -31, signs: [['speed', 2.75]] },
  { side: -1, x: 89, signs: [['crossing', 2.75]] },
  { side: 1, x: 89, signs: [['speed', 2.75]] },
];
// The signs of each street lamp, in the order of `streetLights`.
export const signsOn = streetLights.map((light) => {
  return hung.find(({ side, z, x }) => light.side === side && light.at === (z ?? x) && light.across === (z === undefined))?.signs ?? [];
});

// The low yellow post at the end of an island, which tells drivers which way to
// pass. It gives way when it is hit, like a lamp.
export const bollard = model((m) => {
  m.box(-0.13, 0, -0.13, 0.26, 1.02, 0.26, gold);
  for (const y of [0.22, 0.62]) m.box(-0.14, y, -0.14, 0.28, 0.17, 0.28, dark);
  m.box(-0.045, 1.02, -0.045, 0.09, 0.42, 0.09, metal);
  sign(m, 'keepRight', 1.42, 0.05);
});
const yieldPost = model((m) => {
  m.box(-0.05, 0, -0.05, 0.1, 2.72, 0.1, steel);
  m.wire([0, 0, 0], [0, 2.72, 0], steel);
  sign(m, 'yield', 2.35, 0.05);
});

const post = (...signs: [Sign, number][]) => model((m) => {
  const top = Math.max(...signs.map(([, y]) => y)) + 0.35;
  m.box(-0.05, 0, -0.05, 0.1, top, 0.1, steel);
  m.wire([0, 0, 0], [0, top, 0], steel);
  for (const [kind, y] of signs) sign(m, kind, y, 0.05);
});

// Every post that carries nothing but signs: where, which way who reads it comes
// from, and what.
export type SignPost = { x: number; y: number; z: number; angle: number; mesh: Mesh };
export const signPosts: SignPost[] = [
  // At both ends of an island, towards those who drive up to it. The short ones are
  // refuges: people cross at the end by the junction, so there is none there.
  ...islands.flatMap(({ x, z, angle, length, at }) => [-1, 1].map((end) => {
    const d = end * (length / 2 - 0.45);
    return { x: x + d * Math.cos(angle), y: 0.32, z: z + d * Math.sin(angle), angle: angle + end * turn, mesh: bollard,
      inward: length < 10 && end * (at < EAST / 2 ? 1 : -1) > 0 };
  })).filter(({ inward }) => !inward),
  // Where Baldrianvej and Merianvej come out into Lyngbyvej.
  ...[51.6, 123].map((z) => ({ x: -10.6, y: 0.08, z, angle: -turn, mesh: yieldPost })),
  // The corners of Kongelysvej: its name and that it goes nowhere, to those who turn into it,
  // the way to Vangede, and Lyngbyvej from the end where nobody may drive in.
  { x: -10.2, y: 0.15, z: -106.4, angle: turn, mesh: post(['ownStreet', 3.05], ['deadEnd', 2.3]) },
  { x: -9.4, y: 0.15, z: -88.8, angle: 0, mesh: post(['vangede', 2.5]) },
  { x: -7.7, y: 0.15, z: -121.3, angle: PI, mesh: post(['noEntry', 2.4]) },
];

export function roadSigns(m: Model, assets?: Actor[]) {
  for (const { x, y, z, angle, mesh } of signPosts) {
    const p = m.at(x, y, z, angle);
    if (assets) asset(assets, p, 'pole', 0.14, 0.14, mesh);
  }
  gantry(m);
}

// Over the motorway far to the south, for those who drive to Copenhagen: between the bridges there is none.
function gantry(m: Model) {
  // From the edge of the side lane to the strip in the middle.
  const left = CUT.west + 0.9, right = CUT.middle, half = (right - left) / 2;
  const p = m.at((left + right) / 2, CUT.floor, 190);
  for (const x of [-half, half]) {
    p.box(x - 0.17, 0, -0.17, 0.34, 7.5, 0.34, steel);
    p.box(x - 0.35, 0, -0.35, 0.7, 0.8, 0.7, 0x9a948a);
  }
  for (const y of [6.62, 7.36]) p.box(-half, y, -0.09, 2 * half, 0.14, 0.18, steel);
  const bay = (2 * half) / 12;
  for (let i = 0; i < 12; i++)
    p.wire([i * bay - half, i % 2 ? 6.7 : 7.4, 0], [(i + 1) * bay - half, i % 2 ? 7.4 : 6.7, 0], steel);
  for (const [x, w, name] of [[2.9, 5.6, 'KØBENHAVN'], [-3.2, 4, 'EMDRUP']] as const) {
    const board = p.at(x, 6.35, -0.14, PI);
    slab(board, w, 2.5, 0, white);
    slab(board, w - 0.16, 2.34, 0.02, motorway);
    slab(board.at(0, 0, -0.03), w, 2.5, 0, steel);
    words(board, name, w - 0.7, 0.9, 0.04, white, 0, 0.36);
    for (const u of x > 0 ? [-1.5, 1.5] : [0]) arrow(board.at(u, -0.7, 0), PI, 2.4);
  }
}
