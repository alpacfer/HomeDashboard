// The car park of the Lidl, as lib/street/town/carpark.ts has it: the asphalt and what is painted
// on it, the red bays in front of the wing, the house of glass for the trolleys, and the way in
// from the crossing with its zebra.
import { Model, type Point } from '@/lib/street/render';
import { LEVEL } from '@/lib/street/plan/paving';
import { asphalt as asphalted, DEEP, lamps, lidlBays, PITCH, racks, redRows, rows, southRow, stand, standing, trolleys } from '@/lib/street/town/carpark';
import { distantCars, motorwayCars } from '../vehicles';
import { asphalt, letters, metal, paving, PI, ribbed, turn, white } from '../materials';
import { bicycle } from './bicycles';
import { lay, type Here } from './ground';
import { put } from './kerbside';
import { doubleLamp } from './lamps';
import type { Work } from './railway';

const SLAB = 0xb9b2a2, GREY = 0x837e80, RED = 0xa8695a, SUN = 0xf6d32b, SCARLET = 0xd8232a;
type Spot = readonly [x: number, z: number];
const area = (m: Model, list: readonly Spot[], y: number, colour: number, stuff = asphalt) => lay(m, list.map(([x, z]): Point => [x, y, z]), colour, stuff);
// A line of paint from one place to another.
function stripe(m: Model, [x, z]: Spot, [u, v]: Spot, y = 0.052, wide = 0.12) {
  const far = Math.hypot(u - x, v - z);
  m.at(x, 0, z, Math.atan2(v - z, u - x)).floor(0, y, -wide / 2, far, wide, white);
}
function ground(m: Model) {
  // Slabs right up to the walls, and the asphalt on them.
  area(m, [[-808.7, -660.6], [-803.5, -642], [-823, -633], [-847, -616], [-850, -650], [-828, -684], [-821.6, -686.2]], 0.03, SLAB, paving);
  area(m, [[-839, -620], [-836, -598], [-842, -597]], 0.03, SLAB, paving);
  for (const piece of asphalted) area(m, piece, 0.045, GREY);
  // The lane between the red rows, and the bays on the south edge.
  area(m, [[-816, -655.4], [-827, -649.5], [-827.4, -656.5], [-830.6, -668.5], [-825.5, -681], [-820.8, -678.5], [-814.5, -662]], 0.042, GREY);
  area(m, [[-820.2, -593], [-806.4, -591], [-806.4, -588.2], [-820.2, -588.2]], 0.04, GREY);
  const bay = ({ x, z, angle }: { x: number; z: number; angle: number }) => m.at(x, 0, z, angle);
  for (const { bays, angle } of redRows) {
    const p = bay({ ...bays[0], angle }), q = bay({ ...bays[bays.length - 1], angle }), way = Math.sign(-(q.x - p.x) * p.s + (q.z - p.z) * p.c);
    const at = (o: Model, u: number, v: number): Spot => [o.x + o.c * u - o.s * v, o.z + o.s * u + o.c * v];
    area(m, [at(p, -2.6, -way * 1.4), at(p, 2.6, -way * 1.4), at(q, 2.6, way * 1.4), at(q, -2.6, way * 1.4)], 0.046, RED, paving);
    p.floor(-2.4, 0.052, -way * 1.25 - 0.05, DEEP, 0.1, white);
    for (const o of bays) bay({ ...o, angle }).floor(-2.4, 0.052, way * 1.25 - 0.05, DEEP, 0.1, white);
  }
  for (const o of southRow) m.floor(o.x - 1.3, 0.052, o.z - DEEP / 2, 0.1, DEEP, white);
}
function paint(m: Model) {
  for (const { x, from, to } of rows) for (let z = from; z <= to; z += PITCH) m.floor(x - DEEP / 2, 0.05, z, DEEP, 0.1, white);
  // Where nobody may stand: a corner with stripes in front of the doors, and a cross in yellow.
  const [a, b, c]: Spot[] = [[-828, -629], [-822.8, -638.4], [-822.8, -629]];
  for (const [from, to] of [[a, b], [b, c], [c, a]] as const) stripe(m, from, to);
  for (let z = -637; z < -629.4; z += 1.1) stripe(m, [-822.8, z], [-822.8 - (z + 638.4) * 0.52, Math.min(-629.1, z + 0.9)], 0.053, 0.22);
  // Triangles where one gives way, the double line between those who come and those who go, and
  // an arrow for either.
  for (let i = 0; i < 7; i++) {
    const p = m.at(-821.4 + i * 0.86, 0.052, -648.7 - i * 0.62, -0.62);
    p.face([[0, 0, 0], [0.5, 0, 0], [0.25, 0, -0.62]], white);
    if (i < 5) m.at(-819 + i * 0.95, 0.052, -640.6 - i * 0.3, -0.3).face([[0, 0, 0], [0.5, 0, 0], [0.25, 0, 0.62]], white);
  }
  const middle: Spot[] = [[-826, -640.6], [-823, -644], [-819, -646.8], [-814.6, -649.2], [-811.4, -650.6]];
  for (const off of [0, 0.32]) for (let i = 1; i < middle.length; i++) stripe(m, [middle[i - 1][0] + off, middle[i - 1][1] + off], [middle[i][0] + off, middle[i][1] + off]);
  for (const [x, z, way] of [[-812.6, -654, 2.8], [-812, -647.8, -0.35]] as const) {
    const p = m.at(x, 0.052, z, way);
    p.floor(-1.2, 0, -0.09, 1.7, 0.18, white);
    p.face([[0.4, 0, -0.42], [1.2, 0, 0], [0.4, 0, 0.42]], white);
  }
  // Over the way in one walks on a zebra that many wheels have worn, and those who cycle cross
  // the mouth of the allé on blue.
  const zebra = m.at(-808.9, LEVEL.drop + 0.012, -657.6, Math.atan2(12, 3.4));
  for (let u = 0.4; u < 12; u += 1.05) zebra.floor(u, 0, -1.6 + 0.35 * Math.sin(u * 5), 0.55, 3.1, Math.round(u / 1.05) % 3 ? 0xd9d3c2 : 0xb9b3a8);
  const blue = m.at(-806.6, LEVEL.paint - 0.004, -660.4, Math.atan2(-11.4, 20.6));
  for (let i = 0; i < 6; i++) blue.floor(i * 3.9, 0, -0.95, 3.9, 1.9, i % 2 ? 0x6f9fc4 : 0x5b93c0, asphalt);
  for (let u = 1; u < 23; u += 1.6) for (const v of [-1.1, 1]) blue.floor(u, 0.004, v, 0.7, 0.14, white);
}

// Panes in a frame, with rows of trolleys under it. These are among the small things: see
// lib/street/town/details/shopfront.ts.
function trolleyHouse(m: Model) {
  const p = m.at(trolleys.x, 0.03, trolleys.z, trolleys.angle), a = trolleys.long / 2, b = trolleys.wide / 2, FRAME = 0x5d676d, PANE = 0xa8c0c6;
  for (const x of [-a, 0, a - 0.1]) for (const z of [-b, b - 0.1]) p.box(x, 0, z, 0.1, 2.45, 0.1, FRAME);
  p.box(-a - 0.15, 2.45, -b - 0.15, trolleys.long + 0.3, 0.09, trolleys.wide + 0.3, 0xb2c9ce);
  for (let i = 0; i <= 4; i++) p.box(-a + (i * trolleys.long) / 4 - 0.04, 2.54, -b - 0.1, 0.08, 0.05, trolleys.wide + 0.2, FRAME);
  p.box(-a, 2.54, -0.04, trolleys.long, 0.05, 0.08, FRAME);
  // The panes stand on three sides, and one looks in between them over their lower half.
  for (const [q, w] of [[p.at(a, 0, b, -turn), trolleys.wide], [p.at(a, 0, -b, PI), trolleys.long]] as const) {
    q.wall(0, 0.15, 0, w, 0.95, PANE);
    q.box(0, 1.1, -0.03, w, 0.05, 0.06, FRAME);
    q.wall(0, 1.9, 0, w, 0.5, PANE);
  }
}
// What stands about: the lamps, the bicycles, and the boards on the corner that say what is won.
function standsAbout(m: Model, night: boolean) {
  for (const [x, z] of lamps) doubleLamp(m.at(x, 0, z, turn), night);
  const bicycles = m.at(stand.x, 0.03, stand.z, stand.angle);
  for (const [i, { x, z, angle, stays }] of racks.entries()) {
    bicycles.box(i * stand.every, 0, 0, 0.05, 0.75, 1, metal);
    if (stays) bicycle(m.at(x, 0.03, z, angle), i + 2);
  }
  for (const [x, z, way, colour, words] of [[-804.6, -643.6, 0.35, SCARLET, 'VIND'], [-811.2, -659, 0.9, 0x2456a8, 'LIDL PLUS']] as const) {
    const board = m.at(x, LEVEL.pavement, z, way);
    for (const turned of [0, PI]) {
      const f = board.at(0, 0, 0, turned), on: Point[] = [[-0.85, 2.1, 0.06], [0.85, 2.1, 0.06], [0.85, 0.25, 0.32], [-0.85, 0.25, 0.32]];
      f.face(on, colour);
      f.wall(-0.66, 1.4, 0.2, 1.32, 0.42, colour === SCARLET ? SUN : white, letters(words), true);
      f.wall(-0.6, 0.55, 0.31, 1.2, 0.6, colour === SCARLET ? 0x2b3a55 : SUN);
    }
    for (const u of [-0.9, 0.84]) board.box(u, 0, -0.4, 0.06, 0.24, 0.8, 0xd9d6cc);
  }
  // A screen of dark panels behind the hedge in the south, and a rail where the ground drops.
  for (let i = 0; i < 4; i++) m.box(-838 + i * 4.3, -0.4, -592.5, 4.2, 2.3, 0.1, 0x333c4a, ribbed);
  for (const y of [0.5, 1]) m.box(-806.1, y, -594, 0.05, 0.05, 6, 0xb9bcbc);
  for (const z of [-594, -592, -590, -588.1]) m.box(-806.1, 0, z, 0.05, 1.05, 0.05, 0xb9bcbc);
}
const at = (x: number, z: number, draw: (m: Model, night: boolean) => void): Work => (m, here, night) => {
  if (here(x, z)) draw(m, night);
};
export const carPark: readonly Work[] = [
  at(-832, -643, ground), at(-832, -643, paint), at(-832, -643, trolleyHouse), at(-832, -643, standsAbout),
  // Two of three are simpler cars: there are many of them.
  (m, here) => { for (const [i, { x, z, angle, make }] of standing.entries()) if (here(x, z)) put(m, (i % 3 ? motorwayCars : distantCars)[make!], x, 0.045, z, angle); },
];

// The cars that are parked in a piece of ground.
export const parkedIn = (here: Here) => lidlBays.filter(({ x, z, make }) => make !== undefined && here(x, z));
export function cars(m: Model, list: readonly (typeof lidlBays)[number][]) {
  for (const { x, z, angle, make } of list) put(m, (Math.round(z) % 3 ? motorwayCars : distantCars)[make!], x, 0.045, z, angle);
}
