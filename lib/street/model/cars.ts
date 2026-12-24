// The shape of a car: its paint, body, driver's door and wheels.
//
// A car is known by its paint number. 0 to 13 are the colours below, 14 is the
// police car and 15 a van. The number also picks the body, by its remainder
// after five: estate, saloon, compact, sports car, SUV. What stands on which
// wheels is in lib/street/chassis.ts, and the finished cars are in ./vehicles.

import { chassis } from '@/lib/street/chassis';
import { Model, solid, type Point } from '@/lib/street/render';
import { PI, turn, white, metal, dark, glass, lamp, reflection, enamel, letters } from './materials';
import { model } from './shapes';

export const paints = [
  0x963c32, 0xe1d7bc, 0x425976, 0x777e84, 0x292d3e, 0x358484, 0xe4b847, 0x63805e, 0x94324d, 0xc0c7ca, 0x4288af,
  0xe5e2d6, 0xc4763b, 0x4c4150,
];

// A wheel drawn into the body, for what is parked, far away or a truck. The
// wheels that turn are at the end of this file.
export function wheel(m: Model, x: number, z: number, r: number) {
  const rim = m.at(x, r, z, z > 0 ? 0 : PI);
  for (const [radius, depth, colour] of [
    [r, 0.048, 0x222129],
    [r * 0.57, 0.055, 0xb0a99b],
    [r * 0.24, 0.061, metal],
  ]) {
    const points: Point[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4;
      points.push([radius * Math.cos(a), radius * Math.sin(a), depth]);
    }
    for (let i = 1; i < 7; i++) rim.face([points[0], points[i], points[i + 1]], colour);
  }
}

// All compact bodies stay inside the same parking and turning envelope.
export function bodyShape(index: number) {
  const police = index === 14,
    van = index === 15;
  const colour = police || van ? white : paints[index % paints.length];
  const kind = index % 5;
  const compact = kind === 2 && !police,
    sport = kind === 3,
    estate = kind === 0 && !van,
    suv = kind === 4 && !police;
  const tail = compact ? -1.66 : -2,
    nose = compact ? 1.87 : 2.13;
  const belt = sport ? 0.79 : suv ? 1.01 : 0.91,
    height = van ? 2.06 : sport ? 1.26 : suv ? 1.72 : estate ? 1.56 : 1.47;
  const rear = van ? -1.94 : estate || suv ? -1.76 : compact ? -1.43 : sport ? -0.87 : -1.07;
  const front = van ? 0.94 : sport ? 0.39 : 0.68;
  const tint = suv || sport ? 0x303e55 : 0x51677b;
  return {
    police,
    van,
    colour,
    compact,
    sport,
    estate,
    suv,
    tail,
    nose,
    belt,
    height,
    rear,
    front,
    tint,
    hinge: compact ? 0.68 : 0.79,
  };
}
// The same paint in the shade, for the lines between the panels.
const shaded = (colour: number) =>
  [16, 8, 0].reduce((sum, bit) => sum + (Math.round(((colour >> bit) & 255) * 0.55) << bit), 0);
type Shape = ReturnType<typeof bodyShape>;
type Axles = ReturnType<typeof chassis>;

// Below the belt on a car whose wheels turn: arches cut out for them, and with
// the driver's door open, the sill, the seat and the inside of the far side.
function archedBody(m: Model, shape: Shape, axles: Axles, open: boolean) {
  const { colour, suv, tail, nose, belt, hinge } = shape;
  const { front: frontAxle, rear: rearAxle, radius } = axles;
  const arch = radius + 0.1;
  const lip = Math.min(belt - 0.035, radius * 2 + 0.105);
  m.box(tail, lip, open ? -0.46 : -0.87, nose - tail, belt - lip, open ? 1.33 : 1.74, colour, enamel);
  if (open) {
    m.box(tail, lip, -0.87, -0.35 - tail, belt - lip, 0.41, colour);
    m.box(hinge, lip, -0.87, nose - hinge, belt - lip, 0.41, colour);
    m.box(-0.35, 0.35, -0.57, hinge + 0.35, 0.73, 0.14, dark);
    m.box(-0.33, 0.52, -0.74, 0.15, 0.56, 0.3, metal);
    m.box(-0.31, 0.51, -0.76, 0.46, 0.094, 0.33, metal);
    m.box(-0.35, 0.26, -0.87, hinge + 0.35, 0.096, 0.36, colour);
  }
  // A continuous curved arch with a dark return into the wheel well.
  for (const axle of [-rearAxle, frontAxle])
    for (const side of [-1, 1]) {
      const arc = (i: number, depth: number, offset = 0): Point => {
        const angle = (i * PI) / 8;
        return [axle + arch * Math.cos(angle), 0.26 + (lip - 0.278) * Math.sin(angle) + offset, side * depth];
      };
      for (let i = 0; i < 8; i++) {
        const a = arc(i, 0.87),
          b = arc(i + 1, 0.87);
        m.face([a, b, [b[0], lip, side * 0.87], [a[0], lip, side * 0.87]], colour, enamel);
        m.face([a, b, arc(i + 1, 0.56), arc(i, 0.56)], dark);
        m.face([a, b, arc(i + 1, 0.89, 0.028), arc(i, 0.89, 0.028)], suv ? dark : colour, solid, 1.14);
      }
    }
  // Inset the underbody so it never shares the front/rear paint plane.
  m.box(tail + 0.06, 0.26, -0.55, nose - tail - 0.12, lip - 0.26, 1.1, dark);
  for (const [a, b] of [
    [tail, -rearAxle - arch],
    [-rearAxle + arch, frontAxle - arch],
    [frontAxle + arch, nose],
  ]) {
    if (open && a < 0 && b > 0) {
      m.box(a, 0.26, -0.46, b - a, lip - 0.26, 1.33, colour);
      m.box(a, 0.26, -0.87, -0.35 - a, lip - 0.26, 0.41, colour);
      m.box(hinge, 0.26, -0.87, b - hinge, lip - 0.26, 0.41, colour);
    } else m.box(a, 0.26, -0.87, b - a, lip - 0.26, 1.74, colour, enamel);
  }
}

// One side: glass, pillars, door lines, trim and lamps.
function flank(
  m: Model,
  shape: Shape,
  axles: Axles,
  side: number,
  braking: boolean,
  moving: boolean,
  open: boolean,
) {
  const { police, van, colour, sport, estate, suv, tail, nose, belt, height, rear, front, tint, hinge } = shape;
  const { front: frontAxle, rear: rearAxle, radius } = axles;
  const arch = radius + 0.1;
  const seam = shaded(colour);
  // Fit the pillar to the actual glass slope. A vertical box sticking
  // through the upper window used to leave a black block on both sides.
  const pane = (a: number, b: number, c: number, d: number, shade: number) => {
    m.face(
      [
        [a, belt, side * 0.87],
        [b, belt, side * 0.87],
        [c, height, side * 0.72],
        [d, height, side * 0.72],
      ],
      shade,
      shade === tint ? reflection : solid,
    );
  };
  pane(tail + 0.07, -0.43, -0.43, rear, van ? colour : tint);
  pane(-0.43, -0.35, -0.35, -0.43, colour);
  const driverOpen = open && side < 0;
  if (driverOpen) pane(hinge, 1.42, front, Math.min(front - 0.07, hinge - 0.12), tint);
  else {
    pane(-0.35, 1.42, front, -0.35, tint);
    for (const x of [-0.35, hinge]) m.wire([x, 0.36, side * 0.885], [x, belt - 0.02, side * 0.885], seam);
    m.box(hinge - 0.095, belt - 0.015, side * 0.94 - 0.058, 0.16, 0.091, 0.116, colour);
  }
  // Seams, sills and handles are thinner than a pixel from across the street: a
  // wire is always one, where a thin box came out as dashes.
  m.wire([-rearAxle + arch, 0.3, side * 0.885], [frontAxle - arch, 0.3, side * 0.885], dark);
  if (!driverOpen) m.wire([-0.28, belt - 0.1, side * 0.89], [-0.1, belt - 0.1, side * 0.89], seam);
  if (estate || suv) m.box(rear + 0.12, height, side * 0.58 - 0.03, front - rear - 0.24, 0.065, 0.06, metal);
  if (police) {
    const p = m.at(0, 0, side * 0.895, side > 0 ? 0 : PI);
    p.wall(-1.91, 0.73, 0, 3.8, 0.1, 0x214896);
    p.wall(-0.51, 0.51, 0.012, 1.03, 0.21, white, letters('POLITI'), true);
    for (const x of [-0.87, 0.53]) p.wall(x, 0.46, 0.012, 0.34, 0.28, 0xe8ed43);
  }
  if (!moving) for (const x of [tail + 0.66, nose - 0.72]) wheel(m, x, 0.86 * side, radius);
  m.box(nose - 0.01, belt - 0.26, side * 0.62 - 0.17, 0.04, sport ? 0.1 : 0.19, 0.34, lamp);
  m.box(
    tail - 0.03,
    belt - 0.27,
    side * 0.62 - 0.18,
    0.045,
    estate ? 0.29 : 0.18,
    0.36,
    braking ? 0x1ff4426 : 0x98251e,
  );
  if (sport) m.floor(1.42, belt + 0.012, side * 0.21 - 0.077, nose - 1.42, 0.154, white);
}

// Windscreen, rear window, roof, number plates and the hatch.
function roofAndEnds(m: Model, shape: Shape) {
  const { police, van, colour, compact, tail, nose, belt, height, rear, front, tint } = shape;
  m.face(
    [
      [front, height, -0.72],
      [front, height, 0.72],
      [1.42, belt, 0.87],
      [1.42, belt, -0.87],
    ],
    0x819199,
    reflection,
  );
  m.face(
    [
      [rear, height, 0.72],
      [rear, height, -0.72],
      [tail + 0.07, belt, -0.87],
      [tail + 0.07, belt, 0.87],
    ],
    van ? white : tint,
  );
  m.floor(rear, height, -0.72, front - rear, 1.44, compact ? white : colour);
  m.box(tail - 0.035, 0.405, -0.24, 0.04, 0.12, 0.48, white);
  // The grille, and a dark bumper at either end.
  m.box(nose, 0.46, -0.38, 0.025, 0.14, 0.76, dark);
  m.at(nose + 0.018, 0, 0, -turn).wall(-0.85, 0.27, 0, 1.7, 0.13, metal);
  const hatch = m.at(tail, 0, 0, turn);
  hatch.wall(-0.85, 0.27, 0.018, 1.7, 0.13, metal);
  hatch.wall(-0.29, 0.38, 0.016, 0.58, 0.18, dark);
  if (van) {
    hatch.wall(-0.019, 0.59, 0.01, 0.038, 1.44, metal);
    for (const x of [-0.69, 0.07]) {
      hatch.wall(x, 1.17, -0.042, 0.62, 0.64, tint, reflection);
      hatch.wall(x, 1.73, -0.034, 0.62, 0.081, glass);
    }
    hatch.wall(0.06, 0.91, 0.015, 0.19, 0.064, dark);
  }
  if (police) {
    m.box(-0.22, height, -0.54, 0.22, 0.14, 1.08, 0x13796ff);
    hatch.wall(-0.44, 0.58, 0.025, 0.88, 0.31, 0x214896);
    hatch.wall(-0.395, 0.646, 0.041, 0.79, 0.18, white, letters('POLITI'), true);
    for (const x of [-0.81, 0.46]) hatch.wall(x, 0.47, 0.041, 0.35, 0.12, 0xe8ed43);
  }
}

export function car(m: Model, index: number, braking = false, moving = false, open = false) {
  const shape = bodyShape(index),
    axles = chassis(index);
  const { colour, tail, nose, belt, height, rear } = shape;
  if (moving || open) archedBody(m, shape, axles, open);
  else m.box(tail, 0.26, -0.87, nose - tail, belt - 0.26, 1.74, colour, enamel);
  if (braking) m.box(rear, height - 0.11, -0.31, 0.07, 0.075, 0.62, 0x1ff3825);
  for (const side of [-1, 1]) flank(m, shape, axles, side, braking, moving, open);
  roofAndEnds(m, shape);
}

// The driver's door of each car, hung from its front edge.
export const doors = Array.from({ length: 16 }, (_, index) =>
  model((m) => {
    const { hinge, height, belt, front, tint, colour } = bodyShape(index);
    const left = -hinge - 0.35,
      top = Math.min(front - 0.07, hinge - 0.12) - hinge;
    m.box(left, 0.356, -0.034, -left, belt - 0.356, 0.084, colour, enamel);
    m.box(left + 0.04, 0.405, 0.054, -left - 0.08, belt - 0.44, 0.038, dark);
    m.box(left + 0.15, belt - 0.18, 0.094, 0.46, 0.064, 0.07, metal);
    m.box(left + 0.07, belt - 0.12, -0.06, 0.185, 0.04, 0.03, metal);
    m.box(-0.095, belt - 0.015, -0.13, 0.16, 0.091, 0.116, colour);
    const pane = (a: number, b: number, c: number, d: number, shade: number) => {
      m.face(
        [
          [a, belt, 0],
          [b, belt, 0],
          [c, height, 0.15],
          [d, height, 0.15],
        ],
        shade,
        shade === tint ? reflection : solid,
      );
    };
    pane(left, left + 0.05, left + 0.05, left, dark);
    pane(left + 0.05, -0.046, top - 0.046, left + 0.05, tint);
    pane(-0.046, 0, top, top - 0.046, colour);
    m.box(left, height - 0.038, 0.128, top - left, 0.04, 0.05, colour);
  }),
);

// The tread stays circular at low frame rates. Only the alloy spokes spin.
function tyre(r: number) {
  const segments = 12;
  const ring = (i: number, depth: number, scale = 1): Point => {
    const a = (2 * PI * i) / segments;
    return [r * scale * Math.cos(a), r * scale * Math.sin(a), depth];
  };
  return model((m) => {
    for (let i = 0; i < segments; i++) {
      const a = ring(i, 0.115),
        b = ring(i + 1, 0.115);
      m.face([a, b, ring(i + 1, -0.115), ring(i, -0.115)], 0x292831, solid, 0.8 + (0.18 * a[1]) / r);
      m.face([a, b, [0, 0, 0.115]], 0x191920);
      m.face([ring(i, 0.12, 0.62), ring(i + 1, 0.12, 0.62), [0, 0, 0.12]], 0x61616a);
    }
    m.floor(-0.2, 0.006 - r, -0.12, 0.4, 0.24, 0x343039);
  });
}
export const wheels = new Map(
  [0.31, 0.35, 0.39, 0.44].map((r) => [
    r,
    {
      tyre: tyre(r),

      spokes: model((m) => {
        for (let i = 0; i < 5; i++) {
          const point = (angle: number, k: number): Point => [r * k * Math.cos(angle), r * k * Math.sin(angle), 0.127];
          const a = (2 * PI * i) / 5;
          m.face(
            [point(a - 0.64, 0.16), point(a - 0.13, 0.57), point(a + 0.19, 0.57), point(a + 0.64, 0.16)],
            0xd6d2be,
          );
        }
        m.wall(-0.05, -0.05, 0.131, 0.1, 0.1, metal);
      }),
    },
  ]),
);
