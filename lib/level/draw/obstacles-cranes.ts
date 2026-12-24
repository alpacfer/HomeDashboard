// The building site and the quay: a crane, built once here, and what hangs
// from it, a wrecking ball, a girder she stands on, a hook she holds.

import { PAWS_X, PAWS_Y } from './hero-stance';
import { mod } from './maths';
import type { At, Drawings, Of } from './painter';
import { paintOf, rampOf, type Ramp } from './paints';
import { BASE, girderX, hookX, HUD_HEIGHT, WRECK_BALL, wreckAngle, type Level } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const CRANES = {
  wrecking: { street: drawWrecking },
  girder: { street: drawGirder },
  hook: { street: drawHook },
} satisfies Drawings;

// A crane is painted in a ramp, lit side first: the light chord, the body and the shade.
// The trolley that runs along a jib's bottom chord, on two wheels.
function trolleyAt(frame: Frame, x: number, y: number) {
  fillRect(frame, x - 5, y, x + 6, y + 4, P.ink);
  fillRect(frame, x - 4, y + 1, x + 5, y + 3, P.grey);
  fillRect(frame, x - 4, y + 1, x + 5, y + 2, P.silver);
  for (const w of [x - 3, x + 3]) setPixel(frame, w, y, P.slate);
}
// A lattice tower from `top` down to the ground at `bottom`, `x` its left
// chord: two chords, a strut every panel and a brace across it, and the sky
// through the rest. A flat strip of paint reads as a pole, not a crane.
function craneMast(frame: Frame, x: number, top: number, bottom: number, [light, body, shade]: Ramp) {
  fillRect(frame, x - 1, top, x + 1, bottom, P.ink);
  fillRect(frame, x + 7, top, x + 9, bottom, P.ink);
  fillRect(frame, x, top, x + 1, bottom, light);
  fillRect(frame, x + 1, top, x + 2, bottom, body);
  fillRect(frame, x + 6, top, x + 7, bottom, shade);
  for (let y = top + 8, panel = 0; y < bottom - 2; y += 8, panel++) {
    fillRect(frame, x + 2, y, x + 6, y + 1, P.ink);
    fillRect(frame, x + 2, y + 1, x + 6, y + 2, body);
    // The brace, one way and then the other, up the tower.
    for (let k = 0; k < 6; k++) setPixel(frame, x + 2 + (panel % 2 ? 3 - Math.floor(k * 4 / 6) : Math.floor(k * 4 / 6)), y - 6 + k, shade);
  }
  // Bolted to a block on the ground.
  fillRect(frame, x - 4, bottom - 5, x + 12, bottom, P.ink);
  fillRect(frame, x - 3, bottom - 4, x + 11, bottom, P.grey);
  fillRect(frame, x - 3, bottom - 4, x + 11, bottom - 3, P.silver);
  fillRect(frame, x - 3, bottom - 1, x + 11, bottom, P.slate);
}
// Its jib from `x0` to `x1`, a truss six pixels deep with `y` its top, the
// cab under it at the mast, the apex over the mast with its pendants out to
// the tip, and a counterweight on the short arm.
function craneJib(frame: Frame, x0: number, x1: number, y: number, mast: number, [light, body, shade]: Ramp) {
  // The apex and its pendants, behind the jib.
  const apex = y - 12;
  drawLine(frame, mast + 4, apex, x0 + 2, y, P.slate);
  drawLine(frame, mast + 4, apex, x1 - 2, y, P.slate);
  for (const side of [0, 8]) drawLine(frame, mast + side, y, mast + 4, apex, P.ink);
  fillRect(frame, mast + 3, apex - 1, mast + 6, apex + 2, P.ink);
  setPixel(frame, mast + 4, apex, light);
  fillRect(frame, x0, y, x1, y + 1, P.ink);
  fillRect(frame, x0, y + 5, x1, y + 6, P.ink);
  fillRect(frame, x0, y + 1, x1, y + 2, light);
  fillRect(frame, x0, y + 4, x1, y + 5, shade);
  for (let u = x0, k = 0; u < x1; u += 3, k++) setPixel(frame, u + 1, y + 2 + (k % 2), body);
  for (let u = x0; u < x1; u += 6) fillRect(frame, u, y + 2, u + 1, y + 4, body);
  fillRect(frame, x0 - 1, y, x0, y + 6, P.ink);
  fillRect(frame, x1, y, x1 + 1, y + 6, P.ink);
  // The counterweight, slabs of concrete on the short arm.
  fillRect(frame, x1 - 9, y + 5, x1 + 1, y + 13, P.ink);
  fillRect(frame, x1 - 8, y + 6, x1, y + 12, P.grey);
  fillRect(frame, x1 - 8, y + 6, x1, y + 7, P.silver);
  fillRect(frame, x1 - 8, y + 9, x1, y + 10, P.slate);
  // The cab, hung under the jib on the mast, a face at its window.
  fillRect(frame, mast - 4, y + 5, mast + 5, y + 15, P.ink);
  fillRect(frame, mast - 3, y + 6, mast + 4, y + 14, body);
  fillRect(frame, mast - 3, y + 6, mast + 4, y + 7, light);
  fillRect(frame, mast - 2, y + 8, mast + 3, y + 12, P.azure);
  fillRect(frame, mast - 2, y + 8, mast + 3, y + 9, P.ice);
  setPixel(frame, mast + 1, y + 10, P.skin);
  setPixel(frame, mast + 1, y + 11, P.blue);
}

// A crane's ball on its chain, swinging across her way.
function drawWrecking(frame: Frame, l: Level, x: number, prop: Of<'wrecking'>) {
  const mast = x + 56;
  craneMast(frame, mast, prop.y - 1, BASE, rampOf(prop.paint));
  craneJib(frame, x - 6, mast + 22, prop.y - 7, mast, rampOf(prop.paint));
  // The block the chain runs from.
  fillRect(frame, x - 3, prop.y - 2, x + 4, prop.y + 2, P.ink);
  fillRect(frame, x - 2, prop.y - 1, x + 3, prop.y + 1, P.slate);
  const angle = wreckAngle(l, prop), bx = x + Math.round(prop.length * Math.sin(angle)), by = prop.y + Math.round(prop.length * Math.cos(angle));
  for (let k = 0; k < prop.length - WRECK_BALL; k += 3) {
    const cx = x + Math.round(k * Math.sin(angle)), cy = prop.y + Math.round(k * Math.cos(angle));
    fillRect(frame, cx, cy, cx + 2, cy + 2, k % 6 ? P.grey : P.slate);
  }
  fillEllipse(frame, bx, by, WRECK_BALL + 1, WRECK_BALL + 1, P.ink);
  fillEllipse(frame, bx, by, WRECK_BALL, WRECK_BALL, P.slate);
  fillEllipse(frame, bx - 3, by - 3, 3, 3, P.grey);
  setPixel(frame, bx - 4, by - 4, P.silver);
}

// A girder hung from a crane, with her on it.
function drawGirder(frame: Frame, l: Level, x: number, prop: Of<'girder'>, at: At) {
  const gx = at(girderX(l, prop)), jib = HUD_HEIGHT + 10, mast = at(prop.x + prop.w + 90);
  craneMast(frame, mast, jib + 5, BASE, rampOf(prop.paint + 3));
  craneJib(frame, at(prop.x - 60), mast + 30, jib - 1, mast, rampOf(prop.paint + 3));
  const trolley = gx + 20, hook = prop.y - 14;
  trolleyAt(frame, trolley, jib + 4);
  drawLine(frame, trolley, jib + 7, trolley, hook, P.slate);
  drawLine(frame, trolley, hook, gx + 2, prop.y, P.grey);
  drawLine(frame, trolley, hook, gx + 37, prop.y, P.grey);
  fillRect(frame, trolley - 1, hook - 2, trolley + 2, hook + 1, P.ink);
  fillRect(frame, gx - 1, prop.y - 1, gx + 41, prop.y + 7, P.ink);
  const [glint, light, body, shade] = paintOf(prop.paint);
  fillRect(frame, gx, prop.y, gx + 40, prop.y + 6, body);
  fillRect(frame, gx, prop.y, gx + 40, prop.y + 1, light);
  fillRect(frame, gx, prop.y + 5, gx + 40, prop.y + 6, shade);
  for (let u = 3; u < 40; u += 5) { setPixel(frame, gx + u, prop.y + 3, shade); setPixel(frame, gx + u, prop.y + 2, glint); }
}

// A crane over the quay, and its hook: in her paws while she rides it.
function drawHook(frame: Frame, l: Level, x: number, prop: Of<'hook'>, at: At, hx: number) {
  const jib = HUD_HEIGHT + 8, mast = x + prop.w + 46;
  craneMast(frame, mast, jib + 5, BASE, rampOf(prop.paint + 1));
  craneJib(frame, x - 36, mast + 30, jib - 1, mast, rampOf(prop.paint + 1));
  const on = l.pose === 'hang' && l.x >= prop.x && l.x <= prop.x + prop.w;
  const kx = on ? hx + PAWS_X + 1 : at(hookX(l, prop)), ky = on ? Math.round(l.y) - PAWS_Y : prop.y;
  trolleyAt(frame, kx, jib + 4);
  drawLine(frame, kx - 1, jib + 7, kx - 1, ky - 8, P.slate);
  drawLine(frame, kx + 1, jib + 7, kx + 1, ky - 8, P.slate);
  // The block, striped for warning, and its hook under it.
  fillRect(frame, kx - 4, ky - 9, kx + 5, ky - 2, P.ink);
  for (let u = -3; u < 4; u++) fillRect(frame, kx + u, ky - 8, kx + u + 1, ky - 3, mod(u, 4) < 2 ? P.yellow : P.amber);
  fillRect(frame, kx - 3, ky - 8, kx + 4, ky - 7, P.cream);
  setPixel(frame, kx, ky - 5, P.ink);
  fillRect(frame, kx - 1, ky - 2, kx + 2, ky + 2, P.ink);
  setPixel(frame, kx, ky - 1, P.grey);
  setPixel(frame, kx, ky, P.grey);
  fillRect(frame, kx - 1, ky + 1, kx + 5, ky + 4, P.ink);
  fillRect(frame, kx, ky + 2, kx + 4, ky + 3, P.silver);
  fillRect(frame, kx + 3, ky - 1, kx + 6, ky + 3, P.ink);
  setPixel(frame, kx + 4, ky, P.grey);
  setPixel(frame, kx + 4, ky + 1, P.grey);
}
