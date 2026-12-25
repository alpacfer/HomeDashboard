// The inside of a car, for whoever looks in through the windows and the doors: a floor, a
// lit ceiling, blue seats that face each other, and those who came along from elsewhere.
// Who gets in or out at Vangede is somebody of their own: see lib/street/trains/.
//
// The lamps in there are always on, so all of it shines a little, by day as by night.
import { Model, solid, type Point } from '@/lib/street/render';
import { PI } from '../materials';
import { FLOOR, HALF, type End } from './shape';

const SEAT = 0x12f4f8c, SHADE = 0x1223a68, GROUND = 0x1757a80, CEILING = 0x1d8d6cc, TUBE = 0x1fffbe8, POLE = 0x1e0b43a;
const SKIN = [0x1e8b790, 0x1c68e66, 0x18d5a3c, 0x1f0c6a4], HAIR = [0x13a2a20, 0x16b4a2c, 0x1b08a4e, 0x11d1b1e, 0x18a8078], COAT = [0x13b4a63, 0x1743b3e, 0x14c5a42, 0x1b08c5a, 0x12c2d33, 0x16e6a86, 0x1a65138];
// The seats on one side of the aisle in one half of a car: where their backs are, and which
// way one looks who sits there.
const ROWS = [{ x: 1.42, face: 1 }, { x: 2.98, face: -1 }, { x: 3.12, face: 1 }, { x: 4.7, face: -1 }] as const;

export function inside(m: Model, end: End, fill: number) {
  const from = end < 0 ? -3.6 : -HALF, to = end > 0 ? 3.6 : HALF;
  const flat = (y: number, a: number, b: number, z0: number, z1: number, colour: number) => m.face([[a, y, z0], [b, y, z0], [b, y, z1], [a, y, z1]], colour, solid, 0.8);
  flat(FLOOR, from, to, -1.7, 1.7, GROUND);
  flat(2.98, from, to, -1.62, 1.62, CEILING);
  for (const z of [-0.8, 0.8]) flat(2.96, from + 0.2, to - 0.2, z - 0.09, z + 0.09, TUBE);
  // The wall behind the driver.
  if (end) m.face([[end * 3.6, 2.98, -1.62], [end * 3.6, 2.98, 1.62], [end * 3.6, FLOOR, 1.7], [end * 3.6, FLOOR, -1.7]], 0x1aaa79c, solid, 0.7);
  for (const x of [-0.95, 0.95]) for (const z of [-0.75, 0.75]) m.wire([x, FLOOR, z], [x, 2.98, z], POLE);
  let n = 0;
  for (const half of [-1, 1]) for (const hand of [-1, 1]) for (const { x, face } of ROWS) {
    if (end === half && x > 3) continue;
    const u = half * x, way = half * face, z0 = hand * 0.5, z1 = hand * 1.52;
    m.face([[u, 2.2, z0], [u, 2.2, z1], [u, FLOOR + 0.3, z1], [u, FLOOR + 0.3, z0]], way > 0 ? SEAT : SHADE, solid, 0.8);
    m.face([[u, FLOOR + 0.45, z0], [u + way * 0.46, FLOOR + 0.45, z0], [u + way * 0.46, FLOOR + 0.45, z1], [u, FLOOR + 0.45, z1]], SEAT, solid, 0.95);
    // Some seats are taken: another few in every car.
    const luck = ((n + 3) * (fill * 5 + 7) * 13) % 17;
    if (luck < 3 + 3 * (fill % 3)) sitting(m, u + way * 0.2, hand * (luck % 2 ? 1.22 : 0.9), way, n + fill * 3);
    n++;
  }
}
// Somebody seen from the side through a window: a coat, a head and hair, on a seat.
function sitting(m: Model, x: number, z: number, way: number, who: number) {
  const y = FLOOR + 0.45, tall = 0.03 * (who % 4), at = (u: number, v: number, out = 0): Point => [x + way * u, y + v, z + out];
  const coat = COAT[(who * 3) % COAT.length], head = 0.72 + tall;
  m.face([at(-0.14, 0), at(-0.13, 0.5 + tall), at(-0.02, 0.58 + tall), at(0.11, 0.5 + tall), at(0.15, 0.14), at(0.5, 0.12), at(0.5, -0.02), at(0.1, -0.02)], coat, solid, 0.8);
  // And from ahead or behind, through an open door.
  m.face([[x, y + 0.54 + tall, z - 0.2], [x, y + 0.54 + tall, z + 0.2], [x, y, z + 0.22], [x, y, z - 0.22]], coat, solid, 0.7);
  const round = (r: number, u: number, v: number, sides: number, turn = 0) => Array.from({ length: sides }, (_, i): Point => at(u + r * Math.cos(turn + (i * 2 * PI) / sides), v + r * 1.12 * Math.sin(turn + (i * 2 * PI) / sides)));
  m.face(round(0.115, 0.03, head, 6), SKIN[who % SKIN.length], solid, 0.9);
  m.face([at(-0.12, head - 0.06), at(-0.12, head + 0.08), at(-0.04, head + 0.16), at(0.1, head + 0.13), at(0.05, head + 0.05), at(-0.04, head - 0.02)], HAIR[(who * 7) % HAIR.length], solid, 0.85);
}
