// The houses along Kongelysvej from ../plan/kongelysvej, with their yards. Those on this side
// of EDGE are in the mesh of the square, and the others on a tile of the town.
import { Model, solid, type Point } from '@/lib/street/render';
import { LEVEL } from '@/lib/street/plan/paving';
import { blocks, cars, circle, yards, type Block } from '@/lib/street/plan/kongelysvej';
import { asphalt, lamp, metal, paving, PI, reflection, glass, roofFelt, tile, turn, white, windows } from './materials';
import { type Actor, obstacle } from './actor';
import { parkedCar } from './vehicles';
import { hipped } from './kongelysvej';
import { aside } from './details/aside';

type Here = (x: number, z: number) => boolean;
const STOREY = 3.2, PLINTH = 0.55;

// The two slopes of a roof with its ridge along the longer side, and the ends below it.
function gabled(p: Model, w: number, d: number, h: number, rise: number, colour: number, wall: number) {
  if (w < d) return gabled(p.at(w, 0, 0, turn), d, w, h, rise, colour, wall);
  const o = 0.35, a: Point = [-o, h - 0.1, -o], b: Point = [w + o, h - 0.1, -o], c: Point = [w + o, h - 0.1, d + o], e: Point = [-o, h - 0.1, d + o], q: Point = [w + o, h + rise, d / 2], r: Point = [-o, h + rise, d / 2];
  p.face([r, q, c, e], colour, tile, 1.05);
  p.face([q, r, a, b], colour, tile, 0.75);
  p.face([[0, h + rise - 0.1, d / 2], [0, h, d], [0, h, 0]], wall, solid, 0.75);
  p.face([[w, h + rise - 0.1, d / 2], [w, h, 0], [w, h, d]], wall, solid, 0.9);
}
// A door with a step and a canopy, and the tall window of the stairs over it.
function stairs(front: Model, x: number, tall: boolean, lit: boolean) {
  front.box(x - 0.95, 0, 0, 1.9, PLINTH, 1.1, 0xa9a397);
  front.wall(x - 0.62, PLINTH, 0.05, 1.24, 2.1, 0x3b4a52);
  front.wall(x - 0.4, PLINTH + 0.8, 0.07, 0.8, 1.1, lit ? lamp : glass, reflection);
  front.box(x - 1.05, PLINTH + 2.3, 0, 2.1, 0.14, 1.1, 0x5c6069);
  if (!tall) return;
  front.wall(x - 0.6, 3.6, 0.04, 1.2, 2.2, white);
  front.wall(x - 0.5, 3.7, 0.06, 1, 2, lit ? lamp : glass, reflection);
}
function flats(m: Model, o: Block, n: number, night: boolean) {
  const { w, d } = o, base = m.at(o.x, 0, o.z, o.angle).level(), p = base.at(-w / 2, 0, -d / 2), h = o.floors * STOREY + PLINTH;
  p.box(0, PLINTH, 0, w, h - PLINTH, d, o.wall, windows);
  p.box(-0.05, -1.5, -0.05, w + 0.1, PLINTH + 1.5, d + 0.1, 0xddd8cc);
  if (o.roof === 'hip') hipped(p, w, d, h, Math.min(3, Math.min(w, d) * 0.24), o.top, 0.5);
  else if (o.roof === 'gable') gabled(p, w, d, h, Math.min(w, d) * 0.2, o.top, o.wall);
  else {
    p.box(-0.2, h, -0.2, w + 0.4, 0.3, d + 0.4, o.top, roofFelt);
    aside(p, 1.5, 0.6, (p) => { for (let z = 4; z < d - 2; z += 6) p.box(w / 2 - 0.75, h + 0.3, z, 1.5, 0.4, 1.1, 0x9aa3ab); });
  }
  const sides = [p.at(0, 0, d), p.at(0, 0, 0, turn), p.at(w, 0, 0, PI), p.at(w, 0, d, -turn)];
  for (const [i, [side, at]] of (o.doors ?? []).entries()) stairs(sides[side], at * (side % 2 ? d : w), o.floors > 1, night && (n + i) % 2 === 0);
  // Chimneys, on both sides of the ridge.
  if (o.roof !== 'low') for (const f of w * d > 200 ? [0.3, 0.68] : [0.5]) {
    const [x, z] = w > d ? [w * f, d * 0.42] : [w * 0.42, d * f];
    p.box(x, h + 0.6, z, 0.85, 2.3, 0.7, 0x86503f);
    p.box(x - 0.06, h + 2.9, z - 0.06, 0.97, 0.12, 0.82, metal);
  }
}

// A piece at a time, with the kerb on its inside.
const PIECES = 9;
function round(m: Model) {
  const { x, z, from, to, first, last } = circle, at = (r: number, i: number, y: number): Point => {
    const a = first + ((last - first) * i) / PIECES;
    return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
  };
  for (let i = 0; i < PIECES; i++) {
    m.face([at(to, i, LEVEL.drop), at(from, i, LEVEL.drop), at(from, i + 1, LEVEL.drop), at(to, i + 1, LEVEL.drop)], 0xbdb7a5, paving);
    m.face([at(from, i, LEVEL.drop), at(from, i, 0), at(from, i + 1, 0), at(from, i + 1, LEVEL.drop)], 0xbdb7a8);
  }
}

export function* deadEnd(m: Model, here: Here, night: boolean, assets?: Actor[]): Generator<void> {
  for (const line of yards) if (here(line[0][0], line[0][1])) m.face(line.map(([x, z]): Point => [x, 0.022, z]).reverse(), 0x8f8983, asphalt);
  if (here(circle.x, circle.z)) round(m);
  for (const [n, o] of blocks.entries()) if (here(o.x, o.z)) {
    flats(m, o, n, night);
    obstacle(assets, m.at(o.x, 0, o.z, o.angle), o.w, o.d);
    if (n % 3 === 2) yield;
  }
  yield;
  for (const [x, z, angle, paint] of cars) if (here(x, z)) parkedCar(assets, m.at(x, 0.025, z, angle), paint);
}
