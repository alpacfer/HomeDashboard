// The wheels, the fork and the bars of a bicycle, which turn and steer on their own. A
// wheel is a third of what a frame draws of those who move, so each is here as often as it
// looks different: whole beside the camera, as a ring and a tread from where its cross
// section is thinner than a pixel, and as a line around it from where all of it is.

import { Model, type Point } from '@/lib/street/render';
import { PI, metal, dark, gold } from '../materials';
import { levels, model } from '../shapes';

const RUBBER = 0x191921, SILVER = 0xc0c4c6;
export const LAMP = 0x1fffed4;

// A flat stick, seen from the side and from above.
export function bar(m: Model, x: number, y: number, u: number, v: number, z: number, r: number, colour: number) {
  const angle = Math.atan2(v - y, u - x),
    a = -r * Math.sin(angle),
    b = r * Math.cos(angle);
  m.face([[x + a, y + b, z], [u + a, v + b, z], [u - a, v - b, z], [x - a, y - b, z]], colour);
  m.face([[x, y, z - r], [u, v, z - r], [u, v, z + r], [x, y, z + r]], colour);
}

// The strips of a wheel in the order in which they share their corners, which is what lets
// them be placed together: see `facesOf` in lib/street/render/pack.ts.
const point = (angle: number, r: number, z: number): Point => [r * Math.cos(angle), r * Math.sin(angle), z];
function ring(m: Model, segments: number, r: number, z: number, R: number, Z: number, colour: number) {
  for (let i = 0; i < segments; i++) {
    const a = (2 * PI * i) / segments, b = (2 * PI * (i + 1)) / segments;
    m.face([point(a, r, z), point(b, r, z), point(b, R, Z), point(a, R, Z)], colour);
  }
}
export function hoop(m: Model, segments: number, r: number, colour: number, x = 0, y = 0) {
  for (let i = 0; i < segments; i++) {
    const [a, b] = [i, i + 1].map((k) => point((2 * PI * k) / segments, r, 0));
    m.wire([x + a[0], y + a[1], 0], [x + b[0], y + b[1], 0], colour);
  }
}

const wholeRim = model((m) => {
  // A sealed cross section. The inner barrel is visible through the
  // spokes when a wheel is seen nearly edge-on.
  const segments = 24;
  for (let i = 0; i < segments; i++) {
    const a = (2 * PI * i) / segments,
      b = (2 * PI * (i + 1)) / segments;
    const strip = (r: number, z: number, R: number, Z: number, colour: number) =>
      m.face([point(a, r, z), point(b, r, z), point(b, R, Z), point(a, R, Z)], colour);
    // Once round the section, so that each strip has two corners of the last one.
    strip(0.35, -0.026, 0.35, 0.026, 0x23222a);
    strip(0.35, 0.026, 0.307, 0.026, RUBBER);
    strip(0.307, 0.026, 0.293, 0.018, SILVER);
    strip(0.293, -0.018, 0.293, 0.018, 0x838991);
    strip(0.307, -0.026, 0.293, -0.018, SILVER);
    strip(0.35, -0.026, 0.307, -0.026, RUBBER);
  }
  hoop(m, segments, 0.33, RUBBER);
  m.box(-0.035, -0.035, -0.064, 0.07, 0.07, 0.128, metal);
});
const flatRim = model((m) => {
  ring(m, 12, 0.35, 0, 0.3, 0, RUBBER);
  ring(m, 12, 0.35, -0.026, 0.35, 0.026, 0x23222a);
  hoop(m, 12, 0.33, RUBBER);
  m.wire([0, 0, -0.064], [0, 0, 0.064], metal);
});
export const cycleRim = levels(wholeRim, 14, levels(flatRim, 36, model((m) => hoop(m, 8, 0.33, RUBBER))));

const spoke = (m: Model, a: number, side: number, colour = 0x8e979e) =>
  m.wire([0, 0, 0.035 * side], [0.304 * Math.cos(a), 0.304 * Math.sin(a), 0], colour);
export const spokes = model((m) => {
  for (let i = 0; i < 8; i++) spoke(m, (PI * i) / 4, i % 2 ? 1 : -1);
  m.box(0.2, -0.013, -0.012, 0.062, 0.026, 0.024, gold);
});
// Eight spokes that come round by more than half the way to the next one between two
// pictures seem to turn backwards. So a fast wheel shows what the eye makes of one: a
// shimmer of rings, and a bundle of spokes on one side with the reflector in it, which
// is unlike the rest of the wheel and can be followed all the way round.
export const WHIRLS = 2.5;
const shimmer = 0x6d747a, bundle = [-0.5, -0.22, 0, 0.22, 0.5];
export const whirling = levels(model((m) => {
  for (const r of [0.11, 0.19, 0.26]) hoop(m, 12, r, shimmer);
  for (const [i, a] of bundle.entries()) spoke(m, a, i % 2 ? 1 : -1, i === 2 ? 0xdfe4e6 : 0xa7afb5);
  spoke(m, PI, 1);
  m.box(0.17, -0.03, -0.014, 0.09, 0.06, 0.028, gold);
}), 20, model((m) => {
  // Twelve pixels across: one ring fills it, and three spokes are the bundle.
  hoop(m, 8, 0.19, shimmer);
  for (const i of [0, 2, 4]) spoke(m, bundle[i], 1, i === 2 ? 0xdfe4e6 : 0xa7afb5);
  spoke(m, PI, 1);
}));

const lamp = (m: Model) => m.box(-0.165, 0.526, -0.043, 0.08, 0.077, 0.086, LAMP);
export const fork = levels(model((m) => {
  for (const side of [-1, 1]) {
    bar(m, 0, 0, -0.137, 0.351, side * 0.046, 0.02, metal);
    m.box(-0.236, 0.69, side * 0.224 - 0.051, 0.071, 0.056, 0.102, dark);
  }
  bar(m, -0.137, 0.351, -0.2, 0.72, 0, 0.024, metal);
  m.box(-0.217, 0.696, -0.265, 0.035, 0.038, 0.53, metal);
  lamp(m);
}), 20, model((m) => {
  m.wire([0, 0, 0], [-0.137, 0.351, 0], metal);
  m.wire([-0.137, 0.351, 0], [-0.2, 0.72, 0], metal);
  m.wire([-0.2, 0.715, -0.265], [-0.2, 0.715, 0.265], dark);
  lamp(m);
}));
