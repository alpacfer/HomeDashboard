// The forecast wall: the map of the weather scene and the cards of the week.

import { copenhagenHour } from '@/lib/shared/copenhagen';
import { HOUSE, ICONS, MAP_CLOUD, MAP_SUN, PALETTE as C, POINT_HAND, conditionIcon } from '@/lib/shared/tv-art';
import { FONT_SMALL, FONT_TEXT, drawLine, drawSprite, fillEllipse, setPixel, textWidth, type Frame } from '@/lib/shared/pixel';
import { degrees, hourCells, PAGE_MS } from '@/lib/tv/script';
import {
  TV_WIDTH, BUBBLE_TOP, rect, pill, tick, every, write, centred, shadedPolygon, clock, bubble, ticker, ramona, wall, type TvFrame,
  type Points,
} from './kit';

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

export function weather(f: Frame, tv: TvFrame) {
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

export function week(f: Frame, tv: TvFrame) {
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
