// The brick flats of Kongelysvej next to the corner block, round a court that is open to the
// west, beyond the hedge of the car park. The gym across the street is ./gym.
// The outlines are measured (GeoDanmark, by way of the City of Copenhagen), and what is on
// the fronts was looked at from the street.
import { Model, solid, type Point } from '@/lib/street/render';
import { PI, turn, white, metal, glass, lamp, brick, tile, lawn, paving, reflection } from './materials';
import { type Actor, obstacle } from './actor';
import { aside } from './details/aside';

// A window in a brick wall: a white frame with a bar or two in it, and a sill.
function sash(front: Model, x: number, y: number, w: number, h: number, lit: boolean) {
  front.wall(x, y, 0.03, w, h, white);
  const parts = w > 1.7 ? 3 : 2, each = (w - 0.1) / parts;
  for (let i = 0; i < parts; i++) front.wall(x + 0.1 + i * each, y + 0.1, 0.05, each - 0.1, h - 0.2, lit ? lamp : glass, reflection);
  aside(front, w, 0.1, (p) => p.box(x - 0.05, y - 0.1, 0, w + 0.1, 0.1, 0.12, 0xb9b0a2));
}
// The door of a staircase under a small canopy, and the tall window over it.
function stairs(front: Model, x: number, lit: boolean) {
  front.wall(x - 0.6, 0.35, 0.04, 1.2, 2.2, 0x35504a);
  front.wall(x - 0.4, 1.2, 0.06, 0.8, 1.1, lit ? lamp : glass, reflection);
  front.box(x - 1, 2.66, 0, 2, 0.14, 0.95, 0x5c6069);
  front.box(x - 0.9, 0, 0, 1.8, 0.33, 1, 0xa9a397);
  sash(front, x - 0.55, 3.35, 1.1, 2.1, lit);
}

// A low roof of dark tiles that slopes to all sides and hangs well over the wall.
export function hipped(m: Model, w: number, d: number, h: number, rise: number, colour: number, over = 0.7) {
  if (w < d) return hipped(m.at(w, 0, 0, turn), d, w, h, rise, colour, over);
  const a: Point = [-over, h, -over], b: Point = [w + over, h, -over], c: Point = [w + over, h, d + over], e: Point = [-over, h, d + over];
  const p: Point = [d / 2, h + rise, d / 2], q: Point = [w - d / 2, h + rise, d / 2];
  m.face([p, q, c, e], colour, tile, 1.05);
  m.face([q, p, a, b], colour, tile, 0.73);
  m.face([a, e, p], colour, tile, 0.64);
  m.face([c, b, q], colour, tile, 0.93);
  m.face([a, b, c, e], 0x8d877d, solid, 0.6);
  for (const [x, z, long, wide] of [[-over, -over, w + 2 * over, 0.08], [-over, d + over - 0.08, w + 2 * over, 0.08]]) m.box(x, h - 0.16, z, long, 0.18, wide, 0xd9d3c4);
}
function walls(m: Model, x: number, z: number, w: number, d: number, h: number, colour: number) {
  m.box(x, -1.4, z, w, h + 1.4, d, colour, brick);
  // The basement is of plaster.
  m.box(x - 0.03, -1.4, z - 0.03, w + 0.06, 1.75, d + 0.06, 0x8f887e);
}

// Two storeys over a basement. In metres along the street, from the middle of it.
export function courtFlats(m: Model, night: boolean, assets?: Actor[]) {
  const court = m.at(-66, 0, -72, 0.4).level(), h = 6.1, stone = 0xa85f49, slate = 0x4b4f59;
  const wings = [[-15.3, -18.7, 26.3, 11.7], [3.2, -12.3, 10.4, 16.2], [-13.4, 2.6, 32.5, 11.6]] as const;
  for (const [x, z, w, d] of wings) {
    walls(court, x, z, w, d, h, stone);
    hipped(court.at(x, 0, z), w, d, h, 2.1, slate);
    obstacle(assets, court.at(x + w / 2, 0, z + d / 2), w, d);
  }
  const lit = (i: number) => night && (i * 7) % 5 < 2;
  let n = 0;
  // Along a front, from its left end: `doors` stand where a window would, by their number.
  const front = (p: Model, first: number, step: number, count: number, wide: number, doors: readonly number[] = []) => {
    for (let i = 0; i < count; i++, n++) {
      const x = first + i * step;
      if (doors.includes(i)) stairs(p, x, lit(n));
      else for (const y of [0.95, 3.75]) sash(p, x - wide / 2, y, wide, 1.35, lit(n + (y > 2 ? 3 : 0)));
    }
  };
  // Kongelysvej, with its two doors, and then round to the car park and the gardens.
  front(court.at(11, 0, -18.7, PI), 2, 3.18, 8, 1.9, [2, 5]);
  front(court.at(11, 0, -7, -turn), 2.4, 3.4, 3, 1.4);
  front(court.at(13.6, 0, 2.6, -turn), 2, 3.3, 4, 1.7, [2]);
  front(court.at(19.1, 0, 14.2, -turn), 2.4, 3.4, 3, 1.4);
  front(court.at(-13.4, 0, 14.2), 2, 3.2, 10, 1.9, [3, 7]);
  // The ends that look down the street, and the court.
  front(court.at(-15.3, 0, -18.7, turn), 2.4, 3.4, 3, 1.4);
  front(court.at(-13.4, 0, 2.6, turn), 2.4, 3.4, 3, 1.4);
  front(court.at(-15.3, 0, -7), 2.4, 3.3, 5, 1.7, [2]);
  front(court.at(3.2, 0, 2.6, turn).at(-9.6, 0, 0), 1.8, 3, 3, 1.5);
  front(court.at(3.2, 0, 2.6, PI), 2, 3.3, 5, 1.7, [2]);
  for (const [x, z] of [[-9, -12.6], [5.4, -13.2], [8.2, -3], [-7.5, 8.8], [2, 8.1], [13, 8.6]]) {
    court.box(x, h + 1.3, z, 0.9, 1.7, 0.7, 0x8a4a3a);
    court.box(x - 0.06, h + 3, z - 0.06, 1.02, 0.12, 0.82, metal);
  }
  aside(court, 0.4, 0.9, (p) => { for (const [x, z] of [[-3, -14.6], [0.6, -11], [9.6, 1], [-3.4, 10.6], [7.6, 6]]) p.box(x, h + 1.2, z, 0.3, 0.9, 0.3, 0x9a9da4); });
  // The court: grass, a path in from the west, and one along the walls.
  const yard = court.grounded();
  yard.floor(-17, 0.07, -5.6, 18.9, 6.8, 0x7f954d, lawn);
  yard.floor(-17, 0.08, -3, 18.9, 1.3, 0xb7ad9b, paving);
  yard.floor(1.9, 0.08, -7, 1.3, 9.6, 0xb7ad9b, paving);
  // Before the front in Kongelysvej a bed held up by boulders, with rhododendrons on it.
  for (const [from, to] of [[-14.6, -9.9], [-7.9, 0.1], [2.1, 9.6]]) {
    yard.box(from, 0, -20.9, to - from, 0.4, 1.7, 0x5b5140);
    for (let x = from, i = 0; x < to - 0.5; x += 0.95, i++) yard.box(x, 0, -21.25 + (i % 3) * 0.06, 0.85, 0.42 + (i % 2) * 0.12, 0.5, [0x9b968e, 0x87837d, 0xaaa59a][i % 3]);
    for (let x = from + 0.2, i = 0; x < to - 1.2; x += 1.7, i++) yard.box(x, 0.35, -20.6, 1.5, 0.75 + (i % 3) * 0.2, 1.15, [0x4f6b34, 0x5d7738, 0x45602f][i % 3], lawn);
  }
}
