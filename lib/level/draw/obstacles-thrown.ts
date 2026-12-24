// What throws her: a spring, a cannon, barrels, a seesaw, steam, a pogo stick.

import { mod } from './maths';
import type { Drawings, Of } from './painter';
import { PAINT, paintOf } from './paints';
import { boxed, puff, thick } from './shapes';
import { BASE, HUD_HEIGHT, seesawHeight, type Level } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const THROWN = {
  spring: { street: drawSpring },
  // The cannon. She goes into it behind it: level.ts draws it again over her.
  barrel: { street: drawCannon },
  seesaw: { street: drawSeesaw },
  blaster: { street: drawBlaster },
  vent: { street: drawVent },
  pogo: { street: drawPogo },
} satisfies Drawings;

// It shoots up as she leaves it and wobbles down again.
function drawSpring(frame: Frame, l: Level, x: number, prop: Of<'spring'>) {
  const after = l.x - prop.x;
  const sprung = after > 0 && after < 60 ? Math.max(0, Math.round((4 * Math.cos(after / 4) + 1) * (1 - after / 60))) : 0;
  boxed(frame, x - 7, prop.y - 3, x + 7, prop.y, P.slate);
  for (let coil = 0; coil < 2 + sprung / 2; coil++) {
    fillRect(frame, x - 4 + (coil % 2) * 2, prop.y - 4 - coil * 2, x + 3 + (coil % 2) * 2, prop.y - 3 - coil * 2, P.silver);
    fillRect(frame, x - 4 + (coil % 2) * 2, prop.y - 5 - coil * 2, x + 3 + (coil % 2) * 2, prop.y - 4 - coil * 2, P.slate);
  }
  boxed(frame, x - 8, prop.y - 8 - sprung, x + 8, prop.y - 4 - sprung, P.red);
  fillRect(frame, x - 7, prop.y - 7 - sprung, x + 7, prop.y - 6 - sprung, P.blush);
}

// A circus cannon, leaning the way it throws her: a blue barrel with brass
// bands and a red mouth on a wooden carriage, its fuse alight while she is
// inside, and smoke at its mouth as she leaves.
function drawCannon(frame: Frame, l: Level, x: number, prop: Of<'barrel'>) {
  const away = l.x - prop.x, fired = l.jump?.pose === 'spin' && away < 30 && l.holdLeft <= 0, loaded = l.hidden && l.holdLeft > 0 && Math.abs(away) < 1;
  // It kicks back as it fires.
  const kick = fired && away < 10 ? 1 : 0;
  boxed(frame, x - 16, BASE - 8, x + 3, BASE - 2, P.wood);
  fillRect(frame, x - 15, BASE - 7, x + 2, BASE - 6, P.oak);
  fillRect(frame, x - 16, BASE - 2, x - 12, BASE, P.ink);
  for (let h = 5; h <= 31; h++) {
    const y = BASE - 1 - h + kick, left = x - 8 + Math.floor((h - 5) / 2) - kick;
    const inset = h === 5 ? 2 : h === 6 ? 1 : 0, flare = h >= 27 ? 1 : 0, lo = left + inset - flare, hi = left + 12 - inset + flare;
    fillRect(frame, lo - 1, y, hi + 1, y + 1, P.ink);
    if (h === 5 || h === 31) continue;
    const paint = PAINT[(prop.paint + 2) % PAINT.length], mouth = PAINT[(prop.paint + 3) % PAINT.length];
    const [lit, body, dim] = h >= 27 ? [mouth[1], mouth[2], mouth[3]] : h === 9 || h === 10 || h === 19 || h === 20 ? [P.cream, P.yellow, P.amber] : [paint[1], paint[2], paint[3]];
    fillRect(frame, lo, y, hi, y + 1, body);
    fillRect(frame, lo, y, lo + 2, y + 1, lit);
    fillRect(frame, hi - 3, y, hi, y + 1, dim);
    // The dark of its mouth, and a star on its side.
    if (h === 30) fillRect(frame, lo + 2, y, hi - 2, y + 1, P.ink);
    if (h === 14 || h === 16) setPixel(frame, left + 5, y, P.yellow);
    if (h === 15) fillRect(frame, left + 4, y, left + 7, y + 1, P.yellow);
  }
  // The wheel, in front of the barrel.
  const wheel = x - 4, axle = BASE - 6;
  fillEllipse(frame, wheel, axle, 6, 6, P.ink);
  fillEllipse(frame, wheel, axle, 5, 5, P.oak);
  fillEllipse(frame, wheel, axle, 3.5, 3.5, P.bark);
  fillRect(frame, wheel - 4, axle - 1, wheel + 4, axle + 1, P.oak);
  fillRect(frame, wheel - 1, axle - 4, wheel + 1, axle + 4, P.oak);
  fillRect(frame, wheel - 1, axle - 1, wheel + 1, axle + 1, P.silver);
  // The fuse at its breech, and the spark on it.
  for (const [dx, dy] of [[-10, -10], [-11, -11], [-11, -12]] as const) setPixel(frame, x + dx - kick, BASE + dy + kick, P.tan);
  if (loaded) {
    const spark = Math.floor(l.time * 14) % 2, sx = x - 11, sy = BASE - 14;
    setPixel(frame, sx, sy, P.white);
    for (const [dx, dy] of spark ? [[1, 0], [-1, 0], [0, 1], [0, -1]] as const : [[1, 1], [-1, -1], [1, -1], [-1, 1]] as const) setPixel(frame, sx + dx * (1 + spark), sy + dy * (1 + spark), spark ? P.yellow : P.orange);
  }
  if (fired) {
    const mx = x + 12, my = BASE - 35;
    if (away < 8) { fillEllipse(frame, mx, my, 6, 6, P.yellow); fillEllipse(frame, mx, my, 3, 3, P.cream); }
    fillEllipse(frame, mx + 5 + Math.round(away / 4), my - 2 - Math.round(away / 5), 6, 4, P.white);
    fillEllipse(frame, mx - 5, my + 2 - Math.round(away / 6), 4, 3, P.silver);
  }
}

// A seesaw: down at her end until the sack lands on the other, and then up.
function drawSeesaw(frame: Frame, l: Level, x: number, prop: Of<'seesaw'>) {
  const holdAt = prop.x - 20, waiting = l.x === holdAt && l.holdLeft > 0, thrown = l.x > holdAt || (l.x === holdAt && l.holdLeft <= 0);
  const fall = waiting ? 1 - l.holdLeft / prop.seconds : thrown ? 1 : 0;
  const left = Math.round(seesawHeight(waiting ? l.holdLeft : thrown ? 0 : prop.seconds)), right = 2 * (BASE - 12) - left;
  fillRect(frame, x - 6, BASE - 12, x + 7, BASE, P.ink);
  const [, light, body] = paintOf(prop.paint);
  for (let row = 0; row < 11; row++) fillRect(frame, x - 5 + Math.floor(row / 2), BASE - 1 - row, x + 6 - Math.floor(row / 2), BASE - row, row % 3 ? body : light);
  thick(frame, x - 25, left - 1, x + 23, right - 1, 3, P.ink);
  thick(frame, x - 24, left, x + 22, right, 2, P.wood);
  drawLine(frame, x - 24, left, x + 23, right, P.tan);
  if (fall > 0) {
    const sy = Math.round(HUD_HEIGHT - 10 + (right - 12 - HUD_HEIGHT + 10) * Math.min(1, (fall * prop.seconds / (prop.seconds - 0.16)) ** 2));
    fillEllipse(frame, x + 18, sy + 6, 7, 6, P.ink);
    fillEllipse(frame, x + 18, sy + 6, 6, 5, P.tan);
    fillRect(frame, x + 16, sy - 2, x + 21, sy + 1, P.oak);
    fillRect(frame, x + 14, sy + 4, x + 23, sy + 9, P.oak);
    fillRect(frame, x + 15, sy + 5, x + 22, sy + 8, P.cream);
    setPixel(frame, x + 17, sy + 6, P.ink); setPixel(frame, x + 20, sy + 6, P.ink);
  }
}

// A barrel she is fired from, turned to where it fires her.
function drawBlaster(frame: Frame, l: Level, x: number, prop: Of<'blaster'>) {
  const loaded = l.hidden && Math.abs(l.x - prop.x) < 1;
  const aim = prop.aim + (prop.y < BASE && !loaded ? Math.sin(l.time * 2.5) * 0.15 : 0);
  const ax = Math.sin(aim), ay = -Math.cos(aim), cx = x, cy = prop.y - 11, [, light, body, shade] = paintOf(prop.paint);
  for (let s = -10; s <= 10; s++) {
    const edge = Math.abs(s) >= 9, band = Math.abs(s) === 5 || Math.abs(s) === 6;
    for (let w = -8; w <= 8; w++) {
      const colour = edge || Math.abs(w) === 8 ? P.ink : band ? P.silver : w < -4 ? light : w > 4 ? shade : body;
      const px = Math.round(cx + ax * s - ay * w), py = Math.round(cy + ay * s + ax * w);
      fillRect(frame, px, py, px + 2, py + 2, colour);
    }
  }
  const mx = Math.round(cx + ax * 10), my = Math.round(cy + ay * 10);
  fillEllipse(frame, mx, my, 5, 5, P.ink);
  // A star on its side, and a puff from its mouth as she leaves it.
  setPixel(frame, Math.round(cx - ay * 2), Math.round(cy + ax * 2), P.yellow);
  if (l.jump?.pose === 'spin' && l.jump.x0 === prop.x && l.x - prop.x < 30 && l.holdLeft <= 0) {
    puff(frame, mx + Math.round(ax * 6), my + Math.round(ay * 6), 4, P.white, P.silver);
  }
  if (loaded && Math.floor(l.time * 8) % 2) setPixel(frame, mx, my, P.amber);
}

// A grate in the ground, steaming: a wisp before she gets there and a burst
// once she is safely past; the last one blows her up onto the ledge.
function drawVent(frame: Frame, l: Level, x: number, prop: Of<'vent'>) {
  fillRect(frame, x - 9, BASE - 1, x + 9, BASE + 3, P.ink);
  for (let u = -7; u < 8; u += 3) fillRect(frame, x + u, BASE - 1, x + u + 2, BASE + 2, P.grey);
  const d = l.x - prop.x, blowing = prop.lift ? d > -14 && d < 30 : d > 18 && d < 80;
  const height = blowing ? (prop.lift ? 64 : Math.min(48, (d - 18) * 3)) : 8;
  for (let k = 0; k < 6; k++) {
    const rise = mod(l.time * (blowing ? 70 : 14) + k * height / 6, height), r = blowing ? 3 + Math.round(rise / 16) : 1 + Math.round(rise / 6);
    puff(frame, x + Math.round(Math.sin(l.time * 4 + k) * 2), BASE - 3 - rise, r, rise / height < 0.6 ? P.white : P.silver, P.silver);
  }
}

// A pogo stick: standing where she picks it up, and lying where she leaves it.
function drawPogo(frame: Frame, l: Level, x: number, prop: Of<'pogo'>) {
  const grip = paintOf(prop.paint)[1];
  const draw = (sx: number, sy: number, lying: boolean) => {
    if (lying) {
      fillRect(frame, sx - 13, sy - 3, sx + 13, sy, P.ink);
      fillRect(frame, sx - 12, sy - 2, sx + 12, sy - 1, P.slate);
      fillRect(frame, sx + 6, sy - 3, sx + 10, sy, P.silver);
      fillRect(frame, sx - 13, sy - 5, sx - 11, sy, grip);
      return;
    }
    fillRect(frame, sx - 1, sy - 26, sx + 2, sy, P.ink);
    setPixel(frame, sx, sy - 25, P.slate);
    fillRect(frame, sx, sy - 25, sx + 1, sy - 1, P.slate);
    fillRect(frame, sx - 4, sy - 22, sx + 5, sy - 20, grip);
    for (let y = sy - 8; y < sy - 2; y += 2) fillRect(frame, sx - 1, y, sx + 2, y + 1, P.silver);
  };
  if (l.x < prop.x) draw(x, BASE, false);
  else if (l.x > prop.x + prop.w) draw(x + prop.w + 14, BASE, true);
}
