// The corner block with the balconies, one function for each side: streetShops
// is Lyngbyvej, sideStreet Ellegårdsvej, rear the car park, courtyard the yard,
// marketFront Lulu Market on the diagonal. corner() puts them round one outline.
// Where the doors and windows are is in lib/street/plan.ts, which the people
// walk by, and the pieces are in ./building.

import { Model, type Point } from '@/lib/street/render';
import { balconyBays, entrances, fronts, market, shops, visits } from '@/lib/street/plan';
import { WEST } from '@/lib/street/traffic';
import {
  PI, turn, white, metal, dark, glass, red, gold, green, random, brick, tile, roofFelt, leaves, letters,
} from './materials';
import { balcony, balconyWindow, pane, dormer, stair, canopy } from './building';

function streetShops(p: Model, night: boolean) {
  p.wall(0, 0.17, 0.04, 33, 0.55, 0x686671);
  for (const x of [3.53, 14.4, 20.8, 31.1]) pane(p, x - 1.08, 4.2, 2.16, 1.66, night && x < 10);
  for (const [x, w] of [
    [7.45, 3.36],
    [11.3, 2.1],
    [14.25, 2.1],
    [21, 2.1],
    [23.9, 2.1],
    [27.5, 3.36],
  ])
    dormer(p, x, w, night && x > 22);
  for (const x of [5.5, 9.5, 22.1, 25.95, 29.9]) p.box(x, 0.12, 0.085, 0.09, 7.1, 0.11, metal);
  stair(p, entrances.lyngbyvej[0], true, '315A');
  canopy(p, 0, 16.58);
  canopy(p, 18.64, 14.36);
  // Long opaque poster run facing Lyngbyvej. The market opens on the diagonal.
  p.wall(0, 0.35, 0.1, 16.55, 2.52, dark);
  for (let i = 0; i < 10; i++) {
    const x = i * 1.63;
    const blue = i % 2 === 0;
    p.wall(x, 1, 0.12, 1.63, 1.81, blue ? 0x232e62 : 0xf2eee6);
    p.wall(
      x + 0.09,
      blue ? 1.86 : 2.39,
      0.14,
      1.43,
      blue ? 0.55 : 0.29,
      blue ? white : 0x27355c,
      letters(blue ? 'LYCA' : 'BAZAR LULU'),
      true,
    );
    if (blue) p.wall(x, 1, 0.14, 1.63, 0.36, 0x3461b1);
    else
      for (let j = 0; j < 4; j++)
        p.wall(x + 0.1 + j * 0.37, 1.12, 0.14, 0.32, 0.59 + ((i + j) % 3) * 0.22, [green, red, gold, glass][j]);
  }
  for (const x of [0.4, 1.8, 3.2, 4.6]) {
    p.box(x, 0.14, 0.23, 1.3, 0.56, 0.71, 0x544238);
    p.box(x, 0.7, 0.2, 1.3, 0.35, 0.65, green, leaves);
    for (let i = 0; i < 3; i++) p.box(x + 0.42 * i, 1, 0.29, 0.38, 0.23, 0.4, [0xd14055, 0xeb8358, white][i]);
  }
  for (const u of [15.15, 16.12]) p.box(u, 0.18, 0.78, 0.05, 1.77, 0.05, green);
  for (let i = 0; i < 9; i++) p.box(15.15, 0.27 + i * 0.2, 0.78, 1, 0.04, 0.05, green);
  for (const [x, w] of [
    [18.7, 1.73],
    [22.38, 3],
    [27.4, 2.62],
    [30.07, 2.8],
  ]) {
    pane(p, x, 0.59, w, 2.22, night);
    if (x > 23) {
      p.wall(x + 0.08, 2.29, 0.1, w - 0.16, 0.44, 0xc3362c);
      p.wall(x + 0.08, 0.7, 0.1, w - 0.16, 0.4, 0x76437b);
      for (let j = 0; j < 4; j++) p.wall(x + 0.3 + j * 0.56, 2.41, 0.12, 0.2, 0.18, gold);
    }
  }
  p.wall(22.52, 2.02, 0.11, 2.55, 0.48, white, letters('WAXING'), true);
}

function sideStreet(p: Model, night: boolean) {
  p.wall(0, 0.1, 0.03, 25.7, 0.72, metal);
  for (const x of [1.9, 8.5, 13.4, 20.25]) {
    if (x < 19) {
      pane(p, x - 1.31, 1.34, 2.62, 1.44, night && x > 9);
      pane(p, x - 1.18, 0.25, 2.36, 0.43);
    }
  }
  pane(p, 27.85, 4.32, 2.38, 1.52, night);
  for (const [i, x] of entrances.ellegardsvej.entries()) stair(p, x, i < 2);
  dormer(p, 21.5, 2.15, night);
  const salon = shops.salon.u;
  pane(p, salon - 3.85, 0.8, 2.86, 2.02, night);
  p.wall(salon - 3.72, 1.31, 0.095, 2.6, 1.24, 0x384551);
  p.wall(salon - 3.62, 1.72, 0.11, 2.4, 0.56, white, letters('ELLE CAPELLI'), true);
  p.box(9.6, 0.6, 0.28, 3.42, 0.12, 0.53, metal);
  for (const x of [9.78, 12.67]) p.box(x, 0.14, 0.32, 0.12, 0.5, 0.38, dark);
  for (const x of [0.2, 6.36, 18.07, 25.74]) p.box(x, 0.13, 0.07, 0.1, 7, 0.1, metal);
  canopy(p, 25.85, 6.65);
  p.wall(25.85, 0.45, 0.08, 6.65, 2.41, dark);
  p.wall(25.87, 1.02, 0.11, 3.55, 1.74, 0x85ae33);
  p.wall(26.47, 1.69, 0.14, 2.35, 0.59, white, letters('BRING'), true);
  p.wall(29.42, 1.02, 0.11, 1.04, 1.74, 0x313d79);
  p.wall(29.52, 2.23, 0.14, 0.84, 0.32, white, letters('GLS'), true);
  p.wall(30.46, 1.02, 0.11, 2, 1.74, white);
  for (let i = 0; i < 4; i++) p.box(26.56, 0.18 + 0.19 * i, 0.26, 3.48, 0.085, 0.77, 0x96673f);
}

function rear(p: Model, night: boolean) {
  p.wall(0, 0.14, 0.03, 32, 0.79, metal);
  for (const x of [3.7, 6.45, 9, 12.5, 15.77, 19.5, 22.6, 26.8, 29.1]) {
    const narrow = x === 9 || x === 26.8;
    const w = narrow ? 0.91 : 1.88;
    if (!balconyBays.some((b) => b.front === fronts.parking && b.start + b.width / 2 === x))
      pane(p, x - w / 2, 4.29, w, 1.63, night && x < 14);
    // The two lobby doors occupy full bays at ground level.
    const centre = x === 6.45 ? 5.56 : x;
    pane(p, centre - w / 2, 1.37, w, 1.57, night && x > 20);
    pane(p, centre - w / 2, 0.27, w, 0.48);
  }
  for (const x of entrances.parking) stair(p, x, false, '', true);

  for (const x of [6.7, 9.2, 12.5, 16, 19.5, 22.7, 26.5]) dormer(p, x, 2.02, night && x === 16);
}

function courtyard(p: Model, length: number, n: number, night: boolean, withBalcony = false) {
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) * length) / n;
    pane(p, x - 0.9, 1.22, 1.8, 1.65, night && i % 3 === 0);
    if (!withBalcony || Math.abs(x - 11) > 2.35) pane(p, x - 0.9, 4.29, 1.8, 1.65, night && i % 3 === 1);
    dormer(p, x, 2.05, false, i % 3 !== 0);
  }
}

const wall = 0xa96448,
  height = 7.25;
type Front = typeof market;
const along = (m: Model, f: Front) => m.at(f.x, 0, f.z, f.angle);
const pt = (f: Front, u: number, y: number, d = 0): Point => {
  const v = f.at(u, d);
  return [v.x, y, v.z];
};

// One perimeter, clockwise from the car park. Cut the first floor back
// from the market canopy to make the brick parapet and recessed terrace.
function outline() {
  const { lyngbyvej, ellegardsvej, parking } = fronts;
  const a = pt(parking, 0, height),
    b = pt(lyngbyvej, 2.25, height);
  const cut = 1.8 / Math.sin(WEST - market.angle);
  const c = pt(ellegardsvej, ellegardsvej.length - cut, height);
  const d = pt(ellegardsvej, 0, height),
    e = pt(ellegardsvej, 0, height, -10.65);
  const join = (-20 - e[0]) / Math.cos(WEST);
  const f = pt(ellegardsvej, join, height, -10.65);
  const g: Point = [-20, height, -46],
    h: Point = [-41, height, -46],
    i = pt(parking, 32, height);
  const ground = [a, pt(lyngbyvej, 0, height), pt(ellegardsvej, ellegardsvej.length, height), d, e, f, g, h, i];
  return { a, b, c, d, e, f, g, h, i, cut, ground, upper: [a, b, c, d, e, f, g, h, i] };
}
type Outline = ReturnType<typeof outline>;

function walls(m: Model, points: Point[], bottom: number, top: number) {
  for (const [index, [x, , z]] of points.entries()) {
    const [x2, , z2] = points[(index + 1) % points.length];
    m.at(x, bottom, z, Math.atan2(z2 - z, x2 - x)).wall(
      0,
      0,
      0,
      Math.hypot(x2 - x, z2 - z),
      top - bottom,
      wall,
      brick,
    );
  }
}

function roofs(m: Model, { a, b, c, d, e, f, g, h, i, upper }: Outline) {
  const { ellegardsvej } = fronts;
  // Continuous L ridge, mitred over the inner corner of the paved yard.
  const hip: Point = [-35.65, 11.3, -51.5],
    elbow: Point = [-14.5, 11.3, -51.5];
  const nose: Point = [-14.5, 11.3, -28.3],
    point: Point = [-18.1, 11.3, -25.15];
  const valley: Point = [-20.9, 10.8, -28.31];
  for (const [face, shade] of [
    [[i, a, elbow, hip], 0.81],
    [[i, h, hip], 0.68],
    [[h, g, elbow, hip], 1.04],
    [[a, b, nose, elbow], 1.05],
    [[g, f, nose, elbow], 0.8],
    [[b, c, point, nose], 0.94],
    [[f, nose, point, valley], 0.75],
  ] as [Point[], number][])
    m.face(face, red, tile, shade);
  // The flat-topped wing along Ellegårdsvej.
  const seam = pt(ellegardsvej, 22, height),
    back = pt(ellegardsvej, 22, height, -10.65);
  const ridge = pt(ellegardsvej, 22, 8.52, -5.33),
    end = pt(ellegardsvej, 0, 8.52, -5.33);
  m.face([seam, c, point, ridge], red, tile, 1.03);
  m.face([back, f, valley, ridge], red, tile, 0.71);
  m.face([ridge, point, valley], red, tile, 0.93);
  m.face([d, seam, ridge, end], metal, roofFelt);
  m.face([e, back, ridge, end], metal, roofFelt, 0.7);
  m.face([d, e, end], wall, brick);
  // The eaves, all the way round.
  for (const [index, [x, , z]] of upper.entries()) {
    const [x2, , z2] = upper[(index + 1) % upper.length];
    m.at(x, 0, z, Math.atan2(z2 - z, x2 - x)).box(0, 7.08, -0.1, Math.hypot(x2 - x, z2 - z), 0.19, 0.26, 0xc0b5a0);
  }
}

function balconies(m: Model, night: boolean) {
  for (const bay of balconyBays) {
    balcony(along(m, bay.front), bay.start, 3.68, bay.width);
    const p = m.at(bay.x, 3.85, bay.z, bay.angle);
    balconyWindow(p, bay.opening, bay.hand, night && bay.lit, !!bay.resident);
    if (bay.resident) {
      const x = bay.hand * 0.46 - 0.27;
      p.box(x, 0.42, 1.23, 0.54, 0.24, 0.22, 0x945237);
      p.box(x, 0.66, 1.22, 0.54, 0.14, 0.23, green);
    }
  }
}

// Covered cycle racks at the open western end of the courtyard.
function cycleRacks(m: Model) {
  for (const x of [-45, -41.3]) for (const z of [-55, -48]) m.box(x, 0.1, z, 0.1, 2.33, 0.1, metal);
  m.box(-45.15, 2.43, -55.15, 4.12, 0.14, 7.44, glass);
  for (let k = 0; k < 8; k++) m.box(-45.15, 2.58, -55.12 + k, 4.12, 0.05, 0.06, white);
}

// The brick parapet over the market, and the terrace set back behind it.
function terraces(m: Model, cut: number, night: boolean) {
  const { lyngbyvej, ellegardsvej } = fronts;
  const p = along(m, lyngbyvej),
    wing = along(m, ellegardsvej),
    shop = along(m, market);
  shop.floor(-1.3, 3.56, -1.82, 12.67, 1.83, metal);
  shop.box(0, 3.53, -0.22, 10, 0.82, 0.24, wall, brick);
  shop.box(0, 4.35, -0.26, 10, 0.08, 0.31, 0xc7b5a1);
  p.box(0, 3.54, -0.18, 2.26, 0.81, 0.2, wall, brick);
  wing.box(ellegardsvej.length - cut, 3.54, -0.18, cut, 0.81, 0.2, wall, brick);
  const terrace = shop.at(0, 0, -1.8);
  for (const x of [0.26, 6.45]) pane(terrace, x, 4.24, 3.32, 1.58, night);
  for (const x of [3.1, 6.65]) dormer(terrace, x, 2.48, night, false);
  terrace.box(5.04, 3.58, 0.02, 0.09, 2.11, 1.7, white);
}

function marketFront(shop: Model) {
  shop.wall(0, 0.1, 0.04, 10, 3.3, dark);
  canopy(shop, 0, 10);
  shop.box(1.36, 2.77, 0.62, 7.28, 0.9, 0.14, 0x487735);
  shop.wall(1.72, 2.89, 0.8, 6.56, 0.66, 0x1fffacb, letters('LULU MARKET'), true);
  const rng = random(33);
  for (const x of [0.12, 1.42, 2.72, 6.1, 7.4, 8.7]) {
    shop.wall(x, 1, 0.08, 1.19, 1.67, white);
    shop.wall(x, 1, 0.1, 1.19, 0.66, 0x27355c);
    shop.box(x, 0.14, 0.57, 1.18, 0.72, 0.84, 0x2e3633);
    for (let j = 0; j < 12; j++)
      shop.box(
        x + 0.26 * (j % 4),
        0.84,
        0.62 + 0.24 * Math.floor(j / 4),
        0.24,
        rng() * 0.22 + 0.18,
        0.22,
        [0x97b132, 0xe4802f, 0xdb3944, 0xffcb38][Math.floor(x) % 4],
      );
  }
}

// Keep an interior behind the leaves as they part. The warm back wall,
// shelf edges and threshold remain fixed while the handles travel.
function shopDoorway(door: Model, trim: number, night: boolean) {
  const w = 1.75;
  door.wall(-w / 2 - 0.05, 0, 0.108, w + 0.1, 2.4, 0x222334);
  door.wall(-w / 2 + 0.065, 0.12, 0.122, w - 0.13, 2.07, night ? 0x1c98b50 : 0x706054);
  for (const row of [0.49, 0.93, 1.37]) {
    door.wall(-0.68, row, 0.146, 1.36, 0.097, 0x4c3733);
    for (let k = 0; k < 6; k++)
      door.wall(-0.65 + 0.22 * k, row + 0.1, 0.146, 0.15, 0.205, [0xa85c3a, 0xd1a358, 0x81864b][k % 3]);
  }
  door.wall(-0.52, 2.026, 0.155, 1.04, 0.066, 0x1fff5cf);
  door.box(-w / 2 - 0.084, -0.057, 0.09, w + 0.168, 0.07, 0.81, 0xa7a392);
  door.floor(-w / 2 + 0.02, 0.029, 0.42, w - 0.04, 0.65, 0x282639);
  for (let k = 0; k < 5; k++) door.floor(-0.8, 0.032, 0.47 + k * 0.126, 1.6, 0.04, metal);
  for (const side of [-1, 1]) {
    const u = (side * w) / 2 + (side < 0 ? -0.095 : 0);
    door.box(u, 0, 0.11, 0.098, 2.38, 0.26, trim);
    door.wall(u, 0, 0.377, 0.095, 2.38, white);
  }
  door.box(-w / 2 - 0.1, 2.24, 0.088, w + 0.2, 0.19, 0.326, trim);
  door.wall(-w / 2 - 0.076, 2.37, 0.42, w + 0.152, 0.044, white);
  door.wall(-0.49, 2.252, 0.423, 0.98, 0.048, 0x1fff2b0);
}

export function corner(m: Model, night: boolean) {
  const plan = outline(),
    { f } = plan;
  const wing = along(m, fronts.ellegardsvej);
  walls(m, plan.ground, 0.1, 3.55);
  walls(m, plan.upper, 3.55, height);
  roofs(m, plan);
  streetShops(along(m, fronts.lyngbyvej), night);
  rear(along(m, fronts.parking), night);
  sideStreet(wing, night);
  courtyard(m.at(-41, 0, -46), 21, 5, night);
  courtyard(m.at(-20, 0, -46, turn), f[2] + 46, 4, night, true);
  balconies(m, night);
  courtyard(m.at(-41, 0, -57, turn), 11, 2, night);
  const yard = m.at(f[0], 0, f[2], WEST + PI);
  for (let k = 0; k < 6; k++) {
    pane(yard, 1.4 + 4 * k, 1.25, 1.6, 1.5);
    pane(yard, 1.4 + 4 * k, 4.2, 1.6, 1.65, night && k === 1);
  }
  wing.box(14, 7.8, -6, 0.6, 1.7, 0.62, metal);
  wing.box(13.9, 9.5, -6.1, 0.8, 0.12, 0.82, white);
  cycleRacks(m);
  terraces(m, plan.cut, night);
  marketFront(along(m, market));
  for (const [i, { x, y, z, angle, kind }] of visits.entries())
    if (kind === 'shop') shopDoorway(m.at(x, y, z, angle), i === 0 ? 0x39583c : 0x394252, night);
}
