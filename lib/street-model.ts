import { HALF_WIDTH, RISE, RUN, originX, originZ } from './street-events';
import type { Services } from './street-services';
import { StreetPhysics, type Body } from './street-physics';
import { platform, ENTRY, EXIT, localPose } from './street-platform';
import { pedal, chassis, steer, spring, type Ride } from './street-chassis';
import { pizzaBicycles, pizzaCustomers, pizzaDoor, pizzaTable } from './street-pizza';
import { branch, shopper, stream, walkersAt, motorway } from './street-agents';
import { ROAD, GRASS, ROOF, PAVEMENT, FOLIAGE } from './street-weather';
import { errand, parkingBay, visitors } from './street-drives';
import { createFrame, drawText, FONT_TEXT, textWidth } from './pixel';
import { Model, texture, solid, type Instance, type Mesh, type Point, type Texture } from './street-render';
import {
  balconyBays,
  windowLeafWidth,
  windowPose,
  entrances,
  fronts,
  market,
  shops,
  stations,
  school,
  streets,
  plots,
  opposite,
  visits,
} from './street-plan';
import {
  CROSS,
  EAST,
  SKEW,
  NORTH,
  NORTH_BENDS,
  WEST,
  roadPose,
  northSignal,
  visit,
  SIGNAL_OFFSET,
  STOPS,
  junctions,
  signals,
  streetLights,
  type Junction,
  zebra,
  cycleLane,
  bridgeLane,
  trackWidth,
  signal,
  type Bus,
  type Pose,
} from './street-traffic';

const PI = Math.PI,
  turn = PI / 2;
const white = 0xefe7ce,
  metal = 0x555864,
  dark = 0x222334,
  glass = 0x435369,
  red = 0xad5036,
  gold = 0xffb52a;
const lamp = 0x1ffda81,
  green = 0x628137;
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const noise = random(18);
const brick = texture(3.2, (x, y) => (y % 5 === 0 || (x + 10 * Math.floor(y / 5)) % 20 === 0 ? 18 : 14 + noise() * 4));
const tile = texture(3.2, (x, y) => (y % 12 < 2 ? 11 : 14 + 2 * Math.sin((x * PI) / 4) + noise() * 3), ROOF);
const asphalt = texture(9, () => 14 + noise() * 3, ROAD);
// At four TV pixels per sample, individual grains shimmer during pans.
// Keep road paint and weather as separate layers over a quiet base.
asphalt.coarse = solid.pixels;
const roofFelt = { ...asphalt, surface: ROOF };
const awning = { ...solid, surface: ROOF };
// Laid over the bridge deck: rain and snow settle on it, wheels ride the deck.
const crossing = { ...solid, surface: ROAD, overlay: true };
const lawn = texture(6, (x, y) => 12 + noise() * 6 + Math.sin(x * 0.2) * Math.cos(y * 0.25) * 2, GRASS);
const paving = texture(5, (x, y) => (x % 16 === 0 || y % 16 === 0 ? 10 : 14 + noise() * 4), PAVEMENT);
paving.coarse = texture(5, (x, y) => (x % 32 < 2 || y % 32 < 2 ? 14 : 16)).pixels;
lawn.coarse = texture(6, (x, y) => 15 + Math.round(1.5 * Math.sin(x * 0.098) * Math.cos(y * 0.147))).pixels;
const windows = texture(3.2, (x, y) => {
  if (x < 26 || x > 99 || y < 19 || y > 93) return y > 93 && y < 99 && x > 25 && x < 100 ? 9 : 14 + noise() * 3;
  return x < 31 || x > 94 || y < 24 || y > 88 || Math.abs(x - 58) < 3 ? 28 : 5 + y / 18;
});
const reflection = texture(3, (x, y) => 11 + (6 * y) / 128 + ((x + Math.floor(y * 0.6)) % 54 < 8 ? 4 : 0));
const leaves = (() => {
  // Layer translucent-looking clusters with real holes between the leaves.
  const pixels = new Uint8Array(128 * 128);
  for (let i = 0; i < 190; i++) {
    const a = noise() * PI * 2,
      r = Math.sqrt(noise());
    const x = 64 + 49 * r * Math.cos(a),
      y = 61 + 45 * r * Math.sin(a);
    const value = 11 + (125 - y - x) * 0.095 + noise() * 5;
    for (let j = 0; j < 100; j++) {
      const px = x + (noise() - 0.5) * 24,
        py = y + (noise() - 0.5) * 20;
      const at = Math.floor(py) * 128 + Math.floor(px);
      pixels[at] = pixels[at + 1] = pixels[at + 128] = Math.max(4, value + noise() * 6);
    }
  }
  return { pixels, size: 1, surface: FOLIAGE };
})();
const signs = new Map<string, Texture>();
function letters(text: string) {
  const cached = signs.get(text);
  if (cached) return cached;
  const frame = createFrame(textWidth(FONT_TEXT, text), 7);
  drawText(frame, FONT_TEXT, text, 0, 0, [255, 255, 255]);
  const result = texture(1, (x, y) =>
    frame.data[4 * (((y * 7) >> 7) * frame.width + ((x * frame.width) >> 7))] ? 16 : 0,
  );
  signs.set(text, result);
  return result;
}

function tree(m: Model, h: number, colour: number) {
  m.box(-0.16, 0, -0.16, 0.32, h * 0.65, 0.32, 0x574032);
  m.floor(-h * 0.33, 0.13, -h * 0.34, h * 0.7, h * 0.61, 0x48472f, { ...leaves, size: h * 0.7 });
  for (let i = 0; i < 3; i++)
    m.at(0, 0, 0, (i * PI) / 3).wall(-h * 0.43, h * 0.21, 0, h * 0.86, h * 0.8, colour, leaves, true);
}

function roof(m: Model, w: number, d: number, h: number, rise: number, colour: number) {
  if (w < d) return roof(m.at(w, 0, 0, turn), d, w, h, rise, colour);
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
  m.box(-0.24, h - 0.22, -0.24, w + 0.48, 0.24, d + 0.48, 0xb7af9c);
  m.box(d * 0.42, h + rise - 0.09, d / 2 - 0.13, w - d * 0.84, 0.18, 0.26, colour);
}

function house(m: Model, w: number, d: number, h: number, colour: number, top: number) {
  m.box(-0.5, 0.1, -0.38, w + 1, 0.04, d + 0.9, 0x454334);
  m.box(0, 0, 0, w, h, d, colour, windows);
  roof(m, w, d, h, Math.min(3, d * 0.27), top);
  m.box(w * 0.72, h, d * 0.35, 0.7, 3.2, 0.7, 0x88564a);
  m.box(w * 0.72 - 0.1, h + 3.1, d * 0.35 - 0.1, 0.9, 0.18, 0.9, metal);
}

function balcony(m: Model, x: number, y: number, w: number) {
  m.box(x, y, 0, w, 0.17, 1.17, 0x8c8380);
  m.box(x, y + 0.17, 1.1, w, 0.82, 0.07, 0xc3c7c3);
  for (const end of [x, x + w - 0.07]) m.box(end, y + 0.14, 0, 0.07, 0.87, 1.13, 0xa9aeb0);
  for (let i = 0; i <= 4; i++) m.box(x + (w * i) / 4, y, 1.17, 0.055, 1.1, 0.055, metal);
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
  leaf.box(edge, 0.99, 0.043, 0.052, 0.205, 0.03, metal);
  leaf.box(edge - (hand > 0 ? 0.114 : 0), 1.114, 0.072, 0.16, 0.041, 0.046, white);
}
const windowLeaves = [-1, 1].map((hand) => [false, true].map((lit) => model((p) => windowLeaf(p, hand, lit))));
function balconyWindow(p: Model, width: number, hand: number, lit: boolean, animated: boolean) {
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
  for (const y of [0.32, 1.73]) p.box(-hand * 0.47 - 0.023, y, 0.15, 0.046, 0.16, 0.042, metal);
  p.box(-0.535, 0, 0.048, 1.07, 0.037, 0.164, metal);
  if (!animated) windowLeaf(p.at((-hand * windowLeafWidth) / 2, 0, 0.114), hand, lit);
}

function pane(m: Model, x: number, y: number, w: number, h: number, lit = false) {
  m.wall(x - 0.07, y - 0.12, 0.018, w + 0.14, h + 0.2, dark);
  m.wall(x, y, 0.035, w, h, white);
  m.wall(x + 0.095, y + 0.1, 0.055, w - 0.19, h - 0.2, lit ? lamp : glass, reflection);
  m.wall(x + w * 0.33, y, 0.07, 0.07, h, white);
  m.box(x - 0.04, y - 0.07, 0, w + 0.09, 0.08, 0.2, white);
}

// The corner block has three different elevations. The courtyard and the
// street share the same eaves, but the low wing has no row of attic windows.
function dormer(m: Model, x: number, w: number, lit: boolean, rail = true) {
  const d = m.at(x - w / 2, 7.31, -0.75);
  const h = rail ? 2.23 : 1.66;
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

function stair(m: Model, x: number, tall = true, number = '', animated = false) {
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
  p.box(0.76, 1.17, 0.145, 0.19, 0.4, 0.21, metal);
  for (let i = 0; i < 3; i++) p.wall(0.8, 1.23 + i * 0.103, 0.362, 0.12, 0.047, white);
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

function canopy(m: Model, start: number, w: number) {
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
  for (let x = 0.25; x < w; x += 0.68)
    p.face(
      [
        [x, 3.53, 0],
        [x + 0.045, 3.53, 0],
        [x + 0.045, 3.11, 0.73],
        [x, 3.11, 0.73],
      ],
      dark,
    );
}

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
  p.wall(salon - 3.53, 1.77, 0.11, 2.25, 0.48, white, letters('ELLE CAPELLI'), true);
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

function corner(m: Model, night: boolean) {
  const wall = 0xa96448;
  const { lyngbyvej, ellegardsvej, parking } = fronts;
  const along = (f: typeof market) => m.at(f.x, 0, f.z, f.angle);
  const p = along(lyngbyvej),
    wing = along(ellegardsvej),
    shop = along(market);
  // One perimeter, clockwise from the car park. Cut the first floor back
  // from the market canopy to make the brick parapet and recessed terrace.
  const pt = (f: typeof market, u: number, y: number, d = 0): Point => {
    const v = f.at(u, d);
    return [v.x, y, v.z];
  };
  const height = 7.25;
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
  const upper = [a, b, c, d, e, f, g, h, i];
  function walls(points: Point[], bottom: number, top: number) {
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
  walls(ground, 0.1, 3.55);
  walls(upper, 3.55, height);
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
  for (const [index, [x, , z]] of upper.entries()) {
    const [x2, , z2] = upper[(index + 1) % upper.length];
    m.at(x, 0, z, Math.atan2(z2 - z, x2 - x)).box(0, 7.08, -0.1, Math.hypot(x2 - x, z2 - z), 0.19, 0.26, 0xc0b5a0);
  }
  streetShops(p, night);
  rear(along(parking), night);
  sideStreet(wing, night);
  courtyard(m.at(-41, 0, -46), 21, 5, night);
  courtyard(m.at(-20, 0, -46, turn), f[2] + 46, 4, night, true);
  for (const bay of balconyBays) {
    balcony(along(bay.front), bay.start, 3.68, bay.width);
    const p = m.at(bay.x, 3.85, bay.z, bay.angle);
    balconyWindow(p, bay.opening, bay.hand, night && bay.lit, !!bay.resident);
    if (bay.resident) {
      const x = bay.hand * 0.46 - 0.27;
      p.box(x, 0.42, 1.23, 0.54, 0.24, 0.22, 0x945237);
      p.box(x, 0.66, 1.22, 0.54, 0.14, 0.23, green);
    }
  }
  courtyard(m.at(-41, 0, -57, turn), 11, 2, night);
  const yard = m.at(f[0], 0, f[2], WEST + PI);
  for (let k = 0; k < 6; k++) {
    pane(yard, 1.4 + 4 * k, 1.25, 1.6, 1.5);
    pane(yard, 1.4 + 4 * k, 4.2, 1.6, 1.65, night && k === 1);
  }
  wing.box(14, 7.8, -6, 0.6, 1.7, 0.62, metal);
  wing.box(13.9, 9.5, -6.1, 0.8, 0.12, 0.82, white);
  // Covered cycle racks at the open western end of the courtyard.
  for (const x of [-45, -41.3]) for (const z of [-55, -48]) m.box(x, 0.1, z, 0.1, 2.33, 0.1, metal);
  m.box(-45.15, 2.43, -55.15, 4.12, 0.14, 7.44, glass);
  for (let k = 0; k < 8; k++) m.box(-45.15, 2.58, -55.12 + k, 4.12, 0.05, 0.06, white);
  shop.floor(-1.3, 3.56, -1.82, 12.67, 1.83, metal);
  shop.box(0, 3.53, -0.22, 10, 0.82, 0.24, wall, brick);
  shop.box(0, 4.35, -0.26, 10, 0.08, 0.31, 0xc7b5a1);
  p.box(0, 3.54, -0.18, 2.26, 0.81, 0.2, wall, brick);
  wing.box(ellegardsvej.length - cut, 3.54, -0.18, cut, 0.81, 0.2, wall, brick);
  const terrace = shop.at(0, 0, -1.8);
  for (const x of [0.26, 6.45]) pane(terrace, x, 4.24, 3.32, 1.58, night);
  for (const x of [3.1, 6.65]) dormer(terrace, x, 2.48, night, false);
  terrace.box(5.04, 3.58, 0.02, 0.09, 2.11, 1.7, white);
  shop.wall(0, 0.1, 0.04, 10, 3.3, dark);
  canopy(shop, 0, 10);
  shop.wall(2.16, 2.81, 0.76, 5.68, 0.7, 0x487735);
  shop.wall(2.47, 2.92, 0.8, 5.06, 0.48, 0x1fffacb, letters('LULU MARKET'), true);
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
  for (const [i, { x, y, z, angle, kind }] of visits.entries()) {
    if (kind !== 'shop') continue;
    const door = m.at(x, y, z, angle);
    const w = 1.75;
    const trim = i === 0 ? 0x39583c : 0x394252;
    // Keep an interior behind the leaves as they part. The warm back wall,
    // shelf edges and threshold remain fixed while the handles travel.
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
}

const paints = [
  0x963c32, 0xe1d7bc, 0x425976, 0x777e84, 0x292d3e, 0x358484, 0xe4b847, 0x63805e, 0x94324d, 0xc0c7ca, 0x4288af,
  0xe5e2d6, 0xc4763b, 0x4c4150,
];
const enamel = texture(3, (x, y) => 14 + Math.floor((128 - y) / 42) + (y < 13 ? 2 : 0));
const ribbed = texture(1.6, (x) => (x % 10 < 2 ? 12 : 16));
function wheel(m: Model, x: number, z: number, r: number) {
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
function bodyShape(index: number) {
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
function car(m: Model, index: number, braking = false, moving = false, open = false) {
  const { police, van, colour, compact, sport, estate, suv, tail, nose, belt, height, rear, front, tint, hinge } =
    bodyShape(index);
  const { front: frontAxle, rear: rearAxle, radius } = chassis(index);
  const arch = radius + 0.1;
  if (moving || open) {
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
  } else m.box(tail, 0.26, -0.87, nose - tail, belt - 0.26, 1.74, colour, enamel);
  if (braking) m.box(rear, height - 0.11, -0.31, 0.07, 0.075, 0.62, 0x1ff3825);
  for (const side of [-1, 1]) {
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
      for (const x of [-0.35, hinge]) m.wall(x, 0.36, side * 0.875, 0.018, belt - 0.36, metal);
      m.box(hinge - 0.095, belt - 0.015, side * 0.94 - 0.058, 0.16, 0.091, 0.116, colour);
    }
    m.box(
      -rearAxle + arch,
      0.285,
      side * 0.875 - 0.012,
      frontAxle + rearAxle - 2 * arch,
      0.072,
      0.024,
      suv ? dark : metal,
    );
    if (!driverOpen) m.box(-0.28, belt - 0.12, side * 0.883 - 0.012, 0.185, 0.04, 0.024, metal);
    if (estate || suv) m.box(rear + 0.12, height, side * 0.58 - 0.03, front - rear - 0.24, 0.065, 0.06, metal);
    if (police) {
      const p = m.at(0, 0, side * 0.895, side > 0 ? 0 : PI);
      p.wall(-1.91, 0.73, 0, 3.8, 0.1, 0x214896);
      p.wall(-0.51, 0.51, 0.012, 1.03, 0.21, white, letters('POLITI'), true);
      for (const x of [-0.87, 0.53]) p.wall(x, 0.46, 0.012, 0.34, 0.28, 0xe8ed43);
    }
    const r = radius;
    if (!moving) for (const x of [tail + 0.66, nose - 0.72]) wheel(m, x, 0.86 * side, r);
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
  m.box(nose, 0.42, -0.38, 0.025, 0.124, 0.76, metal);
  const hatch = m.at(tail, 0, 0, turn);
  hatch.wall(-0.85, 0.27, 0.018, 1.7, 0.095, metal);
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

// Coachbuilt patient box and a lower cab with a raked windscreen.
function ambulance(m: Model, close: boolean) {
  const yellow = 0xf6e945, green = 0x087151, blue = 0x13691ff;
  m.box(-3.1, 0.46, -0.86, 6.18, 0.45, 1.72, dark);
  m.box(-3.08, 0.93, -1.17, 3.99, 1.77, 2.34, yellow, enamel);
  m.box(-3.04, 2.7, -1.12, 3.9, 0.1, 2.24, white);
  m.box(0.91, 0.93, -1.02, 2.13, 0.36, 2.04, yellow, enamel);
  m.box(0.91, 1.29, -1.01, 1.07, 1.04, 2.02, yellow);
  m.box(0.9, 2.33, -1.03, 1.23, 0.13, 2.06, yellow);
  m.face([[2.09,2.34,-1],[2.09,2.34,1],[2.72,1.29,1],[2.72,1.29,-1]], glass, reflection);
  m.box(3.04, 0.53, -1.02, 0.08, 0.23, 2.04, metal);
  m.box(3.04, 0.76, -0.61, 0.06, 0.41, 1.22, dark);
  m.box(-3.15, 0.49, -1.15, 0.18, 0.16, 2.3, metal);
  for (const [x, w] of [[-3.08,0.66],[-1.42,3.15],[2.73,0.31]])
    m.box(x, 0.51, -1.03, w, 0.42, 2.06, yellow);
  for (const side of [-1, 1]) {
    const p = m.at(-1.09, 0, side * 1.18, side > 0 ? 0 : PI);
    for (let j = 0; j < 10; j++) p.wall(-1.97 + j * 0.394, 0.97 + 0.31 * (j % 2), 0, 0.394, 0.31, green);
    p.wall(-1.79, 1.83, 0, 2.75, 0.42, 0x104e39, letters('AMBULANCE'), true);
    p.wall(1.13, 1.93, 0, 0.65, 0.22, green);
    p.wall(1.35, 1.72, 0, 0.21, 0.64, green);
    m.face([[1.1,1.38,1.03*side],[2.62,1.38,1.03*side],[2.02,2.27,1.03*side],[1.1,2.27,1.03*side]],glass, reflection);
    m.box(3.04, 0.92, side * 0.82 - 0.18, 0.05, 0.22, 0.36, lamp);
    m.box(-3.12, 0.71, side * 1.04 - 0.09, 0.06, 0.57, 0.18, 0x1e33227);
    m.box(-3.12, 2.47, side * 1.01 - 0.14, 0.34, 0.2, 0.28, blue);
    if (!close) {
      for (const axle of [-1.92, 2.23]) wheel(m, axle, side * 1.06, 0.44);
      continue;
    }
    p.wall(-1.97, 2.46, 0, 3.94, 0.08, green);
    m.box(1.04, 0.57, side * 1.045 - 0.02, 0.04, 1.73, 0.04, metal);
    m.box(1.19, 1.19, side * 1.055 - 0.025, 0.22, 0.06, 0.05, dark);
    m.box(2.28, 1.46, side * 1.14 - 0.14, 0.08, 0.08, 0.28, metal);
    m.box(2.24, 1.47, side * 1.27 - 0.1, 0.14, 0.36, 0.2, dark);
    m.box(-3.11, 1.65, side * 0.49 - 0.38, 0.04, 0.62, 0.76, glass, reflection);
    m.box(-3.13, 1.32, side * 0.13 - 0.03, 0.06, 0.21, 0.06, dark);
    const rear = m.at(-3.135, 0, 0, turn);
    for (let j = 0; j < 3; j++) {
      const y = 0.67 + 0.24 * j;
      rear.face([[0,y,0],[side*0.93,y+0.29,0],[side*0.93,y+0.41,0],[0,y+0.12,0]],0xe9512c);
    }
    for (const axle of [-1.92, 2.23]) {
      const arch = m.at(axle, 0.44, side * 1.065, side > 0 ? 0 : PI);
      const arc = (i: number, r: number): Point => [r * Math.cos(i * PI / 8), r * Math.sin(i * PI / 8), 0];
      for (let j = 0; j < 8; j++) arch.face([arc(j,0.46),arc(j+1,0.46),arc(j+1,0.53),arc(j,0.53)], metal);
    }
  }
  m.box(-3.12, 0.65, -0.025, 0.05, 2.02, 0.05, metal);
  m.box(1.46, 2.46, -0.75, 0.51, 0.12, 1.5, dark);
  if (close) {
    m.box(-1.8, 2.8, -0.48, 0.92, 0.12, 0.96, white);
    for (let j = 0; j < 3; j++) m.box(3.1, 0.81 + 0.12 * j, -0.53, 0.02, 0.03, 1.06, metal);
    m.box(3.13, 0.57, -0.26, 0.02, 0.12, 0.52, white);
  }
}

function commercial(m: Model) {
  m.box(-4.38, 0.48, -1.1, 8.73, 0.49, 2.2, metal);
  m.box(-4.38, 0.84, -1.18, 6.48, 2.74, 2.36, 0xe9e3ce, ribbed);
  m.box(2.1, 0.54, -1.14, 2.25, 1.96, 2.28, 0xb74732, enamel);
  m.box(4.35, 1.43, -1.04, 0.03, 0.88, 2.08, glass, reflection);
  m.box(4.35, 0.79, -0.67, 0.04, 0.48, 1.34, dark);
  for (const side of [-1, 1]) {
    const p = m.at(0, 0, side * 1.193, side > 0 ? 0 : PI);
    const mid = -1.14 * side;
    p.wall(side * 3.225 - 0.98, 1.49, -0.04, 1.96, 0.78, glass, reflection);
    for (const x of [3.41,-3.33,-2.13]) wheel(m,x,side*1.15,0.46);
    m.box(4.35, 0.87, side * 0.91 - 0.17, 0.05, 0.19, 0.34, lamp);
    m.box(-4.43, 0.87, side * 0.91 - 0.17, 0.05, 0.19, 0.34, 0x1de3928);
    p.wall(mid - 3.1, 1.22, 0, 6.2, 0.16, 0xb64c38);
    p.wall(mid - 1.9, 1.89, 0, 3.8, 0.71, 0x344656, letters('FRAGT'), true);
  }
  m.box(-4.42, 1.04, -0.028, 0.045, 2.52, 0.056, metal);
}

function bus(m: Model, line: string) {
  m.floor(-6.3, 0.068, -1.53, 12.5, 3, 0x35313a);
  m.box(-6, 0.29, -1.26, 12, 2.92, 2.52, gold);
  m.box(-5.95, 1.23, -1.29, 11.9, 1.66, 2.58, dark);
  m.box(-6.017, 0.32, -1.29, 12.034, 0.21, 2.58, line === '150S' ? 0x2674bc : metal);
  m.box(-4, 3.21, -0.91, 6, 0.25, 1.82, white);
  for (const side of [-1, 1]) {
    const sideWall = m.at(0, 0, side * 1.3, side === 1 ? 0 : PI);
    for (let i = 0; i < 8; i++) sideWall.wall(-5.76 + i * 1.46, 1.39, 0, 1.38, 1.34, glass, reflection);
    sideWall.wall(0.13, 2, 0.02, 2.6, 0.86, dark);
    sideWall.wall(0.29, 2.09, 0.04, 2.28, 0.65, lamp, letters(line), true);
    for (const x of [-3.88, 3.52]) wheel(m, x, side * 1.3, 0.51);
    const end = m.at(side * 6.02, 0, 0, -side * turn);
    end.wall(-1.18, 1.02, 0, 2.36, 1.98, dark);
    end.wall(-1.1, 1.17, 0.02, 2.2, 1.16, glass, reflection);
    end.wall(-0.9, 2.48, 0.02, 1.8, 0.46, lamp, letters(line), true);
    for (const x of [-1, 0.58]) end.wall(x, 0.57, 0, 0.42, 0.24, side > 0 ? lamp : 0x1ff3834);
  }
  for (const x of [EXIT, ENTRY]) {
    m.wall(x - 0.69, 0.31, 1.333, 1.38, 2.54, 0x151723);
    m.box(x - 0.64, 0.3, 1.34, 1.28, 0.08, 0.15, metal);
    m.wall(x - 0.63, 0.37, 1.35, 1.26, 0.054, gold);
    for (const side of [-1, 1]) m.wall(x + side * 0.52, 0.45, 1.35, 0.039, 1.9, gold);
    m.wall(x - 0.56, 2.64, 1.35, 1.12, 0.046, lamp);
  }
}

function shelter(m: Model, poleOnly: boolean, assets?: Actor[]) {
  obstacle(assets, m.at(2.94, 0, 0.56), 0.14, 0.14);
  if (!poleOnly) obstacle(assets, m.at(0, 0, 1.58), 4.9, 0.66);
  m.box(2.88, 0.12, 0.5, 0.12, 3, 0.12, metal);
  m.box(2.52, 2.59, 0.48, 0.8, 0.69, 0.15, gold);
  m.box(2.6, 2.69, 0.45, 0.64, 0.21, 0.23, dark);
  if (poleOnly) return;
  m.box(-2.4, 0.15, 1.83, 4.8, 2.23, 0.1, 0x657981);
  for (const x of [-2.45, 0, 2.38]) m.box(x, 0.1, 1.8, 0.09, 2.4, 0.21, dark);
  m.box(-2.55, 2.42, 0.25, 5.1, 0.18, 1.91, dark);
  m.box(-1.9, 0.54, 1.27, 3.8, 0.09, 0.51, 0xb78050);
}

function markings(m: Model, j: Junction) {
  const { x, z, side, north, reach, serviceOffset, slope } = j;
  const blue = 0x519cbd;
  const point = (arm: number, u: number, v: number, h: number): Point => {
    const p = zebra(j, arm, u, v);
    return [p.x, h, p.z];
  };
  const strip = (arm: number, u: number, v: number, length: number, width: number, colour: number, h = 0.245, tex = solid) =>
    m.face(
      [
        point(arm, u, v, h),
        point(arm, u + length, v, h),
        point(arm, u + length, v + width, h),
        point(arm, u, v + width, h),
      ],
      colour,
      tex,
    );
  // Continue the service road through the deck. The sheared edges follow
  // the skew of the bridge instead of leaving rectangular seams.
  strip(1, -5.34, -2 * serviceOffset - 1.6, 10.68, 2 * serviceOffset + 3.2, 0x777078, 0.19, crossing);
  for (const arm of [-1, 1]) {
    for (let i = 0; i < 12; i++) strip(arm, -5.23 + i * 0.885, -1.23, 0.46, 2.46, white);
  }
  // Only the incoming carriageway needs a stop bar.
  strip(-side, -5.28, -side * 2.35 - 0.16, 10.56, 0.32, white);
  const span = 2 * reach;
  const n = Math.round(span / 0.88);
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.25) * span) / n - reach;
    if (!north && Math.abs(u) < 1.02) continue;
    strip(0, u, -1.1, 0.46, 2.2, white);
  }
  if (!north) {
    strip(0, -0.82, -side * 1.25 - 2.85, 1.64, 5.7, 0xb7af9b, 0.236);
    for (const s of [-1, 1]) strip(0, s * 0.81 - 0.05, -side * 1.25 - 2.85, 0.1, 5.7, white);
  }
  strip(0, side > 0 ? 0.92 : -reach, -side * 2.05 - 0.14, reach - 0.92, 0.28, white);
  const track = x - side * 6.22;
  const centre = z - side * 6.22 * slope;
  const end = serviceOffset - 1.12;
  m.floor(track - trackWidth / 2, 0.237, centre - end, trackWidth, 2 * end, blue, asphalt);
  for (let u = -end + 0.3; u < end - 0.3; u += 1.35)
    m.floor(track + side * 0.86 - 0.06, 0.24, centre + u, 0.12, 0.43, white);
}

const cycleStencil = texture(1, (x, y) => {
  const u = (x - 64) / 55,
    v = (y - 64) / 55;
  const ring = (x: number, y: number, r: number) => Math.abs(Math.hypot(u - x, v - y) - r) < 0.062;
  return ring(-0.64, 0, 0.26) ||
    ring(0.64, 0, 0.26) ||
    ring(0, -0.55, 0.123) ||
    (Math.abs(u) < 0.38 && Math.abs(v + 0.22 - u * 0.74) < 0.076) ||
    (Math.abs(u) < 0.53 && Math.abs(v - 0.21 + u * 0.36) < 0.072) ||
    (Math.abs(u - 0.48) < 0.065 && Math.abs(v + 0.18) < 0.34)
    ? 16
    : 0;
});
function cycleMark(p: Model, h = 0.221) {
  p.face(
    [
      [-0.95, h, -0.67],
      [0.95, h, -0.67],
      [0.95, h, 0.67],
      [-0.95, h, 0.67],
    ],
    white,
    cycleStencil,
    1,
    true,
  );
}
function cycleTracks(m: Model) {
  for (const side of [1, -1]) {
    const stop = side === 1 ? STOPS.south : STOPS.north;
    const centre = side === 1 ? 0 : EAST;
    m.floor(centre - side * 7 - 3, 0.106, stop.z - 10, 6, 20, 0xbdb7a5, paving);
    const path = (a: number, b: number) => {
      const x = cycleLane(a, side),
        u = cycleLane(b, side);
      for (const [w, y, colour] of [
        [1.05, 0.132, 0xccc6b5],
        [trackWidth / 2, 0.139, 0x665f61],
      ]) {
        m.face(
          [
            [x - w, y, a],
            [u - w, y, b],
            [u + w, y, b],
            [x + w, y, a],
          ],
          colour,
          asphalt,
        );
      }
    };
    path(-270, stop.z - 18);
    for (let z = stop.z - 18; z < stop.z + 18; z += 2) path(z, z + 2);
    path(stop.z + 18, 270);
    for (const z of [-138, -65, -29, 22, 47, 114]) {
      if (Math.abs(z - centre * SKEW) > 17) cycleMark(m.at(cycleLane(z, side), 0, z, side * turn), 0.143);
    }
    // Raised tracks along the main bridge. Keep one continuous curve
    // through the bend at the western signal.
    const cuts = [-270, -45, -21, -14, -7, -6, -4, -2, 0, 2, 4, 6, 14, 280];
    for (let i = 1; i < cuts.length; i++) {
      const a = bridgeLane(cuts[i - 1], side),
        b = bridgeLane(cuts[i], side);
      const v = (p: typeof a, w: number): Point => [p.x - w * Math.sin(p.angle), 0.204, p.z + w * Math.cos(p.angle)];
      m.face([v(a, -0.88), v(b, -0.88), v(b, 0.88), v(a, 0.88)], 0x56545c, asphalt);
    }
    for (const distance of [-60, -32, 23, 39, 88, 122]) {
      const p = bridgeLane(distance, side);
      const line = m.at(p.x, 0, p.z, p.angle + (side < 0 ? PI : 0));
      cycleMark(line.at(-2.04, 0, 0));
      line.floor(-0.75, 0.215, -0.065, 1.08, 0.13, white);
      line.face(
        [
          [0.26, 0.215, -0.34],
          [0.86, 0.215, 0],
          [0.26, 0.215, 0.34],
        ],
        white,
      );
    }
  }
}

// Use the drawing transform for the collision footprint as well. Static
// walls keep their original baked geometry. Movable props get local meshes.
function asset(assets: Actor[], m: Model, kind: Body['kind'], length: number, width: number, mesh: Mesh) {
  assets.push({
    x: m.x,
    z: m.z,
    y: m.y,
    angle: Math.atan2(m.s, m.c),
    mesh,
    kind,
    length,
    width,
    key: 'asset:' + assets.length,
    // Physics writes these on every frame. Include them in the template
    // so copying a prop doesn't require growing the new object twice.
    reaction: undefined,
    shock: 0,
  });
}
function obstacle(assets: Actor[] | undefined, m: Model, length: number, width: number) {
  if (assets) asset(assets, m, 'wall', length, width, []);
}
function parkedCar(assets: Actor[] | undefined, m: Model, paint: number) {
  if (!assets) return car(m, paint);
  asset(assets, m, 'parked', paint % 5 === 2 ? 3.62 : 4.24, 1.86, distantCars[paint]);
}
function roads(m: Model, assets?: Actor[]) {
  const road = 0x777078;
  // The raised road hides both the terrain and the paving underneath.
  for (const x of [0, EAST]) m.floor(x - 5.3, 0.105, -270, 10.6, 540, road, asphalt);
  // The cut, its retaining walls and the two bridges.
  m.floor(-400, 0, -400, 408, 800, 0x8a974b, lawn);
  m.floor(41, 0, -400, 400, 800, 0x8a974b, lawn);
  m.floor(8, -5.7, -400, 33, 800, road, asphalt);
  for (const x of [7.6, 40.9]) {
    // Break the parapets where the surface roads span the cut.
    const z = x * SKEW;
    m.box(x, -6, -250, 0.52, 6, 500, 0x938a7a, paving);
    for (const [from, to] of [
      [-250, NORTH - 7.5],
      [NORTH + 7.5, z - 12.6],
      [z + 12.6, 250],
    ]) {
      obstacle(assets, m.at(x + 0.26, 0, (from + to) / 2), 0.52, to - from);
      m.box(x, 0, from, 0.52, 0.88, to - from, 0x938a7a, paving);
    }
  }
  m.box(24, -5.7, -250, 1, 0.89, 500, 0xa6a09b);
  for (const x of [13, 18, 30, 35]) for (let z = -180; z <= 180; z += 8) m.floor(x, -5.68, z, 0.18, 4, white);
  for (const x of [0, EAST]) {
    m.floor(x - 7.85, 0.09, -270, 15.7, 540, 0xbdb7a5, paving);
    for (let z = -175; z < 187; z += 7) {
      if (Math.abs(z - x * SKEW) < 15 || Math.abs(z - NORTH) < 11) continue;
      for (const d of [-1.76, 1.76]) m.floor(x + d, 0.12, z, 0.13, 3.3, white);
    }
    for (const edge of [-5.4, 5.32]) m.floor(x + edge, 0.12, -180, 0.1, 360, white);
  }
  for (const north of [false, true]) {
    const edge = north ? 7.4 : 10.7;
    const segments = north
      ? [[-270, NORTH_BENDS[0]], NORTH_BENDS, [NORTH_BENDS[1], 285]]
      : [
          [-270, 0],
          [0, 280],
        ];
    for (const [a, b] of segments) {
      const half = north ? 5.25 : a < 0 ? 6.62 : 7.3;
      const mid = (a + b) / 2;
      const p = roadPose(mid, 0, north);
      const deck = m.at(p.x, 0, p.z, p.angle);
      const length = b - a;
      const start = -length / 2;
      deck.floor(start - 1, 0.16, -half, length + 2, half * 2, road, asphalt);
      deck.box(start - 1, -0.74, -edge, length + 2, 0.88, edge * 2, 0xbcb19c, paving);
      for (const d of [-half + 0.18, half - 0.18, -0.12, 0.12]) deck.floor(start, 0.18, d, length, 0.12, white);
      for (let u = start; u < length / 2 - 3; u += 7)
        for (const d of [-3.55, 3.55]) deck.floor(u, 0.175, d, 3.32, 0.13, white);
    }
    const deck = m.at(0, 0, north ? NORTH : 0, north ? 0 : CROSS);
    const slope = north ? 0 : SKEW;
    const scale = north ? 1 : 1 / Math.cos(CROSS);
    // The railings run between the service roads, clear of the zebras.
    for (const side of [-1, 1]) {
      const d = side * (edge - 0.17);
      const start = 8 * scale + d * slope;
      const span = 33 * scale;
      obstacle(assets, deck.at(start + span / 2, 0, d + 0.12), span, 0.24);
      deck.box(start, 0.14, d, span, 0.22, 0.24, 0x94918b);
      for (const y of [0.5, 1.15]) deck.box(start, y, d, span, 0.09, 0.13, metal);
      for (let j = 0; j < span; j += 1.38) deck.box(start + j, 0.35, d, 0.085, 0.8, 0.09, metal);
      for (const pos of [start + 1, start + span - 1]) {
        deck.box(pos, 0.14, d, 0.12, 7, 0.13, metal);
        deck.box(pos, 7, d - side * 1.7 - 1.7, 0.11, 0.08, 3.4, metal);
        deck.box(pos - 0.42, 6.91, d - side * 3.1 - 0.21, 0.84, 0.12, 0.42, lamp);
        deck.light(pos, 6.94, d - side * 3.1);
      }
    }
    if (!north) {
      // Narrow central island and turn pockets on Kildegårds Plads.
      const mid = (EAST * scale) / 2;
      deck.box(mid - 13, 0.17, -0.5, 26, 0.15, 1, 0xbfb9a6, paving);
      for (const dir of [-1, 1]) {
        const side = deck.at(mid, 0, 0, dir === 1 ? 0 : PI);
        side.floor(-12.9, 0.33, 0.39, 25.8, 0.09, white);
        for (const d of [1.84, 5.26]) {
          side.floor(1.3, 0.215, d - 0.09, 3.9, 0.18, white);
          side.face(
            [
              [5.1, 0.215, d - 0.46],
              [6.4, 0.215, d],
              [5.1, 0.215, d + 0.46],
            ],
            white,
          );
        }
      }
    } else {
      deck.floor(14, 0.184, -0.66, 21, 1.32, 0xcac1ab, paving);
      for (const side of [-1, 1]) {
        const lane = deck.at(24.5, 0, 0, side === 1 ? 0 : PI);
        lane.floor(2, 0.19, 2.22, 5, 0.22, white);
        lane.face(
          [
            [7, 0.19, 1.68],
            [8.8, 0.19, 2.33],
            [7, 0.19, 2.98],
          ],
          white,
        );
      }
    }
  }
  for (const [x, z, u, v] of streets) {
    const length = Math.hypot(u - x, v - z);
    const street = m.at(x, 0, z, Math.atan2(v - z, u - x));
    street.floor(0, 0.054, -4.8, length, 9.6, 0xc1bba8, paving);
    street.floor(0, 0.066, -3.3, length, 6.6, road, asphalt);
  }
  cycleTracks(m);
  for (const j of junctions) markings(m, j);
  for (const stop of Object.values(STOPS)) {
    const dx = Math.cos(stop.angle),
      dz = Math.sin(stop.angle);
    shelter(
      m.at(
        stop.x - dz * (stop === STOPS.west ? 3.15 : 2),
        0,
        stop.z + dx * (stop === STOPS.west ? 3.15 : 2),
        stop.angle,
      ),
      stop === STOPS.west,
      assets,
    );
  }
}

function fuelStations(east: Model, night: boolean, assets?: Actor[]) {
  for (const [i, station] of stations.entries()) {
    const { x, z, angle, width, depth, canopy, name } = station;
    const p = east.at(x, 0, z, angle);
    const brand = i ? gold : 0xc03726;
    p.floor(-width / 2 - 5, 0.08, -depth - 1, width + 12, depth + 25, 0xaaa493, asphalt);
    obstacle(assets, p.at(0, 0, -depth / 2), width, depth);
    p.box(-width / 2, 0, -depth, width, 4.2, depth, i ? 0x756963 : 0xbdb9b2);
    p.box(-width / 2 + 0.5, 4.2, -depth + 0.5, width - 1, 0.17, depth - 1, metal);
    for (let j = 0; j < 3; j++) p.box(-width / 3 + j * 2.7, 4.37, -5, 2, 0.75, 2, 0x88868b);
    for (const a of [-8, -5, -2.8, 1.22, 3.54]) pane(p, a, 0.56, 1.91, 2.1, night);
    p.box(-5, 2.84, 0, 10, 0.99, 0.47, brand);
    p.wall(-3, 3.04, 0.5, 6, 0.58, i ? 0xa33026 : 0x1fff2cb, letters(name), true);
    p.box(6.6, 0.1, 0.02, 5.1, 3.66, 0.08, 0xa73927);
    p.wall(6.92, 0.1, 0.12, 4.45, 3.12, metal);
    for (let k = 0; k < 4; k++) p.wall(7, 0.5 + k * 0.73, 0.15, 4.25, 0.44, glass, reflection);
    p.wall(7.5, 3.3, 0.16, 3.27, 0.39, white, letters('BILVASK'), true);
    const forecourt = p.at(i ? 6 : 0, 0, 10, i ? turn : 0);
    forecourt.box(-canopy / 2, 4.4, -5, canopy, 0.86, 10, brand);
    forecourt.box(-canopy / 2 - 0.02, 4.51, -5.02, canopy + 0.04, 0.29, 10.04, i ? 0xbb3224 : white);
    forecourt.floor(-canopy / 2 + 0.2, 5.27, -4.8, canopy - 0.4, 9.6, 0xc0b8ae, paving);
    for (const u of [-canopy * 0.31, canopy * 0.31]) {
      obstacle(assets, forecourt.at(u, 0, 0), 1.54, 4.8);
      forecourt.box(u - 0.22, 0, -0.2, 0.44, 4.41, 0.4, white);
      forecourt.box(u - 0.77, 0.09, -2.4, 1.54, 0.18, 4.8, metal);
      for (const v of [-1.4, 1.4]) {
        forecourt.box(u - 0.52, 0.25, v - 0.45, 1.04, 1.66, 0.9, brand);
        forecourt.box(u - 0.55, 1.1, v - 0.47, 1.1, 0.64, 0.94, dark);
        forecourt.box(u - 0.5, 1.36, v - 0.51, 1, 0.28, 1.02, white);
      }
    }
    for (const j of [-3.6, 3.8]) {
      p.box(j, 0.1, 0.76, 1.3, 1.48, 0.93, metal);
      for (let k = 0; k < 3; k++) p.box(j + 0.04, 0.3 + k * 0.43, 1.69, 1.22, 0.21, 0.03, k === 1 ? brand : white);
    }
    for (const j of [-14, -11]) p.floor(j, 0.12, 3, 0.11, 5, white);
    const sign = p.at(-10, 0, i ? 17 : 20);
    obstacle(assets, sign.at(0, 0, 0.24), 2.52, 0.48);
    sign.box(-1.26, 0.1, 0, 2.52, 5.7, 0.48, metal);
    sign.box(-1.33, 4.21, -0.08, 2.66, 1.66, 0.64, brand);
    sign.wall(-1.12, 4.64, 0.58, 2.24, 0.64, white, letters(i ? 'SHELL' : 'K'), true);
    for (let j = 0; j < 3; j++) sign.wall(-0.9, 1 + j, 0.5, 1.8, 0.51, lamp, letters(['95', '98', 'D'][j]), true);
  }
}

function schoolGrounds(east: Model) {
  const p = east.at(school.x, 0, school.z);
  p.floor(-61, 0.032, -2, 173, 100, 0xbbb2a1, paving);
  p.floor(-39, 0.058, 1, 35, 25, 0x859645, lawn);
  for (const x of [-39, -21.5, -4]) p.floor(x, 0.07, 1, 0.19, 25, white);
  for (const z of [1, 26]) p.floor(-39, 0.07, z, 35, 0.19, white);
  for (const x of [-39, -4]) {
    for (const z of [10, 17]) p.box(x, 0, z, 0.14, 2.4, 0.14, white);
    p.box(x, 2.4, 10, 0.14, 0.12, 7, white);
  }
  for (const [x, z, w, d, h] of [
    [0, 0, 77, 15, 7],
    [0, 15, 17, 50, 10],
    [0, 46, 99, 21, 10],
    [85, 13, 16, 34, 10],
    [-17, 28, 14, 30, 4],
    [-11, 67, 25, 26, 6],
  ]) {
    p.box(x, 0, z, w, h, d, 0xb09d78, windows);
    p.box(x - 0.18, h, z - 0.18, w + 0.36, 0.43, d + 0.36, 0x484753);
    for (let j = 4; j < w - 2; j += 8) p.box(x + j, h + 0.44, z + 4, 2, 0.5, 2, 0x898891);
  }
  for (let i = 0; i < 5; i++) tree(p.at(23 + 13 * i, 0, 28 + (i % 2) * 8), 8, green);
}

// Ellegårdsvej 1 turns the corner into Kildegårds Plads. The projecting
// bays, white shop base and the stepped flat roof follow one perimeter.
function oppositeBlock(m: Model, night: boolean) {
  const { flats, shop } = opposite;
  const clay = 0xba7954;
  type Plan = readonly (readonly [number, number])[];
  const edge = (plan: Plan, i: number) => {
    const [x, z] = plan[(i + 1) % plan.length],
      [u, v] = plan[i];
    return { wall: m.at(x, 0, z, Math.atan2(v - z, u - x)), length: Math.hypot(u - x, v - z) };
  };
  for (const [i] of flats.entries()) {
    const { wall, length } = edge(flats, i);
    wall.wall(0, 0.05, 0, length, 10.05, clay, i < 3 ? brick : windows);
    wall.wall(0, 0.1, 0.02, length, 0.37, metal);
    wall.box(0, 10.02, 0, length, 0.14, 0.18, white);
  }
  const top = flats.map(([x, z]): Point => [x, 10.1, z]);
  const a: Point = [-39.5, 12.93, 3.8],
    b: Point = [-28.7, 12.93, 8.4],
    c: Point = [-27.7, 12.93, 13.2];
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
  for (const x of [-39, -30]) {
    const mast = m.at(x, 12.6, x === -39 ? 3.8 : 8);
    mast.box(0, 0, 0, 0.15, 2.9, 0.15, metal);
    for (const dx of [-0.35, 0.27]) mast.box(dx, 0.9, -0.08, 0.27, 1.5, 0.29, 0xa9a6a4);
  }
  m.box(-35.5, 12, 5.1, 0.83, 1.89, 0.83, clay, brick);
  for (const i of [0, 2]) {
    const p = edge(flats, i).wall;
    const bays = i === 0 ? [3.05, 7.53, 10.54, 14.55, 18.05] : [2.2, 6, 9.15];
    p.floor(-0.2, 0.117, -0.07, edge(flats, i).length + 0.46, i === 0 ? 3.4 : 11.5, 0xbfb8a6, paving);
    p.wall(0, 0.14, 0.055, i === 0 ? 6.55 : 10.85, 3.46, 0xe2dbce);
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
      stair(p, 0.94, false);
      stair(p, 12.51, false);
    }
  }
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
    const { wall: p, length } = edge(shop, i);
    p.wall(0, 0.07, 0, length, 6.58, 0xd5d3c7);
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
  stair(edge(shop, 0).wall, 6.8, false);
  m.floor(-24, 0.083, 12, 15, 16.7, 0xb6ab99, paving);
  for (const [x, z] of [
    [-17, 12],
    [-15, 15],
    [-13, 19],
    [-13, 24],
  ]) {
    m.box(x - 1.5, 0.11, z - 1.1, 3, 0.87, 2.2, 0x92703b, lawn);
    tree(m.at(x, 0, z), 4.4, green);
  }
  for (const [x, z] of [
    [-25, 28],
    [-22, 34],
    [-16, 35],
  ]) {
    m.box(x, 6.65, z, 1.25, 0.78, 1.38, 0x9a958e);
    m.floor(x + 0.1, 7.44, z + 0.1, 1, 1.16, metal);
  }
}

function pizzaBox(m: Model) {
  m.box(-0.31, 0, -0.305, 0.62, 0.102, 0.61, 0xd9472f);
  m.box(-0.32, 0.069, -0.315, 0.64, 0.048, 0.63, white);
  m.face(
    [
      [-0.21, 0.12, -0.13],
      [0.21, 0.12, -0.13],
      [0.21, 0.12, 0.13],
      [-0.21, 0.12, 0.13],
    ],
    0xb42927,
    letters('PIZZA'),
    1,
    true,
  );
}
function pie(m: Model) {
  for (let i = 0; i < 8; i++) {
    const a = (PI * i) / 4,
      b = a + PI / 4;
    for (const [r, h, c] of [
      [0.263, 0.018, 0xbf692d],
      [0.223, 0.025, 0xffc963],
    ]) {
      m.face(
        [
          [0, h, 0],
          [r * Math.cos(a), h, r * Math.sin(a)],
          [r * Math.cos(b), h, r * Math.sin(b)],
        ],
        c,
      );
    }
    m.floor(0.152 * Math.cos(a) - 0.032, 0.029, 0.152 * Math.sin(a) - 0.032, 0.064, 0.064, i % 3 ? 0xb63321 : green);
  }
}
function pizzeria(m: Model, night: boolean) {
  const cream = 0xffedc4,
    wine = 0x9f302a,
    trim = 0x20463f;
  m.floor(-25, 0.149, 76.8, 14.9, 5.25, 0xbca892, paving);
  m.floor(-42.25, 0.095, 76.25, 17.3, 2.96, 0xab9b82, paving);
  // A corner sign facing the bus stop and a glazed dining frontage on the court.
  const shop = m.at(pizzaDoor.x, 0, pizzaDoor.z, PI);
  shop.box(-4.4, 0, -11, 13, 4.52, 10.97, 0xcd925f, brick);
  roof(shop.at(-4.4, 0, -11), 13, 11, 4.52, 2.18, red);
  shop.box(6.3, 4, -5.7, 0.84, 3.8, 0.84, 0x904635, brick);
  shop.box(6.2, 7.8, -5.8, 1.04, 0.16, 1.04, metal);
  const road = shop.at(-4.4, 0, -5.5, turn);
  for (const u of [-4.6, -2.16, 0.28, 2.72]) pane(road, u, 0.56, 1.99, 2.04, night);
  for (const [p, centre, width] of [
    [shop, 2.1, 12.9],
    [road, 0, 10.9],
  ] as const) {
    p.box(centre - width / 2, 3.04, 0, width, 1.3, 0.16, trim);
    p.wall(centre - 3.98, 3.32, 0.18, 7.96, 0.73, 0x1ffe5a0, letters('IZZI PIZZA'), true);
    for (const y of [3.1, 4.23]) p.wall(centre - width / 2, y, 0.18, width, 0.057, gold);
    for (let i = 0; i < 24; i++) {
      const x = centre - width / 2 + (i * width) / 24,
        w = width / 24;
      const colour = i % 2 ? wine : cream;
      p.face(
        [
          [x, 3.06, 0],
          [x + w, 3.06, 0],
          [x + w, 2.73, 1.29],
          [x, 2.73, 1.29],
        ],
        colour,
        awning,
      );
      p.wall(x, 2.51, 1.29, w, 0.22, colour);
      if (i % 3 === 0) p.box(x, 2.46, 1.26, 0.079, 0.09, 0.08, lamp);
    }
  }
  shop.wall(-4.35, 0.13, 0, 12.9, 2.86, trim);
  shop.wall(-0.93, 0.15, 0.035, 1.86, 2.41, 0x37292a);
  shop.floor(-1, 0.165, 0, 2, 1.12, 0x42353a);
  for (const x of [-4.06, 1.16, 4.56]) {
    const w = x < 0 ? 2.9 : 3.22;
    shop.wall(x, 0.51, 0.04, w, 1.96, cream);
    shop.wall(x + 0.07, 0.56, 0.057, w - 0.14, 1.85, night ? 0x1a46034 : 0x694234);
    shop.box(x, 0.48, 0.07, w, 0.51, 0.15, 0xb95837, brick);
    shop.box(x - 0.04, 0.98, 0.07, w + 0.08, 0.11, 0.38, cream);
    for (const u of [0.58, 1.55, 2.39]) {
      shop.box(x + u, 2.11, 0.11, 0.024, 0.39, 0.02, dark);
      shop.box(x + u - 0.12, 2.04, 0.11, 0.27, 0.14, 0.22, lamp);
    }
    if (x > 4) {
      shop.box(x + 0.47, 1.13, 0.08, 2.26, 0.63, 0.09, 0xc77844, brick);
      shop.wall(x + 0.78, 1.14, 0.18, 1.64, 0.46, dark);
      for (let f = 0; f < 10; f++)
        shop.wall(x + 0.86 + 0.15 * f, 1.16, 0.19, 0.125, 0.15 + 0.13 * Math.sin(f * 2), f % 2 ? lamp : 0x1ff6331);
    } else {
      shop.wall(x + 0.39, 1.22, 0.09, 2.1, 0.71, 0x233d35);
      shop.wall(x + 0.57, 1.63, 0.1, 1.74, 0.18, cream, letters(x < 0 ? 'MENU' : 'TAKE AWAY'), true);
      for (const row of [1.32, 1.45]) for (const u of [0.61, 1.54]) shop.wall(x + u, row, 0.105, 0.68, 0.034, white);
    }
    for (const u of [0.01, w - 0.08]) shop.box(x + u, 0.48, 0.16, 0.066, 2.05, 0.11, trim);
  }
  for (const x of [-3.6, 7.06]) {
    shop.box(x, 0.15, 0.54, 0.79, 0.55, 0.66, 0x9d5037);
    shop.box(x - 0.09, 0.7, 0.45, 0.97, 0.45, 0.84, green, lawn);
  }
  for (const x of [pizzaTable.x, -23.25]) {
    const table = m.at(x, 0.15, pizzaTable.z);
    table.box(-0.33, 0, -0.33, 0.66, 0.06, 0.66, metal);
    table.box(-0.07, 0, -0.07, 0.14, 0.94, 0.14, trim);
    for (let i = 0; i < 5; i++) table.box(-0.48, 0.94, -0.47 + 0.19 * i, 0.96, 0.084, 0.18, 0xce8650);
    table.box(0.24, 1.025, 0.25, 0.15, 0.26, 0.15, wine);
    table.box(0.23, 1.28, 0.24, 0.17, 0.03, 0.17, white);
  }
  if (night) shop.light(2, 2.5, 1.35);
}

function district(m: Model, night: boolean, assets?: Actor[]) {
  const east = m.at(0, 0, 0, CROSS);
  const rng = random(227);
  const villa = (plot: Model, w: number, d: number, floors: number, roofIndex: number) => {
    const base = plot.at(-w / 2, 0, -d / 2);
    house(
      base,
      w,
      d,
      floors * 3.2,
      [0xb67452, 0xcba778, 0xd6c6a9, 0xa36549][Math.floor(rng() * 4)],
      roofIndex ? red : metal,
    );
    if (w < 17 && d < 19) {
      const front = base.at(w / 2, 0, d);
      front.wall(-0.77, 0.14, 0.08, 1.54, 2.4, white);
      front.wall(-0.63, 0.18, 0.1, 1.26, 2.25, rng() > 0.5 ? 0x305450 : 0x824739);
      front.wall(-0.44, 1.3, 0.12, 0.88, 0.85, night && Math.round(base.x) % 3 === 0 ? lamp : glass, reflection);
      front.box(0.35, 1.06, 0.12, 0.19, 0.08, 0.08, gold);
      front.box(-0.87, 2.51, 0.01, 1.74, 0.14, 0.44, metal);
      tree(base.at(-2, 0, d * 0.42), 6 + rng() * 6, rng() > 0.5 ? green : 0x83943c);
      for (const x of [-1, w / 2 + 1]) base.box(x, 0.04, d + 0.64, w / 2, 1.12, 0.62, 0x637138, lawn);
      front.floor(-0.87, 0.14, 0, 1.74, 2.21, 0xc0ad95, paving);
    }
  };
  for (const [x, z, w, d, a, n, r] of plots) {
    const plot = m.at(x, 0, z, a);
    if (Math.hypot(x, z) < 148) {
      obstacle(assets, plot, w, d);
      villa(plot, w, d, n, r);
    } else {
      // Just the four elevations and a pitched silhouette beyond the
      // foreground. No chimney, garden furniture or subpixel trim.
      const p = plot.at(-w / 2, 0, -d / 2);
      const h = n * 3.2;
      p.box(0, 0, 0, w, h, d, [0xca9470, 0xc5ac86, 0xd3c2a3, 0xa36c50][Math.abs(Math.floor(z)) % 4], windows);
      const a: Point = [0, h, 0],
        b: Point = [w, h, 0],
        c: Point = [w, h, d],
        e: Point = [0, h, d];
      const l: Point = [1, h + 2.9, d / 2],
        q: Point = [w - 1, h + 2.9, d / 2];
      const colour = r ? red : metal;
      p.face([a, b, q, l], colour, tile, 0.76);
      p.face([l, q, c, e], colour, tile);
      p.face([a, e, l], colour, tile, 0.65);
      p.face([c, b, q], colour, tile, 0.87);
      if (x % 3 === 0) tree(p.at(w / 2, 0, d + 1), 8 + rng() * 5, green);
    }
  }
  // Driveways to both service roads cut through the verges.
  m.floor(EAST + 5.25, 0.072, -22, 13, 37, 0xaaa493, asphalt);
  m.floor(EAST + 5.25, 0.072, 52, 15, 37, 0xaaa493, asphalt);
  east.floor(57, 0.074, -18, 27, 10, 0xaaa493, asphalt);
  // Dropped driveway aprons on either side of the price pylon.
  for (const u of [64.1, 70.8]) {
    east.floor(u, 0.154, -10.78, 5.75, 3.54, 0x928a84, asphalt);
    for (const edge of [u, u + 5.64]) east.floor(edge, 0.159, -10.78, 0.11, 3.54, white);
  }
  east.floor(86, 0.074, 8, 34, 12, 0xaaa493, asphalt);
  for (const z of [-17, 16]) {
    const start = z < 0 ? 88 : 128;
    east.box(start, 0, z, 90, 1.2, 1.25, 0x506131, lawn);
    for (let i = 0; i < 8; i++) tree(east.at(start + 2 + 11 * i, 0.04, z), 7 + rng() * 5, green);
  }
  for (const z of [-55, -72]) {
    east.box(80, 0, z, 111, 1.8, 1, green, lawn);
    for (let i = 0; i < 12; i++) tree(east.at(82 + 10 * i, 0.03, z), 7 + rng() * 6, green);
  }
  for (const [x, z] of [
    [61, -51],
    [63, -48],
    [89, -28],
    [82, -27],
    [58, -108],
    [63, -125],
    [60, -151],
    [60, -172],
    [61, 101],
    [61, 112],
    [64, 129],
  ])
    tree(m.at(x, 0.08, z), 8 + rng() * 4, green);
  // Angled parking between the red-roofed flats and Gentoftegade.
  const parking = m.at(64, 0, -38.45, -0.64);
  parking.floor(0, 0.071, -10.6, 42, 5.8, 0x969187, asphalt);
  for (let i = 0; i < 14; i++) {
    parking.floor(3 * i, 0.086, -10.5, 0.12, 5, white);
    if (i % 3 === 1) parkedCar(assets, parking.at(3 * i + 1.5, 0.09, -7.65, turn), i);
  }
  fuelStations(east, night, assets);
  schoolGrounds(east);
  const court = m.at(-59, 0, -69, 0.41);
  court.floor(-16, 0.04, -14, 31, 29, 0x7f954d, lawn);
  for (const [x, z, w, d] of [
    [-16, -15, 31, 9],
    [-16, 6, 33, 10],
    [6, -6, 9, 12],
  ]) {
    court.box(x, 0.1, z, w, 6.6, d, 0xb67450, windows);
    roof(court.at(x, 0, z), w, d, 6.7, 1.36, metal);
  }
  court.box(-18, 0, -15, 1, 1.7, 31, green, lawn);
  // Gym at the west end of Kongelysvej, with the three white rooflights.
  const gym = m.at(-30, 0, -105.6);
  gym.box(-18, 0, -21, 36, 6.7, 21, 0xc6b69b);
  gym.box(-18, 6.7, -21, 36, 0.48, 21, 0x474350);
  for (let i = 0; i < 3; i++) gym.box(-9 + i * 6, 7.18, -7, 3.4, 0.35, 3.4, white);
  for (let i = 0; i < 11; i++) pane(gym, -17 + i * 3.15, 0.38, 2.9, 3, night);
  gym.wall(-7, 3.69, 0.13, 14, 2.73, 0x2a5457);
  gym.wall(-6, 4.14, 0.15, 12, 1.86, 0x1d7f0dd, letters('PUREGYM'), true);
  oppositeBlock(m, night);
  m.floor(-30, 0.07, 61, 22, 20, 0xa79886, asphalt);
  for (let i = 0; i < 5; i++) if (i !== 3) parkedCar(assets, m.at(-24 + i * 3, 0.1, 69, turn), i);
  pizzeria(m, night);
  for (const [x, z] of [
    [-39, 18],
    [-51, 9],
    [-49, 23],
    [-50, -47],
    [-58, -37],
    [-24, 59],
    [59, -29],
    [62, -43],
    [84, -46],
    [-51, -2],
    [-40, -70],
    [-46, -59],
    [-56, -97],
    [-11, -119],
    [57, -102],
    [82, -87],
    [93, -82],
  ]) {
    tree(m.at(x, 0.1, z), 9 + rng() * 4, green);
  }
  // Tree belt between the business plots and the gardens on Levkøjvej.
  for (let i = 0; i < 18; i++) tree(m.at(-12 - 9 * i, 0, -128 - 3.9 * i), 7 + 6 * rng(), green);
}

function streetLamps(m: Model, night: boolean, assets?: Actor[]) {
  const shape = (p: Model) => {
    p.box(-0.08, 0, -0.08, 0.16, 7.8, 0.16, metal);
    p.box(-0.14, 0.12, -0.14, 0.28, 0.84, 0.28, dark);
    p.box(0, 7.72, -0.06, 3, 0.1, 0.12, metal);
    p.box(2.42, 7.62, -0.23, 1, 0.16, 0.46, metal);
    p.box(2.48, 7.55, -0.19, 0.88, 0.08, 0.38, night ? 0x1fff2c1 : white);
  };
  const mesh = model(shape);
  const fixture = (p: Model) => {
    if (assets) asset(assets, p, 'pole', 0.28, 0.28, mesh);
    else shape(p);
    if (night) {
      p.light(2.92, 7.56, 0);
      if (assets) assets[assets.length - 1].bulb = p.mesh.lights!.length - 1;
    }
  };
  for (const light of streetLights) fixture(m.at(light.x, 0, light.z, light.angle));
}

export function neighbourhood(night: boolean, assets?: Actor[]) {
  const mesh: Mesh = [],
    m = new Model(mesh);
  roads(m, assets);
  district(m, night, assets);
  for (const f of [market, ...Object.values(fronts)]) {
    const centre = f.at(f.length / 2, -0.21);
    obstacle(assets, m.at(centre.x, 0, centre.z, f.angle), f.length, 0.42);
  }
  m.floor(-43, 0.08, -80, 34, 19, 0x918a84, asphalt);
  m.floor(-9.1, 0.098, -75, 4, 7, 0x918a84, asphalt);
  m.floor(-46, 0.11, -57, 38.5, 28, 0xc3b69e, paving);
  m.floor(-42, 0.12, -61, 33, 4, 0x899648, lawn);
  m.floor(-42, 0.13, -59, 33, 2, 0xc3b69e, paving);
  for (const u of entrances.parking) m.floor(-9 - u - 0.8, 0.14, -61, 1.6, 4, 0xc3b69e, paving);
  m.floor(-9, 0.125, -57, 3.61, 38, 0xb5ab9b, paving);
  m.at(market.x, 0, market.z, market.angle).floor(-2, 0.132, -4, 12, 8.2, 0xbeb5a5, paving);
  m.at(market.x, 0, market.z, WEST).floor(-33, 0.119, -1, 34, 5.9, 0xb5ab9b, paving);
  m.floor(-16, 0.12, -20, 10.6, 11.1, 0xb5ab9b, paving);
  corner(m, night);
  for (let i = 0; i <= 11; i++) {
    const x = parkingBay(i) - 1.35;
    m.floor(x, 0.123, -66, 0.1, 5, white);
    if (i < 11 && i % 4) parkedCar(assets, m.at(parkingBay(i), 0.1, -63.5, turn), i);
  }
  obstacle(assets, m.at(-25.945, 0, -59.945), 0.11, 0.11);
  m.box(-26, 0, -60, 0.11, 2.9, 0.11, metal);
  m.box(-26.44, 2, -60, 0.96, 0.96, 0.09, 0x345989);
  m.at(-25.5, 2, -60.02, PI).wall(0.17, 0.13, 0, 0.62, 0.7, white, letters('P'), true);
  for (const x of [-36, -27, -17]) tree(m.at(x, 0.1, -82), 8.5, green);
  streetLamps(m, night, assets);
  return mesh;
}

// Closed sections keep the sleeves visible head-on, from behind and from
// overhead. The same geometry gives the knees and bicycle riders solid limbs.
function limb(m: Model, x: number, y: number, u: number, v: number, z: number, r: number, colour: number) {
  const scale = r / Math.max(0.001, Math.hypot(u - x, v - y));
  const a = (y - v) * scale,
    b = (u - x) * scale;
  const ring = (d: number): Point[] => [
    [x + a, y + b, d],
    [u + a, v + b, d],
    [u - a, v - b, d],
    [x - a, y - b, d],
  ];
  const near = ring(z - r),
    far = ring(z + r);
  m.face(near, colour, solid, 0.84);
  m.face(far, colour, solid, 0.91);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    m.face([near[i], near[j], far[j], far[i]], colour, solid, i % 2 ? 0.79 : 1);
  }
}

// Steps 0–7 are a gait cycle, then standing, checking a phone, holding
// the nozzle, and a second gait with a shopping bag in the right hand.
const plaid = texture(0.47, (x, y) => (x % 32 < 5 || y % 32 < 5 ? 11 : ((x >> 5) + (y >> 5)) % 2 ? 15 : 19));
const quilt = texture(0.65, (_, y) => (y % 20 < 4 ? 12 : 17));
const jackets = [
  0xc9473b, 0x236779, 0xe29b38, 0x626438, 0xad6d98, 0x39435d, 0xe4ddca, 0x38856b, 0x80483b, 0x5076a9, 0xc97934,
  0x373341,
];
function pedestrian(m: Model, step: number, i: number, child = false, distant = false, pushing = false) {
  const jacket = jackets[i];
  const senior = i === 4 && !child;
  const carry = step >= 19 && step <= 26,
    eat = step >= 27;
  const skin = [0xf2bd8e, 0x9a5d40, 0xd89868, 0x77412e, 0xe4a278][i % 5];
  const hair = [0xc08248, 0x302427, 0x5c3324, 0x1e1b21, 0xd6c6af, 0xe3b66b][i % 6];
  const trousers = [0x30394b, 0x42404f, 0x334f70, 0x715946, 0x263346, 0x506382][i % 6];
  const bag = step >= 11 && step < 19,
    phone = step === 9,
    pump = step === 10;
  const moving = step < 8 || bag || carry;
  const phase = ((carry ? step - 19 : bag ? step - 11 : step) * PI) / 4;
  const swing = moving ? Math.sin(phase) : 0;
  const rise = moving ? 0.035 * Math.cos(phase) ** 2 : 0;
  const height = rise + ((i % 4) - 1.5) * 0.043;
  const body = m.at(0, height, 0);
  const coat = i % 4 === 1,
    cap = i % 4 === 2,
    pack = i % 4 === 0;
  // At this distance a person is under ten pixels tall. Keep the colour,
  // silhouette and stride, but skip tiny clothing details and accessories.
  if (distant) {
    body.box(-0.18, coat ? 0.69 : 0.83, -0.28, 0.36, coat ? 0.8 : 0.66, 0.56, jacket);
    body.box(-0.14, 1.47, -0.15, 0.31, 0.32, 0.3, skin);
    body.box(-0.16, 1.71, -0.17, 0.34, 0.13, 0.34, cap ? jacket : hair);
    for (const side of [-1, 1])
      limb(m, 0, 0.89 + height, side * swing * (senior ? 0.19 : 0.3), 0.06, side * 0.11, 0.105, trousers);
    return;
  }
  m.floor(-0.43, 0.025, -0.26, 0.79, 0.52, 0x51474a);
  body.box(
    -0.16,
    coat ? 0.69 : 0.83,
    -0.215,
    child ? 0.31 : 0.325,
    coat ? 0.8 : 0.66,
    0.43,
    jacket,
    i % 3 === 0 ? plaid : i % 3 === 1 ? quilt : solid,
  );
  if (child) {
    body.box(-0.34, 0.91, -0.2, 0.19, 0.5, 0.4, 0x3479aa);
    body.box(-0.36, 1.03, -0.17, 0.04, 0.15, 0.34, gold);
  }
  if (carry) pizzaBox(body.at(0.51, 1.205, 0));
  if (senior) {
    body.box(-0.14, 1.41, -0.23, 0.36, 0.095, 0.46, 0x6a364b);
  }
  body.box(0.166, 0.89, -0.014, 0.012, 0.55, 0.028, coat ? gold : dark);
  if (coat) {
    body.box(-0.17, 1.395, -0.24, 0.37, 0.115, 0.48, i === 1 ? gold : 0xcd5a46);
    body.box(0.17, 1.11, 0.07, 0.036, 0.33, 0.085, i === 1 ? gold : 0xcd5a46);
  } else if (pack) {
    body.box(-0.34, 0.94, -0.18, 0.21, 0.48, 0.36, 0x29354a);
    body.box(-0.37, 1, -0.15, 0.04, 0.18, 0.3, 0x566988);
    for (const s of [-1, 1]) body.box(-0.175, 1.24, s * 0.135 - 0.027, 0.35, 0.26, 0.054, dark);
  } else if (i % 3 === 0) body.box(-0.17, 1.19, -0.22, 0.35, 0.09, 0.44, white);
  const head = body.at(phone ? 0.06 : 0.025, phone ? 1.425 : 1.47, 0, step === 8 ? 0.34 : swing * 0.09);
  head.box(-0.14, 0, -0.14, 0.28, 0.325, 0.28, skin);
  head.box(-0.175, 0.245, -0.16, 0.325, 0.118, 0.32, cap ? jacket : hair);
  head.box(-0.18, coat ? -0.07 : 0.095, -0.15, 0.085, coat ? 0.36 : 0.18, 0.3, hair);
  for (const s of [-1, 1]) head.box(0.138, 0.15, s * 0.069 - 0.017, 0.012, 0.043, 0.034, dark);
  if (cap) head.box(0.1, 0.245, -0.15, 0.17, 0.03, 0.3, jacket);
  if (i === 3 || i === 7) head.box(-0.21, 0.31, -0.097, 0.18, 0.14, 0.194, hair);
  for (const s of [-1, 1]) {
    const z = s * 0.105,
      hip = 0.89 + height;
    const stride = s * swing * (senior ? 0.19 : 0.29 + 0.022 * (i % 3));
    const lift = moving ? Math.max(0, s * Math.cos(phase)) * 0.135 : 0;
    const knee = stride * 0.47 + lift * 1.3 + 0.025;
    const ky = (hip + 0.12 + lift) / 2;
    limb(m, -0.02, hip, knee, ky - 0.035, z, 0.093, trousers);
    limb(m, knee, ky + 0.03, stride, 0.08 + lift, z, 0.082, trousers);
    m.box(stride - 0.102, lift, z - 0.088, 0.29, 0.125, 0.176, i % 3 ? dark : 0xd9d3bb);
    if (pushing) {
      const arm = s * 0.27;
      limb(body, 0, 1.415, 0.25, 1.17, arm, 0.08, jacket);
      limb(body, 0.25, 1.17, 0.53, 1.04, arm, 0.069, jacket);
      body.box(0.49, 0.98, arm - 0.06, 0.13, 0.14, 0.12, skin);
      continue;
    }
    const cane = senior && s === -1 && !bag && !carry && !eat;
    const bite = eat && s === 1;
    const hold = carry || cane || bite || (bag ? s === -1 : s === 1 && (pump || phone));
    const elbow = hold ? 0.055 : -stride * 0.57 - 0.04;
    const hand = cane
      ? 0.26 - stride * 0.49
      : bite
        ? 0.48 - (step - 27) * 0.064
        : hold
          ? bag
            ? 0.095
            : 0.35
          : 0.06 - stride * 0.88;
    const wrist = cane
      ? 0.93
      : carry
        ? 1.15
        : bite
          ? 1.21 + 0.12 * (step - 27)
          : phone && hold
            ? 1.36
            : pump && hold
              ? 1.13
              : 0.91 + 0.1 * Math.abs(swing);
    const arm = s * 0.272;
    limb(body, 0, 1.415, elbow, 1.125, arm, 0.079, jacket);
    limb(body, elbow, 1.19, hand, wrist, arm, 0.066, i === 6 ? skin : jacket);
    body.box(hand - 0.061, wrist - 0.075, arm - 0.063, 0.13, 0.139, 0.126, skin);
    if (cane) {
      limb(m, hand, 0.94 + height, hand + 0.045, 0.021 + lift, arm, 0.025, 0x62452c);
      body.box(hand - 0.1, 0.95, arm - 0.032, 0.19, 0.047, 0.064, metal);
    }
    if (bite) {
      body.face(
        [
          [hand + 0.06, wrist + 0.055, arm + 0.075],
          [hand + 0.06, wrist + 0.055, arm - 0.11],
          [hand - 0.15, wrist + 0.086, arm - 0.25],
        ],
        gold,
      );
      body.box(hand + 0.035, wrist + 0.04, arm - 0.12, 0.053, 0.052, 0.21, 0xd47e36);
      body.box(hand - 0.034, wrist + 0.071, arm - 0.078, 0.046, 0.024, 0.056, 0xbd3024);
    }
    if (hold && phone && s === 1) {
      body.box(hand + 0.02, wrist, -0.074 + arm, 0.035, 0.207, 0.148, dark);
      body.box(hand + 0.016, wrist + 0.038, arm - 0.061, 0.01, 0.15, 0.122, 0x1ccefff);
    }
    if (hold && bag) {
      for (const x of [-0.08, 0.08]) body.box(hand + x, 0.7, arm, 0.021, wrist - 0.69, 0.022, 0xd9bb85);
      body.box(hand - 0.173, 0.35, arm - 0.123, 0.35, 0.38, 0.2, 0xe1b978);
      body.box(hand - 0.176, 0.47, arm - 0.128, 0.36, 0.088, 0.21, 0x48835a);
    }
  }
}

// A bicycle faces +x. The cranks are half a turn apart and the knee
// follows the moving pedal, including the stationary pose at a signal.
function bicycle(m: Model, step: number, style: number, parked = false) {
  const skin = [0xd79c6f, 0x936147, 0xe6b28c, 0x965439, 0xedb686, 0xc38963][style];
  const jacket = [jackets[0], 0xffbf34, 0x419589, 0x345481, 0xa55085, 0x626438][style];
  const frame = [0x963c32, 0x214052, 0xe4ddca, 0x258588, 0x313446, 0xc6753f][style];
  // Front and rear triangles meet at the crank. The steering column
  // stays on the frame, with the fork and bars pivoting around it.
  for (const [x, y, a, b] of [
    [-0.54, 0.35, 0, 0.32],
    [-0.54, 0.35, -0.15, 0.76],
    [-0.15, 0.76, 0, 0.32],
    [0, 0.32, 0.413, 0.725],
    [-0.15, 0.76, 0.386, 0.83],
    [0.42, 0.69, 0.38, 0.86],
  ])
    bar(m, x, y, a, b, 0, 0.026, frame);
  bar(m, -0.15, 0.76, -0.21, 0.94, 0, 0.019, metal);
  m.box(-0.334, 0.904, -0.086, 0.26, 0.068, 0.172, dark);
  m.box(-0.255, 0.829, -0.036, 0.069, 0.058, 0.072, 0x1ff3427);
  for (const sign of [-1, 1]) bar(m, -0.54, 0.35 + sign * 0.038, 0, 0.32 + sign * 0.084, 0.063, 0.011, metal);
  m.box(-0.053, 0.267, -0.087, 0.106, 0.106, 0.174, dark);
  if (parked) return;
  // Taper the jacket from the seated hips up to the shoulders.
  const waist = -0.16,
    shoulder = 0.082;
  const pack = style % 2 === 1;
  limb(m, waist, 1.015, shoulder, 1.393, 0, 0.164, jacket);
  m.box(-0.281, 0.939, -0.158, 0.257, 0.136, 0.316, 0x273046);
  if (pack) {
    limb(m, -0.292, 1.126, -0.129, 1.41, 0, 0.119, 0x493c44);
    m.box(-0.39, 1.178, -0.105, 0.07, 0.038, 0.21, 0xb6b8a2);
  }
  m.box(0.046, 1.421, -0.082, 0.156, 0.144, 0.164, skin);
  m.box(0.064, 1.517, -0.127, 0.239, 0.246, 0.254, skin);
  m.box(0.028, 1.566, -0.137, 0.103, 0.185, 0.274, 0x463339);
  const helmet = style % 3 === 0 ? white : style % 3 === 1 ? dark : 0x9c4938;
  m.box(0.006, 1.702, -0.158, 0.343, 0.097, 0.316, helmet);
  m.box(0.069, 1.798, -0.123, 0.224, 0.039, 0.246, helmet);
  for (const side of [-1, 1]) {
    m.box(0.29, 1.632, side * 0.079 - 0.017, 0.02, 0.038, 0.034, dark);
    m.box(0.16, 1.625, side * 0.13 - 0.009, 0.13, 0.035, 0.018, dark);
    const z = 0.131 * side;
    const { x, y } = pedal(step, side);
    limb(m, 0, 0.32, x, y, z, 0.019, metal);
    m.box(x - 0.065, y - 0.053, z - 0.05, 0.13, 0.024, 0.1, metal);
    const dx = x + 0.16,
      dy = y - 0.996;
    const bend = Math.sqrt(Math.max(0, 0.45 ** 2 / (dx * dx + dy * dy) - 0.25));
    const kneeX = -0.16 + dx / 2 - dy * bend,
      kneeY = 0.996 + dy / 2 + dx * bend;
    limb(m, -0.16, 0.996, kneeX, kneeY, z, 0.074, 0x344267);
    limb(m, kneeX, kneeY, x, y + 0.037, z, 0.055, 0x253450);
    m.box(x - 0.081, y - 0.03, z - 0.046, 0.197, 0.078, 0.092, dark);
    m.box(x - 0.081, y - 0.035, z - 0.047, 0.197, 0.019, 0.094, white);
    limb(m, 0.071, 1.407, 0.149, 1.169, side * 0.175, 0.061, jacket);
    limb(m, 0.143, 1.18, 0.369, 1.067, side * 0.199, 0.049, jacket);
    m.box(0.314, 1.021, side * 0.211 - 0.045, 0.108, 0.093, 0.09, skin);
  }
}
const riders = Array.from({ length: 6 }, (_, style) =>
  Array.from({ length: 16 }, (_, i) => model((m) => bicycle(m, i, style))),
);
function bar(m: Model, x: number, y: number, u: number, v: number, z: number, r: number, colour: number) {
  const angle = Math.atan2(v - y, u - x),
    a = -r * Math.sin(angle),
    b = r * Math.cos(angle);
  m.face(
    [
      [x + a, y + b, z],
      [u + a, v + b, z],
      [u - a, v - b, z],
      [x - a, y - b, z],
    ],
    colour,
  );
  m.face(
    [
      [x, y, z - r],
      [u, v, z - r],
      [u, v, z + r],
      [x, y, z + r],
    ],
    colour,
  );
}
const cycleRim = model((m) => {
  // A sealed cross section. The inner barrel is visible through the
  // spokes when a wheel is seen nearly edge-on.
  const segments = 24;
  for (let i = 0; i < segments; i++) {
    const a = (2 * PI * i) / segments,
      b = (2 * PI * (i + 1)) / segments;
    const point = (angle: number, r: number, z: number): Point => [r * Math.cos(angle), r * Math.sin(angle), z];
    const strip = (r: number, z: number, R: number, Z: number, colour: number) =>
      m.face([point(a, r, z), point(b, r, z), point(b, R, Z), point(a, R, Z)], colour);
    for (const side of [-1, 1]) {
      strip(0.35, 0.026 * side, 0.307, 0.026 * side, 0x191921);
      strip(0.307, 0.026 * side, 0.293, 0.018 * side, 0xc0c4c6);
    }
    strip(0.35, -0.026, 0.35, 0.026, 0x23222a);
    strip(0.293, -0.018, 0.293, 0.018, 0x838991);
    m.wire(point(a, 0.33, 0), point(b, 0.33, 0), 0x191921);
  }
  m.box(-0.035, -0.035, -0.064, 0.07, 0.07, 0.128, metal);
});
const spokes = model((m) => {
  for (let i = 0; i < 8; i++) {
    const a = (PI * i) / 4;
    m.wire([0, 0, i % 2 ? 0.035 : -0.035], [0.304 * Math.cos(a), 0.304 * Math.sin(a), 0], 0x8e979e);
  }
  m.box(0.2, -0.013, -0.012, 0.062, 0.026, 0.024, gold);
});
const fork = model((m) => {
  for (const side of [-1, 1]) {
    bar(m, 0, 0, -0.137, 0.351, side * 0.046, 0.02, metal);
    m.box(-0.236, 0.69, side * 0.224 - 0.051, 0.071, 0.056, 0.102, dark);
  }
  bar(m, -0.137, 0.351, -0.2, 0.72, 0, 0.024, metal);
  m.box(-0.217, 0.696, -0.265, 0.035, 0.038, 0.53, metal);
  m.box(-0.165, 0.526, -0.043, 0.08, 0.077, 0.086, 0x1fffed4);
});
const bikeShadow = model((m) => m.floor(-0.83, 0.006, -0.072, 1.66, 0.144, 0x43414a));
function cyclistActor(
  p: Pose & { ride?: Ride; key?: string; passLane?: number },
  mesh: Mesh,
  id?: string,
  cargo: Mesh[] = [],
  style?: number,
): Actor {
  const { x, z, angle, ride } = p;
  return {
    x,
    z,
    angle,
    mesh,
    y: 0.14,
    id,
    ride,
    key: p.key ?? id,
    passLane: p.passLane,
    kind: 'bike',
    length: 1.8,
    width: 0.54,
    assemble(this: Actor, ground, near) {
      const { x, z, angle } = this;
      const roll = ride?.roll ?? 0;
      const turn = ride ? steer(ride, 1.1, 0) : 0;
      const rear = localPose(this, -0.54, 0);
      const front = localPose(localPose(this, 0.36, 0, turn), 0.2, 0);
      const parts: Instance[] = [];
      const back = ground(rear.x, rear.z),
        nose = ground(front.x, front.z);
      const height = back + ((nose - back) * 0.54) / 1.1;
      const frame = { x, z, angle, y: height, roll, pitch: (nose - back) / 1.1, pivot: 0 };
      const rider =
        style !== undefined && ride && this.reaction
          ? riders[style][ride.speed < 0.4 ? 0 : Math.floor((ride.distance * 16) / 4.8) & 15]
          : mesh;
      parts.push({ ...frame, mesh: bikeShadow, roll: 0 }, { ...frame, mesh: rider });
      for (const load of cargo) parts.push({ ...frame, mesh: load });
      for (const axle of [rear, front]) {
        const hub = {
          ...localPose(axle, 0, -0.35 * Math.sin(roll)),
          y: (axle === front ? nose : back) + 0.35 * Math.cos(roll),
          roll,
          pivot: 0,
        };
        parts.push({ ...hub, mesh: cycleRim });
        if (near) parts.push({ ...hub, mesh: spokes, spin: -(ride?.distance ?? 0) / 0.35 });
        if (axle === front) parts.push({ ...hub, mesh: fork });
      }
      return parts;
    },
  };
}

function lights(m: Model, phase: number, across: boolean, off = false) {
  const state = signal(phase, across);
  m.box(-0.08, 0.1, -0.08, 0.16, 4.32, 0.16, dark);
  m.box(-0.33, 2.95, -0.16, 0.66, 1.62, 0.35, dark);
  m.at(0, 0, -0.17, PI).wall(-0.25, 3, 0, 0.5, 1.52, 0x353942);
  for (const y of [3.15, 4.27]) m.box(-0.11, y, -0.235, 0.22, 0.11, 0.08, metal);
  m.box(-0.29, 3.01, 0.19, 0.58, 1.49, 0.02, metal);
  for (const [index, colour] of ['red', 'amber', 'green'].entries()) {
    const value = !off && state.colour === colour ? [0x1ff3121, 0x1ffb020, 0x143ff97][index] : 0x25212b;
    m.box(-0.19, 4.03 - index * 0.46, 0.2, 0.38, 0.38, 0.06, value);
  }
  m.box(-0.25, 1.86, -0.14, 0.5, 0.68, 0.3, dark);
  m.wall(-0.14, 2, 0.17, 0.28, 0.4, off ? dark : state.walk ? 0x159ff89 : 0x1ff3825);
}

function model(draw: (m: Model) => void) {
  const mesh: Mesh = [];
  draw(new Model(mesh));
  return mesh;
}

// All moving meshes are shared, including eight steps per walk. Frame
// updates only change poses, never rebuild the block or its textures.
const homeLeaf = model((m) => stairLeaf(m.at(0.625, 0, -0.117)));
const doors = paints.map((colour, index) =>
  model((m) => {
    const { hinge, height, belt, front, tint } = bodyShape(index);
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
const openCars = paints.map((_, i) => model((m) => car(m, i, false, true, true)));
function doorPanel(p: Pose, paint: number, opening: number, y: number): Instance {
  const { hinge } = bodyShape(paint),
    c = Math.cos(p.angle),
    s = Math.sin(p.angle);
  return {
    mesh: doors[paint],
    x: p.x + hinge * c + 0.87 * s,
    z: p.z + hinge * s - 0.87 * c,
    angle: p.angle + opening,
    y,
  };
}
const hoses = [-1, 1].map((side) =>
  model((m) => {
    // The local horizontal axis runs from the filler towards the pump.
    // Loop the hose behind the driver rather than through their legs.
    const hose = m.at(-1.87, 0, 0, side * turn);
    limb(hose, 1.98, 1.42, 1.78, 0.43, 0, 0.043, dark);
    limb(hose, 1.78, 0.43, 1.37, 0.29, 0, 0.043, dark);
    limb(hose, 1.37, 0.29, 1.08, 0.86, 0, 0.043, dark);
    limb(m, -1.87, 0.86, -1.44, 0.97, side * 1.08, 0.044, dark);
    limb(m, -1.45, 0.96, -1.21, 0.94, side * 1.08, 0.065, 0x299e4b);
    m.box(-1.45, 0.84, side * 0.94 - 0.15, 0.12, 0.095, 0.3, metal);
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
const wheels = new Map(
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
// Two flat silhouettes give airborne vehicles a contact reference without
// a second lighting pass. The road occludes the patch beneath a ramp.
const flightShadow = model(m => {
  m.floor(-1.75, 0.008, -0.78, 3.5, 1.56, 0x554f59);
  m.floor(-1.45, 0.01, -0.63, 2.9, 1.26, 0x46424c);
});
const underbody = model((m) => m.floor(-1.54, 0.008, -0.74, 3.12, 1.48, 0x403b43));
function vehicle(
  p: Pose & { paint: number; ride?: Ride; id?: string; braking?: boolean; key?: string; style?: string },
  open = false,
): Actor {
  const mesh = (open ? openCars : p.braking ? brakingCars : cars)[p.paint];
  const y = 0.105;
  const ride = p.ride;
  if (!ride) return { ...p, y, mesh };
  return {
    ...p,
    y,
    mesh,
    kind: 'car',
    key: p.key ?? p.id ?? 'pizza-parked',
    length: bodyShape(p.paint).compact ? 3.62 : 4.24,
    width: 1.86,
    assemble(this: Actor, ground, near) {
      const paint = this.paint!;
      const lift = this.lift ?? 0, incline = this.incline ?? 0;
      const body = this.reaction && !open ? brakingCars[paint] : mesh;
      if (!near)
        return [{ x: this.x, z: this.z, angle: this.angle, y: ground(this.x, this.z) + lift, pitch: incline, mesh: distantCars[paint] }];
      const { front, rear, radius, track } = chassis(paint);
      const wheel = wheels.get(radius)!;
      const c = Math.cos(this.angle),
        s = Math.sin(this.angle);
      const parts: Instance[] = [];
      if (lift > 0.18) parts.push({
        x: this.x, z: this.z, y: ground(this.x, this.z), angle: this.angle, mesh: flightShadow,
      });
      let sum = 0,
        longitudinal = 0,
        lateral = 0,
        lowest = Infinity;
      for (const axle of [-rear, front])
        for (const side of [-1, 1]) {
          const zOffset = track * side;
          const x = this.x + c * axle - s * zOffset,
            z = this.z + s * axle + c * zOffset;
          const h = ground(x, z);
          lowest = Math.min(lowest, h);
          const angle = this.angle + (side < 0 ? PI : 0) + (axle > 0 ? steer(ride, front + rear, zOffset) : 0);
          const hub = { x, y: h + radius + lift + axle * incline, z, angle };
          parts.push({ ...hub, mesh: wheel.tyre });
          parts.push({ ...hub, mesh: wheel.spokes, spin: (-side * ride.distance) / radius });
          const sprung = spring(h, ride.speed, (d) => ground(x - c * d, z - s * d));
          sum += sprung;
          longitudinal += axle > 0 ? sprung : -sprung;
          lateral += side * sprung;
        }
      const pitch = ride.pitch + incline + longitudinal / (2 * (front + rear));
      const roll = ride.roll + lateral / (4 * track);
      parts.push(
        { x: this.x, z: this.z, y: lowest + lift, pitch: incline, angle: this.angle, mesh: underbody },
        { x: this.x, z: this.z, y: sum / 4 + lift, angle: this.angle, mesh: body, pitch, roll },
      );
      return parts;
    },
  };
}

const distantCars = Array.from({ length: 16 }, (_, i) => model((m) => car(m, i)));
const brakingCars = Array.from({ length: 16 }, (_, i) => model((m) => car(m, i, true, true)));
const cars = Array.from({ length: 16 }, (_, i) => model((m) => car(m, i, false, true)));
const busLeaf = model((m) => {
  m.box(-0.334, 0.34, 0, 0.668, 2.47, 0.04, dark);
  m.wall(-0.278, 0.6, 0.044, 0.556, 1.98, glass, reflection);
  m.wall(-0.29, 1.31, 0.047, 0.58, 0.068, gold);
});
const buses = new Map(['184', '150S', '164'].map((line) => [line, model((m) => bus(m, line))]));
// From bridge height, silhouettes and lamp colours do most of the work.
// One rigid instance per vehicle, no suspension, tyre meshes or ground queries.
const motorwayCars = Array.from({ length: 18 }, (_, i) =>
  model((m) => {
    if (i === 17) return ambulance(m, false);
    if (i === 16) return commercial(m);
    const compact = i % 5 === 2,
      van = i === 15;
    const colour = i >= 14 ? white : paints[i % paints.length];
    const rear = compact ? -1.66 : -2,
      nose = compact ? 1.87 : 2.13;
    const height = van ? 2.06 : i % 5 === 3 ? 1.26 : i % 5 === 4 ? 1.7 : 1.52;
    const back = van ? rear : i % 5 === 0 ? -1.78 : -1.22;
    m.box(rear, 0.22, -0.87, nose - rear, 0.65, 1.74, colour);
    m.box(back, 0.87, -0.76, 0.84 - back, height - 0.87, 1.52, glass);
    m.floor(back, height + 0.01, -0.76, 0.6 - back, 1.52, colour);
    if (i === 14) m.box(-0.2, height + 0.02, -0.53, 0.22, 0.13, 1.06, 0x13796ff);
    for (const side of [-1, 1]) {
      const flank = m.at(0, 0, side * 0.88, side > 0 ? 0 : PI);
      for (const axle of [rear + 0.65, nose - 0.71]) {
        const x = side * axle;
        // A single convex face keeps the motorway batch inexpensive.
        flank.face([[x-0.31,0.17,0],[x-0.14,0,0],[x+0.14,0,0],[x+0.31,0.17,0],
          [x+0.31,0.42,0],[x+0.14,0.59,0],[x-0.14,0.59,0],[x-0.31,0.42,0]],dark);
      }
      m.at(nose + 0.01, 0, side * 0.59, -turn).wall(-0.17, 0.58, 0, 0.34, 0.15, lamp);
      m.at(rear - 0.01, 0, side * 0.59, turn).wall(-0.17, 0.53, 0, 0.34, 0.18, 0x1de3928);
    }
  }),
);
// A four-metre car beyond 36 m spans about 21 scene pixels. Reuse
// the motorway silhouettes for parked cars and distant moving cars.
for (const [i, mesh] of distantCars.entries()) mesh.distant = motorwayCars[i];

const walkers: Mesh[] = [];
function walker(outfit: number, step: number, child = false) {
  const key = (outfit + (child ? 12 : 0)) * 31 + step;
  if (!walkers[key]) {
    const mesh = model((m) => pedestrian(m, step, outfit, child));
    mesh.distant = model((m) => pedestrian(m, step, outfit, child, true));
    if (child || outfit === 4)
      for (const face of [...mesh, ...mesh.distant])
        for (const v of face.points) {
          if (child) {
            v[0] *= 0.78;
            v[2] *= 0.78;
            v[1] = 0.66 * v[1] + 0.22 * Math.max(0, v[1] - 1.46);
          } else {
            v[0] += 0.18 * Math.max(0, v[1] - 0.92);
            v[1] *= 0.94;
          }
        }
    walkers[key] = mesh;
  }
  return walkers[key];
}
const deadSignal = model(m => lights(m, 0, false, true));
const stump = model(m => {
  m.box(-0.15, 0, -0.15, 0.3, 0.55, 0.3, metal);
  m.box(-0.17, 0.35, -0.17, 0.34, 0.11, 0.34, 0xffae24);
  m.wire([0, 0.55, 0], [0.19, 0.84, 0], dark);
});
const jump = model(m => {
  const w = HALF_WIDTH;
  const strip = (a: number, b: number, colour: number) => {
    const y = (x: number) => RISE * x / RUN;
    m.face([[a, y(a), -w], [b, y(b), -w], [b, y(b), w], [a, y(a), w]], colour);
  };
  for (const s of [-1, 1]) {
    m.face([[0, 0, s*w], [RUN, RISE, s*w], [RUN, 0, s*w]], 0xe87523);
    m.wire([0, 0.03, s*w], [RUN, RISE + 0.03, s*w], white);
  }
  m.face([[RUN, 0, -w], [RUN, 0, w], [RUN, RISE, w], [RUN, RISE, -w]], metal);
  for (let i = 0; i < 3; i++) {
    strip(i * 2, i * 2 + 1.65, 0x40394d);
    strip(i * 2 + 1.65, i * 2 + 2, 0xffbc28);
    for (const s of [-1, 1]) {
      const p = (x: number, z: number): Point => [x, 0.025 + x * RISE / RUN, s*z];
      const a = i * 2;
      m.face([p(a + 0.16, 1), p(a + 0.9, 0), p(a + 1.37, 0), p(a + 0.63, 1)], 0xffda49);
    }
  }
});
const crate = model(m => {
  m.box(-0.43, 0, -0.43, 0.86, 0.85, 0.86, 0xb66936);
  for (const s of [-1, 1]) {
    m.box(s * 0.28 - 0.05, 0, -0.44, 0.1, 0.87, 0.88, 0xf2bc74);
    m.box(-0.44, 0, s * 0.28 - 0.05, 0.88, 0.865, 0.1, 0x73432a);
  }
});
const lamps = [0, 3, 22, 25].map((t) => model((m) => lights(m, t, false)));
function lightMesh(t: number, across: boolean) {
  const { colour, walk } = signal(t, across);
  return lamps[colour === 'red' ? 3 : colour === 'amber' ? 2 : walk ? 1 : 0];
}

// Both halves are built facing the street, including the pull bars and
// decals. Only their translation changes, so no blank reverse side appears.
function shopLeaf(side: number, market: boolean) {
  return model((m) => {
    const w = 0.875;
    const p = m.at(side < 0 ? -w : 0, 0, 0);
    const trim = market ? 0x366045 : 0x365466;
    p.box(0, 0.026, 0, w, 2.199, 0.045, trim);
    p.wall(0.063, 0.24, 0.055, w - 0.126, 1.916, white);
    p.wall(0.097, 0.284, 0.066, w - 0.194, 1.829, 0x65818c, reflection);
    p.wall(0.05, 0.035, 0.063, w - 0.1, 0.139, 0xb4b3a5);
    const x = side < 0 ? w - 0.13 : 0.074;
    p.wall(0.095, 1.016, 0.087, w - 0.19, 0.099, market ? 0x83a744 : 0xc2cbca);
    p.wall(0.095, 1.118, 0.088, w - 0.19, 0.03, white);
    if (side > 0) {
      p.wall(0.231, 1.439, 0.088, 0.406, 0.32, white);
      p.wall(0.25, 1.684, 0.093, 0.37, 0.056, 0xbf4730);
      for (let i = 0; i < 3; i++) p.wall(0.29, 1.494 + i * 0.061, 0.095, 0.269, 0.024, metal);
    }

    for (const y of [0.76, 1.41]) p.box(x, y, 0.084, 0.067, 0.068, 0.12, dark);
    p.box(x, 0.757, 0.192, 0.067, 0.716, 0.058, 0xe6d4ad);
  });
}
const sliding = [false, true].map((market) => [shopLeaf(-1, market), shopLeaf(1, market)]);
const parkedBike = model((m) => bicycle(m, 0, 0, true));
const bikeRack = model((m) => {
  m.box(-0.88, 0.78, -0.23, 0.6, 0.052, 0.46, metal);
  m.box(-0.73, 0.5, -0.037, 0.04, 0.3, 0.074, dark);
});
const bikeOrder = model((m) => pizzaBox(m.at(-0.62, 0.84, 0)));
const outdoorOrder = model((m) => {
  m.box(-0.31, 0, -0.31, 0.62, 0.055, 0.62, white);
  m.box(0.28, 0.04, -0.31, 0.032, 0.51, 0.62, 0xe3b98e);
  pie(m.at(0, 0.052, 0));
});
function pizzaTraffic(result: Actor[], seconds: number, seed: number) {
  let opening = 0;
  const parked = {
    x: -15,
    z: 69,
    angle: turn,
    paint: 3,
    ride: { distance: 0, speed: 0, curvature: 0, roll: 0, pitch: 0 },
  };
  for (const customer of pizzaCustomers(seconds, seed)) {
    const { person, destination, door, carDoor } = customer;
    opening = Math.max(opening, door);
    if (person)
      result.push({
        ...person,
        mesh: walker(person.outfit, person.step),
        y: 0.16 - person.crouch,
        id: 'pizza-' + destination,
        ...personBody('pizza-' + destination, person.outfit),
        ownerOf: destination === 'car' ? 'pizza-parked' : undefined,
      });
    if (customer.eating) result.push({ ...pizzaTable, angle: 0, y: 1.174, mesh: outdoorOrder });
    if (destination === 'car') {
      result.push(vehicle(parked, carDoor > 0));
      if (carDoor > 0) result.push({ ...doorPanel(parked, 3, 0.78 * carDoor, 0.08), parentKey: 'pizza-parked' });
    }
  }
  for (const bike of pizzaBicycles(seconds, seed)) {
    result.push(
      cyclistActor(
        bike,
        bike.parked ? parkedBike : riders[0][bike.step],
        'pizza-cycle' + bike.cycle,
        bike.loaded ? [bikeRack, bikeOrder] : [bikeRack],
        bike.parked ? undefined : 0,
      ),
    );
  }
  for (const side of [-1, 1])
    result.push({
      x: pizzaDoor.x - side * opening * 0.86,
      z: pizzaDoor.z - 0.18,
      y: 0.17,
      angle: PI,
      mesh: sliding[1][side === 1 ? 1 : 0],
    });
}
export type Actor = Instance & Partial<Body> & { id?: string; paint?: number; idle?: Mesh; parentKey?: string };
function personBody(key: string, outfit: number, child = false) {
  return { kind: 'walker' as const, length: 0.44, width: child ? 0.36 : 0.51, key, idle: walker(outfit, 8, child) };
}
const hazards = [false, true].map((compact) =>
  model((m) => {
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        m.box(
          (end > 0 ? (compact ? 1.87 : 2.13) : compact ? -1.66 : -2) - 0.07,
          0.57,
          side * 0.76 - 0.075,
          0.14,
          0.13,
          0.15,
          0x1ffac27,
        );
  }),
);
const ambulanceBody = model(m => ambulance(m, true));
const assembleAmbulance: NonNullable<Actor['assemble']> = function (this: Actor, ground, near) {
  const { x, z, angle, ride } = this;
  const y = ground(x,z);
  if (!near) return [{ x, y, z, angle, mesh: motorwayCars[17] }];
  const rim = wheels.get(0.44)!;
  const parts: Instance[] = [{ x, y, z, angle, mesh: ambulanceBody }];
  for (const axle of [-1.92, 2.23]) for (const side of [-1, 1]) {
    const hub = localPose(this, axle, side * 0.98, (side < 0 ? PI : 0) +
      (axle > 0 ? steer(ride!, 4.15, side * 0.98) : 0));
    const height = ground(hub.x, hub.z) + 0.44;
    parts.push({ ...hub, y: height, mesh: rim.tyre },
      { ...hub, y: height, mesh: rim.spokes, spin: -side * ride!.distance / 0.44 });
  }
  return parts;
};
const recoveryTruck = model(m => {
  m.box(-3.12, 0.46, -1.11, 6.24, 0.35, 2.22, metal);
  m.box(1.25, 0.77, -1.12, 1.86, 1.52, 2.24, 0xf39124);
  m.box(1.31, 1.38, -1.14, 1.82, 0.69, 2.28, glass);
  m.box(3.12, 0.87, -0.62, 0.04, 0.3, 1.24, dark);
  for (const side of [-1, 1]) {
    m.box(-3.12, 0.64, side * 1.1 - 0.05, 4.37, 0.2, 0.1, 0xffae26);
    for (let i = 0; i < 7; i++)
      m.box(-3 + i * 0.6, 0.64, side * 1.16 - 0.02, 0.28, 0.2, 0.04, dark);
    for (const x of [-2.26, -1.26, 2.34]) wheel(m, x, side * 1.08, 0.44);
    m.box(3.11, 0.97, side * 0.86 - 0.16, 0.05, 0.19, 0.32, lamp);
    m.box(-3.16, 0.53, side * 0.85 - 0.14, 0.06, 0.18, 0.28, 0x1ff4426);
  }
});
const beacons = [0x139a8ff, 0x1ffaa22].map(colour =>
  [-1, 1].map(side => model(m => {
    m.box(-0.15, 0, -0.74, 0.3, 0.1, 1.48, dark);
    m.box(-0.14, 0.1, -0.71, 0.28, 0.16, 1.42, 0x224e96);
    m.box(-0.17, 0.09, side * 0.48 - 0.26, 0.34, 0.21, 0.52, colour);
  })));
const medics = Array.from({ length: 9 }, (_, step) => model(m => {
  pedestrian(m, step, 2, false);
  m.box(-0.16, 0.86, -0.22, 0.32, 0.46, 0.44, 0xddee48);
  m.box(-0.17, 1, -0.23, 0.34, 0.08, 0.46, white);
}));

const mechanics = Array.from({ length: 17 }, (_, step) => model(m => {
  const pushing = step >= 9;
  pedestrian(m, pushing ? step - 9 : step, 4, false, false, pushing);
  m.box(-0.17, 0.85, -0.23, 0.34, 0.49, 0.46, 0xed7729);
  m.box(-0.18, 0.99, -0.24, 0.36, 0.08, 0.48, white);
  if (pushing) return;
  m.box(-0.18, 0.48, 0.26, 0.36, 0.24, 0.16, 0xb33526);
  m.box(-0.09, 0.72, 0.31, 0.18, 0.06, 0.05, dark);
}));

// Cached rotor phases. Four slings stay attached to the load on ascent.
const lifters = [0.38, 0.96].map(span => Array.from({ length: 4 }, (_, phase) => model(m => {
  m.box(-0.74, 3.75, -0.5, 1.48, 0.47, 1, 0xff9b1d);
  m.box(-0.47, 3.57, -0.34, 0.94, 0.2, 0.68, metal);
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const x = 1.46*i, z = 1.37*j;
    m.at(0,0,0,Math.atan2(z,x)).box(0,3.98,-0.09,2,0.12,0.18,dark);
    m.box(x-0.18,4,z-0.18,0.36,0.29,0.36,0xffbc28);
    m.at(x,4.3,z,phase*PI/4).box(-1.06,0,-0.07,2.12,0.05,0.14,dark);
    m.wire([i*0.52,3.8,j*0.42],[i*span,0.44,j*span],metal);
  }
})));

function pickups(services: Services, actors: Actor[], seconds: number) {
  // Save the final physical pose of loose cargo, including displacement
  // from impacts. A closed event window requests collection.
  const props = services.props;
  for (const actor of actors) {
    if (actor.kind === 'crate' || actor.key === 'ramp') props.set(actor.key!, actor as Actor & Body);
  }
  for (const [key, prop] of props) {
    if (actors.includes(prop as Actor)) continue;
    services.clearProp(prop, seconds);
    props.delete(key);
  }
  if (services.ramp) {
    const { load, since } = services.ramp;
    const y = 0.11 - (seconds - since) * 1.5;
    if (y < -RISE || props.has('ramp')) services.ramp = undefined;
    else actors.push({ ...load, mesh: jump, y });
  }
  for (const { load, worker, carried } of services.cleanup.values()) {
    const step = Math.floor(seconds * 8) % 8;
    actors.push(Object.assign(worker, { mesh: mechanics[carried === undefined ? step : step + 9], y: 0.105 }));
    if (carried === undefined) actors.push(load as Actor);
    else {
      const lift = Math.min(1, (seconds - carried) / 0.6);
      actors.push({ mesh: crate, parentKey: worker.key, ...localPose(worker, 0.8, 0), y: 0.105 + lift * 0.64 });
    }
  }
  for (const { load, altitude, approach, loaded } of services.pickups.values()) {
    const { x, z, angle, key, service } = load;
    const small = key.startsWith('cargo:');
    const y = 0.105 + altitude;
    const rotor = lifters[small ? 0 : 1][Math.floor(seconds * 19) & 3];
    actors.push({ mesh: rotor, x, z, angle, y: y + approach });
    if (altitude === 0) {
      if (small) actors.push(load as Actor);
      continue;
    }
    const mesh = small ? crate : service === 'tow' ? recoveryTruck :
      service === 'ambulance' ? motorwayCars[17] : distantCars[load.paint!];
    actors.push({ x, y, z, angle, mesh });
    if (loaded !== undefined) actors.push({ ...localPose(load, -0.95, 0), y: y + 0.83, mesh: distantCars[loaded] });
  }
}

// Bind each dispatch record to its actual solver body so the next decision
// sees where the unit ended up, even after an impact or a blocked merge.
export function responders(services: Services, seconds: number, actors: Actor[]) {
  services.reconcile(actors);
  pickups(services, actors, seconds);
  const { incidents, retired } = services;
  if (incidents.size || retired.size) {
    for (const key of retired) if (!actors.some(a => a.key === key)) retired.delete(key);
    for (let i = actors.length - 1; i >= 0; i--) {
      const a = actors[i], key = a.parentKey ?? a.ownerOf ?? a.key;
      if (key && (incidents.has(key) || retired.has(key))) actors.splice(i, 1);
    }
    for (const { car, mechanic, work } of incidents.values()) {
      // Keep using the original paint, suspension and tyre geometry.
      const actor = car as Actor & Body;
      if (!actor.assemble) {
        const model = vehicle({ ...car, paint: car.paint! });
        actor.mesh = model.mesh;
        actor.assemble = model.assemble;
      }
      actor.y = 0.105;
      actors.push(actor);
      if (mechanic) {
        const step = work && car.disabled ? 8 : (car.pushed ? 9 : 0) + Math.floor(seconds * 8) % 8;
        actors.push(Object.assign(mechanic, { mesh: mechanics[step], y: 0.105 }));
      }
    }
  }
  for (const call of services.calls.values()) {
    const { unit, role, wreck } = call;
    if (wreck?.cable) {
      const cable = model(m => m.wire([0, 0.62, 0], [unit.x - wreck.x, 0.75, unit.z - wreck.z], dark));
      actors.push({ mesh: cable, x: wreck.x, y: 0.105, z: wreck.z, angle: 0 });
    }
    const police = role === 'police', tow = role === 'tow';
    const mesh = police ? distantCars[14] : tow ? recoveryTruck : motorwayCars[17];
    const actor = Object.assign(unit, { mesh, y: 0.105 });
    if (role === 'ambulance') Object.assign(actor, { assemble: assembleAmbulance });
    actors.push(actor);
    const c = Math.cos(unit.angle), s = Math.sin(unit.angle);
    const place = (part: Mesh, x: number, y: number, z: number) => actors.push({
      mesh: part, x: unit.x + x*c - z*s, z: unit.z + x*s + z*c,
      angle: unit.angle, y: y + 0.105, parentKey: unit.key,
    });
    place(beacons[Number(tow)][Math.floor(seconds * 5) & 1], police ? 0 : tow ? 1.94 : 1.73,
      police ? 1.49 : tow ? 2.29 : 2.58, 0);
    if (call.loaded !== undefined) place(distantCars[call.loaded], -0.95, 0.83, 0);
    if (call.medic && call.phase === 'attend') {
      const walking = call.returning || call.work === 0;
      actors.push(Object.assign(call.medic, { mesh: medics[walking ? Math.floor(seconds * 8) % 8 : 8], y: 0.105 }));
    }
  }
}

// The solver writes to its bodies, so an asset takes part as a copy. A wall
// or a post that nothing has hit keeps the one it had: a hundred of them a
// frame are most of the scene. Parked cars can be pushed and start again
// from their bay every time.
const copies = new WeakMap<Actor[], (Actor & Body)[]>();
function fixturesOf(assets: Actor[]) {
  let fixtures = copies.get(assets);
  if (!fixtures) copies.set(assets, (fixtures = []));
  for (let i = 0; i < assets.length; i++) {
    const last = fixtures[i];
    if (!last || last.kind === 'parked' || last.shock || last.broken) fixtures[i] = { ...assets[i] } as Actor & Body;
  }
  return fixtures;
}

export function interact(physics: StreetPhysics, seconds: number, actors: Actor[], assets: Actor[], grip = 1) {
  const moving = actors.filter((a): a is Actor & Body => !!a.kind && !!a.key);
  const fixtures = fixturesOf(assets);
  const bodies = moving.concat(fixtures);
  const attachments = actors
    .filter((a) => a.parentKey)
    .map((part) => {
      const car = bodies.find((a) => a.key === part.parentKey)!;
      return { part, car, x: part.x - car.x, z: part.z - car.z, angle: car.angle };
    });
  physics.step(seconds, moving, grip, fixtures);
  for (const { part, car, x, z, angle } of attachments) {
    const delta = car.angle - angle;
    part.x = car.x + x * Math.cos(delta) - z * Math.sin(delta);
    part.z = car.z + x * Math.sin(delta) + z * Math.cos(delta);
    part.angle += delta;
  }
  const hazard = Math.floor(seconds * 3) % 2;
  for (const a of bodies) {
    if (a.kind === 'wall') continue;
    if (a.broken) a.mesh = stump;
    if (a.lift) a.y += a.lift;
    if (a.key.startsWith('asset:') && a.mesh.length) actors.push(a);
    if (a.idle && a.reaction && a.reaction !== 'dodge') a.mesh = a.idle;
    if (hazard && (a.kind === 'car' || a.kind === 'parked') && (a.disabled || (a.shock ?? 0) > 0.025)) {
      actors.push({ mesh: hazards[Number(a.length < 4)], x: a.x, z: a.z, angle: a.angle, y: a.y });
    }
  }
  return bodies;
}
export function traffic(seconds: number, trips: Bus[], night = false, seed = 0, now = seconds * 1000, planner?: StreetPhysics) {
  const result: Actor[] = [];
  const events = planner?.events;
  events?.update(seconds, seed);
  if (events?.ramp) {
    const side = events.ramp;
    result.push({ mesh: jump, key: 'ramp', x: originX(side), z: originZ(side) + 18 * side,
      y: 0.11, angle: side * turn });
  }
  if (events?.cargo) {
    const side = events.cargo;
    for (let i = 0; i < 4; i++) {
      result.push({ mesh: crate, kind: 'crate', key: 'cargo:' + events.cargoId + ':' + i,
        x: originX(side) + side * [0.3, -1.1, -3.2, -5.95][i], y: 0.11,
        z: originZ(side) + (33 + i * 1.6) * side, angle: i * 0.7, length: 0.86, width: 0.86 });
    }
  }
  pizzaTraffic(result, seconds, seed);
  const visiting = visitors(seconds, seed, trips);
  const obstacles = [...visiting, ...trips];
  let shellDoor = 0;
  const homeDoors = [0, 0];
  for (const car of visiting) {
    const stop = errand(car, seconds, seed);
    const id = car.destination + car.minute;
    const skill = (Math.imul(seed + car.minute, 1664525) + car.paint * 31) >>> 0;
    const style = skill % 11 === 1 ? 'reckless' : skill % 3 === 0 ? 'cautious' : 'steady';
    result.push(vehicle({ ...car, style, braking: stop.braking, id }, stop.door > 0));
    if (stop.door > 0)
      result.push({
        ...doorPanel(car, car.paint, stop.door * (car.destination === 'parking' ? 0.76 : 1.04), 0.08),
        parentKey: id,
      });
    if (stop.driver) {
      const d = stop.driver;
      result.push({
        ...d,
        id: 'owner' + id,
        ...personBody('owner' + id, d.paint),
        ownerOf: id,
        mesh: walker(d.paint, d.step),
        y: 0.16 - d.crouch,
      });
    }
    if (stop.fuel) result.push({ ...car, parentKey: id, mesh: hoses[stop.fuel > 0 ? 1 : 0], y: 0.08 });
    if (car.destination === 'parking')
      homeDoors[car.minute & 1 ? 0 : 1] = Math.max(homeDoors[car.minute & 1 ? 0 : 1], stop.opening ?? 0);
    else shellDoor = Math.max(shellDoor, stop.opening ?? 0);
  }
  for (const [index, u] of entrances.parking.entries()) {
    const p = fronts.parking.at(u - 0.625, 0.117);
    result.push({ ...p, mesh: homeLeaf, y: 0, angle: PI + 1.32 * homeDoors[index] });
  }
  const t = seconds + SIGNAL_OFFSET;
  const along = lightMesh(t, false),
    across = lightMesh(t, true);
  for (const side of [1, -1]) {
    for (const bike of [false, true]) {
      const group = stream(t, seed, side, false, bike, obstacles, false, planner);
      group.push(...stream(t, seed, side, true, bike, obstacles));
      if (!bike) group.push(...stream(t, seed, side, true, false, obstacles, true));
      const arrival = !bike && branch(t, seed, side, trips, planner);
      if (arrival) group.push(arrival);
      for (const a of group) {
        result.push(bike ? cyclistActor(a, riders[a.paint][a.step ?? 0], a.id, [], a.paint) : vehicle(a));
      }
    }
    for (const a of motorway(t, seed, side)) result.push({ ...a, mesh: motorwayCars[a.paint], y: -5.7 });
  }
  for (const j of junctions) {
    const { side, north } = j;
    for (const [index, base] of signals.entries()) {
      if (base.j !== j) continue;
      const { x, z, angle, deck } = base;
      const colour = northSignal(t, side < 0, deck);
      const mesh = !north && events?.dark(side) ? deadSignal : north ? lamps[colour === 'red' ? 3 : colour === 'amber' ? 2 : 0] : deck ? across : along;
      result.push({ mesh, kind: 'pole', circuit: north ? undefined : side, key: 'signal:' + index, length: 0.18, width: 0.18, x, z, angle, y: 0 });
    }
    if (north) continue;
    for (const arm of [-1, 0, 1]) {
      for (const person of walkersAt(t, seed, j, arm)) {
        result.push({
          ...person,
          ...personBody(person.key!, person.paint, person.child),
          mesh: walker(person.paint, person.step ?? 8, person.child),
          y: 0.25,
        });
      }
    }
  }
  for (const [i, d] of visits.entries()) {
    const customer = i < 4 ? shopper(seconds + d.offset, seed + i * 31, d.reach, d.along, d.pause, d.inside) : null;
    const person = customer ?? visit(seconds + d.offset, d.reach, d.along, d.pause, d.inside, d.bay ? 0.83 : 1.35);
    const c = Math.cos(d.angle),
      s = Math.sin(d.angle);
    if (d.bay) {
      const mesh = windowLeaves[d.bay.hand === 1 ? 1 : 0][night && d.bay.lit ? 1 : 0];
      // The resident moves towards the picture window. Keep the hinged
      // leaf open through the stay, until they step back indoors.
      const openness = Math.min(1, Math.max(0, (person.z + 0.65) / 0.49));
      result.push({ mesh, ...windowPose(d.bay, openness), y: d.y });
    } else {
      for (const side of [-1, 1]) {
        const slide = side * (i === visits.length - 1 ? shellDoor : person.opening) * 0.82;
        const mesh = sliding[i === 0 ? 1 : 0][side === 1 ? 1 : 0];
        result.push({ mesh, x: d.x + c * slide - s * 0.235, z: d.z + s * slide + c * 0.235, y: d.y, angle: d.angle });
      }
    }
    if (person.z < -0.21 || i === visits.length - 1) continue;
    const step = person.moving ? Math.floor((seconds + d.offset) * 8) % 8 : 8;
    result.push({
      ...(d.bay ? {} : personBody('shopper:' + i, customer?.paint ?? (i + 2) % 12)),
      mesh: walker(customer?.paint ?? (i + 2) % 12, customer?.step ?? step),
      x: d.x + c * person.x - s * person.z,
      z: d.z + s * person.x + c * person.z,
      y: d.y,
      angle: d.angle + person.angle,
    });
  }
  for (const trip of trips) {
    const mesh = buses.get(trip.line);
    if (!mesh) continue;
    const { opening, people } = platform(trip, now, seed);
    const y = trip.direction === 'west' ? 0.16 : 0.105;
    const key = 'bus:' + trip.line + ':' + trip.direction + ':' + trip.due;
    result.push({
      mesh,
      kind: 'bus',
      key,
      length: 12,
      width: 2.7,
      x: trip.x,
      z: trip.z,
      y,
      angle: trip.angle,
      id: 'bus-' + trip.direction,
    });
    for (const door of [ENTRY, EXIT])
      for (const side of [-1, 1]) {
        result.push({ ...localPose(trip, door + side * (0.334 + opening * 0.65), 1.37), mesh: busLeaf, y });
      }
    for (const person of people)
      result.push({
        ...person,
        ...personBody(key + ':' + person.index, person.outfit),
        y: person.height,
        mesh: walker(person.outfit, person.step),
        id: 'passenger-' + person.action,
      });
  }
  return result;
}
