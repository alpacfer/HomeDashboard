// LEAVE NOW: the street, the bus and Ramona running for it.

import { PALETTE as C, SWEAT } from '@/lib/shared/tv-art';
import { FONT_TEXT, drawSprite, drawText, fillEllipse, setPixel, textWidth, type Frame } from '@/lib/shared/pixel';
import {
  TV_WIDTH, TV_HEIGHT, BUBBLE_TOP, rect, pill, badge, tick, every, write, centred, clock, bubble, ticker, ramona, skyBands,
  type TvFrame,
} from './kit';

// Colourful houses, as Copenhagen's are: where each starts and ends, how
// tall it stands, and the colour of its front.
const HOUSES: [number, number, number, keyof typeof C][] = [
  [0, 12, 24, 'amber'], [12, 22, 28, 'azure'], [22, 36, 21, 'red'], [36, 46, 26, 'leaf'], [46, 58, 22, 'yellow'], [58, 70, 28, 'blush'],
  [70, 82, 23, 'sky'], [82, 94, 27, 'orange'], [94, 108, 21, 'lilac'], [108, 120, 26, 'amber'], [120, 134, 22, 'leaf'], [134, 146, 27, 'red'], [146, 160, 23, 'azure'],
];

export function leave(f: Frame, tv: TvFrame) {
  // The whole frame first: a canvas keeps whatever the last scene left
  // wherever this one does not paint.
  rect(f, 0, 0, TV_WIDTH, TV_HEIGHT, C.night);
  skyBands(f, tv.light, 0, TV_WIDTH, 0, 48);
  const dark = tv.light === 'night';
  for (const [x0, x1, top, colour] of HOUSES) {
    rect(f, x0, top, x1, 48, dark ? C.plum : C[colour]);
    rect(f, x0, top, x1, top + 2, dark ? C.night : C.wine);
    rect(f, x1 - 1, top + 2, x1, 48, dark ? C.night : C.ink);
    for (let y = top + 4; y < 45; y += 5) for (let x = x0 + 2; x < x1 - 3; x += 4) {
      rect(f, x, y, x + 2, y + 2, dark ? ((x * 3 + y * 7) % 5 < 3 ? C.yellow : C.night) : C.ice);
    }
  }
  // Pavement, kerb and road.
  rect(f, 0, 47, TV_WIDTH, 51, C.silver);
  for (let x = 4; x < TV_WIDTH; x += 8) rect(f, x, 47, x + 1, 51, C.grey);
  rect(f, 0, 51, TV_WIDTH, 52, C.grey);
  rect(f, 0, 52, TV_WIDTH, BUBBLE_TOP, C.slate);
  for (let x = 2; x < TV_WIDTH; x += 12) rect(f, x, 55, x + 6, 56, C.white);

  const line = tv.leave?.line ?? '184';
  const minutes = tv.leave ? tv.leave.minutes + ' MIN' : '--';
  // The stop, counting down.
  rect(f, 73, 30, 75, 51, C.ink);
  rect(f, 74, 30, 75, 51, C.grey);
  const signWidth = textWidth(FONT_TEXT, line) + 8;
  badge(f, 74 - signWidth / 2, 28, 74 + signWidth / 2 + 1, 38, C.yellow, C.cream);
  centred(f, FONT_TEXT, line, 71, 78, 30, C.ink);
  const boardWidth = textWidth(FONT_TEXT, minutes) + 8;
  badge(f, 74 - boardWidth / 2, 39, 74 + boardWidth / 2 + 1, 49, C.night);
  centred(f, FONT_TEXT, minutes, 71, 78, 41, C.yellow);

  // The bus, idling at the kerb: it shudders a pixel, as buses do.
  const shake = every(tv, 250);
  const top = 29 - shake, bottom = 55 - shake;
  pill(f, 92, top - 1, 160, bottom + 1, C.ink);
  pill(f, 93, top, 160, bottom, C.yellow);
  rect(f, 93, top, 160, top + 1, C.cream);
  rect(f, 93, bottom - 7, 160, bottom - 5, C.red);
  rect(f, 93, bottom - 5, 160, bottom, C.amber);
  const ledWidth = textWidth(FONT_TEXT, line) + 4;
  rect(f, 95, top + 2, 95 + ledWidth, top + 11, C.ink);
  write(f, FONT_TEXT, line, 97, top + 3, C.orange);
  rect(f, 95, top + 12, 103, bottom - 8, C.sky);
  rect(f, 95, top + 12, 96, bottom - 8, C.ice);
  for (const wx of [116, 127, 138, 149]) {
    rect(f, wx - 1, top + 2, wx + 9, top + 12, C.ink);
    rect(f, wx, top + 3, wx + 8, top + 11, C.sky);
    rect(f, wx, top + 3, wx + 2, top + 4, C.ice);
  }
  // Passengers, two dots each.
  for (const [cx, colour] of [[120, C.pink], [131, C.orange], [142, C.leaf]] as const) {
    fillEllipse(f, cx + 0.5, top + 10.5, 2.5, 2.5, colour, (_, py) => py < top + 11);
    setPixel(f, cx - 1, top + 9, C.ink);
    setPixel(f, cx + 1, top + 9, C.ink);
  }
  rect(f, 105, top + 12, 114, bottom - 1, C.ink);
  rect(f, 106, top + 13, 109, bottom - 1, C.sky);
  rect(f, 110, top + 13, 113, bottom - 1, C.sky);
  rect(f, 93, bottom - 4, 95, bottom - 2, C.cream);
  for (const cx of [106.5, 148.5]) {
    fillEllipse(f, cx, 55.5, 4, 4, C.ink);
    fillEllipse(f, cx, 55.5, 2, 2, C.grey);
    setPixel(f, Math.floor(cx), 55, C.silver);
  }

  // The breaking banner across the top, clear of the clock: hazard stripes
  // crawling in from both ends.
  const flash = every(tv, 500) ? C.pink : C.red;
  const end = 123;
  rect(f, 0, 0, end, 16, C.ink);
  rect(f, 0, 1, end - 1, 15, flash);
  const crawl = tv.reducedMotion ? 0 : tick(tv);
  for (let y = 1; y < 15; y++) for (const [x0, x1] of [[0, 7], [end - 8, end - 1]]) {
    for (let x = x0; x < x1; x++) setPixel(f, x, y, (x + y + crawl) % 6 < 3 ? C.yellow : C.ink);
  }
  const message = 'LEAVE NOW!';
  drawText(f, FONT_TEXT, message, Math.round((end - textWidth(FONT_TEXT, message, 2)) / 2), 1, C.white, { scale: 2, shadow: C.wine });

  // Ramona, running for it.
  const stride = every(tv, 200);
  const lines = tv.reducedMotion ? 0 : tick(tv) % 4;
  for (const [x, y, length] of [[8, 34, 10], [3, 40, 12], [10, 46, 8]]) rect(f, x - lines, y, x - lines + length, y + 1, C.white);
  fillEllipse(f, 32.5, 49.5, 7, 1.2, C.grey);
  ramona(f, tv, 26, 27 - stride, stride ? 'runB' : 'runA');
  drawSprite(f, SWEAT, 43, 26 - stride);

  clock(f, tv);
  bubble(f, tv, 5);
  ticker(f, tv);
}
