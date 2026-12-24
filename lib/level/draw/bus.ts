// The bus: its bodywork, the times in its windows, who is on board, and how it
// comes to its stop. The signs that name one are in words.ts, the ways onto and
// off its roof in bus-boarding.ts, and what happens up there in bus-roof.ts.

import { mod, rnd } from './maths';
import type { At, Drawings, Of } from './painter';
import { drawBehindGlass } from './shapes';
import { drawHeadsign, headsignWidth, liveryOf, wide, words } from './words';
import { DRIVER_HEIGHT, DRIVERS, PASSENGER_HEIGHT, PASSENGERS } from '@/lib/level/art';
import { BASE, BUS_FRONT_WHEEL, BUS_REAR_WHEEL, BUS_WIDTH, busLag, busX, LEVEL_WIDTH as W, RAMP_LENGTH, rampY, type Level } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const BUS = { bus: { ride: drawHerBus } } satisfies Drawings;

// The bus she rides, once it has come to its stop.
function drawHerBus(frame: Frame, l: Level, x: number, prop: Of<'bus'>, at: At) {
  const driven = busX(l, prop);
  if (prop.ramp) drawRamp(frame, at(prop.x1 + BUS_WIDTH), prop.height, l.x - prop.x1 - BUS_WIDTH);
  if (!busLag(l, prop)) drawBus(frame, at(driven), prop, driven, l.time, false, bumped(l, driven));
}

// Arrivals use the far lane, behind the pavement, stairs and boarding props.
export function drawArrivals(frame: Frame, l: Level, at: At) {
  for (const prop of l.props) {
    if (prop.kind !== 'bus' || prop.waitX === null) continue;
    const start = at(prop.waitX) - 120, end = at(prop.x0 + BUS_WIDTH);
    if (start >= W || end < 0) continue;
    fillRect(frame, start, BASE - 7, end, BASE, P.slate);
    fillRect(frame, start, BASE - 7, end, BASE - 6, P.grey);
    for (let x = start; x < end - 10; x += 24) fillRect(frame, x, BASE - 3, x + 9, BASE - 2, P.silver);
    if (l.x === prop.waitX && busLag(l, prop)) {
      const driven = busX(l, prop);
      drawBus(frame, at(driven), prop, driven, l.time, true, arrivalLift(l, prop));
    }
  }
}

// The rear lane merges into the road as the bus stops.
export function arrivalLift(l: Level, bus: Of<'bus'>) {
  return Math.min(7, Math.round(busLag(l, bus) / 4));
}

// How far a bus is lifted as one of its wheels goes over a speed bump.
function bumped(l: Level, driven: number) {
  for (const prop of l.props) {
    if (prop.kind !== 'bump') continue;
    for (const wheel of [BUS_REAR_WHEEL, BUS_FRONT_WHEEL]) {
      const off = Math.abs(driven + wheel - prop.x);
      if (off < 6) return off < 3 ? 2 : 1;
    }
  }
  return 0;
}

// Extend from the stopped bus while she runs across the last deck.
function drawRamp(frame: Frame, front: number, height: number, distance: number) {
  const reach = Math.min(RAMP_LENGTH, Math.floor((distance + 84) * 1.2));
  if (reach <= 0 || front >= W || front + reach < 0) return;
  for (let u = 0; u <= reach; u++) {
    const x = front + u, y = Math.round(rampY(height, u));
    if (u % 22 === 11) {
      fillRect(frame, x - 1, y, x + 2, BASE, P.ink);
      fillRect(frame, x, y, x + 1, BASE, P.slate);
    }
    fillRect(frame, x, y, x + 1, y + 6, P.ink);
    fillRect(frame, x, y + 1, x + 1, y + 5, P.orange);
    fillRect(frame, x, y, x + 1, y + 2, P.cream);
    setPixel(frame, x, y + 4, u % 6 < 3 ? P.amber : P.wine);
  }
}

// The bus, from the back on the left to the cab on the right: four windows a
// deck with the times in them, a door, and a windscreen with its driver at
// the wheel. Over the windows, the destination blind. The roof is flat and
// clear, because she runs along it.
const CELL = 58;
export const DECK_LEFT = 4, DOOR = DECK_LEFT + 4 * CELL + 2;
const CAB = DOOR + 16;
// One bus as it is drawn now: its corners, its colours, and what it is at.
type Coach = {
  prop: Of<'bus'>; x: number; right: number; top: number;
  // What it stands on: the road, or a pixel or two over it as a wheel goes
  // over a speed bump.
  B: number;
  body: Rgb; trim: Rgb; stripe: Rgb;
  driven: number; time: number; moving: boolean; waiting: boolean;
};
function drawBus(frame: Frame, x: number, prop: Of<'bus'>, driven: number, time: number, arriving = false, lift = 0) {
  const B = BASE - lift;
  const bus: Coach = {
    prop, x, right: x + BUS_WIDTH, top: B - prop.height, B,
    body: prop.night ? P.plum : P.yellow, trim: prop.night ? P.lilac : P.cream, stripe: liveryOf(prop.livery),
    driven, time, moving: arriving || (driven > prop.x0 && driven < prop.x1), waiting: !arriving && driven <= prop.x0,
  };
  drawBody(frame, bus);
  drawBlind(frame, bus);
  for (let row = 0; row < prop.rows; row++) drawDeck(frame, bus, row);
  if (!prop.board.times.length) words(frame, 'NO TIMES', x + DECK_LEFT + 6, bus.top + 21, P.grey);
  drawDoor(frame, bus);
  drawCab(frame, bus);
  drawEnds(frame, bus);
  drawWheels(frame, bus);
  if (bus.moving) drawExhaust(frame, bus);
}

// The body, its corners rounded, the back in shade and a highlight along the roof.
function drawBody(frame: Frame, { prop, x, right, top, B, body, trim }: Coach) {
  fillRect(frame, x, top + 2, right, B - 4, P.ink);
  fillRect(frame, x + 1, top + 1, right - 2, top + 2, P.ink);
  fillRect(frame, x + 2, top, right - 4, top + 1, P.ink);
  fillRect(frame, x + 1, top + 2, right - 1, B - 5, body);
  fillRect(frame, x + 2, top + 1, right - 3, top + 3, trim);
  fillRect(frame, x + 1, top + 3, x + 3, B - 5, prop.night ? P.purple : P.amber);
  for (const hatch of [70, 150]) fillRect(frame, x + hatch, top + 1, x + hatch + 16, top + 2, P.amber);
}

// The destination blind, amber on black, over the windows by the door;
// the livery sweeps back from it.
function drawBlind(frame: Frame, { prop, x, top, stripe }: Coach) {
  const blindRight = x + DOOR - 2, blindLeft = blindRight - headsignWidth(prop.board.line, prop.board.destination) - 3;
  if (blindLeft - 8 > x + 6) {
    fillRect(frame, x + 6, top + 7, blindLeft - 4, top + 11, stripe);
    fillRect(frame, x + 6, top + 13, blindLeft - 10, top + 15, stripe);
    for (let k = 0; k < 4; k++) setPixel(frame, blindLeft - 4 + k, top + 10 - k, stripe);
  }
  fillRect(frame, blindLeft - 1, top + 2, blindRight + 1, top + 20, P.slate);
  fillRect(frame, blindLeft, top + 3, blindRight, top + 19, P.ink);
  drawHeadsign(frame, blindLeft, top + 3, prop.board.line, prop.board.destination, stripe);
}

// A deck of windows for every four departures, and the times in the windows;
// the windows with no time in them have passengers.
function drawDeck(frame: Frame, bus: Coach, row: number) {
  const { prop, x, body } = bus;
  const y = bus.top + 20 + row * 17, times = prop.board.times.slice(row * 4, row * 4 + 4);
  fillRect(frame, x + DECK_LEFT, y, x + DOOR - 2, y + 16, P.navy);
  for (let cell = 0; cell < 4; cell++) {
    const cx = x + DECK_LEFT + cell * CELL, end = cell < 3 ? cx + CELL - 2 : x + DOOR - 3;
    if (cell) fillRect(frame, cx - 1, y, cx, y + 16, body);
    // Every pane has its corners rounded.
    for (const [px, py] of [[cx, y], [end, y], [cx, y + 15], [end, y + 15]] as const) setPixel(frame, px, py, body);
    if (cell < times.length || (!prop.board.times.length && row === 0 && cell < 2)) continue;
    for (let seat = 0; seat < 2; seat++) drawSeat(frame, bus, Math.floor(rnd(prop.seed + row * 97 + cell * 13 + seat) * 1000), cx + 5 + seat * 26, y, cx, end);
  }
  times.forEach((departure, cell) => {
    const tx = x + DECK_LEFT + cell * CELL + Math.floor((CELL - 1 - wide(departure.clock)) / 2);
    words(frame, departure.clock, tx, y + 1, departure.cancelled ? P.red : departure.late ? P.orange : P.white);
    if (departure.cancelled) fillRect(frame, tx - 2, y + 7, tx + wide(departure.clock) + 2, y + 9, P.red);
  });
}

// A seat from the side: its back, with a rounded head to it, and its
// cushion. One in three is empty; in the others somebody sits, and
// is jogged up off the cushion now and then while the bus moves.
// `who` says which of them it is, and the pane they are behind runs from `cx`
// to `end`.
function drawSeat(frame: Frame, { moving, time }: Coach, who: number, sx: number, y: number, cx: number, end: number) {
  fillRect(frame, sx, y + 6, sx + 3, y + 16, P.blue);
  fillRect(frame, sx + 1, y + 5, sx + 3, y + 6, P.blue);
  fillRect(frame, sx, y + 6, sx + 1, y + 16, P.azure);
  fillRect(frame, sx + 3, y + 13, sx + 15, y + 16, P.blue);
  fillRect(frame, sx + 3, y + 13, sx + 15, y + 14, P.azure);
  if (who % 3 === 0) return;
  const rider = PASSENGERS[(who >> 2) % PASSENGERS.length], bob = moving && Math.floor(time * 3 + who) % 4 === 0 ? 1 : 0;
  drawBehindGlass(frame, rider.art, sx + 4, y + 17 - PASSENGER_HEIGHT - bob, cx, y, end + 1, y + 16);
}

// The door: two glass leaves that fold open while it waits at the stop.
function drawDoor(frame: Frame, { x, top, B, moving }: Coach) {
  const open = moving ? 0 : 3, door = x + DOOR;
  fillRect(frame, door, top + 4, door + 14, B - 5, P.ink);
  fillRect(frame, door + 1, top + 5, door + 13, B - 6, P.night);
  for (const [from, to] of [[door + 1, door + 7 - open], [door + 7 + open, door + 13]] as const) {
    fillRect(frame, from, top + 5, to, B - 6, P.blue);
    fillRect(frame, from, top + 5, from + 1, B - 6, P.azure);
    fillRect(frame, to - 1, top + 5, to, B - 6, P.ink);
  }
}

// The windscreen, and who is driving.
function drawCab(frame: Frame, { prop, x, right, top, B, time, moving }: Coach) {
  const cab = x + CAB, screen = Math.min(top + 29, B - 16);
  fillRect(frame, cab - 1, top + 3, right - 1, screen + 1, P.ink);
  fillRect(frame, cab, top + 4, right - 2, screen, P.sky);
  fillRect(frame, cab, top + 4, right - 2, top + 6, P.slate);
  // The driver sits a pixel lower than the glass shows, and is jogged up
  // that pixel by the road: never down into the bodywork.
  const driver = DRIVERS[prop.driver % DRIVERS.length];
  const bump = moving && Math.floor(time * 5 + prop.driver) % 3 === 0 ? 1 : 0;
  const shut = mod(time + prop.driver * 0.29, 3.1) < 0.15;
  drawBehindGlass(frame, shut ? driver.shut : driver.open, cab + 1, screen + 1 - DRIVER_HEIGHT - bump, cab, top + 6, right - 2, screen);
  // The dashboard and the wheel, and a wave from the driver whenever the
  // bus stands: an arm up, the hand going from side to side.
  fillRect(frame, cab + 11, screen - 3, right - 2, screen, P.slate);
  fillRect(frame, cab + 11, screen - 3, right - 2, screen - 2, P.grey);
  drawLine(frame, cab + 11, screen - 3, cab + 12, screen - 7, P.ink);
  if (!moving) {
    const side = Math.floor(time * 3) % 2;
    fillRect(frame, cab + 9, screen - 9, cab + 11, screen - 6, driver.sleeve);
    fillRect(frame, cab + 10 + side, screen - 11, cab + 12 + side, screen - 9, driver.sleeve);
    fillRect(frame, cab + 11 + side * 2, screen - 14, cab + 13 + side * 2, screen - 11, driver.hand);
  }
  for (let k = 0; k < 4; k++) setPixel(frame, right - 3 - k, top + 8 + k * 2, P.ice);
}

// The mirror, and the lights: a headlamp, an indicator that blinks while it
// waits to pull out, the tail light, and bumpers fore and aft.
function drawEnds(frame: Frame, { x, right, top, B, stripe, time, moving, waiting }: Coach) {
  drawLine(frame, right - 1, top + 6, right + 1, top + 4, P.ink);
  fillRect(frame, right + 1, top + 3, right + 4, top + 11, P.ink);
  fillRect(frame, right + 2, top + 4, right + 3, top + 10, P.slate);
  fillRect(frame, right - 5, B - 15, right - 1, B - 11, P.ink);
  fillRect(frame, right - 4, B - 14, right - 1, B - 12, P.cream);
  if (waiting && Math.floor(time * 2.5) % 2) fillRect(frame, right - 3, B - 17, right - 1, B - 15, P.orange);
  fillRect(frame, x + 1, B - 14, x + 3, B - 11, moving || Math.floor(time * 2) % 2 ? P.red : P.wine);
  // The livery along the bottom, and the skirt.
  fillRect(frame, x + 1, B - 10, right - 1, B - 8, stripe);
  fillRect(frame, x + 1, B - 8, right - 1, B - 5, P.amber);
  fillRect(frame, right - 6, B - 8, right + 1, B - 4, P.slate);
  fillRect(frame, right - 6, B - 8, right + 1, B - 7, P.grey);
  fillRect(frame, x - 1, B - 8, x + 5, B - 4, P.slate);
  fillRect(frame, x - 1, B - 8, x + 5, B - 7, P.grey);
}

// Wheels in their arches, standing on the road; they turn by as far as it
// has driven.
function drawWheels(frame: Frame, { x, right, B, driven }: Coach) {
  for (const wheel of [x + 42, right - 40]) {
    const axle = B - 7;
    // Their tops are behind the skirt, so they never cover a time.
    const under = (_: number, py: number) => py >= B - 11;
    fillEllipse(frame, wheel, axle, 8, 8, P.ink, under);
    fillEllipse(frame, wheel, axle, 6, 6, P.night, under);
    fillEllipse(frame, wheel, axle, 3, 3, P.grey);
    fillRect(frame, wheel - 1, axle - 1, wheel + 1, axle + 1, P.silver);
    for (let nut = 0; nut < 3; nut++) {
      const angle = driven / 7 + nut * Math.PI * 2 / 3;
      setPixel(frame, wheel + Math.round(Math.cos(angle) * 2.4 - 0.5), axle + Math.round(Math.sin(angle) * 2.4 - 0.5), P.slate);
    }
  }
}

function drawExhaust(frame: Frame, { x, B, time }: Coach) {
  for (let puff = 0; puff < 3; puff++) {
    const age = mod(time * 1.6 + puff / 3, 1), size = 1 + Math.round(age * 3);
    fillEllipse(frame, x - 3 - Math.round(age * 18), B - 7 - Math.round(age * 7), size, size, age < 0.5 ? P.silver : P.grey);
  }
}
