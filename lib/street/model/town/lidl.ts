// The Lidl in Vangedevej: a long low building of pale brick, with a grey tower on the corner
// where one goes in and a pizzeria in the wing behind it, and its car park.
import { Model, solid, type Point } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { turning, type Corner } from '@/lib/street/plan/clip';
import { LIDL, ordinary } from '@/lib/street/town/places';
import { distantCars } from '../vehicles';
import { asphalt, brick, dark, glass, lamp, lawn, letters, metal, paving, PI, reflection, ribbed, tile, turn, white, windows } from '../materials';
import { lay, type Here } from './ground';
import { put } from './kerbside';

const PALE = 0xb5a78f, PANEL = 0x8b8f96, SLAB = 0xb9b2a2, BLUE = 0x1f4fa3, SUN = 0xf6d32b, SCARLET = 0xd8232a;
export const corner = { x: -832.5, z: -643.2 } as const;
// Along the front with the tower at its right end, x to the right and z out to the car park.
const ALONG = Math.atan2(-0.824, 0.567);

const spots = (list: readonly (readonly [number, number])[], y: number): Point[] => list.map(([x, z]) => [x, y, z]);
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

const doubleLamp = (p: Model, night: boolean) => {
  p.box(-0.08, 0, -0.08, 0.16, 6.2, 0.16, dark);
  p.wire([0, 0, 0], [0, 6.2, 0], dark);
  p.box(-1.5, 6.1, -0.08, 3, 0.1, 0.16, dark);
  for (const x of [-1.6, 1]) p.box(x, 6, -0.18, 0.6, 0.1, 0.36, night ? 0x1fff2c1 : white);
  if (night) p.light(0, 5.9, 0);
};

export function shop(m: Model, night: boolean) {
  const base = land(corner.x + 2, corner.z + 2), house = m.level(base), h = 5;
  // The walls, all the way round, and the roof over them in the pieces it falls into.
  const line = LIDL.map(([x, z]): Corner => [x, 0, z]);
  if (turning(line) < 0) line.reverse();
  const from = house.mesh.length;
  line.forEach(([x, , z], i) => {
    const [u, , v] = line[(i + 1) % line.length], far = Math.hypot(u - x, v - z);
    house.at(u, 0, v, Math.atan2(z - v, x - u)).wall(0, -4, 0, far, h + 4, PALE, brick);
  });
  for (let i = from; i < house.mesh.length; i++) house.mesh[i].outward = true;
  const p = house.at(corner.x, 0, corner.z, ALONG);
  // In the frame of the front: (x, z) of the corners, as the outline has them.
  const roof = (list: readonly (readonly [number, number])[]) => p.face(spots(list, h), 0x6f7278, solid);
  roof([[0, 0], [-0.8, -16.9], [-7.2, -22.4], [-21.9, -18.6], [-24.5, 0]]);
  roof([[-24.5, 0], [-21.9, -18.6], [-50.1, -17.4], [-49.4, 0.4], [-30.4, 9.9]]);
  roof([[-30.4, 9.9], [-49.4, 0.4], [-42.5, 18.4]]);
  roof([[-0.8, -16.9], [6.1, -12.5], [34.7, -16.5], [34.7, -27.3], [-7.2, -22.4]]);
  p.box(-24.5, h, -0.3, 17, 0.35, 0.36, metal);

  // The tower, with the blue sign on both sides that one comes from.
  p.box(-7.4, -1, -7.4, 7.7, 9.4, 7.7, PANEL, ribbed);
  p.box(-7.5, 8.4, -7.5, 7.9, 0.2, 7.9, metal);
  const side = p.at(0.3, 0, 0.3, -turn);
  lidlSign(p.at(-3.55, 0, 0.3), 0, 6, 3.9, night);
  lidlSign(side, 3.85, 6, 3.9, night);
  // The glass round the corner under a dark roof with lights in it.
  const pane = night ? 0x1f6e3b4 : glass;
  const front = (q: Model, x: number, w: number, bays: number) => {
    q.wall(x, 0, 0.04, w, 3, dark);
    for (let i = 0; i < bays; i++) q.wall(x + (i * w) / bays + 0.08, 0.12, 0.07, w / bays - 0.16, 2.75, pane, reflection);
  };
  front(p.at(0, 0, 0.3), -14, 14.2, 7);
  front(side, 0, 7.6, 4);
  p.box(-14.4, 3.05, 0.3, 17, 0.4, 2.5, 0x3a3d45);
  p.box(0.3, 3.05, -7.6, 2.3, 0.4, 7.9, 0x3a3d45);
  for (let x = -13; x < 2; x += 2.4) p.floor(x, 3.03, 1.2, 0.5, 0.5, night ? lamp : white);
  // The doors, two leaves, and what is said beside them.
  p.wall(-5.4, 0, 0.42, 2.9, 2.6, 0x2c2f38);
  for (const x of [-5.25, -3.9]) p.wall(x, 0.05, 0.45, 1.25, 2.4, night ? 0x1fff2d0 : 0x9fb4bd, reflection);
  p.wall(-9.3, 1.1, 0.42, 1.5, 1, 0xf2efe4);
  p.wall(-9.2, 1.35, 0.44, 1.3, 0.5, 0x2d7a3f, letters('PANT'), true);
  // The trolleys under their glass roof.
  const trolleys = p.at(-23.6, 0, 0.6);
  for (const x of [0, 4.4, 8.8]) for (const z of [0, 2.6]) trolleys.box(x, 0, z, 0.1, 2.4, 0.1, dark);
  trolleys.box(-0.1, 2.4, -0.1, 9.1, 0.12, 2.9, 0x9fb4bd);
  trolleys.box(0.4, 0.35, 0.3, 8, 0.62, 0.62, 0xa8adb3, ribbed);
  trolleys.box(1.2, 0.35, 1.4, 6.4, 0.62, 0.62, 0xa8adb3, ribbed);
  trolleys.wall(0.4, 0.92, 0.94, 8, 0.12, SCARLET);
  // The storey on top, of dark boards behind a railing, and the stairs up to it.
  p.box(-31, h, -16, 21, 3.4, 12, 0x51443a, windows);
  p.box(-31.3, h + 3.4, -16.3, 21.6, 0.25, 12.6, metal);
  for (const y of [0.55, 1.05]) p.box(-24.4, h + y, -0.6, 16.6, 0.06, 0.06, metal);
  for (let x = -24; x < -8; x += 2) p.box(x, h, -0.6, 0.06, 1.1, 0.06, metal);
  p.box(-29.4, -3, -5.4, 4.6, 12, 5.6, PALE, brick);

  // The pizzeria and the kiosk in the wing, with a striped awning over their windows.
  const wing = p.at(6.1, 0, -12.5, Math.atan2(-4, 28.6)), warm = night ? 0x1ffd89a : 0x6d7f88;
  for (const [i, words] of ['KIOSK', '', 'LAGO DI GARDA', ''].entries()) {
    const x = 1.2 + i * 6.8;
    wing.wall(x, 0.3, 0.05, 5.4, 2.5, dark);
    for (const u of [0.1, 2.75]) wing.wall(x + u, 0.4, 0.08, 2.5, 2.25, warm, reflection);
    if (!words) continue;
    wing.box(x - 0.2, 3.25, 0, words.length * 0.62 + 0.8, 0.85, 0.12, i ? 0x2d6a3e : SCARLET);
    wing.wall(x + 0.2, 3.4, 0.14, words.length * 0.62, 0.55, night ? 0x1fff6da : white, letters(words), true);
  }
  wing.face([[14.6, 3.1, 0.05], [27.6, 3.1, 0.05], [27.6, 2.6, 1.5], [14.6, 2.6, 1.5]], 0x3d8a52, tile);
  for (const x of [16, 19, 22]) {
    wing.box(x, 0.72, 2, 0.8, 0.06, 0.8, white);
    wing.box(x + 0.36, 0, 2.36, 0.08, 0.72, 0.08, metal);
  }
}

// The car park, by rows: where the bays are, and which way their cars look.
const rows = [
  { x: -808.4, from: -634, to: -596, angle: 0 }, { x: -820, from: -628, to: -600, angle: PI }, { x: -825.1, from: -626, to: -600, angle: 0 }, { x: -836.2, from: -620, to: -600, angle: PI },
] as const;
// Bays 2.5 m wide, and those that are taken by a car that stays there.
export const bays = rows.flatMap(({ x, from, to, angle }, row) => Array.from({ length: Math.floor((to - from) / 2.5) }, (_, i) => ({
  x, z: from + (i + 0.5) * 2.5, angle, make: (i * 7 + row * 5) % 11 < 4 ? ordinary[(i * 5 + row * 3) % ordinary.length] : undefined,
})));

export function carPark(m: Model, night: boolean) {
  const area = (list: readonly (readonly [number, number])[], y: number, colour: number, stuff = asphalt) => lay(m, spots(list, y), colour, stuff);
  // Slabs right up to the walls, and the asphalt on them.
  area([[-808.5, -664], [-803.5, -642], [-823, -633], [-847, -616], [-850, -650], [-828, -684]], 0.03, SLAB, paving);
  area([[-823, -640.3], [-806.5, -642.6], [-805, -590], [-838.6, -594], [-840, -625.6]], 0.045, 0x837e80);
  area([[-805.9, -658.2], [-803.4, -646.4], [-806.5, -642.6], [-823, -640.3], [-827, -649.5], [-816, -655.4]], 0.045, 0x837e80);
  for (const { x, from, to } of rows) for (let z = from; z <= to; z += 2.5) m.floor(x - 2.4, 0.05, z, 4.8, 0.1, white);
  // An arrow in and one out.
  for (const [x, z, a] of [[-809.4, -655.4, 2.8], [-808.4, -648.6, -0.35]] as const) {
    const p = m.at(x, 0.052, z, a);
    p.floor(-1.2, 0, -0.09, 1.7, 0.18, white);
    p.face([[0.4, 0, -0.42], [1.2, 0, 0], [0.4, 0, 0.42]], white);
  }
  for (const [x, z] of [[-822.6, -632], [-822.6, -610], [-834, -596.5]]) doubleLamp(m.at(x, 0, z, turn), night);
  // Bicycles in their stand, by the way in.
  const stand = m.at(-829.4, 0.03, -648.6, ALONG);
  for (let i = 0; i < 7; i++) {
    stand.box(i * 0.6, 0, 0, 0.05, 0.75, 1, metal);
    if (i % 3 !== 1) {
      stand.box(i * 0.6 + 0.2, 0.32, -0.3, 0.06, 0.5, 1.5, [0x2f5f8a, 0xa53b32, 0x31463f, 0x222334][i % 4]);
      stand.box(i * 0.6 + 0.08, 0.95, 0.7, 0.3, 0.06, 0.06, dark);
    }
  }
  // A board on the pavement that says what is won today.
  const board = m.at(-818.5, 0.03, -655, ALONG + 0.4);
  for (const turned of [0, PI]) {
    const f = board.at(0, 0, 0, turned);
    f.face([[-0.45, 1.25, 0.06], [0.45, 1.25, 0.06], [0.45, 0, 0.35], [-0.45, 0, 0.35]], SUN);
    f.wall(-0.36, 0.72, 0.24, 0.72, 0.32, SCARLET, letters('VIND'), true);
  }
  // The clipped hedge along the road.
  for (const [x, z, w, d] of [[-812.4, -643.6, 8, 0.8], [-804.8, -640, 0.8, 47], [-838, -593.6, 32, 0.9]] as const) m.box(x, 0, z, w, 1, d, 0x6a7a3c, lawn);
}

export function lidlGround(m: Model, here: Here, night: boolean) {
  // The cars go with the tile they are on, and the rest with that of the door.
  for (const { x, z, angle, make } of bays) if (make !== undefined && here(x, z)) put(m, distantCars[make], x, 0.045, z, angle);
  if (!here(corner.x, corner.z)) return;
  carPark(m, night);
  shop(m, night);
}
