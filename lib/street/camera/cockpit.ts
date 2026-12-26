// What is drawn over the street from inside a view: the dashboard and wheel, the
// handlebars, and the boot of a car. The inside of a bus is ./cabin.

import { drawLine, fillEllipse, fillPolygon, fillRect, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';
import { drawCabin } from './cabin';
import type { Framing } from './framing';

// Which arrows are lit on the dashboard: the left one, the right one or both.
export type Blinks = -1 | 0 | 1;
// How far the handlebars have swung, in pixels. Nothing else here moves but the arrows, and
// only then is any of it drawn again.
export const barSway = (seconds: number) => Math.round(2 * Math.sin(seconds * 5));
export const overlayMoves = (overlay: Framing['overlay'], seconds: number, blinks?: Blinks) =>
  overlay === 'bars' ? barSway(seconds) : overlay === 'wheel' && blinks !== undefined ? 2 + blinks : 0;
// Draw foreground details in screen space, clear of the timetable. The
// camera is inside the subject, so its exterior mesh is omitted for this cut.
export function cameraDetails(f: Frame, overlay: Framing['overlay'], seconds: number, night: boolean, blinks?: Blinks) {
  if (!overlay) return;
  if (overlay === 'seatLeft' || overlay === 'seatRight') return drawCabin(f, night, overlay === 'seatLeft');
  if (overlay === 'boot') return drawBoot(f, night);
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
    // Above and between the two dials, where no spoke is in front of them.
    if (blinks !== undefined) for (const side of [-1, 1]) if (side !== -blinks) {
      const x = (u: number) => 264 + side * u;
      fillPolygon(f, [[x(3), 260], [x(8), 260], [x(8), 256], [x(15), 263], [x(8), 270], [x(8), 266], [x(3), 266]], P.lime);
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

// The open boot of a car, seen from inside: the lid up above, the lining to both sides, and the
// sill that the shopping has to go over.
function drawBoot(f: Frame, night: boolean) {
  const lining = night ? P.ink : P.night, edge = night ? P.night : P.slate;
  for (const side of [-1, 1]) {
    const x = (u: number) => (side < 0 ? u : 640 - u);
    fillPolygon(f, [[x(0), 0], [x(74), 0], [x(46), 60], [x(30), 170], [x(44), 262], [x(0), 300]], lining);
    fillPolygon(f, [[x(74), 0], [x(80), 0], [x(52), 60], [x(36), 170], [x(50), 262], [x(44), 262], [x(30), 170], [x(46), 60]], edge);
    // A lamp in the side of it.
    fillRect(f, Math.min(x(12), x(26)), 96, Math.max(x(12), x(26)), 104, night ? P.yellow : P.silver);
  }
  // The lid is wide open: only its lower edge is in the picture.
  fillPolygon(f, [[60, 0], [580, 0], [566, 15], [320, 19], [74, 15]], lining);
  fillPolygon(f, [[74, 15], [320, 19], [566, 15], [566, 18], [320, 22], [74, 18]], edge);
  fillPolygon(f, [[0, 270], [44, 252], [320, 247], [596, 252], [640, 270], [640, 327], [0, 327]], lining);
  fillPolygon(f, [[44, 252], [320, 247], [596, 252], [596, 255], [320, 250], [44, 255]], edge);
  // The lock in the middle of the sill.
  fillRect(f, 306, 250, 334, 257, P.ink);
  fillRect(f, 313, 252, 327, 254, night ? P.grey : P.silver);
}
