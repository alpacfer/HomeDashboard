/**
 * What happens now and then, drawn: at a time of day (the rush hour's traffic,
 * a cuckoo on the hour, a building that goes up a floor an hour, a garden that
 * grows through the day), on a clear cold night (the northern lights), and
 * rarely (a rival raccoon, a conga line, a giant behind the hills, a golden
 * minute, a meteor shower). Pure: it paints into a frame for level-draw.ts.
 * Which rare thing happens, and when, is decided in level-world.ts.
 */

import { thingSprite } from './art';
import { WET_KINDS, type LevelFacts } from './facts';
import {
  BASE, eventAge, eventNow, HUD_HEIGHT, LEVEL_WIDTH, onTheHour, rushHour, asleepAt, surfaceAt, type GroundSkin, type Level, type Prop,
} from './world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';
import type { Light } from '@/lib/shared/light';

const P = PALETTE;
const W = LEVEL_WIDTH;
const mod = (value: number, by: number) => ((value % by) + by) % by;
// A number from 0 to 1 for `n`, the same every time.
const spread = (n: number) => mod(Math.sin(n * 12.9898) * 43758.5453, 1);

// ---------- in the sky, behind the backdrop ----------

export function drawSkyEvents(frame: Frame, l: Level, facts: LevelFacts, light: Light) {
  if (light === 'night' && auroraWeather(facts)) drawAurora(frame, l.time);
  const now = eventNow(l), age = eventAge(l);
  if (now === 'meteors') drawMeteors(frame, age);
  if (now === 'giant') drawGiant(frame, age, light);
}

// The northern lights: on a clear night at freezing or below.
export const auroraWeather = (facts: LevelFacts) => facts.temperature !== null && facts.temperature <= 2 && (facts.kind === 'clear' || facts.kind === 'partly');
function drawAurora(frame: Frame, t: number) {
  for (let x = 0; x < W; x++) {
    const curtain = Math.sin(x / 13 + t * 0.4) + Math.sin(x / 31 - t * 0.25);
    if (curtain < -0.4) continue;
    const top = Math.round(HUD_HEIGHT + 10 + 7 * Math.sin(x / 23 + t * 0.3) + 4 * Math.sin(x / 9 - t * 0.7)), length = 12 + Math.round(curtain * 9);
    for (let y = 0; y < length; y++) {
      // Thinning out downward, every other pixel and then every fourth.
      if (y > length * 0.5 && (x + y) % 2) continue;
      if (y > length * 0.8 && (x + y) % 4) continue;
      setPixel(frame, x, top + y, y < 2 ? (curtain > 1 ? P.azure : P.lime) : y < length * 0.6 ? P.green : P.forest);
    }
  }
}

// A shooting star every so often, each from somewhere else.
function drawMeteors(frame: Frame, age: number) {
  const every = 0.7, k = Math.floor(age / every), along = (age - k * every) / 0.45;
  if (along > 1) return;
  const x0 = 80 + Math.round(spread(k + 1) * 220), y0 = HUD_HEIGHT + 6 + Math.round(spread(k + 7) * 30);
  const hx = x0 - Math.round(along * 70), hy = y0 + Math.round(along * 30);
  for (let i = 0; i < 12; i++) setPixel(frame, hx + i * 2, hy - Math.round(i * 0.85), i < 2 ? P.white : i < 6 ? P.ice : P.sky);
  setPixel(frame, hx - 1, hy, P.white);
}

// A giant out walking behind the hills, who stops to wave.
function drawGiant(frame: Frame, age: number, light: Light) {
  const x = Math.round(W + 50 - age / 24 * (W + 100)), top = 44, step = Math.sin(age * 2.4);
  const body = light === 'night' ? P.plum : P.lilac, shade = light === 'night' ? P.night : P.violet;
  for (const side of [-1, 1]) fillRect(frame, x + side * 8 - 4 + Math.round(side * step * 3), top + 50, x + side * 8 + 4 + Math.round(side * step * 3), top + 90, shade);
  fillEllipse(frame, x, top + 36, 22, 26, shade);
  fillEllipse(frame, x - 2, top + 34, 20, 24, body);
  fillEllipse(frame, x, top + 2, 14, 13, shade);
  fillEllipse(frame, x - 1, top + 1, 13, 12, body);
  // Halfway over it waves.
  const waving = age > 9 && age < 14, arm = waving ? Math.sin(age * 9) * 4 : step * 3;
  drawLine(frame, x - 18, top + 22, x - 30, waving ? top - 6 + Math.round(arm) : top + 46 + Math.round(arm), shade);
  drawLine(frame, x - 17, top + 22, x - 29, waving ? top - 6 + Math.round(arm) : top + 46 + Math.round(arm), shade);
  drawLine(frame, x + 18, top + 22, x + 26, top + 46 - Math.round(arm), shade);
  const blink = mod(age, 3.1) < 0.15;
  for (const eye of [x - 6, x + 4]) {
    fillRect(frame, eye, top - 1, eye + 3, top + (blink ? 0 : 3), P.white);
    if (!blink) setPixel(frame, eye, top + 1, P.ink);
  }
  fillRect(frame, x - 3, top + 7, x + 3, top + 8, shade);
}

// ---------- on the ground, behind everything on it ----------

export function drawBackEvents(frame: Frame, l: Level, facts: LevelFacts, at: (x: number) => number, hx: number, light: Light) {
  for (const prop of l.props) {
    if (prop.kind !== 'tower' && prop.kind !== 'garden') continue;
    const x = at(prop.x);
    if (x < -60 || x > W + 20) continue;
    if (prop.kind === 'tower') drawTower(frame, x, facts.clock, l.time);
    else drawGarden(frame, x, prop, facts);
  }
  drawTraffic(frame, l, facts, hx, light);
  const now = eventNow(l), age = eventAge(l);
  if (now === 'conga') drawConga(frame, l, age, hx);
  if (now === 'raccoon') drawRaccoon(frame, l, age, hx);
}

// A building going up: a floor an hour since midnight, the next one rising in
// girders through the hour, and a crane on top.
export const TOWER_FLOOR = 4;
export const towerFloors = (clock: number | null) => clock === null ? 6 : 1 + Math.floor(clock / 60);
function drawTower(frame: Frame, x: number, clock: number | null, t: number) {
  const floors = towerFloors(clock), w = 34, top = BASE - floors * TOWER_FLOOR;
  fillRect(frame, x - 1, top - 1, x + w + 1, BASE, P.ink);
  fillRect(frame, x, top, x + w, BASE, P.grey);
  for (let floor = 0; floor < floors; floor++) {
    const y = BASE - (floor + 1) * TOWER_FLOOR;
    fillRect(frame, x, y, x + w, y + 1, P.slate);
    for (let u = 3; u < w - 2; u += 5) setPixel(frame, x + u, y + 2, (floor * 7 + u) % 11 < 4 ? P.amber : P.navy);
  }
  // The floor going up this hour: girders as high as the hour is gone.
  const part = clock === null ? 0.5 : (clock % 60) / 60, rising = Math.max(1, Math.round(part * TOWER_FLOOR));
  for (const u of [0, 11, 22, 33]) fillRect(frame, x + u, top - rising, x + u + 1, top, P.orange);
  fillRect(frame, x, top - rising, x + w, top - rising + 1, P.orange);
  // The crane on the roof, its hook going up and down.
  fillRect(frame, x + 26, top - 22, x + 28, top, P.yellow);
  fillRect(frame, x + 4, top - 22, x + 34, top - 20, P.yellow);
  const hook = top - 18 + Math.round((Math.sin(t * 0.8) + 1) * 4);
  drawLine(frame, x + 8, top - 20, x + 8, hook, P.slate);
  fillRect(frame, x + 6, hook, x + 11, hook + 3, P.red);
}

// A garden: taller through the day from six in the morning, and taller still
// when it rains; in flower by the afternoon.
export const gardenHeight = (clock: number | null, wet: boolean) => {
  const day = clock === null ? 0.5 : Math.max(0, Math.min(1, (clock - 6 * 60) / (14 * 60)));
  return Math.round(3 + day * 18 * (wet ? 1.4 : 1));
};
function drawGarden(frame: Frame, x: number, prop: Extract<Prop, { kind: 'garden' }>, facts: LevelFacts) {
  const tall = gardenHeight(facts.clock, facts.kind !== null && WET_KINDS.includes(facts.kind));
  for (let k = 0; k < 6; k++) {
    const sx = x + 3 + k * 7, h = Math.max(2, tall - (k % 3) * 3);
    drawLine(frame, sx, BASE - 1, sx, BASE - h, P.green);
    if (h > 5) { setPixel(frame, sx - 1, BASE - Math.round(h / 2), P.leaf); setPixel(frame, sx + 1, BASE - Math.round(h / 2) - 1, P.leaf); }
    if (h >= 14) {
      fillEllipse(frame, sx, BASE - h, 2.5, 2.5, k % 2 ? P.yellow : P.pink);
      setPixel(frame, sx, BASE - h, P.bark);
    } else setPixel(frame, sx, BASE - h - 1, P.lime);
  }
  for (let u = 0; u < prop.w; u += 4) fillRect(frame, x + u, BASE - 6, x + u + 2, BASE, P.cream);
  fillRect(frame, x, BASE - 4, x + prop.w, BASE - 3, P.tan);
}

// Cars, bikes and scooters along the far side of the street, the other way:
// a stream of them in the rush hours, a couple otherwise, one late at night.
export const trafficCount = (clock: number | null) => rushHour(clock) ? 7 : clock === null || asleepAt(clock) ? 1 : 2;
// The road skin is the dedicated bus lane. Keep both wheels on a public street.
const STREETS: readonly GroundSkin[] = ['cobble', 'stone'];
export function streetAt(l: Level, x: number) {
  for (const piece of l.grounds) if (!piece.hidden && piece.top === BASE && x - 1 >= piece.x && x + 15 <= piece.x + piece.w && STREETS.includes(piece.skin)) return true;
  return false;
}
const CAR_COLOURS = [P.red, P.azure, P.leaf, P.yellow, P.white, P.magenta, P.orange] as const;
function drawTraffic(frame: Frame, l: Level, facts: LevelFacts, hx: number, light: Light) {
  const count = trafficCount(facts.clock), span = W + 80;
  for (let i = 0; i < count; i++) {
    const speed = 24 + (i * 17) % 26;
    const sx = Math.round(mod(i * span / count + 37 * i - l.travel - speed * l.time, span)) - 40;
    // Only along a street: not over the water, and not on the sand.
    if (!streetAt(l, l.x + sx - hx)) continue;
    const kind = (i * 5 + 2) % 7, colour = CAR_COLOURS[i % CAR_COLOURS.length];
    if (kind < 4) {
      fillRect(frame, sx - 1, BASE - 8, sx + 15, BASE - 2, P.ink);
      fillRect(frame, sx, BASE - 7, sx + 14, BASE - 3, colour);
      fillRect(frame, sx + 3, BASE - 11, sx + 11, BASE - 7, P.ink);
      fillRect(frame, sx + 4, BASE - 10, sx + 10, BASE - 7, P.ice);
      for (const wheel of [sx + 3, sx + 11]) fillEllipse(frame, wheel, BASE - 2, 2, 2, P.ink);
      if (light === 'night' || light === 'dusk') { setPixel(frame, sx, BASE - 6, P.yellow); setPixel(frame, sx - 1, BASE - 6, P.cream); }
    } else {
      for (const wheel of [sx + 1, sx + 8]) { fillEllipse(frame, wheel, BASE - 2, 2, 2, P.ink); setPixel(frame, wheel, BASE - 2, P.grey); }
      drawLine(frame, sx + 1, BASE - 2, sx + 5, BASE - 6, kind === 6 ? colour : P.slate);
      drawLine(frame, sx + 5, BASE - 6, sx + 8, BASE - 2, kind === 6 ? colour : P.slate);
      fillRect(frame, sx + 4, BASE - 13, sx + 7, BASE - 7, colour);
      fillEllipse(frame, sx + 5, BASE - 15, 1.5, 1.5, P.skin);
      setPixel(frame, sx + 5, BASE - 17, P.ink);
    }
  }
}

// A conga line of creatures along the far side of the street, kicking out.
function drawConga(frame: Frame, l: Level, age: number, hx: number) {
  const lead = Math.round(hx + 150 - age * 14);
  for (let k = 0; k < 6; k++) {
    const x = lead + k * 15, kick = Math.floor(age * 4 + k) % 2;
    if (x < -20 || x > W + 20 || surfaceAt(l, l.x + x - hx) !== BASE) continue;
    const art = thingSprite('critter', k * 3 + 1, k * 2 + 3, kick ? 1 : 0, true);
    fillRect(frame, x - 3, BASE - art.height - kick - 2, x - 1, BASE - art.height - kick, k ? P.cream : P.red);
    drawSpriteAt(frame, art, x - Math.floor(art.width / 2), BASE - art.height - kick);
  }
}

// The far bank has the same islands as the near one. Take off just
// before an edge and land just inside the next stretch of solid ground.
export function raceHeight(l: Level, x: number) {
  let left = -Infinity, right = Infinity, from = BASE, to = BASE;
  for (const piece of l.grounds) {
    if (piece.hidden || piece.fall > 0) continue;
    const start = piece.x + 4, end = piece.x + piece.w - 4;
    if (x >= start && x <= end) return piece.top;
    if (end < x && end > left) { left = end; from = piece.top; }
    if (start > x && start < right) { right = start; to = piece.top; }
  }
  if (!Number.isFinite(left)) return to;
  if (!Number.isFinite(right)) return from;
  const p = (x - left) / (right - left);
  const height = right - left <= 8 && from === to ? 0 : Math.min(34, 7 + (right - left) / 4);
  return Math.round(from + (to - from) * p - 4 * height * p * (1 - p));
}

// A raccoon in a red scarf, racing her along the far side: ahead, then behind,
// then ahead again.
function drawRaccoon(frame: Frame, l: Level, age: number, hx: number) {
  const enter = Math.min(1, age / 3), leave = Math.max(0, (age - 20) / 4);
  const x = Math.round(hx + 30 + Math.sin(age * 0.5) * 40 - (1 - enter) * 160 + leave * 220), stride = Math.floor(l.travel / 4) % 2;
  if (x < -20 || x > W + 20) return;
  const y = raceHeight(l, l.x + x - hx) - (stride ? 1 : 0);
  // The tail, ringed, and the body.
  for (let k = 0; k < 4; k++) fillRect(frame, x - 12 + k * 2, y - 10 + k, x - 10 + k * 2, y - 7 + k, k % 2 ? P.ink : P.grey);
  fillEllipse(frame, x - 2, y - 6, 7, 4, P.ink);
  fillEllipse(frame, x - 2, y - 6, 6, 3, P.grey);
  for (const leg of stride ? [-6, 2] : [-4, 0]) fillRect(frame, x + leg, y - 3, x + leg + 2, y, P.slate);
  fillEllipse(frame, x + 6, y - 11, 4, 4, P.ink);
  fillEllipse(frame, x + 6, y - 11, 3, 3, P.grey);
  fillRect(frame, x + 4, y - 12, x + 10, y - 10, P.ink);
  setPixel(frame, x + 8, y - 11, P.white);
  fillRect(frame, x + 3, y - 16, x + 5, y - 14, P.ink);
  // The red scarf, ends flying.
  fillRect(frame, x + 2, y - 8, x + 8, y - 6, P.red);
  drawLine(frame, x + 2, y - 7, x - 4, y - 9 - stride, P.red);
}

// The same as drawSprite, here so this module has no other drawing module to lean on.
function drawSpriteAt(frame: Frame, art: { width: number; height: number; originX: number; originY: number; pixels: ReadonlyArray<Rgb | null> }, x: number, y: number) {
  for (let j = 0; j < art.height; j++) for (let i = 0; i < art.width; i++) {
    const colour = art.pixels[j * art.width + i];
    if (colour) setPixel(frame, x + i - art.originX, y + j - art.originY, colour);
  }
}

// ---------- over everything ----------

export function drawTopEvents(frame: Frame, l: Level, facts: LevelFacts) {
  if (eventNow(l) === 'golden') drawGolden(frame, l.time, eventAge(l));
  if (onTheHour(facts.clock)) drawCuckoo(frame, l.time, facts.clock ?? 0);
}

// A golden minute: gold drifting down the whole screen.
function drawGolden(frame: Frame, t: number, age: number) {
  const fade = Math.min(1, age / 3, (60 - age) / 3);
  for (let k = 0; k < Math.round(70 * fade); k++) {
    const x = Math.round(mod(spread(k) * W + Math.sin(t * 1.3 + k) * 6, W)), y = Math.round(HUD_HEIGHT + mod(spread(k + 50) * 150 + t * (12 + (k % 5) * 4), 150));
    setPixel(frame, x, y, k % 3 ? P.yellow : P.white);
    if (k % 4 === 0 && Math.floor(t * 6 + k) % 3 === 0) { setPixel(frame, x - 1, y, P.amber); setPixel(frame, x + 1, y, P.amber); setPixel(frame, x, y - 1, P.amber); setPixel(frame, x, y + 1, P.amber); }
  }
}

// A cuckoo clock under the header, its bird out as many times as the hour.
export const CUCKOO_EVERY = 1.4;
export const cuckooOut = (time: number) => mod(time, CUCKOO_EVERY) < 0.6;
function drawCuckoo(frame: Frame, t: number, clock: number) {
  const x = W - 34, y = HUD_HEIGHT + 4, hour = Math.floor(clock / 60) % 12 || 12, calls = Math.floor(t / CUCKOO_EVERY);
  fillRect(frame, x - 1, y + 5, x + 19, y + 27, P.ink);
  fillRect(frame, x, y + 6, x + 18, y + 26, P.wood);
  for (let k = 0; k < 10; k++) { fillRect(frame, x - 1 + k, y + 5 - k, x + 20 - k, y + 6 - k, P.ink); }
  for (let k = 0; k < 9; k++) fillRect(frame, x + k, y + 5 - k, x + 19 - k, y + 6 - k, P.oak);
  fillEllipse(frame, x + 9, y + 16, 6, 6, P.ink);
  fillEllipse(frame, x + 9, y + 16, 5, 5, P.cream);
  const a = hour / 12 * 2 * Math.PI;
  drawLine(frame, x + 9, y + 16, x + 9 + Math.round(Math.sin(a) * 3), y + 16 - Math.round(Math.cos(a) * 3), P.ink);
  drawLine(frame, x + 9, y + 16, x + 9, y + 12, P.ink);
  fillRect(frame, x + 6, y + 2, x + 13, y + 7, P.ink);
  const out = cuckooOut(t) && calls % (hour + 2) < hour;
  if (out) {
    fillEllipse(frame, x + 9, y + 3, 4, 3, P.ink);
    fillEllipse(frame, x + 9, y + 3, 3, 2, P.amber);
    fillRect(frame, x + 12, y + 2, x + 15, y + 4, P.orange);
    setPixel(frame, x + 9, y + 2, P.ink);
    for (const [dx, dy] of [[-8, -2], [-11, 0], [-8, 2]] as const) setPixel(frame, x + dx, y + 3 + dy, P.white);
  }
  drawLine(frame, x + 5, y + 27, x + 5, y + 31 + Math.round(Math.sin(t * 3) * 1), P.amber);
  fillEllipse(frame, x + 5, y + 33, 2, 2, P.amber);
  drawLine(frame, x + 13, y + 27, x + 13, y + 33, P.amber);
  fillEllipse(frame, x + 13, y + 35, 2, 2, P.amber);
}
