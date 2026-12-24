// What she goes into or through: a shaft, a pipe, a mouse's door (and the
// mushroom that makes her small enough for it), a pair of doors. What hides
// her is drawn over her, on the `front` layer.

import { mod } from './maths';
import type { At, Drawings, Of } from './painter';
import { coursed, materialOf, paintOf } from './paints';
import { BASE, pipeLift, type Level } from '@/lib/level/world';
import { fillEllipse, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const THROUGH = {
  shaft: { street: drawShaft },
  pipe: { front: drawPipe },
  mushroom: { street: drawMushroom },
  mousehole: { street: drawMouseDoor, front: drawMousehole },
  portal: { street: drawPortal },
} satisfies Drawings;

// The near wall of a shaft, hung from above, and the shaft behind it in shadow.
function drawShaft(frame: Frame, l: Level, x: number, prop: Of<'shaft'>) {
  const bottom = BASE - 24, right = x + prop.w;
  fillRect(frame, x + 10, prop.top, right, BASE, P.plum);
  for (let y = prop.top + 3, row = 0; y < BASE; y += 6, row++) {
    fillRect(frame, x + 10, y, right, y + 1, P.night);
    for (let u = x + 12 + (row % 2) * 6; u < right; u += 12) fillRect(frame, u, y - 5, u + 1, y, P.night);
  }
  const material = materialOf(prop.tint);
  fillRect(frame, x - 1, prop.top - 1, x + 11, bottom + 1, P.ink);
  coursed(frame, x, prop.top, x + 10, bottom, material, 5, 10);
  fillRect(frame, x, prop.top, x + 10, prop.top + 2, P.leaf);
  for (let u = 1; u < 10; u += 3) fillRect(frame, x + u, prop.top + 2, x + u + 1, prop.top + 4 + (u % 2) * 2, P.green);
  fillRect(frame, x, bottom - 2, x + 10, bottom, material[2]);
}

// A pipe on the ground, flanged at both ends, that bends up off the ground
// and down again as pipeLift says: a round tube all the way, its shine and
// shade turning with it through every bend, on struts wherever it is off the
// ground, a valve wheel or two on top, and a bulge where she is in it.
const PIPE_R = 13;
function drawPipe(frame: Frame, l: Level, x: number, prop: Of<'pipe'>, at: At) {
  const right = x + prop.w, inside = l.pose === 'pipe', [glint, light, body, shade] = paintOf(prop.paint);
  const bulge = inside ? at(l.x) - x : -999;
  const centre = (u: number) => BASE - PIPE_R - pipeLift(prop, u);
  // Struts under it wherever it is off the ground, behind it.
  for (let u = 8; u < prop.w - 8; u += 16) {
    const lift = pipeLift(prop, u);
    if (lift < 6) continue;
    const under = Math.round(BASE - lift) - 1;
    fillRect(frame, x + u - 1, under, x + u + 3, BASE, P.ink);
    fillRect(frame, x + u, under, x + u + 2, BASE, P.slate);
    setPixel(frame, x + u, under, P.grey);
    fillRect(frame, x + u - 3, BASE - 2, x + u + 5, BASE, P.ink);
  }
  // The tube, a cross-section at a time square to its run: the outline
  // first, then the paint, so no section's edge is left inside the next.
  // From its top edge down: lit, a shine, lit, its body, and shade under it.
  const paintAt = (d: number, u: number) => d < 2 ? light : d < 4 ? (d >= 3 && mod(Math.floor(u), 9) < 5 ? P.white : glint) : d < 8 ? light : d < 18 ? body : shade;
  for (let pass = 0; pass < 2; pass++) {
    for (let u = 0; u < prop.w; u += 0.34) {
      const slope = (centre(u + 0.5) - centre(u - 0.5)), norm = Math.hypot(1, slope), nx = -slope / norm, ny = 1 / norm;
      const r = PIPE_R + (Math.abs(u - bulge) < 7 ? 2 : 0), cx = x + u, cy = centre(u);
      if (Math.abs(slope) < 0.02) {
        // A level run: a column at a time.
        if (Math.abs(u - Math.round(u)) > 0.17) continue;
        const px = x + Math.round(u), top = Math.round(cy - r);
        if (pass === 0) fillRect(frame, px, top - 1, px + 1, Math.round(cy + PIPE_R) + 1, P.ink);
        else for (let y = top; y < Math.round(cy + PIPE_R); y++) setPixel(frame, px, y, paintAt(y - top, u));
        continue;
      }
      for (let s = -r - 1; s <= PIPE_R + 1; s += 0.5) {
        if (pass === 1 && (s <= -r || s >= PIPE_R)) continue;
        setPixel(frame, Math.round(cx + nx * s), Math.round(cy + ny * s), pass === 0 ? P.ink : paintAt(s + r, u));
      }
    }
  }
  // Seams where its lengths are joined, square to it.
  for (let u = 22; u < prop.w - 10; u += 24) {
    const slope = centre(u + 0.5) - centre(u - 0.5), norm = Math.hypot(1, slope), nx = -slope / norm, ny = 1 / norm;
    for (let s = -PIPE_R + 1; s < PIPE_R; s += 0.5) {
      setPixel(frame, Math.round(x + u + nx * s), Math.round(centre(u) + ny * s), shade);
      setPixel(frame, Math.round(x + u + 1 + nx * s), Math.round(centre(u) + ny * s), s < PIPE_R - 4 ? glint : shade);
    }
  }
  // A flange over each end, where it lies on the ground.
  for (const fx of [x - 3, right - 4]) {
    const top = BASE - 2 * PIPE_R, bottom = BASE + 1;
    fillRect(frame, fx - 1, top - 4, fx + 8, bottom, P.ink);
    fillRect(frame, fx, top - 3, fx + 7, bottom - 1, light);
    fillRect(frame, fx, top - 3, fx + 7, top - 2, glint);
    fillRect(frame, fx + 1, top - 2, fx + 3, bottom - 2, glint);
    fillRect(frame, fx + 5, top - 2, fx + 7, bottom - 1, body);
    for (const bolt of [top + 2, Math.round((top + bottom) / 2), bottom - 6]) { setPixel(frame, fx + 5, bolt, shade); setPixel(frame, fx + 5, bolt - 1, P.white); }
  }
  // Valve wheels on top, on a stem.
  for (let k = 1; k <= prop.valves; k++) {
    const u = Math.round(prop.w * k / (prop.valves + 1)), top = Math.round(centre(u) - PIPE_R) - 1, wheel = prop.paint === 1 ? P.yellow : P.red;
    fillRect(frame, x + u - 1, top - 5, x + u + 2, top, P.ink);
    setPixel(frame, x + u, top - 3, P.grey);
    fillRect(frame, x + u - 5, top - 8, x + u + 6, top - 4, P.ink);
    fillRect(frame, x + u - 4, top - 7, x + u + 5, top - 5, wheel);
    setPixel(frame, x + u, top - 6, P.ink);
    setPixel(frame, x + u - 3, top - 7, P.white);
  }
  // A rattle along it, and the dust it shakes out of the ends.
  if (inside && Math.floor(l.time * 12) % 2) {
    const top = Math.round(centre(l.x - prop.x) - PIPE_R);
    for (const end of [x - 6, right + 6]) setPixel(frame, end, BASE - 4 - Math.floor(l.time * 30) % 6, P.silver);
    setPixel(frame, x + bulge - 3, top - 6, P.white);
    setPixel(frame, x + bulge + 4, top - 5, P.white);
  }
}

// A mushroom, eaten as she gets to it in a puff of sparkle.
function drawMushroom(frame: Frame, l: Level, x: number, prop: Of<'mushroom'>) {
  const d = l.x - prop.x, size = prop.big ? 2 : 1;
  if (d < 0) {
    const bob = Math.floor(l.time * 3) % 2;
    fillRect(frame, x - 2 * size - 1, BASE - 6 * size - 1, x + 2 * size + 1, BASE, P.ink);
    fillRect(frame, x - 2 * size, BASE - 6 * size, x + 2 * size, BASE, P.cream);
    fillEllipse(frame, x, BASE - 6 * size - bob, 6 * size + 1, 4 * size + 1, P.ink);
    fillEllipse(frame, x, BASE - 6 * size - bob, 6 * size, 4 * size, paintOf(prop.paint)[prop.big ? 2 : 1]);
    fillRect(frame, x - 6 * size, BASE - 6 * size - bob, x + 6 * size + 1, BASE - 5 * size - bob + 1, P.ink);
    for (const [dx, dy] of [[-3, -2], [2, -3], [0, -1]] as const) fillRect(frame, x + dx * size, BASE - 6 * size - bob + dy * size, x + dx * size + size, BASE - 6 * size - bob + dy * size + size, prop.big ? paintOf(prop.paint)[0] : P.white);
    setPixel(frame, x - 1, BASE - 3 * size, P.ink); setPixel(frame, x + 1, BASE - 3 * size, P.ink);
  } else if (d < 30) {
    const age = d / 30;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + age * 2, r = 4 + age * 14 * size;
      setPixel(frame, Math.round(x + Math.cos(a) * r), Math.round(BASE - 10 * size + Math.sin(a) * r), k % 2 ? P.yellow : P.white);
    }
  }
}

// The dark behind a mouse's door.
function drawMouseDoor(frame: Frame, l: Level, x: number, prop: Of<'mousehole'>) {
  fillRect(frame, x + prop.w / 2 - 6, BASE - 14, x + prop.w / 2 + 6, BASE, P.night);
}
// A wall with a mouse's door in it, drawn over her: she is seen only through the door.
function drawMousehole(frame: Frame, l: Level, x: number, prop: Of<'mousehole'>) {
  const door = x + Math.floor(prop.w / 2), material = materialOf(prop.tint);
  for (let y = prop.top; y < BASE; y++) {
    for (let u = x; u < x + prop.w; u++) {
      if (y >= BASE - 14 && Math.abs(u + 0.5 - door) < 6 && !(y < BASE - 10 && Math.abs(u + 0.5 - door) > 3)) continue;
      const brick = (y - prop.top) % 6 === 5 || (u - x + (Math.floor((y - prop.top) / 6) % 2) * 5) % 10 === 0;
      setPixel(frame, u, y, u === x || u === x + prop.w - 1 || y === prop.top ? P.ink : brick ? material[2] : material[1]);
    }
  }
  fillRect(frame, x, prop.top, x + prop.w, prop.top + 2, P.leaf);
  // The mouse whose door it is, looking out once she has gone through.
  if (l.x > prop.x + prop.w + 4) {
    fillEllipse(frame, door - 2, BASE - 3, 3, 2, P.grey);
    setPixel(frame, door - 4, BASE - 5, P.silver); setPixel(frame, door - 1, BASE - 5, P.silver);
    setPixel(frame, door - 3, BASE - 3, P.ink);
    setPixel(frame, door - 5, BASE - 2, P.pink);
  }
}

// A door on the ground and its twin on top of the wall, swirling.
function drawPortal(frame: Frame, l: Level, x: number, prop: Of<'portal'>) {
  const into = paintOf(prop.paint), out = paintOf(prop.paint + 3);
  for (const [dx, y, colour, swirl] of [[0, BASE, into[2], into[1]], [14, BASE - prop.up, out[2], out[1]]] as const) {
    const cx = x + dx;
    fillRect(frame, cx - 8, y - 24, cx + 8, y, P.ink);
    fillEllipse(frame, cx, y - 24, 8, 5, P.ink);
    fillRect(frame, cx - 7, y - 24, cx + 7, y, colour);
    fillEllipse(frame, cx, y - 24, 7, 4, colour);
    fillRect(frame, cx - 5, y - 23, cx + 5, y, P.night);
    fillEllipse(frame, cx, y - 23, 5, 3, P.night);
    for (let k = 0; k < 10; k++) {
      const a = l.time * 5 + k * 0.7, r = 1 + k * 0.45;
      setPixel(frame, Math.round(cx + Math.cos(a) * r), Math.round(y - 12 + Math.sin(a) * r * 2), k % 2 ? swirl : P.white);
    }
  }
  // Sparkle at both doors while she is between them.
  if (l.hidden || l.pose === 'warp') for (let k = 0; k < 4; k++) {
    const a = l.time * 9 + k * 1.6;
    setPixel(frame, Math.round(x + Math.cos(a) * 10), Math.round(BASE - 12 + Math.sin(a) * 14), P.yellow);
    setPixel(frame, Math.round(x + 14 + Math.cos(a) * 10), Math.round(BASE - prop.up - 12 + Math.sin(a) * 14), P.yellow);
  }
}
