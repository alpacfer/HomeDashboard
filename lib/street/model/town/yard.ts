// The car park behind Vangede station, and the corner of Sønderengen beside it, where one
// sits under large trees. What grows there is in lib/street/town/grounds.ts.
import type { Model } from '@/lib/street/render';
import { ordinary } from '@/lib/street/town/places';
import { distantCars, motorwayCars } from '../vehicles';
import { asphalt, dark, letters, metal, paving, PI, white } from '../materials';
import { lay } from './ground';
import { put } from './kerbside';
import { doubleLamp } from './lamps';
import type { Work } from './railway';

const area = (m: Model, list: readonly (readonly [number, number])[], y: number, colour: number, stuff = asphalt) => lay(m, list.map(([x, z]) => [x, y, z]), colour, stuff);
// Seen along the railway: u goes towards the city, and v away from the tracks.
const origin = { x: -756, z: -634, angle: 1.065 } as const, C = Math.cos(origin.angle), S = Math.sin(origin.angle);
const world = (u: number, v: number) => ({ x: origin.x + C * u - S * v, z: origin.z + S * u + C * v });
const PITCH = 2.5, DEEP = 4.8;
// Where each row begins and how many it has, which way they stand, and how many of ten are taken.
const rows = [
  { u: 4, v: -0.5, count: 24, turned: -1, busy: 7 }, { u: 4, v: 16, count: 23, turned: 1, busy: 6 },
  { u: 14, v: 20.9, count: 15, turned: -1, busy: 7 }, { u: 18.5, v: 29.2, count: 13, turned: 1, busy: 6 },
] as const;
const cars = rows.flatMap(({ u, v, count, turned, busy }, row) => Array.from({ length: count }, (_, i) => {
  const luck = (i * 7 + row * 4 + ((i * i) % 3)) % 10, at = world(u + (i + 0.5) * PITCH, v + DEEP / 2 + ((i % 3) - 1) * 0.12);
  // Most drive in with the nose first, and a few back in.
  return { ...at, row, taken: luck < busy, angle: origin.angle + ((luck === 2 ? -turned : turned) * PI) / 2, make: ordinary[(i * 3 + row * 4) % ordinary.length], near: row === 3 ? i % 2 === 0 : row === 2 && i % 4 === 1 };
})).filter((o) => o.taken);
// Those across the end by the station look at the house: how many bays, and which are taken.
const head = { x: -779, z: -633.2, angle: Math.atan2(-5, 21.5), count: 8, taken: [0, 2, 3, 5, 6] } as const;
const early: Work = (m, here) => {
  const c = Math.cos(head.angle), s = Math.sin(head.angle);
  for (const i of head.taken) {
    const u = (i + 0.5) * PITCH, x = head.x + c * u - s * 2.5, z = head.z + s * u + c * 2.5;
    if (here(x, z)) put(m, (i === 3 ? distantCars : motorwayCars)[ordinary[(i * 4 + 5) % ordinary.length]], x, 0.04, z, head.angle + (i === 5 ? PI : -PI) / 2);
  }
};

function ground(m: Model) {
  area(m, [[-779.6, -633.5], [-757.5, -638.5], [-755.1, -634.5], [-723.1, -576.8], [-750.9, -557.8], [-757.5, -566.5], [-779.6, -603]], 0.04, 0x837e80);
  const p = m.at(origin.x, 0, origin.z, origin.angle);
  const q = m.at(head.x, 0, head.z, head.angle);
  for (let i = 0; i <= head.count; i++) q.floor(i * PITCH, 0.045, 0.1, 0.1, DEEP, white);
  for (const { u, v, count } of rows) for (let i = 0; i <= count; i++) p.floor(u + i * PITCH, 0.045, v, 0.1, DEEP, white);
}
// Between two rows, and where one comes in.
const lamps = [world(22, 20.9), world(44, 20.9), world(3, 14)];
const posts: Work = (m, here, night) => {
  for (const { x, z } of lamps) if (here(x, z)) doubleLamp(m.at(x, 0, z, origin.angle + PI / 2), night);
};
// A row at a time: there are too many of them for one step of whoever builds.
const parked = rows.map((_, n): Work => (m, here) => {
  for (const { x, z, angle, make, near, row } of cars) if (row === n && here(x, z)) put(m, (near ? distantCars : motorwayCars)[make], x, 0.04, z, angle);
});

// The blue lorry that collects what people throw away stands there all day.
function lorry(m: Model) {
  const p = m.at(-776.2, 0.04, -621.5, PI / 2 - 0.04), BLUE = 0x2f66a8;
  for (const x of [-3, -1.8, 2.5]) for (const z of [-1.24, 0.9]) p.box(x - 0.5, 0, z, 1, 1, 0.34, 0x1f2026);
  p.box(-4.2, 0.7, -1.1, 7.6, 0.35, 2.2, 0x33363f);
  p.box(-4.4, 1.05, -1.25, 6, 2.6, 2.5, BLUE);
  p.box(1.85, 0.6, -1.22, 1.75, 2.35, 2.44, 0xe6e2d6);
  p.at(3.62, 0, 1.05, -PI / 2).wall(0, 1.75, 0, 2.1, 0.95, 0x33404e);
  for (const [z, a] of [[1.24, 0], [-1.24, PI]] as const) p.at(2.7, 0, z, a).wall(-0.6, 1.75, 0, 1.1, 0.85, 0x33404e);
  p.at(-1.4, 0, 1.27).wall(-1.9, 1.9, 0, 3.8, 0.8, white, letters('GENBRUG'), true);
  p.at(-1.4, 0, -1.27, PI).wall(-1.9, 1.9, 0, 3.8, 0.8, white, letters('GENBRUG'), true);
  p.box(-4.75, 1, -1.05, 0.4, 2.1, 2.1, 0x24508a);
}

// Slabs under the trees, and a round pillar with posters on it.
function corner(m: Model) {
  area(m, [[-783, -600.6], [-781.4, -601.6], [-762.2, -570.8], [-766.4, -570.6], [-776.5, -574.4], [-784.2, -576.2]], 0.03, 0xb3ab9b, paving);
  const p = m.at(-782, 0, -581.5), n = 8, r = 0.68, side = 2 * r * Math.tan(PI / n), posters = [0xc8443a, 0xe3d9bf, 0x2f6a8a, 0xe0a83c, 0x3b3d42, 0x5f8a4a, 0xe3d9bf, 0x8a4a7a];
  for (let i = 0; i < n; i++) {
    const q = p.at(0, 0, 0, (2 * PI * i) / n);
    q.wall(-side / 2, 0, r, side, 0.5, dark);
    q.wall(-side / 2, 0.5, r, side, 2.3, posters[i]);
    q.face([[-side * 0.62, 2.95, r + 0.14], [side * 0.62, 2.95, r + 0.14], [0, 3.6, 0]], 0x3f5a4c, undefined, 0.85 + 0.06 * (i % 3));
  }
  p.box(-0.72, 2.8, -0.72, 1.44, 0.15, 1.44, metal);
}
const at = (x: number, z: number, draw: (m: Model) => void): Work => (m, here) => {
  if (here(x, z)) draw(m);
};
export const yard: readonly Work[] = [...parked, early, posts, at(-752, -600, ground), at(-776, -621, lorry), at(-778, -588, corner)];
