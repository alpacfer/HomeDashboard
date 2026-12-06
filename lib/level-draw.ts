// Every pixel of the level: the sky and what scrolls under it, the ground, the
// buses with their timetables on their sides, the train, the forecast hours'
// gates, the week's columns, the fox who runs it, and the header and footer. One function,
// drawLevel, paints a 320 x 180 frame from a level and the facts; it is pure,
// so a test can draw any moment and read the pixels back. See docs/LEVEL.md.
//
// Words in the level are FONT_TEXT at twice its size: fourteen grid pixels,
// which at four screen pixels each is the 56 that Home TV's words are. The
// header and footer are the same font at its own size, half that: they are the
// glance between two buses, and at full size they crowded the level.

import { COIN, HERO, HERO_HEIGHT, HERO_PAWS, HERO_SLIDE, HERO_WIDTH, SLIDE_HEIGHT, thingSize, thingSprite, UMBRELLA, UMBRELLA_GRIP } from './level-art';
import { footerCells, trainWords, WET_KINDS, type LevelFacts, type Tone } from './level-facts';
import {
  BASE, BUS_WIDTH, CAMERA_X, COLUMN_WIDTH, CYCLE_SECONDS, FOOTER_TOP, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH, loopSeconds, riddenX, RIDE_AT,
  TRAIN_HEIGHT, TRAIN_WIDTH, WATER_TOP, type Ground, type Level, type Prop,
} from './level-world';
import { drawLine, drawSprite, drawText, fillEllipse, fillRect, FONT_TEXT, setPixel, textWidth, type Frame, type Rgb } from './pixel';
import { BUS_ICON, conditionIcon, ICONS, PALETTE } from './tv-art';
import type { Light } from './tv-script';

const P = PALETTE;
const W = LEVEL_WIDTH;

export type Hud = { clock: string; date: string; light: Light };

export const TEXT_SCALE = 2;
export const TEXT_HEIGHT = FONT_TEXT.height * TEXT_SCALE;
const wide = (text: string) => textWidth(FONT_TEXT, text, TEXT_SCALE);
function words(frame: Frame, text: string, x: number, y: number, colour: Rgb, shadow?: Rgb) {
  return drawText(frame, FONT_TEXT, text, Math.round(x), Math.round(y), colour, { scale: TEXT_SCALE, shadow });
}
const centred = (frame: Frame, text: string, cx: number, y: number, colour: Rgb, shadow?: Rgb) => words(frame, text, cx - wide(text) / 2, y, colour, shadow);
const degrees = (value: number) => value + '°';
// The header's and footer's size.
export const HUD_TEXT_HEIGHT = FONT_TEXT.height;
const smallWide = (text: string) => textWidth(FONT_TEXT, text);
const small = (frame: Frame, text: string, x: number, y: number, colour: Rgb) => drawText(frame, FONT_TEXT, text, Math.round(x), Math.round(y), colour);

// ---------- the sky, and whose sky each column is under ----------

// Top to bottom. The last is the horizon's.
const SKY: Record<Light, readonly Rgb[]> = {
  day: [P.azure, P.sky, P.sky, P.ice],
  dawn: [P.violet, P.lilac, P.blush, P.petal],
  dusk: [P.plum, P.purple, P.magenta, P.orange],
  night: [P.ink, P.night, P.night, P.plum],
};
const FAR: Record<Light, Rgb> = { day: P.azure, dawn: P.violet, dusk: P.purple, night: P.purple };
const TOWN: Record<Light, readonly [Rgb, Rgb]> = { day: [P.lilac, P.ice], dawn: [P.purple, P.cream], dusk: [P.wine, P.amber], night: [P.night, P.yellow] };
const NEAR: Record<Light, Rgb> = { day: P.green, dawn: P.forest, dusk: P.plum, night: P.ink };
const CLOUD: Record<Light, readonly [Rgb, Rgb]> = { day: [P.white, P.silver], dawn: [P.white, P.petal], dusk: [P.blush, P.pink], night: [P.purple, P.plum] };

// A forecast hour brings its own sky and weather to the stretch of level it
// owns, so each screen column is under one light and one weather: the hour's
// where there is one, the real one's elsewhere.
type Columns = { light: Light[]; wet: Uint8Array; snow: Uint8Array; fog: Uint8Array };
const EDGE = 4;

function columns(l: Level, facts: LevelFacts, light: Light, at: (x: number) => number): Columns {
  const wetNow = facts.kind !== null && WET_KINDS.includes(facts.kind);
  const cols: Columns = {
    light: new Array<Light>(W).fill(light),
    wet: new Uint8Array(W).fill(wetNow ? 1 : 0),
    snow: new Uint8Array(W).fill(facts.kind === 'snow' ? 1 : 0),
    fog: new Uint8Array(W).fill(facts.kind === 'fog' ? 1 : 0),
  };
  for (const prop of l.props) {
    if (prop.kind !== 'weather') continue;
    const from = Math.max(0, at(prop.x)), to = Math.min(W, at(prop.x + prop.w));
    for (let x = from; x < to; x++) {
      cols.light[x] = prop.night ? 'night' : 'day';
      cols.wet[x] = prop.wet ? 1 : 0;
      cols.snow[x] = prop.snow ? 1 : 0;
      cols.fog[x] = prop.fog ? 1 : 0;
    }
  }
  return cols;
}

function drawSky(frame: Frame, cols: Columns, ambient: Light) {
  const span = WATER_TOP - HUD_HEIGHT, bands = 4, band = span / bands;
  for (let y = HUD_HEIGHT; y < WATER_TOP; y++) {
    const index = Math.min(bands - 1, Math.floor((y - HUD_HEIGHT) / band));
    // The last rows of a band are a checker of it and the next: a blend in two colours.
    const blend = index < bands - 1 && (index + 1) * band - (y - HUD_HEIGHT) <= 4;
    for (let x = 0; x < W; x++) {
      // And the first columns of an hour's sky are a checker of it and the sky beside it.
      const own = cols.light[x];
      const edge = own !== ambient && (cols.light[Math.max(0, x - EDGE)] !== own || cols.light[Math.min(W - 1, x + EDGE)] !== own);
      const sky = SKY[edge && (x + y) % 2 === 0 ? ambient : own];
      setPixel(frame, x, y, blend && (x + y) % 2 === 0 ? sky[index + 1] : sky[index]);
    }
  }
}

function drawStars(frame: Frame, cols: Columns, time: number) {
  for (let i = 0; i < 44; i++) {
    const x = (i * 53 + 17) % W, y = HUD_HEIGHT + 3 + (i * 29) % 74;
    if (cols.light[x] !== 'night' || (i + Math.floor(time * 2)) % 9 === 0) continue;
    setPixel(frame, x, y, i % 5 === 0 ? P.cream : P.lilac);
    if (i % 11 === 0) { setPixel(frame, x + 1, y, P.cream); setPixel(frame, x, y + 1, P.cream); setPixel(frame, x - 1, y, P.cream); setPixel(frame, x, y - 1, P.cream); }
  }
}

const SUN_X = 266;
function drawSunOrMoon(frame: Frame, cols: Columns) {
  const light = cols.light[SUN_X];
  if (light === 'night') {
    fillEllipse(frame, SUN_X, 42, 8, 8, P.cream);
    fillEllipse(frame, SUN_X + 4, 39, 7, 7, SKY.night[0]);
    return;
  }
  const y = light === 'day' ? 42 : 100;
  fillEllipse(frame, SUN_X, y, 11, 11, light === 'day' ? P.cream : P.amber);
  fillEllipse(frame, SUN_X, y, 8, 8, light === 'day' ? P.yellow : P.yellow);
  fillEllipse(frame, SUN_X - 2, y - 2, 3, 3, P.cream);
}

const mod = (value: number, by: number) => ((value % by) + by) % by;
// A whole number per block of the far town, the same every time it is asked.
const hash = (n: number) => (Math.imul(n | 0, 0x9e3779b1) >>> 0) % 100;

function drawBackdrop(frame: Frame, l: Level, facts: LevelFacts, cols: Columns) {
  // More cloud in the sky the more there is in the forecast.
  const cloudy = facts.kind === null || facts.kind === 'clear' ? 2 : facts.kind === 'partly' ? 4 : 7;
  for (let i = 0; i < cloudy; i++) {
    const x = Math.round(mod(i * 97 - l.travel * 0.12, W + 120)) - 60, y = 28 + (i * 23) % 44;
    const [lit, shade] = CLOUD[cols.light[Math.max(0, Math.min(W - 1, x))]];
    fillEllipse(frame, x, y + 3, 16, 4, shade);
    fillEllipse(frame, x - 6, y, 8, 5, lit);
    fillEllipse(frame, x + 5, y - 2, 9, 6, lit);
    fillEllipse(frame, x + 1, y + 2, 14, 3, lit);
  }
  for (let x = 0; x < W; x++) {
    const light = cols.light[x];
    const far = l.travel * 0.25 + x;
    const hill = WATER_TOP - Math.round(34 + 9 * Math.sin(far / 41) + 5 * Math.sin(far / 17 + 2));
    fillRect(frame, x, hill, x + 1, WATER_TOP, FAR[light]);
    // A town of blocks fourteen wide: some lots are empty, the rest are a house.
    const street = Math.floor(l.travel * 0.4) + x, block = Math.floor(street / 14), within = street % 14;
    const lot = hash(block);
    if (lot < 55 && within < 12) {
      const roof = WATER_TOP - 18 - (lot % 24), [wall, glass] = TOWN[light];
      fillRect(frame, x, roof, x + 1, WATER_TOP, wall);
      if (within % 4 === 1) for (let y = roof + 3; y < WATER_TOP - 14; y += 6) if (hash(block * 7 + y + within) < 60) fillRect(frame, x, y, x + 1, y + 2, glass);
    }
    const near = l.travel * 0.6 + x;
    const bank = WATER_TOP - Math.round(15 + 5 * Math.sin(near / 29) + 3 * Math.sin(near / 11 + 1));
    fillRect(frame, x, bank, x + 1, WATER_TOP, NEAR[light]);
  }
}

function drawWater(frame: Frame, l: Level, cols: Columns) {
  for (let x = 0; x < W; x++) {
    const dark = cols.light[x] === 'night';
    fillRect(frame, x, WATER_TOP, x + 1, WATER_TOP + 1, dark ? P.blue : P.sky);
    fillRect(frame, x, WATER_TOP + 1, x + 1, FOOTER_TOP - 3, dark ? P.navy : P.blue);
    fillRect(frame, x, FOOTER_TOP - 3, x + 1, FOOTER_TOP, dark ? P.ink : P.navy);
    if (mod(x + Math.floor(l.travel) - Math.floor(l.time * 5), 22) < 5) setPixel(frame, x, WATER_TOP + 2, dark ? P.blue : P.azure);
    if (mod(x + Math.floor(l.travel) + Math.floor(l.time * 3), 31) < 7) setPixel(frame, x, WATER_TOP + 4, dark ? P.blue : P.azure);
  }
}

// ---------- the ground ----------

// Drawn a column at a time, by how far along the piece the column is, so the
// texture travels with the ground and not with the screen.
function drawGround(frame: Frame, piece: Ground, left: number) {
  const top = Math.round(piece.top + piece.fall), bottom = piece.thin ? top + 5 : FOOTER_TOP;
  const from = Math.max(0, left), to = Math.min(W, left + piece.w);
  const dark = piece.night;
  for (let x = from; x < to; x++) {
    const u = x - left;
    const col = (y0: number, y1: number, colour: Rgb) => fillRect(frame, x, Math.min(bottom, top + y0), x + 1, Math.min(bottom, top + y1), colour);
    switch (piece.skin) {
      case 'grass':
        col(5, 99, dark ? P.bark : P.wood);
        col(0, 1, dark ? P.leaf : P.lime);
        col(1, u % 9 === 3 ? 6 : 4, dark ? P.green : P.leaf);
        col(4, 5, dark ? P.forest : P.green);
        if (u % 11 === 5) col(9, 11, dark ? P.wood : P.oak);
        if (u % 17 === 2) col(15, 17, dark ? P.wood : P.oak);
        break;
      case 'road':
        col(0, 1, P.grey);
        col(1, 14, P.slate);
        col(14, 99, P.night);
        if (u % 24 < 12) col(6, 8, P.yellow);
        break;
      case 'stone':
        col(0, 2, P.silver);
        col(2, 99, P.grey);
        for (let y = 7; y < 30; y += 6) col(y, y + 1, P.slate);
        if (u % 12 === 0) { col(2, 7, P.slate); col(13, 19, P.slate); }
        if (u % 12 === 6) col(7, 13, P.slate);
        break;
      case 'rail':
        col(0, 1, P.silver);
        col(1, 2, P.grey);
        col(2, 5, u % 8 < 3 ? P.wood : P.bark);
        col(5, 99, P.slate);
        if (u % 7 === 2) col(8, 9, P.grey);
        if (u % 13 === 6) col(13, 14, P.grey);
        break;
      case 'ice':
        col(0, 2, P.white);
        col(2, 6, P.ice);
        col(6, 14, P.sky);
        col(14, 99, P.azure);
        if (u % 13 === 4) col(3, 5, P.white);
        if (u % 19 === 9) col(8, 11, P.ice);
        break;
      case 'wood':
        col(0, 2, P.oak);
        col(2, 99, P.wood);
        if (u % 14 === 13) col(0, 99, P.bark);
        if (piece.thin) col(4, 5, P.bark);
        break;
      case 'block':
        col(0, 1, P.cream);
        col(1, 99, P.oak);
        for (let y = 6; y < 30; y += 6) col(y, y + 1, P.bark);
        if (u % 12 === 0) { col(1, 6, P.bark); col(12, 18, P.bark); }
        if (u % 12 === 6) col(6, 12, P.bark);
        if (u === 0 || u === piece.w - 1) col(0, 99, P.bark);
        break;
      default:
        // A day's column, plain so the day can be written down it.
        col(0, 2, P.lilac);
        col(2, 99, u < 2 ? P.violet : u >= piece.w - 3 ? P.plum : P.purple);
    }
  }
}

// ---------- the things that carry the information ----------

const LIVERY = [P.orange, P.leaf, P.azure];

function drawBus(frame: Frame, x: number, prop: Extract<Prop, { kind: 'bus' }>) {
  const top = BASE - prop.height, right = x + BUS_WIDTH;
  fillRect(frame, x, top, right, BASE - 4, P.ink);
  fillRect(frame, x + 1, top + 1, right - 1, BASE - 5, P.yellow);
  fillRect(frame, x + 1, top + 1, right - 1, top + 3, P.cream);
  fillRect(frame, x + 1, BASE - 10, right - 1, BASE - 8, LIVERY[prop.livery % LIVERY.length]);
  fillRect(frame, x + 1, BASE - 8, right - 1, BASE - 5, P.amber);
  // The destination blind: amber on black, as on the front of the real one.
  const blind = prop.board.line + ' ' + prop.board.destination;
  fillRect(frame, x + 4, top + 3, x + 12 + wide(blind), top + 19, P.ink);
  words(frame, blind, x + 8, top + 4, P.amber);
  fillRect(frame, right - 14, top + 4, right - 2, top + 19, P.sky);
  fillRect(frame, right - 14, top + 4, right - 2, top + 7, P.ice);
  // A deck of windows for every four departures, and the times in the windows.
  for (let row = 0; row < prop.rows; row++) {
    const y = top + 20 + row * 17;
    fillRect(frame, x + 4, y, right - 4, y + 16, P.navy);
    for (let cell = 1; cell < 4; cell++) fillRect(frame, x + 4 + cell * 58 - 1, y, x + 4 + cell * 58, y + 16, P.yellow);
    prop.board.times.slice(row * 4, row * 4 + 4).forEach((time, cell) => {
      const tx = x + 8 + cell * 58;
      words(frame, time.clock, tx, y + 1, time.cancelled ? P.red : time.late ? P.orange : P.white);
      if (time.cancelled) fillRect(frame, tx - 2, y + 7, tx + wide(time.clock) + 2, y + 9, P.red);
    });
  }
  if (!prop.board.times.length) words(frame, 'NO TIMES', x + 8, top + 21, P.grey);
  for (const wheel of [x + 38, right - 44]) {
    fillEllipse(frame, wheel, BASE - 4, 6, 6, P.ink);
    fillEllipse(frame, wheel, BASE - 4, 2, 2, P.grey);
  }
  fillRect(frame, right - 3, BASE - 14, right - 1, BASE - 11, P.cream);
  fillRect(frame, x + 1, BASE - 14, x + 3, BASE - 11, P.red);
}

const TRAIN_TONE = { 'on-time': P.lime, late: P.amber, cancelled: P.red, unknown: P.grey } as const;

function drawTrain(frame: Frame, x: number, prop: Extract<Prop, { kind: 'train' }>, time: number) {
  const top = BASE - TRAIN_HEIGHT, right = x + TRAIN_WIDTH;
  for (const wheel of [x + 22, x + 38, right - 38, right - 22]) fillEllipse(frame, wheel, BASE + 1, 3, 3, P.ink);
  fillRect(frame, x, top, right, BASE - 1, P.ink);
  fillRect(frame, x + 1, top + 1, right - 1, BASE - 2, P.red);
  fillRect(frame, x + 1, top + 1, right - 1, top + 3, P.silver);
  fillRect(frame, x + 1, BASE - 9, right - 1, BASE - 2, P.wine);
  fillRect(frame, right - 12, top + 6, right - 2, top + 22, P.sky);
  fillRect(frame, right - 12, top + 6, right - 2, top + 9, P.ice);
  const text = trainWords(prop.status), plate = wide(text) + 10, px = x + Math.round((TRAIN_WIDTH - 12 - plate) / 2);
  for (let wx = x + 6; wx + 10 <= right - 16; wx += 14) if (wx + 10 < px - 2 || wx > px + plate + 2) fillRect(frame, wx, top + 7, wx + 10, top + 20, P.navy);
  fillRect(frame, px, top + 5, px + plate, top + 24, P.ink);
  words(frame, text, px + 5, top + 8, TRAIN_TONE[prop.status.state]);
  // A train that is not coming on time stands and steams.
  if (prop.status.state === 'late' || prop.status.state === 'cancelled') {
    for (let puff = 0; puff < 3; puff++) {
      const age = mod(time * 0.8 + puff / 3, 1);
      fillEllipse(frame, x + 30 + Math.round(age * 10), top - 4 - Math.round(age * 22), 3 + age * 4, 2 + age * 3, puff % 2 ? P.silver : P.grey);
    }
  }
}

function drawGate(frame: Frame, x: number, prop: Extract<Prop, { kind: 'gate' }>) {
  const temperature = degrees(prop.hour.temperature);
  const width = Math.max(wide(prop.hour.clock), 18 + wide(temperature)) + 8, y = prop.top - 70;
  fillRect(frame, x + Math.round(width / 2) - 1, y + 36, x + Math.round(width / 2) + 2, prop.top, P.bark);
  fillRect(frame, x, y, x + width, y + 36, P.cream);
  fillRect(frame, x + 1, y + 1, x + width - 1, y + 35, P.night);
  words(frame, prop.hour.clock, x + 4, y + 3, P.white);
  drawSprite(frame, ICONS[conditionIcon(prop.hour.kind, prop.hour.night)], x + 4, y + 20, TEXT_SCALE);
  words(frame, temperature, x + 22, y + 19, prop.hour.temperature <= 0 ? P.sky : P.amber);
}

// A day, written down its column: the name, the weather, the high, the low.
function drawDay(frame: Frame, x: number, prop: Extract<Prop, { kind: 'day' }>) {
  if (prop.hot) fillRect(frame, x - COLUMN_WIDTH / 2, prop.top, x + COLUMN_WIDTH / 2, prop.top + 2, P.amber);
  centred(frame, prop.day.label, x, prop.top + 5, P.white);
  drawSprite(frame, ICONS[conditionIcon(prop.day.kind)], x - 7, prop.top + 22, TEXT_SCALE);
  centred(frame, degrees(prop.day.high), x + 1, prop.top + 36, prop.hot ? P.yellow : P.amber);
  centred(frame, degrees(prop.day.low), x + 1, prop.top + 52, P.sky);
}

function drawGantry(frame: Frame, x: number, prop: Extract<Prop, { kind: 'gantry' }>) {
  const top = BASE - 56, bottom = BASE - 20;
  fillRect(frame, x, top, x + 3, BASE, P.slate);
  fillRect(frame, x + prop.w - 3, top, x + prop.w, BASE, P.slate);
  fillRect(frame, x, top, x + prop.w, bottom, P.amber);
  fillRect(frame, x + 1, top + 1, x + prop.w - 1, bottom - 1, P.ink);
  centred(frame, prop.line + ' ' + prop.destination, x + prop.w / 2, top + 3, P.amber);
  centred(frame, prop.clock, x + prop.w / 2, top + 19, P.white);
}

function drawSpikes(frame: Frame, x: number, prop: Extract<Prop, { kind: 'spikes' }>, time: number) {
  const kind = prop.skin % 3;
  for (let u = 0; u < prop.w; u++) {
    if (kind === 0) {
      const height = 7 - Math.abs((u % 8) - 4) * 1.5;
      fillRect(frame, x + u, BASE - height, x + u + 1, BASE, u % 8 < 4 ? P.silver : P.grey);
      if (u % 8 === 4) setPixel(frame, x + u, BASE - 7, P.white);
    } else if (kind === 1) {
      const height = 4 + (u * 7 + Math.floor(time * 8) * 3) % 6;
      fillRect(frame, x + u, BASE - height, x + u + 1, BASE, P.orange);
      fillRect(frame, x + u, BASE - Math.max(1, height - 3), x + u + 1, BASE, u % 3 === 1 ? P.cream : P.yellow);
    } else {
      const height = 8 - Math.abs((u % 6) - 3) * 2;
      fillRect(frame, x + u, BASE - height, x + u + 1, BASE, u % 6 < 3 ? P.leaf : P.green);
      if (u % 6 === 3) setPixel(frame, x + u, BASE - 8, P.lime);
    }
  }
}

function drawProp(frame: Frame, l: Level, prop: Prop, at: (x: number) => number) {
  const x = at(prop.x), time = l.time;
  switch (prop.kind) {
    case 'thing': {
      const landed = prop.squashAt !== null && l.x >= prop.squashAt;
      const pose = landed ? 'flat' : prop.wiggle && Math.floor(time * 3 + prop.skin) % 2 ? 1 : 0;
      const size = thingSize(prop.cls, prop.skin, pose);
      drawSprite(frame, thingSprite(prop.cls, prop.skin, prop.ramp, pose), x - Math.floor(size.width / 2), prop.y - size.height);
      break;
    }
    case 'stop':
      fillRect(frame, x, BASE - 34, x + 2, BASE, P.grey);
      fillRect(frame, x - 7, BASE - 47, x + 9, BASE - 34, P.ink);
      fillRect(frame, x - 6, BASE - 46, x + 8, BASE - 35, P.yellow);
      drawSprite(frame, BUS_ICON, x - 4, BASE - 43);
      break;
    case 'station':
      fillRect(frame, x, BASE - 34, x + 2, BASE, P.grey);
      fillEllipse(frame, x + 1, BASE - 44, 11, 11, P.ink);
      fillEllipse(frame, x + 1, BASE - 44, 10, 10, P.red);
      centred(frame, 'S', x + 2, BASE - 51, P.white);
      break;
    case 'bus': drawBus(frame, at(riddenX(l, prop, RIDE_AT.bus)), prop); break;
    case 'train': drawTrain(frame, at(riddenX(l, prop, RIDE_AT.train)), prop, time); break;
    case 'spring': {
      // It stays up for a moment after she has left it.
      const sprung = l.x > prop.x && l.x < prop.x + 26 ? 4 : 0;
      fillRect(frame, x - 6, prop.y - 2, x + 6, prop.y, P.slate);
      for (let coil = 0; coil < 2 + sprung / 2; coil++) fillRect(frame, x - 3 + (coil % 2) * 2, prop.y - 3 - coil * 2, x + 2 + (coil % 2) * 2, prop.y - 2 - coil * 2, P.grey);
      fillRect(frame, x - 7, prop.y - 7 - sprung, x + 7, prop.y - 5 - sprung, P.red);
      fillRect(frame, x - 7, prop.y - 7 - sprung, x + 7, prop.y - 6 - sprung, P.blush);
      break;
    }
    case 'gate': drawGate(frame, x, prop); break;
    case 'lamp':
      fillRect(frame, x, prop.y - 30, x + 2, prop.y, P.slate);
      fillRect(frame, x - 3, prop.y - 35, x + 5, prop.y - 30, P.ink);
      for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) {
        if (dx * dx + dy * dy <= 100 && (dx + dy) % 2 === 0 && (dx * dx + dy * dy > 30 || (dx + dy) % 4 === 0)) setPixel(frame, x + 1 + dx, prop.y - 27 + dy, P.yellow);
      }
      fillRect(frame, x - 2, prop.y - 30, x + 4, prop.y - 27, P.cream);
      break;
    case 'puddle':
      fillRect(frame, x - 8, prop.y, x + 8, prop.y + 2, P.azure);
      fillRect(frame, x - 5, prop.y, x - 1, prop.y + 1, P.sky);
      break;
    case 'day': drawDay(frame, x, prop); break;
    case 'barrel': {
      fillRect(frame, x - 11, BASE - 23, x + 11, BASE, P.ink);
      fillRect(frame, x - 10, BASE - 22, x + 10, BASE, P.wood);
      fillRect(frame, x - 10, BASE - 22, x - 7, BASE, P.oak);
      fillRect(frame, x - 10, BASE - 17, x + 10, BASE - 15, P.silver);
      fillRect(frame, x - 10, BASE - 7, x + 10, BASE - 5, P.silver);
      fillEllipse(frame, x, BASE - 22, 8, 3, P.ink);
      // The shot: a puff out of the mouth as she leaves it.
      if (l.jump?.pose === 'spin' && l.x - prop.x < 26 && l.holdLeft <= 0) {
        fillEllipse(frame, x + 4, BASE - 30, 7, 5, P.white);
        fillEllipse(frame, x - 4, BASE - 27, 5, 4, P.silver);
      }
      break;
    }
    case 'spikes': drawSpikes(frame, x, prop, time); break;
    case 'gantry': drawGantry(frame, x, prop); break;
    case 'raft': {
      const rx = at(riddenX(l, prop, RIDE_AT.raft)), bob = Math.sin(time * 4) > 0 ? 1 : 0;
      fillRect(frame, rx - 1, BASE + bob, rx + 37, BASE + 6 + bob, P.ink);
      fillRect(frame, rx, BASE + bob, rx + 36, BASE + 5 + bob, P.wood);
      fillRect(frame, rx, BASE + bob, rx + 36, BASE + 1 + bob, P.oak);
      for (let seam = 8; seam < 36; seam += 9) fillRect(frame, rx + seam, BASE + bob, rx + seam + 1, BASE + 5 + bob, P.bark);
      fillRect(frame, rx + 2, BASE - 16 + bob, rx + 3, BASE + bob, P.bark);
      fillRect(frame, rx + 3, BASE - 16 + bob, rx + 10, BASE - 11 + bob, P.pink);
      break;
    }
    case 'zip':
      fillRect(frame, x - 1, BASE - prop.drop - 30, x + 1, BASE - prop.drop, P.bark);
      fillRect(frame, x + prop.w, BASE - 30, x + prop.w + 2, BASE, P.bark);
      drawLine(frame, x, BASE - prop.drop - HERO_HEIGHT + HERO_PAWS[1], x + prop.w, BASE - HERO_HEIGHT + HERO_PAWS[1], P.slate);
      break;
    case 'tag': centred(frame, prop.text, x, prop.y, P.white, P.ink); break;
    case 'weather': break;
  }
}

// ---------- the fox ----------

function drawHero(frame: Frame, l: Level) {
  if (l.hidden) return;
  const feet = Math.round(l.y), left = CAMERA_X - HERO_WIDTH / 2, top = feet - HERO_HEIGHT;
  if (l.pose === 'slide') {
    drawSprite(frame, HERO_SLIDE, left - 6, feet - SLIDE_HEIGHT);
    // What she kicks up.
    if (Math.floor(l.time * 10) % 2) { setPixel(frame, left - 9, feet - 1, P.white); setPixel(frame, left - 12, feet - 3, P.silver); }
    return;
  }
  const hx = left + HERO_PAWS[0], hy = top + HERO_PAWS[1];
  if (l.pose === 'hang') {
    fillRect(frame, hx - 1, hy - 1, hx + 3, hy + 1, P.slate);
    drawSprite(frame, HERO.up, left, top);
    return;
  }
  if (l.pose === 'float') {
    if (l.weather?.wet) {
      drawSprite(frame, UMBRELLA, hx + 1 - UMBRELLA_GRIP[0], hy - UMBRELLA_GRIP[1]);
    } else {
      const bunch: ReadonlyArray<readonly [number, number, Rgb, Rgb]> = [[-8, -20, P.red, P.blush], [1, -26, P.yellow, P.cream], [9, -19, P.azure, P.ice]];
      for (const [dx, dy] of bunch) drawLine(frame, hx + 1, hy, hx + 1 + dx, hy + dy + 5, P.slate);
      for (const [dx, dy, colour, shine] of bunch) {
        fillEllipse(frame, hx + 1 + dx, hy + dy, 5, 6, P.ink);
        fillEllipse(frame, hx + 1 + dx, hy + dy, 4, 5, colour);
        setPixel(frame, hx + dx - 1, hy + dy - 2, shine);
      }
    }
    drawSprite(frame, HERO.up, left, top);
    return;
  }
  if (l.pose === 'spin') {
    for (let trail = 1; trail <= 3; trail++) setPixel(frame, left - trail * 5, feet - 10 + trail * 2, trail % 2 ? P.cream : P.yellow);
    drawSprite(frame, HERO.jump, left, top);
    return;
  }
  if (l.airborne) drawSprite(frame, HERO.jump, left, top);
  else if (l.time === 0) drawSprite(frame, HERO.stand, left, top);
  else drawSprite(frame, Math.floor(l.travel / 9) % 2 ? HERO.runA : HERO.runB, left, top);
}

// ---------- weather in front of everything ----------

function drawWeather(frame: Frame, l: Level, cols: Columns) {
  const span = FOOTER_TOP - HUD_HEIGHT;
  for (let x = 0; x < W; x++) {
    if (cols.wet[x] && x % 7 === 3) {
      for (let drop = 0; drop < 3; drop++) {
        const y = HUD_HEIGHT + Math.floor(mod(l.time * 150 + x * 37 + drop * span / 3, span));
        fillRect(frame, x, y, x + 1, y + 4, cols.light[x] === 'night' ? P.azure : P.blue);
        setPixel(frame, x - 1, y + 4, cols.light[x] === 'night' ? P.azure : P.blue);
      }
    }
    if (cols.snow[x] && x % 9 === 4) {
      for (let flake = 0; flake < 3; flake++) {
        const y = HUD_HEIGHT + Math.floor(mod(l.time * 24 + x * 53 + flake * span / 3, span));
        const drift = Math.round(Math.sin(l.time * 2 + x + flake));
        fillRect(frame, x + drift, y, x + drift + 2, y + 2, P.white);
      }
    }
    if (cols.fog[x]) {
      for (const [y, deep] of [[66, 5], [92, 7], [118, 9]] as const) {
        for (let row = 0; row < deep; row++) if ((x + row + Math.floor(l.time * 3)) % 3 !== 0 && (x + row) % 2 === 0) setPixel(frame, x, y + row, P.silver);
      }
    }
  }
}

// ---------- header and footer ----------

const TONES: Record<Tone, Rgb> = { time: P.amber, later: P.lilac, good: P.lime, late: P.orange, bad: P.red, none: P.grey };
const FOOTER_ROW = 9;

function drawHud(frame: Frame, l: Level, facts: LevelFacts, hud: Hud) {
  fillRect(frame, 0, 0, W, HUD_HEIGHT, P.ink);
  fillRect(frame, 0, HUD_HEIGHT - 1, W, HUD_HEIGHT, P.plum);
  small(frame, hud.clock, 4, 2, P.white);
  small(frame, hud.date, (W - smallWide(hud.date)) / 2, 2, P.lilac);
  if (facts.temperature !== null) {
    const temperature = degrees(facts.temperature), x = W - 4 - smallWide(temperature);
    small(frame, temperature, x, 2, P.amber);
    drawSprite(frame, ICONS[conditionIcon(facts.kind, hud.light === 'night')], x - 10, 2);
  }
  fillRect(frame, 0, FOOTER_TOP, W, LEVEL_HEIGHT, P.ink);
  fillRect(frame, 0, FOOTER_TOP, W, FOOTER_TOP + 1, P.plum);
  // Four cells, two by two, all there all the time: a name on the left of
  // each and, from the right, as many of its times as there is room for.
  footerCells(facts).forEach((cell, index) => {
    const left = 4 + (index % 2) * (W / 2), y = FOOTER_TOP + 2 + Math.floor(index / 2) * FOOTER_ROW;
    small(frame, cell.label, left, y, P.white);
    const room = W / 2 - 8 - smallWide(cell.label) - 6;
    let fit = 0, used = 0;
    for (const value of cell.values) {
      const needs = smallWide(value.text) + (fit ? 6 : 0);
      if (used + needs > room) break;
      used += needs;
      fit += 1;
    }
    let x = left + W / 2 - 8 - used;
    for (const value of cell.values.slice(0, fit)) x += small(frame, value.text, x, y, TONES[value.tone]) + 6;
  });
  // How far round the minute it is.
  fillRect(frame, 0, LEVEL_HEIGHT - 1, W, LEVEL_HEIGHT, P.plum);
  fillRect(frame, 0, LEVEL_HEIGHT - 1, Math.round(W * loopSeconds(l) / CYCLE_SECONDS), LEVEL_HEIGHT, P.pink);
}

// ---------- the frame ----------

// Behind her, in this order; the things she rides are drawn over the street
// furniture they drive past.
const LAYERS: ReadonlyArray<ReadonlyArray<Prop['kind']>> = [
  ['gate', 'lamp', 'stop', 'station', 'zip', 'gantry', 'day', 'puddle', 'spikes', 'barrel', 'spring', 'tag', 'thing'],
  ['bus', 'train', 'raft'],
];

export function drawLevel(frame: Frame, l: Level, facts: LevelFacts, hud: Hud) {
  // Whole pixels from her, not from the origin: everything that stands still
  // moves by the same step, and what she rides does not move at all.
  const at = (x: number) => Math.round(x - l.x) + CAMERA_X;
  const cols = columns(l, facts, hud.light, at);
  drawSky(frame, cols, hud.light);
  drawStars(frame, cols, l.time);
  drawSunOrMoon(frame, cols);
  drawBackdrop(frame, l, facts, cols);
  drawWater(frame, l, cols);
  for (const piece of l.grounds) {
    const left = at(piece.x);
    if (!piece.hidden && left < W && left + piece.w > 0) drawGround(frame, piece, left);
  }
  for (const layer of LAYERS) {
    for (const prop of l.props) {
      if (!layer.includes(prop.kind)) continue;
      const x = at(prop.x);
      if (x > W + 280 || x < -320) continue;
      drawProp(frame, l, prop, at);
    }
  }
  for (const piece of l.coins) {
    const x = at(piece.x);
    if (x < -8 || x > W + 8) continue;
    const turn = [0, 1, 2, 1][mod(Math.floor(l.time * 6 + piece.x / 8), 4)];
    drawSprite(frame, COIN[turn], x - 3 + turn, Math.round(piece.y) - 3);
  }
  drawHero(frame, l);
  drawWeather(frame, l, cols);
  drawHud(frame, l, facts, hud);
}
