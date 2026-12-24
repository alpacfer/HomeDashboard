// What every scene of Home TV shares: the size of the frame, what a scene is
// given, the clock, bubble and ticker over it, Ramona, the wall and the sky.

import type { ForecastDay } from '@/lib/data/daily-forecast';
import { copenhagenClock } from '@/lib/shared/copenhagen';
import { BUS_ICON, PALETTE as C, RAMONA_POSES, RAMONA_TALKING, type RamonaPose } from '@/lib/shared/tv-art';
import {
  FONT_SMALL, FONT_TEXT, drawSprite, drawText, fillPolygon, fillRect, insidePolygon, setPixel, textWidth, type Font, type Frame,
  type Rgb,
} from '@/lib/shared/pixel';
import type { BubblePage, LeaveNow } from '@/lib/tv/script';
import type { ForecastView } from '@/lib/data/forecast-view';
import type { Light } from '@/lib/shared/light';
import type { Scene } from '@/lib/shared/debug-flags';

export const TV_WIDTH = 160;
export const TV_HEIGHT = 90;
// Animation runs at eight frames a second: pixel art moves in steps, and the
// Fire TV has no budget to spare for a frame nobody would see.
export const FRAME_MS = 125;
// The broadcast layer at the bottom: Ramona's bubble, then the ticker. Every
// scene keeps what matters above BUBBLE_TOP.
export const BUBBLE_TOP = 58;
export const TICKER_TOP = 81;

export type TvFrame = {
  now: number;
  scene: Scene;
  elapsed: number;
  light: Light;
  view: ForecastView | null;
  days: ForecastDay[] | null;
  weatherOffline: boolean;
  ticker: string;
  leave: LeaveNow | null;
  bubble: BubblePage;
  reducedMotion: boolean;
};

export type Points = ReadonlyArray<readonly [number, number]>;

export const rect = (f: Frame, x0: number, y0: number, x1: number, y1: number, colour: Rgb) => fillRect(f, x0, y0, x1, y1, colour);
// A rectangle with its four corner pixels left as they were: rounded, at this size.
export const pill = (f: Frame, x0: number, y0: number, x1: number, y1: number, colour: Rgb) => {
  rect(f, x0 + 1, y0, x1 - 1, y1, colour);
  rect(f, x0, y0 + 1, x1, y1 - 1, colour);
};
// A pill with an ink rim, the way every badge on the channel is drawn.
export const badge = (f: Frame, x0: number, y0: number, x1: number, y1: number, colour: Rgb, light?: Rgb) => {
  pill(f, x0, y0, x1, y1, C.ink);
  pill(f, x0 + 1, y0 + 1, x1 - 1, y1 - 1, colour);
  if (light) rect(f, x0 + 2, y0 + 1, x1 - 2, y0 + 2, light);
};
export const tick = (tv: TvFrame) => Math.floor(tv.now / FRAME_MS);
export const every = (tv: TvFrame, ms: number) => tv.reducedMotion ? 0 : Math.floor(tv.now / ms) % 2;
export const write = (f: Frame, font: Font, text: string, x: number, y: number, colour: Rgb, shadow?: Rgb) => drawText(f, font, text, x, y, colour, { shadow });
export const centred = (f: Frame, font: Font, text: string, x0: number, x1: number, y: number, colour: Rgb, shadow?: Rgb) =>
  write(f, font, text, Math.round((x0 + x1 - textWidth(font, text)) / 2), y, colour, shadow);
// An outlined polygon lit from the top left: its rim facing the light in one
// colour, the rim facing away in another.
export function shadedPolygon(f: Frame, points: Points, base: Rgb, light: Rgb, shade: Rgb) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fillPolygon(f, points.map(([x, y]) => [x + dx, y + dy] as const), C.ink);
  fillPolygon(f, points, base);
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      if (!insidePolygon(points, x, y)) continue;
      if (!insidePolygon(points, x - 1, y - 1)) setPixel(f, x, y, light);
      else if (!insidePolygon(points, x + 1, y + 1)) setPixel(f, x, y, shade);
    }
  }
}


export function clock(f: Frame, tv: TvFrame, temperature?: string) {
  const time = copenhagenClock(tv.now);
  const width = textWidth(FONT_TEXT, time);
  badge(f, TV_WIDTH - 9 - width, 1, TV_WIDTH - 1, 12, C.night);
  write(f, FONT_TEXT, time, TV_WIDTH - 5 - width, 3, C.white, C.ink);
  if (temperature) write(f, FONT_SMALL, temperature, TV_WIDTH - 3 - textWidth(FONT_SMALL, temperature), 12, C.yellow, C.ink);
}

export function bubble(f: Frame, tv: TvFrame, tagX: number) {
  // Full width first, so the margin beside the bubble is never left unpainted.
  rect(f, 0, BUBBLE_TOP, TV_WIDTH, TICKER_TOP, C.night);
  rect(f, 2, BUBBLE_TOP, 158, TICKER_TOP, C.ink);
  pill(f, 3, BUBBLE_TOP + 1, 157, TICKER_TOP - 1, C.white);
  rect(f, 4, TICKER_TOP - 2, 156, TICKER_TOP - 1, C.silver);
  const name = 'RAMONA';
  const width = textWidth(FONT_SMALL, name);
  badge(f, tagX, BUBBLE_TOP - 7, tagX + width + 6, BUBBLE_TOP + 1, C.pink, C.blush);
  write(f, FONT_SMALL, name, tagX + 3, BUBBLE_TOP - 5, C.white, C.wine);
  let left = tv.bubble.shown;
  tv.bubble.lines.forEach((line, row) => {
    const shown = line.slice(0, Math.max(0, left));
    left -= line.length;
    write(f, FONT_TEXT, shown, 6, BUBBLE_TOP + 3 + row * 9, C.ink);
  });
  const typed = tv.bubble.shown >= tv.bubble.lines.join('').length;
  if (tv.bubble.more && typed && !every(tv, 500)) {
    rect(f, 150, TICKER_TOP - 6, 155, TICKER_TOP - 5, C.pink);
    rect(f, 151, TICKER_TOP - 5, 154, TICKER_TOP - 4, C.pink);
    setPixel(f, 152, TICKER_TOP - 4, C.pink);
    setPixel(f, 153, TICKER_TOP - 4, C.pink);
  }
}

// The departures, always on screen. It scrolls a pixel a frame; with reduced
// motion it holds still and shows the start of the line instead.
export function ticker(f: Frame, tv: TvFrame) {
  rect(f, 0, TICKER_TOP, TV_WIDTH, TV_HEIGHT, C.yellow);
  rect(f, 0, TICKER_TOP, TV_WIDTH, TICKER_TOP + 1, C.amber);
  const text = tv.ticker;
  const width = textWidth(FONT_TEXT, text);
  const start = 18;
  if (tv.reducedMotion || width <= TV_WIDTH - start - 2) {
    write(f, FONT_TEXT, text, start, TICKER_TOP + 2, C.ink);
  } else {
    const loop = width + 24;
    const x = start - (tick(tv) % loop);
    write(f, FONT_TEXT, text, x, TICKER_TOP + 2, C.ink);
    write(f, FONT_TEXT, text, x + loop, TICKER_TOP + 2, C.ink);
  }
  rect(f, 0, TICKER_TOP, 15, TV_HEIGHT, C.pink);
  rect(f, 15, TICKER_TOP, 16, TV_HEIGHT, C.wine);
  drawSprite(f, BUS_ICON, 3, TICKER_TOP + 2);
}

// Ramona between lines: a blink every four seconds, nothing else, so the
// moments she does move read as moments.
// While the bubble is typing, her mouth opens and shuts four times a second;
// when the page is done, so is she.
export function ramona(f: Frame, tv: TvFrame, x: number, y: number, pose: RamonaPose) {
  const blinking = !tv.reducedMotion && tv.now % 4_000 < FRAME_MS;
  const drawn: RamonaPose = blinking && pose === 'idle' ? 'blink' : blinking && pose === 'point' ? 'pointBlink' : pose;
  const talking = !tv.reducedMotion && tv.bubble.shown < tv.bubble.lines.join('').length && every(tv, 250) === 1;
  drawSprite(f, (talking ? RAMONA_TALKING : RAMONA_POSES)[drawn], x, y);
}


// Wallpaper with a little diamond lattice, and the panelling under it.
export function wall(f: Frame, top = 0, bottom = 46) {
  for (let y = top; y < bottom; y++) for (let x = 0; x < TV_WIDTH; x++) {
    const lattice = (x + y) % 8 === 0 || (x - y + 800) % 8 === 0;
    const dot = (x + y) % 8 === 4 && (x - y + 800) % 8 === 4;
    setPixel(f, x, y, dot ? C.violet : lattice ? C.purple : C.plum);
  }
  rect(f, 0, bottom, TV_WIDTH, BUBBLE_TOP, C.night);
  rect(f, 0, bottom, TV_WIDTH, bottom + 1, C.violet);
  rect(f, 0, bottom + 1, TV_WIDTH, bottom + 2, C.ink);
  for (let x = 6; x < TV_WIDTH; x += 20) rect(f, x, bottom + 4, x + 14, BUBBLE_TOP, C.plum);
}

// Tops of each band for a sky running from y 0 to 33; skyBands() restretches
// them for any sky.
export const SKY_BANDS: Record<Light, [number, Rgb][]> = {
  night: [[0, C.ink], [10, C.night], [20, C.plum], [28, C.purple]],
  dawn: [[0, C.purple], [7, C.violet], [13, C.blush], [19, C.amber], [25, C.cream]],
  day: [[0, C.azure], [8, C.sky], [20, C.ice]],
  dusk: [[0, C.purple], [7, C.magenta], [13, C.pink], [19, C.orange], [25, C.yellow]],
};

export function skyBands(f: Frame, light: Light, x0: number, x1: number, y0: number, y1: number) {
  const bands = SKY_BANDS[light];
  const at = (top: number) => Math.round(y0 + (top * (y1 - y0)) / 33);
  bands.forEach(([top, colour], i) => {
    const from = at(top), to = i + 1 < bands.length ? at(bands[i + 1][0]) : y1;
    rect(f, x0, from, x1, to, colour);
    // A row of checkers where two bands meet, which is how a gradient is
    // painted with no colours in between.
    if (i + 1 < bands.length) for (let x = x0; x < x1; x += 2) setPixel(f, x + (to & 1), to - 1, bands[i + 1][1]);
  });
}
