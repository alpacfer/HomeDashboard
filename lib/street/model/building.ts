// The pieces a building is put together from: a pitched roof, windows, balconies,
// dormers, stair doors, canopies, and the leaves of the doors and windows that
// open. Each building has a file of its own and takes what it needs from here.

import { Model, type Point } from '@/lib/street/render';
import { windowLeafWidth } from '@/lib/street/plan';
import { PI, turn, white, metal, dark, glass, lamp, tile, awning, windows, reflection, letters } from './materials';
import { levels, model } from './shapes';
import { aside, closeBy } from './details/aside';
import { behind } from './details/flats';

// `plain` is without the gutter and the ridge, which are under a pixel from far off.
export function roof(m: Model, w: number, d: number, h: number, rise: number, colour: number, plain = false) {
  if (w < d) return roof(m.at(w, 0, 0, turn), d, w, h, rise, colour, plain);
  const a: Point = [-0.25, h, -0.25],
    b: Point = [w + 0.25, h, -0.25],
    c: Point = [w + 0.25, h, d + 0.25],
    e: Point = [-0.25, h, d + 0.25];
  const p: Point = [d * 0.42, h + rise, d / 2],
    q: Point = [w - d * 0.42, h + rise, d / 2];
  m.face([p, q, c, e], colour, tile, 1.05);
  m.face([q, p, a, b], colour, tile, 0.73);
  m.face([a, e, p], colour, tile, 0.64);
  m.face([c, b, q], colour, tile, 0.93);
  if (plain) return;
  m.box(-0.24, h - 0.22, -0.24, w + 0.48, 0.24, d + 0.48, 0xb7af9c);
  m.box(d * 0.42, h + rise - 0.09, d / 2 - 0.13, w - d * 0.84, 0.18, 0.26, colour);
}

export function house(m: Model, w: number, d: number, h: number, colour: number, top: number) {
  m.floor(-0.5, 0.14, -0.38, w + 1, d + 0.9, 0x454334);
  m.box(0, 0, 0, w, h, d, colour, windows);
  roof(m, w, d, h, Math.min(3, d * 0.27), top);
  m.box(w * 0.72, h, d * 0.35, 0.7, 3.2, 0.7, 0x88564a);
  m.box(w * 0.72 - 0.1, h + 3.1, d * 0.35 - 0.1, 0.9, 0.18, 0.9, metal);
}

export function balcony(m: Model, x: number, y: number, w: number) {
  m.box(x, y, 0, w, 0.17, 1.17, 0x8c8380);
  m.box(x, y + 0.17, 1.1, w, 0.82, 0.07, 0xc3c7c3);
  for (const end of [x, x + w - 0.07]) m.box(end, y + 0.14, 0, 0.07, 0.87, 1.13, 0xa9aeb0);
  aside(m, 0.055, 1.1, (m) => {
    for (let i = 0; i <= 4; i++) m.box(x + (w * i) / 4, y, 1.17, 0.055, 1.1, 0.055, metal);
  });
  m.box(x, y + 1.05, 1.16, w, 0.07, 0.07, metal);
}
// A residential balcony opening has a single head and sill. Its tall
// glazed casement swings from the outer jamb beside a fixed picture window.
function windowLeaf(p: Model, hand: number, lit: boolean) {
  const w = windowLeafWidth;
  const leaf = p.at(hand < 0 ? -w : 0, 0, 0);
  const edge = hand > 0 ? w - 0.085 : 0.032;
  const paneColour = lit ? 0x1efc579 : glass;
  leaf.box(0, 0.026, -0.036, w, 2.035, 0.072, 0xe5e7db);
  for (const face of [leaf, leaf.at(w, 0, 0, PI)]) {
    face.wall(0.062, 0.126, 0.041, w - 0.124, 1.87, metal);
    face.wall(0.084, 0.15, 0.047, w - 0.168, 1.824, paneColour, reflection);
    face.wall(0.065, 0.557, 0.055, w - 0.13, 0.065, white);
  }
  aside(leaf, 0.16, 0.2, (leaf) => {
    leaf.box(edge, 0.99, 0.043, 0.052, 0.205, 0.03, metal);
    leaf.box(edge - (hand > 0 ? 0.114 : 0), 1.114, 0.072, 0.16, 0.041, 0.046, white);
  });
}
// Doors and windows that open, from where their frames are a pixel wide: a leaf, its glass
// and what is large on it.
const ACROSS = 45;
function farWindowLeaf(p: Model, hand: number, lit: boolean) {
  const w = windowLeafWidth, leaf = p.at(hand < 0 ? -w : 0, 0, 0);
  leaf.wall(0, 0.026, 0, w, 2.035, 0xe5e7db);
  for (const face of [leaf, leaf.at(w, 0, 0, PI)]) {
    face.wall(0.084, 0.15, 0.047, w - 0.168, 1.824, lit ? 0x1efc579 : glass, reflection);
    face.wire([0.08, 0.59, 0.055], [w - 0.08, 0.59, 0.055], white);
  }
}
export const windowLeaves = [-1, 1].map((hand) => [false, true].map((lit) =>
  levels(model((p) => windowLeaf(p, hand, lit)), ACROSS, model((p) => farWindowLeaf(p, hand, lit)))));
export function balconyWindow(p: Model, width: number, hand: number, lit: boolean, animated: boolean) {
  const left = hand > 0 ? -0.54 : 0.54 - width;
  const fixed = hand > 0 ? 0.44 : left;
  const w = width - 0.98;
  const colour = lit ? 0x1efc579 : glass;
  p.wall(left - 0.047, 0.49, 0.015, width + 0.094, 1.72, dark);
  p.wall(-0.54, 0.02, 0.025, 1.08, 2.12, dark);
  p.wall(-0.45, 0.04, 0.034, 0.9, 2, lit ? 0x1ba7949 : 0x303346);
  p.box(left, 2.063, 0.036, width, 0.094, 0.145, white);
  p.wall(fixed, 0.56, 0.05, w, 1.53, white);
  p.wall(fixed + 0.083, 0.65, 0.07, w - 0.166, 1.334, colour, reflection);
  if (w > 1.42) p.wall(fixed + w * 0.68, 0.63, 0.089, 0.056, 1.38, white);
  p.box(fixed, 0.52, 0.025, w, 0.069, 0.203, white);
  for (const jamb of [-0.54, 0.44]) p.box(jamb, 0, 0.03, 0.095, 2.08, 0.121, white);
  aside(p, 0.16, 0.16, (p) => {
    for (const y of [0.32, 1.73]) p.box(-hand * 0.47 - 0.023, y, 0.15, 0.046, 0.16, 0.042, metal);
    p.box(-0.535, 0, 0.048, 1.07, 0.037, 0.164, metal);
  });
  if (!lit) closeBy(p, (p) => behind(p, fixed + 0.083, 0.65, w - 0.166, 1.334, 0.078));
  if (!animated) windowLeaf(p.at((-hand * windowLeafWidth) / 2, 0, 0.114), hand, lit);
}

export function pane(m: Model, x: number, y: number, w: number, h: number, lit = false) {
  m.wall(x - 0.07, y - 0.12, 0.018, w + 0.14, h + 0.2, dark);
  m.wall(x, y, 0.035, w, h, white);
  m.wall(x + 0.095, y + 0.1, 0.055, w - 0.19, h - 0.2, lit ? lamp : glass, reflection);
  m.wall(x + w * 0.33, y, 0.07, 0.07, h, white);
  m.box(x - 0.04, y - 0.07, 0, w + 0.09, 0.08, 0.2, white);
  if (!lit && h > 1) closeBy(m, (m) => behind(m, x + 0.095, y + 0.1, w - 0.19, h - 0.2, 0.062));
}

// The corner block has three different elevations. The courtyard and the
// street share the same eaves, but the low wing has no row of attic windows.
export function dormer(m: Model, x: number, w: number, lit: boolean, rail = true) {
  const d = m.at(x - w / 2, 7.31, -0.75);
  const h = rail ? 2.12 : 1.66;
  d.box(0, 0, -2.36, w, h, 2.36, metal);
  d.box(-0.09, h, -2.4, w + 0.18, 0.12, 2.54, 0x646571);
  if (!rail) {
    pane(d, 0.12, 0.08, w - 0.24, 1.38, lit);
    return;
  }
  balconyWindow(d.at(0.64, 0, 0), w - 0.2, 1, lit, false);
  balcony(m, x - w / 2, 7.13, w);
}

// The depth of the jambs casts a real shadow. Apartment doors have a
// painted timber leaf, recessed panels, fanlight, brass and tiled step.
function stairLeaf(p: Model) {
  const frame = 0xefe3c9,
    paint = 0x23544c,
    brass = 0xffc26a;
  p.wall(-0.625, 0.205, 0.117, 1.25, 2.405, paint);
  p.wall(-0.56, 2.31, 0.154, 1.12, 0.235, 0x99a6a2, reflection);
  p.box(-0.63, 2.23, 0.14, 1.26, 0.084, 0.093, frame);
  p.wall(-0.48, 1.16, 0.145, 0.96, 0.96, dark);
  p.wall(-0.428, 1.21, 0.16, 0.856, 0.855, 0x729299, reflection);
  for (const u of [-0.16, 0.12]) p.wall(u, 1.21, 0.18, 0.04, 0.86, paint);
  p.wall(-0.44, 1.78, 0.19, 0.88, 0.045, paint);
  for (const u of [-0.49, 0.035]) {
    p.wall(u, 0.35, 0.155, 0.455, 0.54, 0x112f34);
    p.wall(u + 0.05, 0.35, 0.16, 0.405, 0.49, 0x457569);
    p.wall(u + 0.05, 0.41, 0.17, 0.35, 0.43, paint);
  }
  p.box(-0.245, 0.949, 0.18, 0.49, 0.088, 0.035, brass);
  p.wall(-0.207, 0.98, 0.219, 0.414, 0.028, 0x674529);
  p.box(0.445, 0.95, 0.18, 0.104, 0.32, 0.052, brass);
  p.box(0.232, 1.108, 0.238, 0.297, 0.068, 0.071, brass);
  p.box(-0.61, 0.22, 0.134, 1.22, 0.087, 0.073, metal);
}

// All moving meshes are shared, including eight steps per walk. Frame
// updates only change poses, never rebuild the block or its textures.
export const homeLeaf = levels(model((m) => stairLeaf(m.at(0.625, 0, -0.117))), ACROSS, model((m) => {
  const p = m.at(0.625, 0, -0.117);
  p.wall(-0.625, 0.205, 0.117, 1.25, 2.405, 0x23544c);
  p.wall(-0.56, 2.31, 0.154, 1.12, 0.235, 0x99a6a2, reflection);
  p.wall(-0.63, 2.23, 0.17, 1.26, 0.084, 0xefe3c9);
  p.wall(-0.45, 1.19, 0.16, 0.9, 0.9, 0x5d767c, reflection);
  p.wall(-0.42, 0.37, 0.165, 0.84, 0.48, 0x336058);
  p.wire([-0.24, 1, 0.2], [0.5, 1.1, 0.2], 0xffc26a);
}));

export function stair(m: Model, x: number, tall = true, number = '', animated = false) {
  const p = m.at(x, 0, 0);
  const frame = 0xefe3c9;
  p.wall(-0.9, 0.12, 0.064, 1.8, 2.77, 0x382e35);
  for (const side of [-1, 1]) {
    const j = side < 0 ? -0.79 : 0.615;
    p.box(j, 0.16, 0.085, 0.175, 2.54, 0.32, 0xc0ad95);
    p.wall(j, 0.16, 0.41, 0.175, 2.54, frame);
    p.wall(j + (side < 0 ? 0.145 : 0), 0.16, 0.42, 0.03, 2.54, metal);
  }
  p.box(-0.8, 2.61, 0.09, 1.6, 0.15, 0.32, frame);
  p.box(-0.91, 2.75, 0.035, 1.82, 0.11, 0.58, metal);
  if (!animated) stairLeaf(p);
  p.box(-0.85, 0.109, 0.105, 1.7, 0.117, 0.69, 0xb7afa4);
  p.floor(-0.54, 0.235, 0.25, 1.08, 0.46, 0x684937);
  aside(p, 0.2, 0.4, (p) => {
    p.box(0.76, 1.17, 0.145, 0.19, 0.4, 0.21, metal);
    for (let i = 0; i < 3; i++) p.wall(0.8, 1.23 + i * 0.103, 0.362, 0.12, 0.047, white);
  });
  if (number) {
    p.wall(-0.405, 2.302, 0.18, 0.81, 0.266, dark);
    p.wall(-0.33, 2.326, 0.187, 0.66, 0.211, 0x1fff2d6, letters(number), true);
  }
  p.box(-0.19, 2.695, 0.43, 0.38, 0.1, 0.132, lamp);
  if (!tall) return;
  p.wall(-0.53, 3.15, 0.05, 1.06, 3.18, white);
  p.wall(-0.46, 3.22, 0.07, 0.92, 3.04, glass, reflection);
  for (let i = 1; i < 5; i++) p.wall(-0.46, 3.16 + i * 0.63, 0.09, 0.92, 0.065, white);
}

export function canopy(m: Model, start: number, w: number) {
  const p = m.at(start, 0, 0);
  p.box(0, 2.85, 0, w, 0.26, 0.72, metal);
  p.face(
    [
      [0, 3.52, 0],
      [w, 3.52, 0],
      [w, 3.1, 0.72],
      [0, 3.1, 0.72],
    ],
    0x787981,
    awning,
  );
  aside(p, 0.045, 0.85, (p) => {
    for (let x = 0.25; x < w; x += 0.68) p.face([[x, 3.53, 0], [x + 0.045, 3.53, 0], [x + 0.045, 3.11, 0.73], [x, 3.11, 0.73]], dark);
  });
}

// Both halves are built facing the street, including the pull bars and
// decals. Only their translation changes, so no blank reverse side appears.
function shopLeaf(side: number, market: boolean) {
  const w = 0.875, trim = market ? 0x366045 : 0x365466, x = side < 0 ? w - 0.13 : 0.074;
  return levels(model((m) => {
    const p = m.at(side < 0 ? -w : 0, 0, 0);
    p.box(0, 0.026, 0, w, 2.199, 0.045, trim);
    p.wall(0.063, 0.24, 0.055, w - 0.126, 1.916, white);
    p.wall(0.097, 0.284, 0.066, w - 0.194, 1.829, 0x65818c, reflection);
    p.wall(0.05, 0.035, 0.063, w - 0.1, 0.139, 0xb4b3a5);
    p.wall(0.095, 1.016, 0.087, w - 0.19, 0.099, market ? 0x83a744 : 0xc2cbca);
    p.wall(0.095, 1.118, 0.088, w - 0.19, 0.03, white);
    if (side > 0) {
      p.wall(0.231, 1.439, 0.088, 0.406, 0.32, white);
      p.wall(0.25, 1.684, 0.093, 0.37, 0.056, 0xbf4730);
      for (let i = 0; i < 3; i++) p.wall(0.29, 1.494 + i * 0.061, 0.095, 0.269, 0.024, metal);
    }

    for (const y of [0.76, 1.41]) p.box(x, y, 0.084, 0.067, 0.068, 0.12, dark);
    p.box(x, 0.757, 0.192, 0.067, 0.716, 0.058, 0xe6d4ad);
  }), ACROSS, model((m) => {
    const p = m.at(side < 0 ? -w : 0, 0, 0);
    p.wall(0, 0.026, 0.045, w, 2.199, trim);
    p.wall(0.08, 0.262, 0.066, w - 0.16, 1.873, 0x73909a, reflection);
    p.wall(0.095, 1.016, 0.087, w - 0.19, 0.132, market ? 0x83a744 : 0xc2cbca);
    if (side > 0) p.wall(0.231, 1.439, 0.088, 0.406, 0.32, white);
    p.wire([x + 0.033, 0.757, 0.1], [x + 0.033, 1.473, 0.1], 0xe6d4ad);
  }));
}
export const sliding = [false, true].map((market) => [shopLeaf(-1, market), shopLeaf(1, market)]);
