// The shapes more than one drawing is built from: an outlined box, a post, a
// line with some body to it, a puff, somebody behind glass, and light falling.

import { FOOTER_TOP, HUD_HEIGHT, LEVEL_WIDTH as W } from '@/lib/level/world';
import { fillEllipse, fillRect, setPixel, type Frame, type Rgb, type Sprite } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// The one outline everything she can touch has, round a box.
export function boxed(frame: Frame, x0: number, y0: number, x1: number, y1: number, fill: Rgb) {
  fillRect(frame, x0, y0, x1, y1, P.ink);
  fillRect(frame, x0 + 1, y0 + 1, x1 - 1, y1 - 1, fill);
}
// A post standing on `foot`, `w` across inside its outline, lit down its left.
export function post(frame: Frame, x: number, top: number, foot: number, w: number, base: Rgb, lit: Rgb) {
  fillRect(frame, x - 1, top - 1, x + w + 1, foot, P.ink);
  fillRect(frame, x, top, x + w, foot, base);
  fillRect(frame, x, top, x + 1, foot, lit);
}
// A sprite seen through a pane: only what of it is inside the pane is drawn,
// so whoever rides a bus can bob in their seat without ever being seen
// through its bodywork.
export function drawBehindGlass(frame: Frame, art: Sprite, x: number, y: number, x0: number, y0: number, x1: number, y1: number) {
  for (let j = 0; j < art.height; j++) for (let i = 0; i < art.width; i++) {
    const colour = art.pixels[j * art.width + i], px = x + i - art.originX, py = y + j - art.originY;
    if (colour && px >= x0 && px < x1 && py >= y0 && py < y1) setPixel(frame, px, py, colour);
  }
}

// A thick line, a pixel square at every step of it: what is rotated (a plank,
// a felled tree, a barrel) has no holes in it at any angle.
export function thick(frame: Frame, x0: number, y0: number, x1: number, y1: number, size: number, colour: Rgb) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / steps), y = Math.round(y0 + (y1 - y0) * i / steps);
    fillRect(frame, x, y, x + size, y + size, colour);
  }
}
// A puff of steam or smoke, round and soft at its edge.
export function puff(frame: Frame, x: number, y: number, r: number, colour: Rgb, edge: Rgb) {
  fillEllipse(frame, x, y, r + 1, r + 1, edge);
  fillEllipse(frame, x, y, r, r, colour);
}

// One step lighter up its own ramp, for every colour: light falling on a thing
// is the thing a shade lighter, and still a colour of the palette. A lamp's
// glow is made of this and never of a pattern of dots laid over the picture.
const LIGHTER = new Map<number, Rgb>(([
  [P.ink, P.night], [P.night, P.plum], [P.plum, P.purple], [P.purple, P.violet], [P.violet, P.lilac], [P.lilac, P.silver],
  [P.wine, P.magenta], [P.magenta, P.pink], [P.pink, P.blush], [P.blush, P.petal], [P.petal, P.white],
  [P.red, P.orange], [P.orange, P.amber], [P.amber, P.yellow], [P.yellow, P.cream], [P.cream, P.white],
  [P.forest, P.green], [P.green, P.leaf], [P.leaf, P.lime], [P.lime, P.cream],
  [P.navy, P.blue], [P.blue, P.azure], [P.azure, P.sky], [P.sky, P.ice], [P.ice, P.white],
  [P.tan, P.skin], [P.skin, P.cream], [P.bark, P.wood], [P.wood, P.oak], [P.oak, P.tan],
  [P.slate, P.grey], [P.grey, P.silver], [P.silver, P.white],
] as ReadonlyArray<readonly [Rgb, Rgb]>).map(([from, to]) => [(from[0] << 16) | (from[1] << 8) | from[2], to]));
export function lighten(frame: Frame, x: number, y: number) {
  if (x < 0 || x >= W || y < HUD_HEIGHT || y >= FOOTER_TOP) return;
  const at = (y * frame.width + x) * 4, to = LIGHTER.get((frame.data[at] << 16) | (frame.data[at + 1] << 8) | frame.data[at + 2]);
  if (to) setPixel(frame, x, y, to);
}
