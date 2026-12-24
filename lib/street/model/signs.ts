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
import { CROSS, EAST, NORTH, junctions, roadPose, streetLights } from '@/lib/street/traffic';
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
};
export type Sign = keyof typeof faces;
export const kinds = Object.keys(faces) as Sign[];
// How far each reaches from its middle: across, and up or down.
const sizes: Record<Sign, [number, number]> = {
  speed: [0.42, 0.42], noStopping: [0.42, 0.42], keepRight: [0.36, 0.36], cycles: [0.42, 0.42], yield: [0.5, 0.46],
  parking: [0.4, 0.4], crossing: [0.42, 0.42], south: [1.3, 0.86], north: [1.3, 0.86], street: [1.25, 0.28],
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
  else if (h === w && kind !== 'parking' && kind !== 'crossing') disc(back, w, 0, steel);
  else slab(back, 2 * w, 2 * h, 0, steel);
  m.box(-0.12, y - 0.05, -d, 0.24, 0.1, 2 * d + 0.03, steel);
}

// Which lamps carry what, highest first, each with the height of its middle. By
// the side of the motorway, and where along the road: z on Lyngbyvej, and the
// distance from the west service road on the bridge.
const hung: { side: number; z?: number; x?: number; signs: [Sign, number][] }[] = [
  { side: 1, z: -147, signs: [['speed', 2.75]] },
  { side: 1, z: -114, signs: [['cycles', 2.75]] },
  { side: 1, z: -79, signs: [['parking', 2.75]] },
  { side: 1, z: -49, signs: [['noStopping', 2.75]] },
  { side: 1, z: -26, signs: [['south', 4.25]] },
  { side: 1, z: 18, signs: [['street', 3.4], ['speed', 2.72]] },
  { side: 1, z: 40, signs: [['cycles', 2.75]] },
  { side: 1, z: 65, signs: [['noStopping', 2.75]] },
  { side: 1, z: 112, signs: [['speed', 2.75]] },
  { side: -1, z: -114, signs: [['noStopping', 2.75]] },
  { side: -1, z: -49, signs: [['cycles', 2.75]] },
  { side: -1, z: 65, signs: [['north', 4.25]] },
  { side: -1, z: 112, signs: [['speed', 2.75]] },
  { side: 1, x: -53, signs: [['noStopping', 2.75]] },
  { side: 1, x: -23, signs: [['crossing', 2.75]] },
  { side: -1, x: -23, signs: [['speed', 2.75]] },
  { side: -1, x: 89, signs: [['crossing', 2.75]] },
  { side: 1, x: 89, signs: [['speed', 2.75]] },
];
// The signs of each street lamp, in the order of `streetLights`.
export const signsOn = streetLights.map((light) => {
  const near = (p: { x: number; z: number }) => Math.hypot(p.x - light.x, p.z - light.z) < 0.5;
  return hung.find(({ side, z, x }) => near(z !== undefined ? { x: (side > 0 ? 0 : EAST) - side * 7.42, z } :
    roadPose(x!, side * (x! < 0 ? 9.13 : 9.66))))?.signs ?? [];
});

// The low yellow post at the end of an island, which tells drivers which way to
// pass. It gives way when it is hit, like a lamp.
export const bollard = model((m) => {
  m.box(-0.13, 0, -0.13, 0.26, 1.02, 0.26, gold);
  for (const y of [0.22, 0.62]) m.box(-0.14, y, -0.14, 0.28, 0.17, 0.28, dark);
  m.box(-0.045, 1.02, -0.045, 0.09, 0.42, 0.09, metal);
  sign(m, 'keepRight', 1.42, 0.05);
});
const post = (kind: Sign) => model((m) => {
  m.box(-0.05, 0, -0.05, 0.1, 2.72, 0.1, steel);
  m.wire([0, 0, 0], [0, 2.72, 0], steel);
  sign(m, kind, 2.35, 0.05);
});
const yieldPost = post('yield'), parkingPost = post('parking');

// The raised islands that split the lanes of the bridges, each along its deck.
const half = EAST / Math.cos(CROSS) / 2, middle = roadPose(half, 0);
export const islands = [
  ...junctions.filter((j) => !j.north).map(({ side, walkX, mid, slope }) => ({
    x: walkX - side * 1.25, z: mid - side * 1.25 * slope, angle: Math.atan(slope), length: 5.7, width: 1.2,
  })),
  { x: middle.x, z: middle.z, angle: CROSS, length: 26, width: 1 },
  { x: 24.5, z: NORTH, angle: 0, length: 21, width: 1.32 },
];

// Every post that carries nothing but signs: where, which way who reads it comes
// from, and what.
export type SignPost = { x: number; y: number; z: number; angle: number; mesh: Mesh };
export const signPosts: SignPost[] = [
  // At both ends of an island, towards those who drive up to it.
  ...islands.flatMap(({ x, z, angle, length }) => [-1, 1].map((end) => {
    const d = end * (length / 2 - 0.45);
    return { x: x + d * Math.cos(angle), y: 0.32, z: z + d * Math.sin(angle), angle: angle + end * turn, mesh: bollard };
  })),
  // Out of the car park behind the corner block, and into it.
  { x: -9.7, y: 0.1, z: -66.5, angle: -turn, mesh: yieldPost },
  { x: -9.7, y: 0.1, z: -77.6, angle: 0, mesh: parkingPost },
];

export function roadSigns(m: Model, assets?: Actor[]) {
  for (const { x, y, z, angle, mesh } of signPosts) {
    const p = m.at(x, y, z, angle);
    if (assets) asset(assets, p, 'pole', 0.14, 0.14, mesh);
  }
  gantry(m);
}

// Over the motorway, for those who drive south to Copenhagen.
function gantry(m: Model) {
  const p = m.at(16.25, -5.7, -47);
  for (const x of [-7.7, 7.7]) {
    p.box(x - 0.17, 0, -0.17, 0.34, 7.5, 0.34, steel);
    p.box(x - 0.35, 0, -0.35, 0.7, 0.8, 0.7, 0x9a948a);
  }
  for (const y of [6.62, 7.36]) p.box(-7.7, y, -0.09, 15.4, 0.14, 0.18, steel);
  for (let i = 0; i < 14; i++)
    p.wire([-7.5 + i * 1.1, i % 2 ? 6.7 : 7.4, 0], [-6.4 + i * 1.1, i % 2 ? 7.4 : 6.7, 0], steel);
  for (const [x, w, name] of [[3.2, 5.6, 'KØBENHAVN'], [-4.3, 4, 'EMDRUP']] as const) {
    const board = p.at(x, 6.35, -0.14, PI);
    slab(board, w, 2.5, 0, white);
    slab(board, w - 0.16, 2.34, 0.02, motorway);
    slab(board.at(0, 0, -0.03), w, 2.5, 0, steel);
    words(board, name, w - 0.7, 0.9, 0.04, white, 0, 0.36);
    for (const u of x > 0 ? [-1.5, 1.5] : [0]) arrow(board.at(u, -0.7, 0), PI, 2.4);
  }
}
