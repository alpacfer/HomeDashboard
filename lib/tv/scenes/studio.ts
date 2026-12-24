// The studio: the window, the monitor and her desk.

import {
  BACKDROP_HOUSE, CACTUS, CAT, CAT_BREATH, ICONS, MIC, MUG, PALETTE as C, PLANT, SPOTLIGHT, conditionIcon,
} from '@/lib/shared/tv-art';
import { FONT_SMALL, FONT_TEXT, drawSprite, fillEllipse, setPixel, textWidth, type Frame } from '@/lib/shared/pixel';
import { degrees, PAGE_MS } from '@/lib/tv/script';
import {
  TV_WIDTH, BUBBLE_TOP, rect, badge, tick, every, write, centred, clock, bubble, ticker, ramona, wall, SKY_BANDS, skyBands,
  type TvFrame,
} from './kit';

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

export function studio(f: Frame, tv: TvFrame) {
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
