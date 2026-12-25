// The block across Ellegårdsvej: the flats at number 1, Røverkøb in the low wing
// beside them. The beds in front are in ./greenery. The two outlines are `opposite` in
// lib/street/plan.ts.

import { Model, type Point } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { opposite } from '@/lib/street/plan';
import { white, metal, brick, tile, asphalt, paving, windows, letters } from './materials';
import { pane, stair } from './building';

const clay = 0xba7954;
type Plan = readonly (readonly [number, number])[];
// One side of an outline: a model standing at its foot, and how long it is.
function edge(m: Model, plan: Plan, i: number) {
  const [x, z] = plan[(i + 1) % plan.length],
    [u, v] = plan[i];
  return { wall: m.at(x, 0, z, Math.atan2(v - z, u - x)), length: Math.hypot(u - x, v - z) };
}

function flatsShell(m: Model) {
  const { flats } = opposite;
  for (const [i] of flats.entries()) {
    const { wall, length } = edge(m, flats, i);
    wall.wall(0, -1.7, 0, length, 11.8, clay, i < 3 ? brick : windows);
    wall.wall(0, -1.6, 0.02, length, 2.07, metal);
    wall.box(0, 10.02, 0, length, 0.14, 0.18, white);
  }
  const top = flats.map(([x, z]): Point => [x, 10.1, z]);
  const a: Point = [-42, 12.93, -1.3],
    b: Point = [-31.2, 12.93, 4.2],
    c: Point = [-30.3, 12.93, 9.3];
  for (const [i, points] of [
    [top[0], top[1], b, a],
    [top[1], top[2], b],
    [top[2], top[3], c, b],
    [top[3], top[4], c],
    [top[4], top[5], b, c],
    [top[5], top[6], a, b],
    [top[6], top[0], a],
  ].entries())
    m.face(points, 0x964832, tile, [0.9, 0.95, 1.1, 1, 0.95, 1.12, 0.8][i]);
  for (const [x, z] of [[-41, -0.8], [-32.4, 3.6]]) {
    const mast = m.at(x, 12.6, z);
    mast.box(0, 0, 0, 0.15, 2.9, 0.15, metal);
    for (const dx of [-0.35, 0.27]) mast.box(dx, 0.9, -0.08, 0.27, 1.5, 0.29, 0xa9a6a4);
  }
  m.box(-38, 12, 0.5, 0.83, 1.89, 0.83, clay, brick);
}

// The two sides that face the street, with their bays and stair doors.
function flatsFront(m: Model, night: boolean) {
  const { flats } = opposite;
  for (const i of [0, 2]) {
    const p = edge(m, flats, i).wall;
    const bays = i === 0 ? [3.05, 7.53, 10.54, 14.55, 18.05] : [2.2, 6, 9.15];
    p.wall(0, -1.6, 0.055, i === 0 ? 6.55 : 10.85, 5.2, 0xe2dbce);
    for (const [k, x] of bays.entries()) {
      const projected = k === 0 || k === 3;
      const w = projected ? 2.82 : 1.75;
      if (projected) {
        p.box(x - 2, 3.58, 0, 4, 6.57, 0.79, clay, brick);
        p.box(x - 2, 3.53, 0, 4, 0.13, 0.84, metal);
        p.box(x - 2.08, 10.1, 0, 4.16, 0.16, 0.9, white);
      }
      const frame = p.at(x - w / 2, 0, projected ? 0.8 : 0);
      for (const y of [4.52, 7.68]) {
        pane(frame, 0, y, w, 1.66, night && (x + y) % 5 < 1.6);
        frame.wall(w * 0.66, y, 0.08, 0.08, 1.66, white);
      }
      if (i === 0 && k === 0) continue;
      pane(p.at(0, 0, 0.065), x - 0.83, 1.23, 1.66, 1.64, night && k === 2);
      if (i === 0) pane(p, x - 0.83, 0.26, 1.66, 0.47);
    }
    if (!i) {
      pane(p.at(0, 0, 0.08), 1.96, 0.55, 3.33, 2.79, night);
      stair(p, 0.94, false, '', true);
      stair(p, 12.51, false, '', true);
    }
  }
}

function lowShop(m: Model, night: boolean) {
  const { shop } = opposite;
  const roofFaces = [
    [0, 1, 8, 9],
    [8, 1, 5, 6],
    [8, 6, 7],
    [1, 2, 3, 4],
    [1, 4, 5],
  ];
  for (const face of roofFaces)
    m.face(
      face.map((k): Point => [shop[k][0], 6.64, shop[k][1]]),
      metal,
      asphalt,
    );
  for (const [i] of shop.entries()) {
    const { wall: p, length } = edge(m, shop, i);
    p.wall(0, -1, 0, length, 7.65, 0xd5d3c7);
    p.box(0, 6.58, -0.16, length, 0.23, 0.24, 0x8c8280);
    if (i > 3) continue;
    for (let x = 0.32; x + 1.6 < length; x += 1.88) {
      pane(p, x, 3.93, 1.68, 2.14, night && x < 3);
      if (i !== 0 || Math.abs(x - 6) > 1.95) pane(p, x, 0.47, 1.68, 2.61, night);
    }
    if (i === 0 || i === 2) {
      p.box(0.13, 2.99, 0.1, length - 0.26, 0.91, 0.26, 0x253550);
      p.wall(0.88, 3.13, 0.39, length - 1.76, 0.65, 0x1fff5d5, letters('RØVERKØB'), true);
    }
  }
  stair(edge(m, shop, 0).wall, 6.8, false, '', true);
}

// Ellegårdsvej 1 turns the corner into Kildegårds Plads. The projecting
// bays, white shop base and the stepped flat roof follow one perimeter.
export function oppositeBlock(m: Model, night: boolean) {
  // Floors are level, each from the pavement at its own front door.
  const flats = m.level(land(-27, 1)), shop = m.level(land(-21.4, 26));
  flatsShell(flats);
  flatsFront(flats, night);
  lowShop(shop, night);
  // The pavement along the flats, on the slope.
  const { wall, length } = edge(m, opposite.flats, 0);
  wall.floor(-0.2, 0.147, -0.07, length + 0.46, 4.4, 0xbfb8a6, paving);
  for (const [x, z] of [[-29, 26], [-26, 33], [-16.5, 34]]) {
    shop.box(x, 6.65, z, 1.25, 0.78, 1.38, 0x9a958e);
    shop.floor(x + 0.1, 7.44, z + 0.1, 1, 1.16, metal);
  }
}
