// What happens on the roof while the bus drives: a low bridge and a car wash to
// duck under, a speed bump, a red light, a tunnel in the dark, and once it has
// stopped, somebody out of the hatch. These are MOMENTS in lib/level/world.ts.
// What rides on the roof is a creature or a thing, in things.ts.

import { arrivalLift, DECK_LEFT, DOOR } from './bus';
import { mod, rnd } from './maths';
import type { At, Drawings, Of } from './painter';
import { drawBehindGlass } from './shapes';
import { headsignWidth, small, smallWide } from './words';
import { PASSENGERS } from '@/lib/level/art';
import { BASE, BUS_WIDTH, busX, DUCK_CLEAR, FOOTER_TOP, HATCH_AT, hatchPop, HUD_HEIGHT, LEVEL_WIDTH as W, RIDE_AT, type Level } from '@/lib/level/world';
import { fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// The bridge and the car wash are in two: what stands beside the road is behind
// the bus, and what is over the road is over it.
export const ROOF = {
  overpass: { street: drawPiers, over: drawOverpass },
  wash: { street: drawWashFrame, over: drawWashRoller },
  bump: { street: drawBump },
  signal: { street: drawSignal },
  hatch: { over: drawHatch },
} satisfies Drawings;

// A bridge low over the road: a deck of stone, brick or riveted steel with a
// parapet on it, and sparks off it as she passes under flat to the roof.
const DECKS: ReadonlyArray<readonly [Rgb, Rgb, Rgb]> = [[P.slate, P.grey, P.silver], [P.wine, P.red, P.orange], [P.navy, P.blue, P.azure]];
// Its piers stand beside the road, behind the bus; the deck is over it.
function drawPiers(frame: Frame, l: Level, x: number, prop: Of<'overpass'>) {
  const [shade, base] = DECKS[prop.skin % DECKS.length];
  for (const pier of [x + 2, x + prop.w - 8]) {
    fillRect(frame, pier, prop.y, pier + 6, BASE, P.ink);
    fillRect(frame, pier + 1, prop.y, pier + 5, BASE, base);
    fillRect(frame, pier + 4, prop.y, pier + 5, BASE, shade);
  }
}
function drawOverpass(frame: Frame, l: Level, x: number, prop: Of<'overpass'>, at: At, hx: number) {
  const [shade, base, light] = DECKS[prop.skin % DECKS.length], right = x + prop.w, y = prop.y;
  // The parapet on top, rails on posts, and a lamp at one end.
  fillRect(frame, x - 2, y - 26, right + 2, y - 24, P.ink);
  fillRect(frame, x - 1, y - 25, right + 1, y - 24, light);
  for (let u = 0; u <= prop.w; u += 5) fillRect(frame, x + u, y - 24, x + u + 1, y - 18, shade);
  fillRect(frame, x + 3, y - 36, x + 4, y - 26, P.slate);
  fillRect(frame, x + 1, y - 38, x + 6, y - 36, P.yellow);
  fillRect(frame, x, y - 18, right, y, P.ink);
  fillRect(frame, x + 1, y - 17, right - 1, y - 1, base);
  fillRect(frame, x + 1, y - 17, right - 1, y - 15, light);
  for (let u = 4; u < prop.w - 2; u += 7) for (let v = y - 12; v < y - 2; v += 5) setPixel(frame, x + u + ((v >> 2) % 2) * 3, v, prop.skin % 3 === 2 ? P.silver : shade);
  if (l.pose === 'duck' && l.x >= prop.x - 6 && l.x <= prop.x + prop.w + 4) {
    for (let k = 0; k < 8; k++) {
      const age = mod(l.time * 5 + k / 8, 1), sx = hx + 4 - Math.round(age * 16) - k, sy = y + 1 + Math.round(age * age * 10) - (k % 3);
      fillRect(frame, sx, sy, sx + (age < 0.5 ? 2 : 1), sy + 1, k % 2 ? P.yellow : P.white);
      if (age < 0.5) setPixel(frame, sx + 2, sy - 1, P.amber);
    }
  }
}

// A car wash the bus drives through: its frame stands behind the road; its
// roller spins over the roof, ducked under, and water rains off it.
function drawWashFrame(frame: Frame, l: Level, x: number, prop: Of<'wash'>) {
  for (const post of [x - 4, x + prop.w + 1]) {
    fillRect(frame, post, prop.y - 14, post + 4, BASE, P.ink);
    fillRect(frame, post + 1, prop.y - 13, post + 3, BASE, P.azure);
  }
  fillRect(frame, x - 4, prop.y - 16, x + prop.w + 5, prop.y - 11, P.ink);
  fillRect(frame, x - 3, prop.y - 15, x + prop.w + 4, prop.y - 12, P.sky);
  const sign = 'WASH';
  small(frame, sign, x + prop.w / 2 - smallWide(sign) / 2, prop.y - 15 - 8, P.white);
}
const BRISTLES = [P.navy, P.blue, P.azure, P.sky, P.azure, P.blue];
function drawWashRoller(frame: Frame, l: Level, x: number, prop: Of<'wash'>) {
  const time = l.time, cy = prop.y - 7, spin = Math.floor(time * 18);
  for (let u = 0; u < prop.w; u++) {
    // A drum of bristles turning: bands that roll down its face, round at its ends.
    const end = Math.min(u, prop.w - 1 - u), r = end < 2 ? 5 : 7;
    for (let v = -r; v <= r; v++) setPixel(frame, x + u, cy + v, Math.abs(v) === r ? P.ink : BRISTLES[mod(v + spin + (u >> 2), BRISTLES.length)]);
    // Tufts flicking off its underside, water dripping to the roof, and foam on it.
    if (mod(u * 3 + spin, 5) === 0) setPixel(frame, x + u, cy + r + 1, P.sky);
    const drop = mod(time * 2.3 + rnd(u), 1);
    if (u % 4 === 2) setPixel(frame, x + u, prop.y + 2 + Math.round(drop * (DUCK_CLEAR - 4)), P.ice);
    if (mod(u, 7) < 4) fillRect(frame, x + u, prop.y + DUCK_CLEAR - 2 - (u % 7 === 1 ? 1 : 0), x + u + 1, prop.y + DUCK_CLEAR, u % 3 ? P.white : P.ice);
  }
  fillRect(frame, x - 3, cy - 1, x, cy + 2, P.slate);
  fillRect(frame, x + prop.w, cy - 1, x + prop.w + 3, cy + 2, P.slate);
}
// Out of the wash with a coat of bubbles, which drift off her for a few seconds.
export function drawBubbles(frame: Frame, l: Level, hx: number) {
  for (const prop of l.props) {
    if (prop.kind !== 'wash') continue;
    const after = l.x - (prop.x + prop.w);
    if (after < -prop.w || after > 330) continue;
    const many = after < 0 ? 3 : Math.round(7 * (1 - after / 330));
    for (let k = 0; k < many; k++) {
      const age = mod(l.time * 0.6 + k * 0.37, 1), r = 1 + (k % 2);
      const bx = hx - 8 + Math.round(rnd(k * 7 + Math.floor(l.time * 0.6 + k * 0.37)) * 18) - Math.round(age * 10), by = Math.round(l.y) - 6 - Math.round(age * 26);
      fillEllipse(frame, bx, by, r, r, P.white);
      if (r > 1) setPixel(frame, bx, by, P.ice);
    }
  }
}

// A speed bump across the road, in hazard stripes.
function drawBump(frame: Frame, l: Level, x: number) {
  fillRect(frame, x - 6, BASE - 2, x + 7, BASE, P.ink);
  for (let u = -5; u < 6; u++) fillRect(frame, x + u, BASE - (Math.abs(u) < 4 ? 3 : 2), x + u + 1, BASE, mod(u, 4) < 2 ? P.yellow : P.ink);
}

// A red light beside the road, over the roof by the cab, which the bus stands
// at; and a duck and her ducklings crossing the near lane while it does.
function drawSignal(frame: Frame, l: Level, x: number, prop: Of<'signal'>) {
  const px = x + SIGNAL_AT, head = prop.y - 30, waiting = l.x === prop.x && l.holdLeft > 0, before = l.x < prop.x;
  fillRect(frame, px, head + 18, px + 2, BASE, P.slate);
  fillRect(frame, px - 3, head, px + 5, head + 20, P.ink);
  const lit = before || (waiting && l.holdLeft > 0.35) ? 0 : waiting ? 1 : 2;
  [[P.red, P.wine], [P.amber, P.bark], [P.lime, P.forest]].forEach(([on, off], k) => fillRect(frame, px - 2, head + 1 + k * 6, px + 4, head + 6 + k * 6, k === lit ? on : off));
  if (!waiting) return;
  const elapsed = prop.seconds - l.holdLeft;
  for (let k = 0; k < 4; k++) {
    // Each bird walks in from the right and clears the lane before amber.
    const progress = (elapsed - k * 0.13) / 0.84;
    if (progress < 0 || progress >= 1) continue;
    const step = Math.floor(progress * 10) % 2;
    const mum = k === 0, dx = px + 52 - Math.round(progress * 46), dy = BASE - 8 + Math.round(progress * 36) - step;
    const w = mum ? 7 : 4, h = mum ? 5 : 3, body = mum ? P.white : P.yellow;
    fillRect(frame, dx - 1, dy - h - 1, dx + w + 1, dy + 1, P.ink);
    fillRect(frame, dx, dy - h, dx + w, dy, body);
    fillRect(frame, dx - 2, dy - h - 3, dx + 1, dy - h + 1, P.ink);
    fillRect(frame, dx - 1, dy - h - 2, dx, dy - h, body);
    setPixel(frame, dx - 2, dy - h - 1, P.orange);
    setPixel(frame, dx + 1 + step, dy, P.orange);
  }
}
// Look past the mirror on approach. Keep the view steady through a pair
// of nearby signals, then ease back without reversing the scroll.
const SIGNAL_AT = BUS_WIDTH - RIDE_AT.bus + 10;
export function crossingView(l: Level) {
  let distance = 150;
  for (const prop of l.props) {
    if (prop.kind === 'signal') distance = Math.min(distance, Math.abs(l.x - prop.x));
  }
  const p = Math.min(1, (150 - distance) / 95);
  return Math.round(44 * p * p * (3 - 2 * p));
}

// A passenger who pops out of the roof hatch as she comes along it, and waves.
function drawHatch(frame: Frame, l: Level, x: number, prop: Of<'hatch'>, at: At) {
  const roof = BASE - prop.bus.height - arrivalLift(l, prop.bus), cx = at(busX(l, prop.bus)) + HATCH_AT, pop = hatchPop(l, prop);
  fillRect(frame, cx - 8, roof - 2, cx + 8, roof, P.ink);
  fillRect(frame, cx - 7, roof - 1, cx + 7, roof, P.slate);
  if (!pop) return;
  // One of the riders, as the windows have them, up through the roof as far
  // as their shoulders; they wave with a hand of their own colour.
  const rider = PASSENGERS[prop.skin % PASSENGERS.length].art, rx = cx - Math.floor(rider.width / 2) + 1, ry = roof - 2 - pop;
  drawBehindGlass(frame, rider, rx + rider.originX, ry + rider.originY, cx - 8, HUD_HEIGHT, cx + 8, roof - 2);
  if (pop >= 10 && Math.floor(l.time * 4) % 2) {
    const hand = rider.pixels[5 * rider.width + Math.floor(rider.width / 2)] ?? P.skin;
    fillRect(frame, cx + 5, ry - 1, cx + 8, ry + 5, P.ink);
    fillRect(frame, cx + 6, ry, cx + 7, ry + 5, hand);
  }
  // The lid, flipped up behind them.
  fillRect(frame, cx + 7, roof - 9, cx + 9, roof, P.slate);
}

// Whether a pixel already drawn is this colour.
function same(frame: Frame, x: number, y: number, colour: Rgb) {
  const i = (y * frame.width + x) * 4;
  return frame.data[i] === colour[0] && frame.data[i + 1] === colour[1] && frame.data[i + 2] === colour[2];
}
// A share of the pixels of a patch, evenly spread: how a headlamp's beam thins
// out along itself. It is laid from the lamp, so it goes with the bus.
const BEAM = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(value => (value + 0.5) / 16);
// A tunnel the bus drives through: dark but for the lamps going by, the lit
// windows with the times in them, the bus's headlamps, and her eyes.
export function drawDark(frame: Frame, l: Level, prop: Of<'dark'>, at: At, eye: readonly number[]) {
  const left = at(prop.x), right = at(prop.x + prop.w);
  if (right < 0 || left >= W) return;
  const bus = l.props.find(candidate => candidate.kind === 'bus' && candidate.x0 < prop.x && candidate.x1 > prop.x);
  const bx = bus && bus.kind === 'bus' ? at(busX(l, bus)) : -9999, btop = bus && bus.kind === 'bus' ? BASE - bus.height : 0, rows = bus && bus.kind === 'bus' ? bus.rows : 0;
  const deckBottom = btop + 20 + rows * 17;
  // The destination blind is lit too, from where it starts along the bus.
  const blindLeft = bus && bus.kind === 'bus' ? DOOR - 2 - headsignWidth(bus.board.line, bus.board.destination) - 4 : DOOR;
  for (let x = Math.max(0, left); x < Math.min(W, right); x++) {
    // The hill it goes through, over the ceiling.
    for (let y = HUD_HEIGHT; y < prop.y; y++) setPixel(frame, x, y, mod(x + Math.floor(l.travel) + (y >> 2) * 3, 9) === 0 || (y & 3) === 0 ? P.slate : P.grey);
    const u = x - bx;
    for (let y = prop.y; y < FOOTER_TOP; y++) {
      // The windows, but not the bus between them; and the blind over them.
      const windows = (u >= DECK_LEFT && u < DOOR - 2 && y >= btop + 20 && y < deckBottom && !same(frame, x, y, P.yellow))
        || (u >= blindLeft && u <= DOOR - 1 && y >= btop + 2 && y < btop + 20);
      const lamps = (u >= BUS_WIDTH - 5 && u < BUS_WIDTH - 1 && y >= BASE - 15 && y < BASE - 11) || (u >= 1 && u < 3 && y >= BASE - 14 && y < BASE - 11);
      if (!windows && !lamps) setPixel(frame, x, y, y === BASE ? P.night : P.ink);
    }
    // A lamp on the ceiling every so often, going by.
    const lamp = mod(x - left + Math.floor(l.travel), 46);
    if (lamp < 6) {
      fillRect(frame, x, prop.y, x + 1, prop.y + 2, P.orange);
      if (lamp > 0 && lamp < 5 && (x & 1)) setPixel(frame, x, prop.y + 4, P.amber);
    }
  }
  // The headlamps' beam on the road ahead.
  for (let k = 0; k < 70; k++) {
    const x = bx + BUS_WIDTH + k;
    if (x < Math.max(0, left) || x >= Math.min(W, right)) continue;
    for (let dy = -Math.floor(k / 6); dy <= Math.floor(k / 9); dy++) if (BEAM[((dy + 16) & 3) * 4 + (k & 3)] > 0.45 + k / 140) setPixel(frame, x, BASE - 13 + dy, k < 24 ? P.cream : P.yellow);
  }
  // The mouths of the tunnel, at either end.
  for (const end of [left, right - 5]) {
    if (end + 5 < 0 || end >= W) continue;
    fillRect(frame, end, prop.y - 6, end + 5, BASE, P.ink);
    fillRect(frame, end + 1, prop.y - 5, end + 4, BASE, P.silver);
  }
  // Two eyes in the dark.
  if (eye[0] > left + 5 && eye[0] < right - 5) {
    fillRect(frame, eye[0], eye[1], eye[0] + 1, eye[1] + 2, P.white);
    setPixel(frame, eye[0] - 2, eye[1], P.white);
    setPixel(frame, eye[0] - 2, eye[1] + 1, P.white);
  }
}
