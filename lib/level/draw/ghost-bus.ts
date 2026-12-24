// A bus that will not come, crossing the sky: pale, with the same blind a
// bus has, its number in its line's colour and where it was going, and in its
// window its time, struck out the way a cancelled time is on the bus itself.
// It faces the way it goes. No two in a row leave the same way: one
// is a ghost with a hem for wheels, one has wings and a halo, one is carried
// off by a saucer, one by balloons, and one has taken off.

import { mod } from './maths';
import { liveryOf, small, smallWide } from './words';
import { GHOST_LOOKS, type Level, type Visitor } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export function drawGhostBus(frame: Frame, l: Level, x: number, y: number, visitor: Visitor) {
  const look = visitor.look % GHOST_LOOKS, line = visitor.line || visitor.text, box = smallWide(line) + 3;
  const sign = 13, blind = box + (visitor.destination ? 8 + smallWide(visitor.destination) : 0);
  const width = sign + Math.max(blind, smallWide(visitor.clock) + 4) + 5, tall = 25;
  const top = y + Math.round(Math.sin(l.time * 2.2) * 2), bottom = top + tall, right = x + width;
  // What carries it, behind it.
  if (look === 1) {
    const flap = Math.floor(l.time * 4) % 2, wx = x + Math.round(width / 2);
    // A wing swept back from its roof, a feather over a feather, beating; and a halo.
    for (const paint of [0, 1]) for (let k = 0; k < 4; k++) {
      const from = wx - 4 + k * 3, to = from + 15 - k * 2, y0 = top - 3 - k * (flap ? 3 : 2);
      if (!paint) fillRect(frame, from - 1, y0 - 1, to + 1, y0 + 4, P.ink);
      else { fillRect(frame, from, y0, to, y0 + 3, P.white); fillRect(frame, from + 2, y0 + 2, to, y0 + 3, P.silver); }
    }
    fillRect(frame, x + 2, top - 7, x + 11, top - 4, P.ink);
    fillRect(frame, x + 3, top - 6, x + 10, top - 5, P.yellow);
  } else if (look === 2) {
    const sx = x + Math.round(width / 2), sy = top - 13, lamp = Math.floor(l.time * 4) % 3;
    for (let row = sy + 3; row < bottom + 2; row++) {
      const half = 5 + Math.round((row - sy) * 0.55);
      for (let px = sx - half; px <= sx + half; px++) if ((px + row + Math.floor(l.time * 6)) % 4 === 0 && (row & 1) === 0) setPixel(frame, px, row, P.cream);
    }
    fillEllipse(frame, sx, sy, 12, 3, P.ink);
    fillEllipse(frame, sx, sy, 11, 2, P.grey);
    fillEllipse(frame, sx, sy - 3, 5, 4, P.sky);
    setPixel(frame, sx - 2, sy - 5, P.ice);
    for (let i = 0; i < 3; i++) setPixel(frame, sx - 6 + i * 6, sy + 1, i === lamp ? P.yellow : P.lime);
  } else if (look === 3) {
    [P.red, P.yellow, P.azure, P.pink].forEach((colour, index) => {
      const bx = x + 8 + index * Math.round((width - 16) / 3), by = top - 13 - (index % 2) * 4 + Math.round(Math.sin(l.time * 2 + index) * 1.5);
      drawLine(frame, bx, by + 4, x + Math.round(width / 2), top, P.slate);
      fillEllipse(frame, bx, by, 4, 5, P.ink);
      fillEllipse(frame, bx, by, 3, 4, colour);
      setPixel(frame, bx - 1, by - 2, P.white);
    });
  } else if (look === 4) {
    for (let k = 0; k < 4; k++) {
      const age = mod(l.time * 3 + k / 4, 1), size = 3 - Math.round(age * 2);
      fillEllipse(frame, right + 5 + Math.round(age * 18), top + 15 + Math.round(Math.sin(k * 2.1) * 2), size, size, age < 0.3 ? P.yellow : age < 0.6 ? P.orange : P.grey);
    }
    fillRect(frame, right - 1, top + 11, right + 4, top + 20, P.ink);
    fillRect(frame, right, top + 12, right + 3, top + 19, P.slate);
    for (let k = 0; k < 3; k++) fillRect(frame, x + width / 2 - 4 + k * 3, top - 3 + k, x + width / 2 - 1 + k * 3, top, P.ink);
  }
  // The bus: its corners off, the light along its roof, its underside in shade.
  fillRect(frame, x + 1, top - 1, right - 1, bottom + 1, P.ink);
  fillRect(frame, x - 1, top + 2, right + 1, bottom - 1, P.ink);
  fillRect(frame, x, top + 1, right, bottom, P.ink);
  fillRect(frame, x + 1, top, right - 1, bottom, P.lilac);
  fillRect(frame, x, top + 2, right, bottom - 1, P.lilac);
  fillRect(frame, x + 2, top, right - 2, top + 1, P.white);
  fillRect(frame, x + 1, bottom - 2, right - 1, bottom, P.violet);
  // Its windscreen, at the front, with the eyes of it; a door; then the sign.
  fillRect(frame, x + 1, top + 4, x + 8, top + 15, P.ink);
  fillRect(frame, x + 1, top + 5, x + 7, top + 14, P.ice);
  const blink = mod(l.time + visitor.at, 3.3) < 0.15;
  for (const ex of [x + 2, x + 5]) fillRect(frame, ex, top + (blink ? 10 : 7), ex + 1 + (look === 0 ? 1 : 0), top + 11, P.ink);
  fillRect(frame, x + 9, top + 4, x + 12, bottom - 2, P.purple);
  // The blind: number, arrow, destination, as on every sign.
  fillRect(frame, x + sign - 1, top + 2, right - 2, top + 12, P.ink);
  fillRect(frame, x + sign, top + 3, x + sign + box, top + 11, liveryOf(visitor.livery));
  small(frame, line, x + sign + 2, top + 4, P.ink);
  if (visitor.destination) {
    const arrow = x + sign + box + 2;
    for (let k = 0; k < 3; k++) fillRect(frame, arrow + k, top + 5 + k, arrow + k + 1, top + 10 - k, P.white);
    small(frame, visitor.destination, arrow + 5, top + 4, P.amber);
  }
  // The window under it, and the time that is not coming.
  fillRect(frame, x + sign - 1, top + 13, right - 2, bottom - 2, P.navy);
  if (visitor.clock) {
    const cx = x + sign + Math.floor((right - 3 - x - sign - smallWide(visitor.clock)) / 2);
    small(frame, visitor.clock, cx, top + 14, P.white);
    fillRect(frame, cx - 2, top + 17, cx + smallWide(visitor.clock) + 2, top + 18, P.red);
  }
  if (look === 0) {
    // A hem that ripples where its wheels should be, and a wisp or two left behind.
    for (let u = 1; u < width - 1; u++) {
      const hem = (u + Math.floor(l.time * 6)) % 6 < 3 ? 2 : 0;
      fillRect(frame, x + u, bottom, x + u + 1, bottom + 1 + hem, P.violet);
      setPixel(frame, x + u, bottom + 1 + hem, P.ink);
    }
    for (let k = 0; k < 3; k++) fillRect(frame, right + 4 + k * 6, top + 8 + ((k + Math.floor(l.time * 3)) % 2) * 6, right + 8 + k * 6 - k, top + 10 + ((k + Math.floor(l.time * 3)) % 2) * 6, P.lilac);
  } else {
    for (const wheel of [x + 9, right - 8]) {
      fillEllipse(frame, wheel, bottom + 1, 3, 3, P.ink);
      fillRect(frame, wheel - 1, bottom, wheel + 1, bottom + 2, P.grey);
    }
  }
}
