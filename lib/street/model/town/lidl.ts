// The Lidl in Vangedevej: a long low building of pale brick on the corner of its car park,
// with glass and two blue signs where one goes in, the offices set back on its roof behind a
// railing, and garages at the back, where the ground is lower. The shops in the wing beside
// it are in ./pizzeria, and the car park in ./lidlpark.
import { Model, solid, type Point } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { LIDL } from '@/lib/street/town/places';
import { brick, dark, glass, lamp, letters, metal, PI, reflection, ribbed, white, windows } from '../materials';
import { shops, WING } from './pizzeria';
import type { Work } from './railway';

const PALE = 0xc2ad88, SHADED = 0xb09b78, PANEL = 0xb9bfc4, TIMBER = 0x5a4a3e, FELT = 0x74767a, BLUE = 0x1f4fa3, SUN = 0xf6d32b, SCARLET = 0xd8232a, SHUTTER = 0x3d4654;
const corner = { x: -832.5, z: -643.2 } as const;
// Along the front with the corner at its right end, x to the right and z out to the car park.
const ALONG = Math.atan2(-0.824, 0.567), HIGH = 5, UPPER = 3.3;
type Spot = readonly [x: number, z: number];

// A round face as two halves, since a face has eight corners at most.
function disc(m: Model, x: number, y: number, z: number, r: number, colour: number) {
  for (const from of [0, PI]) m.face(Array.from({ length: 8 }, (_, i): Point => [x + r * Math.cos(from - (i * PI) / 7), y + r * Math.sin(from - (i * PI) / 7), z]), colour);
}
export function lidlSign(m: Model, x: number, y: number, size: number, night: boolean) {
  const lit = (colour: number) => (night ? 0x1000000 | colour : colour), half = size / 2;
  m.box(x - half, y - half, 0, size, size, 0.14, lit(BLUE));
  disc(m, x, y, 0.16, half * 0.9, lit(SCARLET));
  disc(m, x, y, 0.18, half * 0.8, lit(SUN));
  m.wall(x - half * 0.62, y - half * 0.3, 0.2, half * 1.24, half * 0.62, lit(BLUE), letters('LIDL'), true);
}

const house = (m: Model) => m.level(land(corner.x + 2, corner.z + 2));
const flat = (list: readonly Spot[], y: number): Point[] => list.map(([x, z]) => [x, y, z]);
// The wall from one corner of the outline to the next, as one sees it from outside: x to the
// right, from the second of them to the first.
const facing = (m: Model, [x, z]: Spot, [u, v]: Spot) => ({ wall: m.at(u, 0, v, Math.atan2(z - v, x - u)), far: Math.hypot(u - x, v - z) });
const side = (m: Model, n: number) => facing(m, LIDL[n], LIDL[(n + 1) % LIDL.length]);
// Walls all round something, the corners going round as those of the shop do.
function around(m: Model, list: readonly Spot[], y: number, high: number, colour: number, stuff = solid) {
  const from = m.mesh.length;
  list.forEach((at, i) => {
    const { wall, far } = facing(m, at, list[(i + 1) % list.length]);
    wall.wall(0, y, 0, far, high, colour, stuff);
  });
  for (let i = from; i < m.mesh.length; i++) m.mesh[i].outward = true;
}

// The brick all the way round, a light edge on top of it, and the roof in the pieces it falls into.
function walls(m: Model) {
  const h = house(m);
  around(h, LIDL, -4, HIGH + 4.45, PALE, brick);
  LIDL.forEach((_, n) => {
    const { wall, far } = side(h, n);
    wall.box(-0.05, HIGH + 0.45, -0.3, far + 0.1, 0.1, 0.36, 0xa9adae);
  });
  const p = h.at(corner.x, 0, corner.z, ALONG), roof = (...list: Spot[]) => p.face(flat(list, HIGH), FELT, solid);
  roof([0, 0], [-0.8, -16.9], [-7.2, -22.4], [-21.9, -18.6], [-24.5, 0]);
  roof([-24.5, 0], [-21.9, -18.6], [-50.1, -17.4], [-49.4, 0.4], [-30.4, 9.9]);
  roof([-30.4, 9.9], [-49.4, 0.4], [-42.5, 18.4]);
  roof([-0.8, -16.9], [6.1, -12.5], [34.7, -16.5], [34.7, -27.3], [-7.2, -22.4]);
}

// Where one goes in: glass round the corner under a thin roof, with smooth panels over that and
// a blue sign on both sides of the edge. Further along the front there is only brick, with
// lights under the roof, a cupboard for parcels, and the stairs up to the offices.
function entrance(m: Model, night: boolean) {
  const h = house(m), p = h.at(corner.x, 0, corner.z, ALONG), round = side(h, 2), pane = night ? 0x1f6e3b4 : glass;
  const glazed = (q: Model, x: number, w: number, bays: number) => {
    q.wall(x, 0, 0.04, w, 3, dark);
    for (let i = 0; i < bays; i++) q.wall(x + (i * w) / bays + 0.07, 0.12, 0.07, w / bays - 0.14, 2.75, pane, reflection);
  };
  glazed(p, -8.4, 8.4, 5);
  // The side of it along the nook, seen from there: it begins at its left end.
  glazed(round.wall, 0, 7.6, 5);
  p.box(-8.6, 3.3, 0, 8.75, 1.95, 0.14, PANEL);
  round.wall.box(-0.15, 3.3, 0, 7.4, 1.95, 0.14, PANEL);
  for (const x of [-5.8, -2.9]) p.wall(x, 3.32, 0.16, 0.05, 1.9, 0x959ba1);
  lidlSign(p.at(-1.5, 0, 0.15), 0, 4.3, 1.8, night);
  lidlSign(round.wall.at(1.5, 0, 0.15), 0, 4.3, 1.8, night);
  // The roof along the front and round into the nook.
  p.box(-24.3, 3.02, 0, 24.5, 0.24, 2.1, 0xc6cacc);
  round.wall.box(-0.2, 3.02, 0, round.far - 0.6, 0.24, 2.1, 0xc6cacc);
  for (let x = -23.2; x < 0; x += 2.4) {
    p.floor(x, 3.0, 0.7, 0.5, 0.5, night ? lamp : white);
    if (x < -9) p.wall(x - 0.35, 1.9, 0.03, 1.2, 1.1, night ? 0x1f0c983 : 0xd6c096);
  }
  // The dark behind the doors, whose two leaves slide in front of it: see `townDoors` in
  // ../frame. And what is said beside them.
  p.wall(-5.4, 0, 0.3, 2.9, 2.6, 0x2c2f38);
  p.wall(-8.1, 1.1, 0.12, 1.4, 1, 0xf2efe4);
  p.wall(-8, 1.35, 0.14, 1.2, 0.5, SCARLET, letters('08-22'), true);
  // The cupboard, with its small doors.
  p.box(-15.8, 0, 0.05, 4.8, 2.05, 0.6, 0x8d959c);
  for (let i = 0; i < 6; i++) p.wall(-15.75 + i * 0.8, 0.08, 0.67, 0.72, 1.85, i === 3 ? 0x2f5fa6 : 0xa3abb1, ribbed);
  p.box(-15.9, 2.05, 0, 5, 0.1, 1, 0x6b737b);
  // In the nook, where one gives the bottles back.
  const wall = round.wall;
  wall.box(9.6, 3.55, 0, 2.9, 0.8, 0.12, white);
  wall.wall(9.9, 3.72, 0.14, 2.3, 0.46, 0x3a3d45, letters('PANT'), true);
  wall.wall(9.8, 0, 0.05, 2.4, 2.5, 0x2c2f38);
  wall.wall(10, 0.1, 0.08, 2, 2.2, night ? 0x1d9e2e0 : 0x66737c, reflection);
}

// A shaft of brick where the front bends, the steel stairs beside it, and the yard door in the
// south, where the lorries come.
function stairs(m: Model, night: boolean) {
  const h = house(m), bend = side(h, 4).wall, south = side(h, 5).wall, end = side(h, 6), p = h.at(corner.x, 0, corner.z, ALONG);
  h.at(-844.9, 0, -617.4, 0.12).box(-1.7, -2, -1.9, 3.8, 11, 3.8, PALE, brick);
  h.at(-844.9, 0, -617.4, 0.12).box(-1.8, 9, -2, 4, 0.12, 4, 0xa9adae);
  // Up along the wall to the terrace, from right to left.
  for (let i = 0; i < 9; i++) p.box(-13.6 - i * 0.95 - 4.4, 0.55 * i + 0.4, 0.15, 0.95, 0.08, 1.3, 0x7d8288);
  for (const z of [0.15, 1.45]) for (const y of [0, 0.95]) p.wire([-17.2, 0.4 + y, z], [-26, 5.2 + y, z], 0x6b7078);
  for (const [x, y] of [[-20.6, 2.1], [-24.6, 4.3]] as const) p.box(x, 0, 1.4, 0.09, y, 0.09, 0x6b7078);
  // A window and a door for those who work there, and the wide dark mouth of the store.
  bend.wall(1.4, 0.05, 0.05, 2.7, 2.7, dark);
  for (const x of [1.5, 2.4, 3.3]) bend.wall(x, 0.15, 0.08, 0.76, 2.5, night ? 0x1e8d6a4 : glass, reflection);
  south.wall(1.6, -1.2, 0.04, 6.6, 4.8, 0x23262c);
  south.wall(1.6, 3, 0.07, 6.6, 0.75, 0x5b6066, ribbed);
  south.box(1.2, 3.75, 0, 7.4, 0.2, 0.7, 0x8d9296);
  south.wall(2.6, -0.4, 0.06, 1.5, 1.3, 0x3f7a55);
  if (night) south.wall(2.2, 2.6, 0.09, 5.4, 0.14, lamp);
  for (const x of [1.3, 8.3]) for (let i = 0; i < 4; i++) south.box(x - 0.13, -0.8 + i * 0.4, 0.8, 0.26, 0.4, 0.26, i % 2 ? 0x26282e : 0xf0c22e);
  south.wall(10.3, 0, 0.05, 2.6, 2.5, dark);
  south.wall(10.4, 0.1, 0.08, 2.4, 2.3, glass, reflection);
  // The end is brick in two depths, with a grating high up and a way out over a few steps.
  for (const x of [1.4, 7.4, 13.2]) end.wall.wall(x, -1.6, 0.03, 4.6, 5.6, SHADED, brick);
  end.wall.wall(10.3, 3, 0.06, 1.7, 0.9, 0x565c62, ribbed);
  end.wall.wall(17.6, -0.9, 0.06, 1.1, 2.2, SHUTTER);
  end.wall.box(17.2, -1.6, 0, 1.9, 0.7, 1.5, 0xa7a196);
  for (const y of [-0.4, 0.1]) end.wall.box(17.2, y, 1.42, 1.9, 0.05, 0.05, metal);
}

// The offices on the roof: dark boards with windows all round, under a flat roof that reaches
// out, and in front of them a terrace with a railing.
const upstairs: readonly Spot[] = [[-851, -649.5], [-838.8, -642.2], [-853.5, -616], [-844.4, -609.6], [-844.2, -600.6], [-858, -603.8], [-871.6, -612.4]];
function storey(m: Model) {
  const h = house(m), out = (by: number): Spot[] => upstairs.map(([x, z]) => {
    const dx = x + 854, dz = z + 624, far = Math.hypot(dx, dz);
    return [x + (dx / far) * by, z + (dz / far) * by];
  });
  around(h, upstairs, HIGH, UPPER, TIMBER, windows);
  const eaves = out(1.1);
  around(h, eaves, HIGH + UPPER, 0.28, 0x3c3a3b);
  const top = (list: readonly Spot[], y: number, colour: number) => {
    h.face(flat([list[0], list[1], list[2], list[6]], y), colour, solid);
    h.face(flat([list[2], list[3], list[4], list[5], list[6]], y), colour, solid);
  };
  top(eaves, HIGH + UPPER + 0.28, 0x5d5f63);
  top(eaves, HIGH + UPPER, 0x6b5a4b);
  for (const [x, z] of [[-849, -640], [-856, -628], [-862, -616], [-851, -607]] as const) h.at(x, HIGH + UPPER + 0.28, z, ALONG).box(-1, 0, -0.7, 2, 0.35, 1.4, 0xc3ced4);
  // The railing along the front, round the corner and over the south end.
  for (const [n, from, to] of [[3, 0, 24.3], [2, 0.3, 16], [5, 0.3, 14.4]] as const) {
    const { wall } = side(h, n);
    for (const y of [0.95, 1.3]) wall.box(from, HIGH + y, -0.7, to - from, 0.05, 0.05, metal);
    for (let x = from; x <= to; x += 2.4) wall.box(x, HIGH, -0.7, 0.05, 1.35, 0.05, metal);
  }
}

// At the back one stands lower: five wide garages between piers of brick, doors and windows
// of those who live and work over them, and two shafts that stick out.
function behind(m: Model, night: boolean) {
  const h = house(m), back = side(h, 8), low = -2.75, { wall } = back;
  for (let i = 0; i < 5; i++) {
    const x = 1.2 + i * 5.3;
    wall.wall(x, low, 0.05, 4.4, 2.6, SHUTTER, ribbed);
    wall.wall(x, low + 2.6, 0.07, 4.4, 0.16, 0x8d8a80);
    wall.box(x + 4.62, low + 2.2, 0, 0.22, 0.34, 0.2, night ? lamp : 0xd9d6cc);
    if (i % 2) wall.wall(x + 0.4, 1.2, 0.03, 3.6, 2.6, SHADED, brick);
    else for (const u of [0.6, 2.6]) wall.wall(x + u, 1.6, 0.05, 1.1, 1.5, night && i === 2 ? 0x1f3dca6 : 0x39424e, reflection);
  }
  const wing = side(h, 10).wall;
  for (const [x, w] of [[3, 1], [6.2, 1], [9.4, 1.2], [14, 1], [17.6, 1], [21.2, 1.2]] as const) {
    wing.wall(x, -1.3, 0.05, w, 2.3, 0x333a45);
    wing.wall(x, 2, 0.05, w, 1.3, 0x3c4653, reflection);
  }
  side(h, 7).wall.wall(2, -1.4, 0.03, 13, 4.6, SHADED, brick);
  const shaft = side(h, 9).wall;
  shaft.box(5, -3.4, -1.5, 3.6, 9.6, 3, PALE, brick);
  shaft.box(4.9, 6.2, -1.6, 3.8, 0.12, 3.2, 0xa9adae);
  wing.box(28, -2.6, -1, 3.4, 8.6, 1.6, PALE, brick);
}
// In steps, since it is more than one can build at once, and by where most of each is.
const at = (x: number, z: number, draw: (m: Model, night: boolean) => void): Work => (m, here, night) => {
  if (here(x, z)) draw(m, night);
};
export const lidl: readonly Work[] = [
  at(corner.x, corner.z, walls), at(corner.x, corner.z, entrance), at(-845, -617, stairs), at(-855, -624, storey), at(-862, -636, behind),
  at(-835, -668, (m, night) => shops(house(m).at(corner.x, 0, corner.z, ALONG).at(WING.x, 0, WING.z, WING.angle), night)),
];
