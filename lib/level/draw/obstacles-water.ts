// What takes her over the water: a rope, a swim, a drawbridge, and stepping
// stones of every kind (toadstools, a felled tree, neon letters, swans).

import { PAWS_X, PAWS_Y } from './hero-stance';
import { between, mod } from './maths';
import type { At, Drawings, Of } from './painter';
import { coursed, materialOf, paintOf } from './paints';
import { BASE, WATER_TOP, type Level } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, FONT_TEXT, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const WATER = {
  swing: { street: drawSwing },
  pool: { street: drawPool },
  drawbridge: { street: drawDrawbridge },
  toadstool: { street: drawToadstool },
  timber: { street: drawTimber },
  neon: { street: drawNeon },
  swan: { street: drawSwan },
} satisfies Drawings;

// A rope from a timber over the water: to her paws while she swings on it,
// swinging to meet her before, and swinging on, slower, after she lets go.
function drawSwing(frame: Frame, l: Level, x: number, prop: Of<'swing'>, at: At, hx: number) {
  if (prop.bar) {
    for (const post of [x - 14, x + prop.bar + 14]) {
      fillRect(frame, post - 2, prop.y - 4, post + 3, WATER_TOP + 2, P.ink);
      fillRect(frame, post - 1, prop.y - 3, post + 2, WATER_TOP + 2, P.wood);
      fillRect(frame, post - 1, prop.y - 3, post, WATER_TOP + 2, P.oak);
    }
    const [, light, body, shade] = paintOf(prop.paint);
    fillRect(frame, x - 18, prop.y - 6, x + prop.bar + 19, prop.y + 1, P.ink);
    fillRect(frame, x - 17, prop.y - 5, x + prop.bar + 18, prop.y, body);
    fillRect(frame, x - 17, prop.y - 5, x + prop.bar + 18, prop.y - 4, light);
    fillRect(frame, x - 17, prop.y - 1, x + prop.bar + 18, prop.y, shade);
  }
  const on = l.pose === 'rope' && Math.abs(l.x - prop.x) <= prop.reach;
  let ex: number, ey: number;
  if (on) {
    ex = hx + PAWS_X + 1;
    ey = Math.round(l.y) - PAWS_Y;
  } else {
    const wide = Math.asin(Math.min(1, prop.reach / prop.length)), d = l.x < prop.x ? prop.x - prop.reach - l.x : l.x - prop.x - prop.reach;
    const angle = l.x < prop.x ? -wide * Math.cos(d / 10) : wide * Math.cos(d / 12) * Math.max(0, 1 - d / 140);
    ex = x + Math.round(prop.length * Math.sin(angle));
    ey = prop.y + Math.round(prop.length * Math.cos(angle));
  }
  drawLine(frame, x, prop.y, ex, ey, P.oak);
  drawLine(frame, x + 1, prop.y, ex + 1, ey, P.tan);
  fillRect(frame, x - 1, prop.y - 1, x + 3, prop.y + 2, P.slate);
  if (!on) fillRect(frame, ex - 1, ey - 1, ex + 2, ey + 2, P.wood);
}

// Reeds at the banks and lily pads drifting on the water she swims.
function drawPool(frame: Frame, l: Level, x: number, prop: Of<'pool'>) {
  const t = l.time;
  for (const bank of [x + 2, x + prop.w - 6]) {
    for (let r = 0; r < 4; r++) {
      const rx = bank + r * 2, tall = 10 + (r * 5) % 7, sway = Math.floor(t * 1.5 + r) % 2;
      drawLine(frame, rx, WATER_TOP, rx + sway, WATER_TOP - tall, P.green);
      fillRect(frame, rx + sway, WATER_TOP - tall - 3, rx + sway + 2, WATER_TOP - tall + 1, P.bark);
    }
  }
  const [glint, flower] = paintOf(prop.paint);
  for (let u = 22 + prop.paint * 3, pad = 0; u < prop.w - 14; u += 26 + (pad * 7) % 13, pad++) {
    const px = x + u + Math.round(Math.sin(t * 0.7 + u) * 3);
    fillEllipse(frame, px, WATER_TOP, 5, 1.5, P.green);
    setPixel(frame, px + 2, WATER_TOP, P.leaf);
    if ((pad + prop.paint) % 2) { setPixel(frame, px - 1, WATER_TOP - 2, flower); setPixel(frame, px - 2, WATER_TOP - 1, flower); setPixel(frame, px, WATER_TOP - 1, glint); }
  }
}

// A moat, a gatehouse, and its bridge let down on chains as she comes.
function drawDrawbridge(frame: Frame, l: Level, x: number, prop: Of<'drawbridge'>) {
  const hinge = x + prop.w, top = BASE - 56;
  const material = materialOf(prop.tint), [flagLit, flag] = paintOf(prop.paint);
  fillRect(frame, hinge - 1, top - 1, hinge + 31, BASE, P.ink);
  coursed(frame, hinge, top, hinge + 30, BASE, material, 6, 10);
  for (let u = 0; u < 30; u += 8) {
    fillRect(frame, hinge + u - 1, top - 6, hinge + u + 5, top, P.ink);
    fillRect(frame, hinge + u, top - 5, hinge + u + 4, top, material[1]);
    fillRect(frame, hinge + u, top - 5, hinge + u + 4, top - 4, material[0]);
  }
  fillRect(frame, hinge + 5, BASE - 31, hinge + 25, BASE, P.ink);
  fillEllipse(frame, hinge + 15, BASE - 30, 9, 6, P.ink);
  fillRect(frame, hinge + 6, BASE - 30, hinge + 24, BASE, P.night);
  fillEllipse(frame, hinge + 15, BASE - 30, 8, 5, P.night);
  for (let u = 8; u < 24; u += 4) fillRect(frame, hinge + u, BASE - 36 + 26 * lowered(l, prop), hinge + u + 1, BASE - 36 + 26 * lowered(l, prop) + 6, P.slate);
  drawLine(frame, hinge + 15, top - 6, hinge + 15, top - 22, P.oak);
  fillRect(frame, hinge + 16, top - 22, hinge + 24, top - 17, flag);
  fillRect(frame, hinge + 16, top - 22, hinge + 24, top - 21, flagLit);
  setPixel(frame, hinge + 24 - Math.floor(l.time * 4) % 2, top - 17, flag);
  const down = lowered(l, prop), angle = Math.PI / 2 * (1 - down);
  const ex = hinge - prop.w * Math.cos(angle), ey = BASE - prop.w * Math.sin(angle);
  // Its outline first and its planks over it, so no plank's edge covers the next.
  for (let pass = 0; pass < 2; pass++) for (let k = 0; k <= prop.w; k++) {
    const px = Math.round(hinge + (ex - hinge) * k / prop.w), py = Math.round(BASE + (ey - BASE) * k / prop.w);
    if (!pass) fillRect(frame, px - 1, py - 1, px + 2, py + 5, P.ink);
    else {
      fillRect(frame, px, py, px + 1, py + 4, k % 7 === 0 ? P.oak : P.wood);
      setPixel(frame, px, py, P.tan);
    }
  }
  for (let k = 0; k < 12; k++) {
    const px = Math.round(hinge + 2 + (ex - hinge - 2) * k / 12), py = Math.round(top + 4 + (ey - top - 4) * k / 12);
    setPixel(frame, px, py, k % 2 ? P.slate : P.silver);
  }
}
// How far down the bridge is: all the way by the time she is a stride short of it.
const lowered = (l: Level, prop: Of<'drawbridge'>) => between((l.x - (prop.x - 102)) / 90, 0, 1) ** 2;

// A toadstool standing in the stream, squashing as she lands on it.
function drawToadstool(frame: Frame, l: Level, x: number, prop: Of<'toadstool'>) {
  const squash = Math.abs(l.x - prop.x) < 4 && l.time - l.landedAt < 0.15 ? 2 : 0, top = prop.y + squash;
  fillRect(frame, x - 4, top + 5, x + 4, WATER_TOP + 2, P.ink);
  fillRect(frame, x - 3, top + 5, x + 3, WATER_TOP + 2, P.cream);
  fillRect(frame, x - 3, top + 5, x - 1, WATER_TOP + 2, P.tan);
  fillEllipse(frame, x, top + 6, 13 + squash, 7, P.ink);
  fillEllipse(frame, x, top + 6, 12 + squash, 6, paintOf(prop.paint)[prop.paint === 4 ? 2 : 1]);
  fillRect(frame, x - 13 - squash, top + 6, x + 14 + squash, top + 9, P.ink);
  fillRect(frame, x - 11 - squash, top + 6, x + 12 + squash, top + 8, P.cream);
  for (const [dx, dy, r] of [[-6, 2, 2], [3, 1, 1.5], [8, 4, 1.5], [-1, 4, 1]] as const) fillEllipse(frame, x + dx, top + dy, r, r, P.white);
  for (let u = -9; u <= 9; u += 3) setPixel(frame, x + u, top + 7, P.tan);
}

// A tree felled across the stream by a beaver, just in time: in leaf, turned
// for autumn, or in blossom.
export const TREES = [[P.forest, P.green, P.leaf], [P.wine, P.orange, P.amber], [P.magenta, P.pink, P.petal]] as const;
function drawTimber(frame: Frame, l: Level, x: number, prop: Of<'timber'>) {
  const fall = between((l.x - (prop.x - 110)) / 100, 0, 1) ** 2, angle = fall * Math.PI / 2;
  const ux = Math.sin(angle), uy = -Math.cos(angle), nx = Math.cos(angle), ny = Math.sin(angle);
  // The trunk lies with its top along the ground once down: its thickness is to
  // the side it falls toward.
  for (let k = 0; k <= prop.w; k += 1) {
    for (let s = 0; s < 7; s++) {
      const px = Math.round(x + ux * k + nx * (s - (fall < 1 ? 3 : 0))), py = Math.round(BASE + uy * k + ny * (s - (fall < 1 ? 3 : 0)));
      fillRect(frame, px, py, px + 2, py + 1, s === 0 || s === 6 ? P.ink : s === 1 ? P.oak : (k + s) % 9 === 0 ? P.wood : P.bark);
    }
  }
  const tx = x + ux * prop.w, ty = BASE + uy * prop.w;
  const [deep, leaf, lit] = TREES[mod(prop.paint, TREES.length)];
  for (const [dx, dy, r, colour] of [[0, 0, 11, deep], [-5, -4, 8, leaf], [4, -2, 7, leaf], [-1, -6, 5, lit]] as const) {
    fillEllipse(frame, tx + dx * (1 - fall) + dy * -fall * 0.5, ty + dy * (1 - fall) + 4 * fall, r, r * (1 - fall * 0.4), colour);
  }
  fillRect(frame, x - 4, BASE - 5, x + 4, BASE, P.ink);
  fillRect(frame, x - 3, BASE - 4, x + 3, BASE, P.oak);
  fillRect(frame, x - 3, BASE - 4, x + 3, BASE - 3, P.tan);
  // The beaver, at the stump: gnawing, and then pleased with itself.
  const bx = x - 14, gnaw = fall < 0.05 && Math.floor(l.time * 8) % 2;
  fillEllipse(frame, bx, BASE - 5, 6, 5, P.ink);
  fillEllipse(frame, bx, BASE - 5, 5, 4, P.bark);
  fillEllipse(frame, bx - 7, BASE - 2, 4, 2, P.wood);
  fillEllipse(frame, bx + 5, BASE - 8 + (gnaw ? 1 : 0), 3, 3, P.bark);
  setPixel(frame, bx + 6, BASE - 9 + (gnaw ? 1 : 0), P.ink);
  fillRect(frame, bx + 7, BASE - 6 + (gnaw ? 1 : 0), bx + 9, BASE - 4 + (gnaw ? 1 : 0), P.white);
  if (gnaw) { setPixel(frame, bx + 11, BASE - 10, P.tan); setPixel(frame, bx + 13, BASE - 7, P.oak); }
}

// A letter of a neon sign, lit once she has landed on it: grey glass tubes
// in a dark box when off, and when on, the tube's colour with a hot core and
// a glow round it in the box.
const NEON = [P.pink, P.azure, P.lime] as const, NEON_CORE = [P.petal, P.ice, P.cream] as const, NEON_GLOW = [P.wine, P.blue, P.green] as const;
function drawNeon(frame: Frame, l: Level, x: number, prop: Of<'neon'>) {
  const lit = l.x >= prop.x - 1 || (Math.floor(l.time * 3 + prop.skin * 7) % 11 === 0), skin = prop.skin % 3;
  // The pole, and the bracket it holds the box by.
  fillRect(frame, x - 2, prop.y + 21, x + 3, WATER_TOP + 2, P.ink);
  fillRect(frame, x - 1, prop.y + 21, x + 2, WATER_TOP + 2, P.slate);
  fillRect(frame, x - 1, prop.y + 21, x, WATER_TOP + 2, P.grey);
  fillRect(frame, x - 5, prop.y + 22, x + 6, prop.y + 25, P.ink);
  fillRect(frame, x - 4, prop.y + 23, x + 5, prop.y + 24, P.grey);
  // The box: a steel frame lit along its top, and dark inside.
  fillRect(frame, x - 9, prop.y - 1, x + 9, prop.y + 23, P.ink);
  fillRect(frame, x - 8, prop.y, x + 8, prop.y + 22, P.slate);
  fillRect(frame, x - 8, prop.y, x + 8, prop.y + 1, P.silver);
  fillRect(frame, x - 8, prop.y + 1, x - 7, prop.y + 22, P.grey);
  fillRect(frame, x - 7, prop.y + 2, x + 7, prop.y + 21, P.night);
  for (const [bx, by] of [[x - 7, prop.y + 1], [x + 6, prop.y + 1], [x - 7, prop.y + 21], [x + 6, prop.y + 21]] as const) setPixel(frame, bx, by, P.ink);
  const glyph = FONT_TEXT.glyphs[prop.letter] ?? FONT_TEXT.glyphs.O;
  const left = x - glyph[0].length;
  const cells = (paint: (cx: number, cy: number) => void) => glyph.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') paint(left + i * 2, prop.y + 4 + j * 2);
  });
  if (lit) cells((cx, cy) => fillRect(frame, Math.max(x - 7, cx - 1), Math.max(prop.y + 2, cy - 1), Math.min(x + 7, cx + 3), Math.min(prop.y + 21, cy + 3), NEON_GLOW[skin]));
  cells((cx, cy) => {
    fillRect(frame, cx, cy, cx + 2, cy + 2, lit ? NEON[skin] : P.plum);
    setPixel(frame, cx, cy, lit ? NEON_CORE[skin] : P.slate);
  });
  // Lit, it throws a little of its light on the water under it.
  if (lit) for (let u = -5; u <= 5; u += 2) setPixel(frame, x + u + (Math.floor(l.time * 4) % 2), WATER_TOP + 1, NEON[skin]);
}

// A swan on the water, bobbing, its back a stepping stone.
function drawSwan(frame: Frame, l: Level, x: number, prop: Of<'swan'>) {
  const dip = Math.abs(l.x - prop.x) < 4 && l.time - l.landedAt < 0.15 ? 1 : 0, bob = Math.floor(l.time * 2 + prop.x) % 2, y = prop.y + dip + bob;
  fillEllipse(frame, x - 1, y + 4, 10, 5, P.ink);
  const [feather, wing, beak] = prop.paint ? [P.night, P.plum, P.red] : [P.white, P.silver, P.orange];
  fillEllipse(frame, x - 1, y + 4, 9, 4, feather);
  fillEllipse(frame, x - 3, y + 3, 5, 2, wing);
  fillRect(frame, x - 11, y + 1, x - 8, y + 4, feather);
  fillRect(frame, x + 6, y - 7, x + 9, y + 3, P.ink);
  fillRect(frame, x + 7, y - 6, x + 8, y + 3, feather);
  fillEllipse(frame, x + 9, y - 8, 2.5, 2, feather);
  fillRect(frame, x + 11, y - 8, x + 14, y - 6, beak);
  setPixel(frame, x + 11, y - 8, P.ink);
  setPixel(frame, x + 9, y - 9, prop.paint ? P.white : P.ink);
  for (const side of [-1, 1]) setPixel(frame, x + side * (11 + Math.floor(l.time * 3) % 3), WATER_TOP, P.white);
}
