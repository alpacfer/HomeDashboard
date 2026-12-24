// What is drawn over the street from inside a view: the dashboard and wheel, the
// handlebars, the window of a bus, the wings of a gull, and the frame of a camera on a
// wall or in a helicopter.

import { drawLine, drawText, fillEllipse, fillPolygon, fillRect, FONT_TEXT, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';
import type { Framing } from './framing';
import { flapping } from './rigs';

// How far the handlebars have swung, in pixels, and how far up the wings are, in
// steps. Nothing else here moves, and only then is any of it drawn again.
export const barSway = (seconds: number) => Math.round(2 * Math.sin(seconds * 5));
const wingBeat = (seconds: number) => Math.round(3 * flapping(seconds));
export const overlayMoves = (overlay: Framing['overlay'], seconds: number) =>
  overlay === 'bars' ? barSway(seconds) : overlay === 'wings' ? wingBeat(seconds) : 0;
// Draw foreground details in screen space, clear of the timetable. The
// camera is inside the subject, so its exterior mesh is omitted for this cut.
export function cameraDetails(f: Frame, overlay: Framing['overlay'], seconds: number, night: boolean) {
  if (!overlay) return;
  if (overlay === 'wings') return wings(f, wingBeat(seconds), night);
  if (overlay === 'seat') return seat(f, night);
  if (overlay === 'cam1' || overlay === 'cam2' || overlay === 'sky') {
    fillRect(f, 14, 13, overlay === 'sky' ? 70 : 64, 28, P.ink);
    fillRect(f, 19, 18, 24, 23, P.red);
    drawText(f, FONT_TEXT, overlay === 'cam1' ? 'CAM 01' : overlay === 'cam2' ? 'CAM 02' : 'SKY CAM', 27, 17, P.white);
    for (const x of [14, 625]) {
      fillRect(f, x, 247, x + 1, 258, P.white);
      fillRect(f, x === 14 ? 14 : 610, 257, x === 14 ? 30 : 626, 258, P.white);
    }
    return;
  }
  if (overlay === 'wheel') {
    for (const side of [-1, 1]) {
      const x = (u: number) => (side < 0 ? u : 640 - u);
      fillPolygon(
        f,
        [
          [x(0), 0],
          [x(48), 0],
          [x(0), 192],
        ],
        P.ink,
      );
      fillPolygon(
        f,
        [
          [x(44), 0],
          [x(54), 0],
          [x(0), 201],
        ],
        night ? P.night : P.slate,
      );
    }
    fillPolygon(
      f,
      [
        [0, 260],
        [90, 249],
        [222, 246],
        [450, 246],
        [550, 249],
        [640, 260],
        [640, 314],
        [0, 314],
      ],
      night ? P.navy : P.blue,
    );
    fillRect(f, 222, 246, 450, 248, night ? P.blue : P.sky);
    fillPolygon(
      f,
      [
        [0, 263],
        [144, 256],
        [512, 256],
        [640, 263],
        [640, 327],
        [0, 327],
      ],
      P.ink,
    );
    fillRect(f, 144, 256, 512, 258, P.slate);
    fillEllipse(f, 264, 282, 75, 29, P.night);
    for (const x of [235, 293]) {
      fillEllipse(f, x, 282, 26, 24, P.slate);
      fillEllipse(f, x, 282, 24, 22, P.ink);
      for (let i = 0; i < 9; i++) {
        const a = (i * Math.PI) / 8;
        drawLine(f, x + 19 * Math.cos(a), 282 - 19 * Math.sin(a), x + 22 * Math.cos(a), 282 - 22 * Math.sin(a), P.ice);
      }
      drawLine(f, x, 281, x - 11, 265, P.red);
    }
    for (let i = 0; i <= 28; i++) {
      const angle = (Math.PI * i) / 28,
        x = 264 + 93 * Math.cos(angle),
        y = 314 - 90 * Math.sin(angle);
      fillEllipse(f, x, y, 9, 9, P.ink);
    }
    for (let i = -82; i <= 82; i++) {
      const y = 308 - 90 * Math.sqrt(1 - (i / 93) ** 2);
      fillRect(f, 264 + i, y, 265 + i, y + 2, night ? P.night : P.slate);
    }
    return;
  }
  const sway = barSway(seconds);
  const steel = night ? P.grey : P.silver;
  for (const side of [-1, 1]) {
    const x = (u: number) => 320 + side * u + sway;
    const y = 231 + side * sway;
    // Brake cables bow towards the stem, underneath the swept-back grips.
    for (let i = 0; i < 80; i++) {
      const a = y - 12 + Math.round((i * i) / 120);
      fillRect(f, x(100 - i), a, x(100 - i) + 2, a + 3, P.ink);
    }
    for (const [w, colour] of [
      [6, P.ink],
      [4, P.slate],
      [2, steel],
    ] as const) {
      for (let i = 0; i < 118; i++) {
        const a = y + Math.round(20 * Math.max(0, 1 - i / 76) ** 2) - (w === 2 ? 2 : 0);
        fillRect(f, x(i), a - w, x(i) + 2, a + w, colour);
      }
    }
    const part = (from: number, to: number, top: number, bottom: number, colour: typeof P.ink) =>
      fillRect(f, Math.min(x(from), x(to)), y + top, Math.max(x(from), x(to)), y + bottom, colour);
    part(79, 92, -9, 10, P.ink);
    part(90, 145, -8, 9, P.night);
    part(83, 126, -16, -13, P.ink);
    part(81, 87, -15, -5, P.grey);
    part(105, 138, -10, 17, P.ink);
    part(100, 135, -6, 9, P.ink);
    part(109, 135, -10, -6, P.slate);
    fillPolygon(
      f,
      [
        [x(105), y + 9],
        [x(138), y + 9],
        [x(195), 290],
        [x(144), 290],
      ],
      night ? P.night : P.forest,
    );
    part(105, 140, 9, 14, P.lime);
  }
  fillEllipse(f, 258 + sway, 231, 10, 10, P.ink);
  fillEllipse(f, 258 + sway, 230, 8, 7, steel);
  fillEllipse(f, 256 + sway, 227, 4, 2, P.white);
  fillRect(f, 307 + sway, 242, 333 + sway, 278, P.ink);
  fillRect(f, 311 + sway, 245, 329 + sway, 258, P.slate);
  fillEllipse(f, 320 + sway, 251, 4, 4, steel);
}

// What a gull sees of itself, out of the corners of its eyes. `beat` is from -3, down,
// to 3.
function wings(f: Frame, beat: number, night: boolean) {
  const back = night ? P.slate : P.silver, edge = night ? P.silver : P.white;
  for (const side of [-1, 1]) {
    const x = (u: number) => (side < 0 ? u : 640 - u), tip = -7 * beat, mid = -3 * beat;
    fillPolygon(f, [[x(0), 146 + tip], [x(30), 158 + mid], [x(74), 186], [x(98), 214], [x(70), 218], [x(34), 206 + mid], [x(0), 192 + tip]], P.ink);
    fillPolygon(f, [[x(0), 149 + tip], [x(30), 161 + mid], [x(72), 188], [x(94), 212], [x(69), 215], [x(34), 203 + mid], [x(0), 189 + tip]], back);
    fillPolygon(f, [[x(0), 149 + tip], [x(30), 161 + mid], [x(72), 188], [x(94), 212], [x(66), 192], [x(28), 168 + mid], [x(0), 157 + tip]], edge);
    // The feathers at the end are black, with a white spot.
    fillPolygon(f, [[x(0), 149 + tip], [x(17), 156 + mid], [x(12), 197 + mid], [x(0), 189 + tip]], P.ink);
    fillRect(f, Math.min(x(3), x(7)), 164 + tip, Math.max(x(3), x(7)), 168 + tip, edge);
  }
}

// A window of the bus: rubber all round, the rail along the bottom, a pole to hold.
function seat(f: Frame, night: boolean) {
  const wall = night ? P.night : P.slate, shine = night ? P.slate : P.grey;
  fillRect(f, 0, 0, 640, 7, wall);
  fillRect(f, 0, 0, 20, 262, wall);
  fillRect(f, 620, 0, 640, 262, wall);
  for (const [x, dir] of [[20, 1], [620, -1]] as const) {
    fillPolygon(f, [[x, 7], [x + 26 * dir, 7], [x + 9 * dir, 13], [x, 30]], wall);
    fillPolygon(f, [[x, 246], [x, 222], [x + 9 * dir, 239], [x + 26 * dir, 246]], wall);
    fillRect(f, Math.min(x, x + 2 * dir), 28, Math.max(x, x + 2 * dir), 226, P.ink);
  }
  fillRect(f, 44, 7, 596, 9, P.ink);
  fillRect(f, 0, 246, 640, 262, wall);
  fillRect(f, 44, 244, 596, 246, P.ink);
  fillRect(f, 0, 249, 640, 251, shine);
  fillRect(f, 118, 0, 126, 256, P.ink);
  fillRect(f, 119, 0, 125, 256, P.amber);
  fillRect(f, 120, 0, 122, 256, P.yellow);
}
