// Home TV's four scenes, drawn into a 160 x 90 frame. Pure: given the moment
// and what is known, the same pixels every time, so a test can draw any scene
// in any state and components/home-tv.tsx only has to copy the result to the
// screen. Every position here is a pixel on that grid. See docs/HOME_TV.md.
//
// The frame fills the screen at eight times, so the outer few pixels are the
// part a television may crop. Text is kept at least two pixels in from every
// edge, and nothing that has to be read sits in the outermost one.

import type { ForecastDay } from '@/lib/data/daily-forecast';
import { copenhagenClock, copenhagenHour } from '@/lib/shared/copenhagen';
import {
  BACKDROP_HOUSE, BUS_ICON, CACTUS, CAT, CAT_BREATH, HOUSE, ICONS, MAP_CLOUD, MAP_SUN, MIC, MUG, PALETTE as C, PLANT, POINT_HAND,
  RAMONA_POSES, RAMONA_TALKING, SPOTLIGHT, SWEAT, conditionIcon, type RamonaPose,
} from '@/lib/shared/tv-art';
import {
  FONT_SMALL, FONT_TEXT, drawLine, drawSprite, drawText, fillEllipse, fillPolygon, fillRect, insidePolygon, setPixel, textWidth,
  type Font, type Frame, type Rgb,
} from '@/lib/shared/pixel';
import { degrees, hourCells, PAGE_MS, type BubblePage, type LeaveNow } from './script';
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

type Points = ReadonlyArray<readonly [number, number]>;

const rect = (f: Frame, x0: number, y0: number, x1: number, y1: number, colour: Rgb) => fillRect(f, x0, y0, x1, y1, colour);
// A rectangle with its four corner pixels left as they were: rounded, at this size.
const pill = (f: Frame, x0: number, y0: number, x1: number, y1: number, colour: Rgb) => {
  rect(f, x0 + 1, y0, x1 - 1, y1, colour);
  rect(f, x0, y0 + 1, x1, y1 - 1, colour);
};
// A pill with an ink rim, the way every badge on the channel is drawn.
const badge = (f: Frame, x0: number, y0: number, x1: number, y1: number, colour: Rgb, light?: Rgb) => {
  pill(f, x0, y0, x1, y1, C.ink);
  pill(f, x0 + 1, y0 + 1, x1 - 1, y1 - 1, colour);
  if (light) rect(f, x0 + 2, y0 + 1, x1 - 2, y0 + 2, light);
};
const tick = (tv: TvFrame) => Math.floor(tv.now / FRAME_MS);
const every = (tv: TvFrame, ms: number) => tv.reducedMotion ? 0 : Math.floor(tv.now / ms) % 2;
const write = (f: Frame, font: Font, text: string, x: number, y: number, colour: Rgb, shadow?: Rgb) => drawText(f, font, text, x, y, colour, { shadow });
const centred = (f: Frame, font: Font, text: string, x0: number, x1: number, y: number, colour: Rgb, shadow?: Rgb) =>
  write(f, font, text, Math.round((x0 + x1 - textWidth(font, text)) / 2), y, colour, shadow);
// An outlined polygon lit from the top left: its rim facing the light in one
// colour, the rim facing away in another.
function shadedPolygon(f: Frame, points: Points, base: Rgb, light: Rgb, shade: Rgb) {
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

// ---------- the broadcast layer every scene shares ----------

function clock(f: Frame, tv: TvFrame, temperature?: string) {
  const time = copenhagenClock(tv.now);
  const width = textWidth(FONT_TEXT, time);
  badge(f, TV_WIDTH - 9 - width, 1, TV_WIDTH - 1, 12, C.night);
  write(f, FONT_TEXT, time, TV_WIDTH - 5 - width, 3, C.white, C.ink);
  if (temperature) write(f, FONT_SMALL, temperature, TV_WIDTH - 3 - textWidth(FONT_SMALL, temperature), 12, C.yellow, C.ink);
}

function bubble(f: Frame, tv: TvFrame, tagX: number) {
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
function ticker(f: Frame, tv: TvFrame) {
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
function ramona(f: Frame, tv: TvFrame, x: number, y: number, pose: RamonaPose) {
  const blinking = !tv.reducedMotion && tv.now % 4_000 < FRAME_MS;
  const drawn: RamonaPose = blinking && pose === 'idle' ? 'blink' : blinking && pose === 'point' ? 'pointBlink' : pose;
  const talking = !tv.reducedMotion && tv.bubble.shown < tv.bubble.lines.join('').length && every(tv, 250) === 1;
  drawSprite(f, (talking ? RAMONA_TALKING : RAMONA_POSES)[drawn], x, y);
}

// ---------- the room ----------

// Wallpaper with a little diamond lattice, and the panelling under it.
function wall(f: Frame, top = 0, bottom = 46) {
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
const SKY_BANDS: Record<Light, [number, Rgb][]> = {
  night: [[0, C.ink], [10, C.night], [20, C.plum], [28, C.purple]],
  dawn: [[0, C.purple], [7, C.violet], [13, C.blush], [19, C.amber], [25, C.cream]],
  day: [[0, C.azure], [8, C.sky], [20, C.ice]],
  dusk: [[0, C.purple], [7, C.magenta], [13, C.pink], [19, C.orange], [25, C.yellow]],
};

function skyBands(f: Frame, light: Light, x0: number, x1: number, y0: number, y1: number) {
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

function windowPane(f: Frame, tv: TvFrame) {
  // The frame, lit from the top left.
  rect(f, 4, 4, 45, 44, C.bark);
  rect(f, 5, 5, 44, 43, C.wood);
  rect(f, 5, 5, 44, 6, C.oak);
  rect(f, 5, 5, 6, 43, C.oak);
  const x0 = 7, x1 = 43, y0 = 7, y1 = 41;
  skyBands(f, tv.light, x0, x1, y0, y1 - 4);
  const kind = tv.view?.kind ?? null;
  const grey = kind !== null && kind !== 'clear' && kind !== 'partly';
  if (tv.light === 'night' && !grey) {
    for (const [x, y, phase] of [[10, 10, 0], [19, 13, 1], [27, 9, 2], [36, 15, 3], [15, 19, 1], [40, 22, 0], [30, 25, 2]]) {
      if (tv.reducedMotion || (Math.floor(tv.now / 900) + phase) % 4 !== 0) setPixel(f, x, y, C.white);
    }
    fillEllipse(f, 34.5, 13.5, 3, 3, C.cream);
    fillEllipse(f, 33, 12.5, 2.4, 2.6, SKY_BANDS.night[0][1]);
  } else if (!grey && tv.light !== 'night') {
    const sun = tv.light === 'day' ? [34.5, 13.5] : [16.5, 31.5];
    fillEllipse(f, sun[0], sun[1], 3.5, 3.5, C.yellow);
    fillEllipse(f, sun[0] - 0.7, sun[1] - 0.7, 1.8, 1.8, C.cream);
  }
  // Clouds drift a pixel every two seconds and wrap across the pane.
  const drift = tv.reducedMotion ? 0 : Math.floor(tv.now / 2_000);
  const body = grey ? (tv.light === 'night' ? C.slate : C.grey) : C.white;
  const under = grey ? (tv.light === 'night' ? C.plum : C.slate) : tv.light === 'day' ? C.silver : C.blush;
  const clouds = grey ? [[0, 12, 16], [20, 18, 14], [10, 25, 12]] : tv.light === 'night' ? [] : [[3, 13, 10], [26, 21, 8]];
  for (const [offset, y, width] of clouds) {
    const x = x0 + ((offset + drift) % 52) - 8;
    const clip = (a: number, b: number) => [Math.max(x0, a), Math.min(x1, b)] as const;
    const [a, b] = clip(x + 2, x + width - 2);
    if (b > a) rect(f, a, y - 1, b, y, body);
    const [c, d] = clip(x, x + width);
    if (d > c) { rect(f, c, y, d, y + 2, body); rect(f, c, y + 2, d, y + 3, under); }
  }
  // Copenhagen: a row of roofs, a spire, and the lamps coming on.
  const city = tv.light === 'day' ? C.slate : C.night;
  const roof = tv.light === 'day' ? C.violet : C.plum;
  for (const [a, b, top] of [[7, 12, 32], [12, 16, 30], [16, 22, 33], [22, 28, 31], [28, 32, 33], [32, 38, 29], [38, 43, 32]]) {
    rect(f, a, top, b, y1 - 3, city);
    rect(f, a, top, b, top + 1, roof);
  }
  rect(f, 34, 22, 36, 29, city);
  setPixel(f, 35, 21, city);
  setPixel(f, 35, 23, C.green);
  if (tv.light !== 'day') for (const [x, y] of [[9, 34], [14, 32], [14, 35], [19, 35], [24, 33], [26, 35], [33, 31], [36, 34], [40, 34]]) setPixel(f, x, y, C.yellow);
  rect(f, x0, y1 - 3, x1, y1, C.blue);
  rect(f, x0 + 3, y1 - 2, x0 + 8, y1 - 1, tv.light === 'day' ? C.sky : C.amber);
  rect(f, x0 + 22, y1 - 1, x0 + 26, y1, tv.light === 'day' ? C.sky : C.amber);
  // What is falling outside, a step a frame.
  if (kind === 'drizzle' || kind === 'rain' || kind === 'heavy-rain' || kind === 'sleet' || kind === 'snow') {
    const snow = kind === 'snow' || kind === 'sleet';
    const fall = tv.reducedMotion ? 0 : tick(tv) * (snow ? 1 : 2);
    const count = kind === 'heavy-rain' ? 14 : kind === 'drizzle' ? 6 : 10;
    for (let i = 0; i < count; i++) {
      const x = x0 + 1 + ((i * 17 + (snow ? Math.floor(fall / 6) : 0)) % 35);
      const y = y0 + ((i * 11 + fall) % 30);
      setPixel(f, x, y, snow ? C.white : C.sky);
      if (!snow) setPixel(f, x, y + 1, C.azure);
    }
  }
  if (kind === 'fog') for (const y of [12, 19, 26, 33]) for (let x = x0; x < x1; x++) if ((x + y) % 3) setPixel(f, x, y, C.silver);
  // The mullion, the glass's glint, the sill and the plant on it.
  rect(f, 24, 7, 26, 41, C.wood);
  rect(f, 24, 7, 25, 41, C.oak);
  for (const [x, y] of [[9, 9], [10, 8], [28, 9], [29, 8]]) setPixel(f, x, y, C.white);
  rect(f, 2, 43, 48, 46, C.oak);
  rect(f, 2, 43, 48, 44, C.tan);
  rect(f, 2, 46, 48, 47, C.bark);
  drawSprite(f, PLANT, 10, 35);
  // Curtains, gathered at the sides.
  for (const [a, b] of [[1, 7], [42, 48]]) {
    rect(f, a, 2, b, 44, C.pink);
    for (let x = a + 1; x < b; x += 2) rect(f, x, 2, x + 1, 44, C.magenta);
    rect(f, a, 2, a + 1, 44, C.blush);
    rect(f, a, 30, b, 32, C.yellow);
    rect(f, a, 31, b, 32, C.amber);
  }
  rect(f, 0, 1, 50, 3, C.bark);
  rect(f, 0, 1, 50, 2, C.oak);
}

function monitor(f: Frame, tv: TvFrame) {
  rect(f, 112, 17, 158, 42, C.ink);
  rect(f, 113, 18, 157, 41, C.slate);
  rect(f, 113, 18, 157, 19, C.grey);
  rect(f, 132, 42, 138, 45, C.ink);
  rect(f, 133, 42, 137, 44, C.slate);
  const x0 = 115, x1 = 155, y0 = 20, y1 = 39;
  rect(f, x0, y0, x1, y1, C.navy);
  const view = tv.view;
  if (!view) {
    // No forecast at all: the monitor shows snow, the honest picture of a
    // channel with no signal.
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const noise = (x * 7 + y * 13 + (tv.reducedMotion ? 0 : tick(tv)) * 29) % 11;
      if (noise < 3) setPixel(f, x, y, noise === 0 ? C.silver : C.slate);
    }
    rect(f, x0 + 1, 26, x1 - 1, 34, C.ink);
    centred(f, FONT_SMALL, 'NO SIGNAL', x0, x1, 28, C.white);
    return;
  }
  for (let y = y0 + 1; y < y1; y += 2) rect(f, x0, y, x1, y + 1, C.blue);
  write(f, FONT_TEXT, 'NOW', x0 + 2, y0 + 1, C.white, C.ink);
  const night = tv.light === 'night';
  drawSprite(f, ICONS[conditionIcon(view.kind, night)], x1 - 9, y0 + 2);
  const value = String(Math.round(view.temperature));
  const width = write(f, FONT_TEXT, value, x0 + 2, y0 + 10, C.cream, C.ink);
  write(f, FONT_SMALL, '°', x0 + 3 + width, y0 + 10, C.cream);
  write(f, FONT_SMALL, view.wet ? 'WET' : 'DRY', x1 - 13, y0 + 12, view.wet ? C.sky : C.yellow, C.ink);
  // A forecast that is old or failing to refresh: a dot that blinks.
  if (tv.weatherOffline && !every(tv, 500)) fillEllipse(f, x1 - 3, y1 - 3, 1.5, 1.5, C.red);
}

function onAirSign(f: Frame) {
  const text = 'ON AIR';
  const width = textWidth(FONT_SMALL, text);
  const x = Math.round((TV_WIDTH - width) / 2) - 4;
  badge(f, x, 7, x + width + 8, 15, C.red, C.blush);
  write(f, FONT_SMALL, text, x + 4, 9, C.white, C.wine);
}

function studio(f: Frame, tv: TvFrame) {
  wall(f);
  windowPane(f, tv);
  // The backdrop: a sunburst, the oldest trick in a television studio.
  rect(f, 52, 4, 110, 47, C.ink);
  for (let y = 5; y < 46; y++) for (let x = 53; x < 109; x++) {
    const angle = Math.atan2(y - 50, x - 80.5);
    setPixel(f, x, y, Math.floor((angle + Math.PI) / (Math.PI / 10)) % 2 ? C.violet : C.purple);
  }
  rect(f, 53, 5, 109, 6, C.lilac);
  drawSprite(f, BACKDROP_HOUSE, 76, 16);
  for (const x of [56, 102]) drawSprite(f, SPOTLIGHT, x, 6);
  onAirSign(f);
  monitor(f, tv);
  // She waves while a new page is being typed, and stands still to let it be read.
  const fresh = tv.elapsed % PAGE_MS < 1_500 && !tv.reducedMotion;
  ramona(f, tv, 73, 25, fresh ? (every(tv, 250) ? 'waveLow' : 'wave') : 'idle');
  // The desk: a wooden top lit from above, a pink front and the channel's plate.
  rect(f, 25, 43, 136, BUBBLE_TOP, C.ink);
  rect(f, 26, 44, 135, 47, C.oak);
  rect(f, 26, 44, 135, 45, C.tan);
  rect(f, 26, 47, 135, 48, C.wood);
  rect(f, 26, 48, 135, BUBBLE_TOP, C.magenta);
  rect(f, 26, 49, 135, 50, C.pink);
  for (let x = 30; x < 135; x += 12) rect(f, x, 50, x + 1, BUBBLE_TOP, C.wine);
  const plate = 'HOME TV';
  const plateWidth = textWidth(FONT_TEXT, plate);
  badge(f, 80 - plateWidth / 2 - 4, 50, 80 + plateWidth / 2 + 5, BUBBLE_TOP + 1, C.night);
  centred(f, FONT_TEXT, plate, 75, 86, 51, C.yellow);
  // On the desk: a mug with steam, a pile of papers, the microphone, the cat
  // asleep in the warm of the lamps, and a cactus that flowers.
  drawSprite(f, MUG, 33, 39);
  const steam = tv.reducedMotion ? 0 : Math.floor(tv.now / 500) % 3;
  for (let i = 0; i < 3; i++) setPixel(f, 35 + ((i + steam) % 2), 37 - i - (steam % 2), C.white);
  rect(f, 43, 41, 55, 44, C.ink);
  rect(f, 44, 41, 54, 43, C.white);
  rect(f, 45, 42, 52, 43, C.silver);
  drawSprite(f, MIC, 90, 36);
  const breath = !tv.reducedMotion && Math.floor(tv.now / 1_500) % 2 === 1;
  drawSprite(f, breath ? CAT_BREATH : CAT, 100, breath ? 37 : 38);
  if (!tv.reducedMotion) {
    const z = Math.floor(tv.now / 600) % 6;
    write(f, FONT_SMALL, 'Z', 113 + (z >> 1), 35 - z, C.lilac);
  }
  drawSprite(f, CACTUS, 123, 35);
  clock(f, tv, tv.view ? degrees(tv.view.temperature) : undefined);
  bubble(f, tv, 5);
  ticker(f, tv);
}

// ---------- the weather wall ----------

// The map is home's own corner of North Zealand, framed as the old forecast
// map was: Hillerød at the top, Copenhagen at the bottom, the Øresund down the
// right. Places are given as longitude and latitude and projected onto the
// panel, which makes a pixel about 0.75 km either way.
const MAP = { x0: 52, x1: 102, y0: 4, y1: 57, west: 12.17, east: 12.76, north: 55.98, south: 55.61 };
const project = (lon: number, lat: number): readonly [number, number] => [
  MAP.x0 + ((lon - MAP.west) / (MAP.east - MAP.west)) * (MAP.x1 - MAP.x0),
  MAP.y0 + ((MAP.north - lat) / (MAP.north - MAP.south)) * (MAP.y1 - MAP.y0),
];
const at = (lon: number, lat: number) => project(lon, lat).map(Math.round) as unknown as readonly [number, number];
// The coast from Espergærde down to Amager, closed round the western edge.
const LAND: Points = ([
  [12.17, 55.98], [12.55, 55.98], [12.53, 55.95], [12.56, 55.9], [12.55, 55.87], [12.57, 55.84], [12.59, 55.8], [12.6, 55.77],
  [12.58, 55.74], [12.6, 55.7], [12.62, 55.68], [12.66, 55.65], [12.68, 55.61], [12.17, 55.61],
] as const).map(([lon, lat]) => project(lon, lat));
const LAKES = [[12.40, 55.80, 2.2, 1.2], [12.36, 55.82, 1.2, 0.8], [12.51, 55.78, 1, 0.7], [12.45, 55.77, 0.9, 0.6]] as const;
const WOODS = [[12.33, 55.97, 4], [12.30, 55.90, 2.5], [12.48, 55.83, 2], [12.40, 55.76, 2], [12.57, 55.79, 1.6], [12.22, 55.70, 2.2]] as const;
// The A line, Hillerød to Copenhagen: the train in the ticker, on the map.
const RAIL = ([[12.300, 55.927], [12.358, 55.871], [12.428, 55.846], [12.473, 55.811], [12.503, 55.768], [12.567, 55.731], [12.571, 55.683]] as const)
  .map(([lon, lat]) => at(lon, lat));
const HILLEROD = at(12.300, 55.927);
const COPENHAGEN = at(12.568, 55.676);
const HOME = at(12.538, 55.738);

// Where the presenter stands: the studio floor to the right of the wall, and
// a wooden crate, because she is small and the board is not.
const PRESENTER = [113, 27] as const;
function stage(f: Frame) {
  wall(f, 0, 46);
  rect(f, 104, 50, TV_WIDTH, BUBBLE_TOP, C.wood);
  rect(f, 104, 50, TV_WIDTH, 51, C.oak);
  for (let x = 108; x < TV_WIDTH; x += 9) rect(f, x, 51, x + 1, BUBBLE_TOP, C.bark);
  rect(f, 109, 49, 131, BUBBLE_TOP, C.ink);
  rect(f, 110, 50, 130, BUBBLE_TOP, C.oak);
  rect(f, 110, 50, 130, 51, C.tan);
  rect(f, 110, 53, 130, 54, C.wood);
  rect(f, 112, 51, 113, BUBBLE_TOP, C.wood);
  rect(f, 127, 51, 128, BUBBLE_TOP, C.wood);
  rect(f, 129, 50, 130, BUBBLE_TOP, C.wood);
}

// The board both forecast scenes are drawn on: a bezel lit along its top.
function board(f: Frame) {
  rect(f, 1, 1, 105, BUBBLE_TOP, C.ink);
  rect(f, 2, 2, 104, BUBBLE_TOP - 1, C.slate);
  rect(f, 2, 2, 104, 3, C.grey);
}

function pointer(f: Frame, tv: TvFrame, x: number, y: number, tipX: number, tipY: number) {
  const bob = every(tv, 500);
  const hx = x + POINT_HAND[0], hy = y + POINT_HAND[1];
  for (const [dx, dy] of [[1, 0], [0, 1]]) drawLine(f, hx + dx, hy + dy, tipX + dx, tipY + bob + dy, C.ink);
  drawLine(f, hx, hy, tipX, tipY + bob, C.yellow);
  setPixel(f, tipX, tipY + bob, C.red);
  setPixel(f, tipX - 1, tipY + bob, C.ink);
  setPixel(f, tipX, tipY + bob - 1, C.ink);
}

function weather(f: Frame, tv: TvFrame) {
  stage(f);
  const view = tv.view;
  board(f);
  const { x0, x1, y0, y1 } = MAP;
  // The map: sea, land lit from the top left, woods, lakes and the line.
  rect(f, x0 - 1, y0, x0, y1, C.ink);
  rect(f, x0, y0, x1, y1, C.blue);
  for (let y = y0 + 2; y < y1; y += 4) for (let x = x0 + 2 + (y % 8); x < x1; x += 9) rect(f, x, y, x + 3, y + 1, C.azure);
  shadedPolygon(f, LAND, C.leaf, C.lime, C.green);
  for (const [lon, lat, r] of WOODS) {
    const [cx, cy] = project(lon, lat);
    fillEllipse(f, cx, cy, r, r * 0.8, C.green, (x, y) => x >= x0 && y >= y0);
    setPixel(f, Math.round(cx), Math.round(cy), C.forest);
    setPixel(f, Math.round(cx) - 1, Math.round(cy) + 1, C.forest);
  }
  for (const [lon, lat, rx, ry] of LAKES) {
    const [cx, cy] = project(lon, lat);
    fillEllipse(f, cx, cy, rx, ry, C.azure);
  }
  RAIL.slice(1).forEach(([bx, by], i) => {
    const [ax, ay] = RAIL[i];
    const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 0; k <= steps; k += 2) setPixel(f, Math.round(ax + ((bx - ax) * k) / steps), Math.round(ay + ((by - ay) * k) / steps), C.red);
  });
  rect(f, x0, y0, x1, y0 + 1, C.navy);
  // The two towns, and home with the temperature there.
  for (const [x, y] of [HILLEROD, COPENHAGEN]) { rect(f, x - 1, y - 1, x + 2, y + 2, C.ink); setPixel(f, x, y, C.white); }
  write(f, FONT_SMALL, 'HILLERØD', HILLEROD[0] + 3, HILLEROD[1] - 6, C.white, C.ink);
  write(f, FONT_SMALL, 'CPH', COPENHAGEN[0] - 14, COPENHAGEN[1] + 1, C.white, C.ink);
  if (view?.ribbon.some(entry => entry.band !== 'dry')) {
    // Rain on its way: the cloud drifts in from the west, dripping.
    const x = x0 + 1 + (tv.reducedMotion ? 8 : Math.floor((tv.elapsed / 20_000) * 18));
    const frozen = view.ribbon.some(entry => entry.kind === 'snow' || entry.kind === 'sleet');
    for (let i = 0; i < 6; i++) {
      const dx = x + 3 + i * 2, dy = 27 + ((i * 3 + (tv.reducedMotion ? 0 : tick(tv))) % 7);
      setPixel(f, dx, dy, frozen ? C.white : C.sky);
    }
    drawSprite(f, MAP_CLOUD, x, 20);
  } else if (view) {
    drawSprite(f, MAP_SUN, x0 + 3, 40);
  }
  drawSprite(f, HOUSE, HOME[0] - 2, HOME[1] - 2);
  if (view) {
    const temperature = degrees(view.temperature);
    write(f, FONT_TEXT, temperature, HOME[0] - 5 - textWidth(FONT_TEXT, temperature), HOME[1] - 3, C.white, C.ink);
  }

  // The next hours as a list beside the map, three hours apart: the hour,
  // its weather, its temperature.
  rect(f, 4, 4, x0 - 1, 13, C.navy);
  write(f, FONT_TEXT, copenhagenHour(tv.now) >= 17 ? 'TONIGHT' : 'TODAY', 6, 5, C.white, C.ink);
  rect(f, 4, 13, x0 - 1, y1, C.night);
  const cells = view ? hourCells(view.ribbon) : [];
  if (!cells.length) centred(f, FONT_SMALL, 'NO FORECAST', 4, x0 - 1, 32, C.lilac);
  const night = tv.light === 'night';
  cells.forEach((cell, i) => {
    const top = 13 + i * 7;
    if (i === 0) rect(f, 4, top, x0 - 1, top + 7, C.purple);
    else if (i % 2 === 0) rect(f, 4, top, x0 - 1, top + 7, C.plum);
    write(f, FONT_SMALL, i === 0 ? 'NOW' : String(cell.hour).padStart(2, '0'), 7, top + 1, i === 0 ? C.yellow : C.lilac);
    const dark = cell.hour >= 21 || cell.hour < 6;
    drawSprite(f, ICONS[conditionIcon(cell.kind, night && i === 0 ? true : dark)], 23, top + 1);
    const temperature = degrees(cell.temperature);
    write(f, FONT_SMALL, temperature, x0 - 4 - textWidth(FONT_SMALL, temperature), top + 1, C.white);
  });

  const [x, y] = PRESENTER;
  pointer(f, tv, x, y, HOME[0] + 4, HOME[1]);
  ramona(f, tv, x, y, 'point');
  clock(f, tv);
  bubble(f, tv, 122);
  ticker(f, tv);
}

function week(f: Frame, tv: TvFrame) {
  stage(f);
  board(f);
  rect(f, 4, 4, 102, 13, C.navy);
  write(f, FONT_TEXT, 'THIS WEEK', 6, 5, C.white, C.ink);
  rect(f, 4, 13, 102, BUBBLE_TOP - 1, C.night);
  const days = (tv.days ?? []).slice(0, 7);
  if (!days.length) centred(f, FONT_TEXT, 'NO FORECAST', 4, 102, 30, C.lilac);
  const warmest = days.reduce((best, day, index) => day.high > days[best].high ? index : best, 0);
  days.forEach((day, i) => {
    const x0 = 4 + Math.round((i * 98) / 7), x1 = 4 + Math.round(((i + 1) * 98) / 7);
    const hot = i === warmest;
    pill(f, x0 + 1, 14, x1, BUBBLE_TOP - 2, hot ? C.magenta : C.plum);
    rect(f, x0 + 2, 14, x1 - 1, 15, hot ? C.pink : C.purple);
    // Two letters: three of these glyphs do not fit a seventh of the board.
    centred(f, FONT_SMALL, day.label.slice(0, 2).toUpperCase(), x0 + 1, x1, 18, hot ? C.white : C.lilac);
    drawSprite(f, ICONS[conditionIcon(day.kind)], Math.round((x0 + x1 - 7) / 2) + 1, 27);
    centred(f, FONT_SMALL, degrees(day.high), x0 + 1, x1, 38, C.white);
    centred(f, FONT_SMALL, degrees(day.low), x0 + 1, x1, 47, hot ? C.petal : C.lilac);
  });
  // The warmest card is lit, so she presents the week rather than pointing
  // across six other days to reach it.
  const fresh = tv.elapsed % PAGE_MS < 1_500 && !tv.reducedMotion;
  ramona(f, tv, PRESENTER[0], PRESENTER[1], fresh ? (every(tv, 250) ? 'waveLow' : 'wave') : 'idle');
  clock(f, tv);
  bubble(f, tv, 122);
  ticker(f, tv);
}

// ---------- LEAVE NOW ----------

// Colourful houses, as Copenhagen's are: where each starts and ends, how
// tall it stands, and the colour of its front.
const HOUSES: [number, number, number, keyof typeof C][] = [
  [0, 12, 24, 'amber'], [12, 22, 28, 'azure'], [22, 36, 21, 'red'], [36, 46, 26, 'leaf'], [46, 58, 22, 'yellow'], [58, 70, 28, 'blush'],
  [70, 82, 23, 'sky'], [82, 94, 27, 'orange'], [94, 108, 21, 'lilac'], [108, 120, 26, 'amber'], [120, 134, 22, 'leaf'], [134, 146, 27, 'red'], [146, 160, 23, 'azure'],
];

function leave(f: Frame, tv: TvFrame) {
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

export function drawTv(f: Frame, tv: TvFrame) {
  switch (tv.scene) {
    case 'weather': return weather(f, tv);
    case 'week': return week(f, tv);
    case 'leave': return leave(f, tv);
    default: return studio(f, tv);
  }
}
