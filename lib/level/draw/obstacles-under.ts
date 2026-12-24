// What she ducks, slides and dashes under: the things hung across her way at
// head height, and the low roofs over a stretch of ground.

import { mod, rnd } from './maths';
import type { Drawings, Of } from './painter';
import { boxed, post } from './shapes';
import { BASE, type Level } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const UNDER = {
  beam: { street: drawBeam },
  tunnel: { street: drawTunnel },
} satisfies Drawings;

// Across her way at head height, its underside at `y`, and standing on the
// ground: a log slung from a timber frame, a pipe that goes up and over, a
// roadworks height bar on chains from a steel one, bunting between two poles,
// a tree with a branch out over the way. Nothing hangs from the sky. Over a
// bus the same thing stands at the roadside, and the bus drives in front of
// its legs.
type Beam = Of<'beam'>;
const BEAMS = [drawLog, drawPipe, drawHeightBar, drawBunting, drawBough];
function drawBeam(frame: Frame, l: Level, x: number, prop: Beam) {
  BEAMS[prop.skin % BEAMS.length](frame, x, prop, l.time);
}

// The frame a log or a height bar is slung from: where its posts stand and how
// high it is. What is slung sways a pixel either way; the frame does not.
function drawSlingFrame(frame: Frame, x0: number, { w, y }: Beam, base: Rgb, lit: Rgb) {
  const near = x0 - 6, far = x0 + w + 4, head = y - 24;
  post(frame, near, head, BASE, 2, base, lit);
  post(frame, far, head, BASE, 2, base, lit);
  boxed(frame, near - 3, head - 3, far + 5, head + 1, base);
  fillRect(frame, near - 2, head - 2, far + 4, head - 1, lit);
  return { near, far, head };
}
const swayed = (x0: number, skin: number, time: number) => x0 + Math.round(Math.sin(time * 1.7 + skin) * 1.2);

function drawLog(frame: Frame, x0: number, prop: Beam, time: number) {
  const { w, y } = prop, x = swayed(x0, prop.skin, time), right = x + w;
  const { head } = drawSlingFrame(frame, x0, prop, P.wood, P.oak);
  for (const rope of [x + 3, right - 4]) fillRect(frame, rope, head + 1, rope + 1, y - 7, P.tan);
  fillRect(frame, x, y - 8, right, y, P.ink);
  fillRect(frame, x + 1, y - 7, right - 1, y - 1, P.wood);
  fillRect(frame, x + 1, y - 7, right - 1, y - 6, P.oak);
  for (let u = 5; u < w - 3; u += 7) fillRect(frame, x + u, y - 4, x + u + 3, y - 3, P.bark);
  fillEllipse(frame, right - 1, y - 4, 2, 3, P.oak);
  setPixel(frame, right - 1, y - 4, P.bark);
}

// One pipe, up out of the ground, across and down again, with a valve on top.
function drawPipe(frame: Frame, x0: number, { w, y }: Beam) {
  const legs = [x0 - 8, x0 + w + 2];
  for (const leg of legs) {
    boxed(frame, leg, y - 8, leg + 6, BASE, P.grey);
    fillRect(frame, leg + 1, y - 7, leg + 2, BASE, P.silver);
    fillRect(frame, leg + 4, y - 7, leg + 5, BASE, P.slate);
    boxed(frame, leg - 1, BASE - 4, leg + 7, BASE, P.slate);
  }
  boxed(frame, legs[0], y - 8, legs[1] + 6, y, P.grey);
  fillRect(frame, legs[0] + 1, y - 7, legs[1] + 5, y - 6, P.silver);
  fillRect(frame, legs[0] + 5, y - 2, legs[1] + 1, y - 1, P.slate);
  for (const leg of legs) fillRect(frame, leg + 2, y - 2, leg + 4, y + 1, P.grey);
  fillRect(frame, legs[0] + 1, y - 2, legs[0] + 2, y + 1, P.silver);
  fillRect(frame, legs[1] + 4, y - 6, legs[1] + 5, y + 1, P.slate);
  for (const collar of [x0 - 1, x0 + w - 1]) boxed(frame, collar, y - 9, collar + 3, y + 1, P.slate);
  const valve = x0 + Math.floor(w / 2);
  fillRect(frame, valve, y - 11, valve + 1, y - 8, P.ink);
  boxed(frame, valve - 3, y - 13, valve + 4, y - 10, P.red);
}

function drawHeightBar(frame: Frame, x0: number, prop: Beam, time: number) {
  const { w, y } = prop, x = swayed(x0, prop.skin, time), right = x + w;
  const { near, far, head } = drawSlingFrame(frame, x0, prop, P.slate, P.grey);
  for (const chain of [x + 2, right - 3]) for (let cy = head + 1; cy < y - 9; cy++) setPixel(frame, chain, cy, (cy - head) % 2 ? P.silver : P.slate);
  fillRect(frame, x, y - 9, right, y, P.ink);
  for (let u = 1; u < w - 1; u++) for (let v = 1; v < 8; v++) setPixel(frame, x + u, y - 9 + v, mod(u + v, 8) < 4 ? P.yellow : P.ink);
  // A warning lamp at each end of the frame, one and then the other.
  const lit = Math.floor(time * 2.5) % 2;
  for (const [lamp, on] of [[near - 1, lit === 0], [far - 1, lit === 1]] as const) boxed(frame, lamp, head - 7, lamp + 4, head - 3, on ? P.orange : P.wine);
}

// A string of flags between two striped poles.
function drawBunting(frame: Frame, x: number, { w, y, skin }: Beam, time: number) {
  const string = y - 9, poles = [x - 5, x + w + 2];
  for (const pole of poles) {
    post(frame, pole, string - 4, BASE, 2, P.white, P.white);
    for (let cy = string - 2; cy < BASE - 2; cy += 6) fillRect(frame, pole, cy, pole + 2, cy + 3, P.red);
    boxed(frame, pole - 1, string - 8, pole + 3, string - 4, P.yellow);
  }
  drawLine(frame, poles[0] + 2, string, poles[1] - 1, string, P.ink);
  const flags = [P.red, P.yellow, P.azure, P.leaf, P.pink];
  for (let u = 0, flag = 0; u + 5 <= w; u += 6, flag++) {
    for (let v = 0; v < 8; v++) {
      // Each flag flutters on its own beat, its tip swinging.
      const half = Math.max(0, 2 - Math.floor(v / 3)), flutter = v > 4 && Math.floor(time * 6 + flag) % 2 ? 1 : 0;
      fillRect(frame, x + u + 2 - half + flutter, string + 1 + v, x + u + 3 + half + flutter, string + 2 + v, flags[(flag + skin) % flags.length]);
    }
  }
}

// A tree at the side of the way, and its lowest bough out over her head:
// one crown of leaves in three tones, a limb off the trunk, and the bough
// a mass of the same leaves, never a string of them.
function drawBough(frame: Frame, x: number, { w, y, skin }: Beam, time: number) {
  const [dim, leaf, lit] = skin % 2 ? [P.forest, P.green, P.leaf] : [P.wine, P.orange, P.amber];
  const trunk = x - 18, fork = y - 15, middle = trunk + 2.5;
  const foliage = (blobs: ReadonlyArray<readonly [number, number, number, number]>) => {
    for (const [cx, cy, rx, ry] of blobs) fillEllipse(frame, cx, cy, rx + 1, ry + 1, P.ink);
    for (const [cx, cy, rx, ry] of blobs) fillEllipse(frame, cx, cy, rx, ry, dim);
    for (const [cx, cy, rx, ry] of blobs) fillEllipse(frame, cx - 0.5, cy - 1, rx - 0.5, ry - 1, leaf);
    for (const [cx, cy, rx, ry] of blobs) fillEllipse(frame, cx - rx * 0.3, cy - ry * 0.4, rx * 0.4, ry * 0.3, lit);
  };
  post(frame, trunk, y - 28, BASE, 5, P.wood, P.oak);
  fillRect(frame, trunk + 3, y - 28, trunk + 5, BASE, P.bark);
  for (let cy = y - 4; cy < BASE - 6; cy += 9) fillRect(frame, trunk + 1, cy, trunk + 3, cy + 1, P.bark);
  boxed(frame, trunk - 3, BASE - 3, trunk + 8, BASE, P.wood);
  fillRect(frame, trunk + 4, BASE - 2, trunk + 7, BASE - 1, P.bark);
  // The limb, thick where it leaves the trunk, down into the bough.
  const out = x + 3 - (trunk + 5);
  for (let u = 0; u <= out; u++) {
    const ly = fork + Math.round(u * 7 / out), thick = u < out / 2 ? 3 : 2;
    fillRect(frame, trunk + 5 + u, ly - 1, trunk + 6 + u, ly + thick + 1, P.ink);
    fillRect(frame, trunk + 5 + u, ly, trunk + 6 + u, ly + thick, P.wood);
    setPixel(frame, trunk + 5 + u, ly + thick - 1, P.bark);
  }
  foliage([[middle, y - 39, 13, 9], [middle - 11, y - 32, 8, 7], [middle + 12, y - 33, 9, 7], [middle + 1, y - 28, 13, 6]]);
  // The bough: a few rounds of leaves run together, stirring one at a time.
  const rounds: [number, number, number, number][] = [];
  for (let u = 1, round = 0; u < w + 4; u += 6, round++) {
    rounds.push([x + u + (Math.floor(time * 2.5 + round) % 4 === 0 ? 1 : 0), y - (round % 2 ? 6.5 : 5.5), round % 2 ? 6 : 5, round % 2 ? 5 : 4]);
  }
  foliage(rounds);
}

// A low roof over a stretch of ground, dashed through, cut away along its near
// side so she is seen inside: a hollow log with moss and a toadstool on it, a
// concrete culvert with a collar at each end, a hedge clipped into a tunnel.
const TUNNELS: ReadonlyArray<readonly [Rgb, Rgb, Rgb, Rgb]> = [
  [P.bark, P.wood, P.oak, P.bark],
  [P.slate, P.grey, P.silver, P.night],
  [P.forest, P.green, P.leaf, P.forest],
];
function drawTunnel(frame: Frame, l: Level, x: number, prop: Of<'tunnel'>) {
  const time = l.time, kind = prop.skin % TUNNELS.length, [shade, base, light, inside] = TUNNELS[kind], w = prop.w, right = x + w;
  const roof = BASE - 34, under = BASE - 17, wall = kind === 1 ? 5 : 4;
  // The hedge's top is clipped into a row of rounds; the others have their corners off.
  if (kind === 2) for (let u = 5; u < w; u += 10) fillEllipse(frame, Math.min(x + u, right - 5), roof + 4, 7, 7, P.ink);
  fillRect(frame, x + 2, roof - 1, right - 2, roof, P.ink);
  fillRect(frame, x - 1, roof + 2, right + 1, BASE, P.ink);
  fillRect(frame, x, roof + 1, right, BASE, P.ink);
  fillRect(frame, x + 1, roof, right - 1, roof + 1, P.ink);
  // Inside, and the roof over it.
  fillRect(frame, x + wall, under, right - wall, BASE, inside);
  fillRect(frame, x, roof + 2, right, under - 1, base);
  fillRect(frame, x + 2, roof, right - 2, roof + 1, light);
  fillRect(frame, x + 1, roof + 1, right - 1, roof + 3, light);
  fillRect(frame, x, under - 4, right, under - 1, shade);
  // Its two ends, which are its walls, and the mouth rounded at each.
  for (const end of [x, right - wall]) {
    fillRect(frame, end, roof + 3, end + wall, BASE, base);
    fillRect(frame, end, roof + 3, end + 1, BASE, light);
    fillRect(frame, end + wall - 1, under - 1, end + wall, BASE, shade);
  }
  for (const [corner, way] of [[x + wall, 1], [right - wall - 1, -1]] as const) {
    fillRect(frame, Math.min(corner, corner + way), under - 1, Math.max(corner, corner + way) + 1, under, P.ink);
    setPixel(frame, corner, under, P.ink);
  }
  fillRect(frame, x + wall, under - 1, right - wall, under, P.ink);
  if (kind === 0) {
    // Bark in broken lines, a knot, moss along the top and a toadstool in it.
    for (let u = 6; u < w - 8; u += 9) fillRect(frame, x + u, roof + 5 + (u % 2) * 4, x + u + 5, roof + 6 + (u % 2) * 4, shade);
    const knot = x + Math.round(w * 0.62);
    fillEllipse(frame, knot, roof + 8, 3, 3, shade);
    fillEllipse(frame, knot, roof + 8, 1.5, 1.5, base);
    for (let u = 8; u < w - 12; u += 27) {
      fillRect(frame, x + u, roof - 1, x + u + 11, roof + 1, P.leaf);
      fillRect(frame, x + u + 1, roof + 1, x + u + 9, roof + 2, P.green);
      setPixel(frame, x + u + 3, roof - 2, P.leaf);
    }
    const cap = x + Math.round(w * 0.3);
    fillRect(frame, cap + 1, roof - 4, cap + 3, roof - 1, P.white);
    boxed(frame, cap - 2, roof - 8, cap + 6, roof - 3, P.red);
    setPixel(frame, cap, roof - 6, P.white);
    setPixel(frame, cap + 3, roof - 7, P.white);
  } else if (kind === 1) {
    // Cast in lengths, a collar at each end, a stain under one of the joints.
    for (let u = 22; u < w - 12; u += 22) fillRect(frame, x + u, roof + 1, x + u + 1, under - 1, shade);
    for (const collar of [x - 2, right - 5]) {
      boxed(frame, collar, roof - 3, collar + 7, BASE, base);
      fillRect(frame, collar + 1, roof - 2, collar + 2, BASE, light);
      fillRect(frame, collar + 5, roof - 2, collar + 6, BASE, shade);
    }
    for (let k = 0; k < 4; k++) setPixel(frame, x + 23 + (k % 2), roof + 4 + k * 2, P.slate);
    for (let u = 12; u < w - 10; u += 14) setPixel(frame, x + u, under + 3 + (u % 3) * 4, P.plum);
  } else {
    // Leaves catching the light, and a flower here and there.
    for (let u = 2; u < w - 2; u++) {
      const at = rnd(u * 13 + prop.skin);
      if (at < 0.3) setPixel(frame, x + u, roof - 1 + Math.floor(at * 40), at < 0.06 ? P.lime : light);
      else if (at > 0.94) setPixel(frame, x + u, roof + 2 + Math.floor((at - 0.94) * 150), u % 2 ? P.pink : P.white);
    }
  }
  // Water drips from the roof inside.
  const age = mod(time * 0.8 + prop.skin / 7, 1), drip = x + 10 + (prop.skin % Math.max(1, prop.w - 20));
  if (age < 0.6) setPixel(frame, drip, under + Math.round(age * age * 46), P.sky);
  else if (age < 0.7) { setPixel(frame, drip - 1, BASE - 1, P.sky); setPixel(frame, drip + 1, BASE - 1, P.sky); }
}
