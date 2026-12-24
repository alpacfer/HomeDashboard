// What stands at a stop and says which bus goes when: the board of a departure
// set piece, the shelter with a board on its roof, the stop's flag, and the
// signs in the air. The set pieces themselves are in
// lib/level/departure-scenes.ts.

import type { At, Drawings, Of } from './painter';
import { PAINT } from './paints';
import { boxed, post } from './shapes';
import { centred, drawHeadsign, headsignWidth, liveryOf, SIGN_HEIGHT, small, smallWide, wide, words } from './words';
import { drawDepartureSet } from '@/lib/level/departure-scenes';
import { BASE, HUD_HEIGHT, LEVEL_WIDTH as W, LIVERY_NONE, type Level } from '@/lib/level/world';
import { drawSprite, fillEllipse, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { BUS_ICON, PALETTE as P } from '@/lib/shared/tv-art';

export const BUS_STOP = {
  gantry: { street: drawGantry },
  stop: { street: drawStop },
  tag: { street: drawTag },
} satisfies Drawings;

// The departure set pieces that are on the screen, over everything else on the
// street.
export function drawDepartures(frame: Frame, l: Level, at: At) {
  for (const prop of l.props) {
    if (prop.kind !== 'departure-set') continue;
    const left = at(prop.x);
    if (left < W && left + prop.w > 0) drawDepartureScene(frame, prop, left, l);
  }
}

// The board is part of the building. Its uprights sit behind the roof.
function drawDepartureScene(frame: Frame, prop: Of<'departure-set'>, left: number, l: Level) {
  const { line, destination, times } = prop.board;
  const count = Math.min(12, times.length);
  const width = Math.max(168, headsignWidth(line, destination) + 10);
  const x = left + Math.floor((prop.w - width) / 2);
  const top = HUD_HEIGHT + 5, rows = Math.max(1, Math.ceil(count / 4));
  const h = 22 + rows * 11;
  for (const u of [x + 8, x + width - 12]) {
    post(frame, u, top + h, BASE, 5, P.ink, P.grey);
    fillRect(frame, u - 2, BASE - 5, u + 7, BASE, P.slate);
  }
  drawDepartureSet(frame, prop.scene, left, l.x - prop.x, l.time, l.holdLeft);
  fillRect(frame, x - 1, top - 1, x + width + 1, top + h + 1, P.ink);
  fillRect(frame, x, top, x + width, top + h, P.slate);
  fillRect(frame, x + 2, top + 2, x + width - 2, top + h - 2, P.night);
  drawHeadsign(frame, x + 5, top + 3, line, destination, liveryOf(prop.livery));
  if (!count) small(frame, 'NO TIMES', x + 5, top + 23, P.silver);
  for (let i = 0; i < count; i++) {
    const departure = times[i], tx = x + 6 + i % 4 * 39, y = top + 23 + Math.floor(i / 4) * 11;
    small(frame, departure.clock, tx, y, departure.cancelled ? P.red : departure.late ? P.orange : P.white);
    if (departure.cancelled) fillRect(frame, tx - 1, y + 3, tx + smallWide(departure.clock) + 1, y + 4, P.red);
  }
  for (const u of [x + 1, x + width - 2]) {
    setPixel(frame, u, top + 1, P.silver);
    setPixel(frame, u, top + h - 2, P.grey);
  }
}

// The bus tunnel: a shelter at a stop, its roof too low to run under, and on
// the roof the stop's departure board: the line's number in its box, the way
// it is going, and when the next one leaves. Glass at the back, a post between
// the panes, and she goes through it on her back or in a dash.
const SHELTER_CLEAR = 20;
function drawGantry(frame: Frame, l: Level, x: number, prop: Of<'gantry'>) {
  const right = x + prop.w, eaves = BASE - SHELTER_CLEAR, board = eaves - 39;
  // The glass: a rail along its foot, a glint down each pane.
  const panes = 4, pane = (prop.w - 6) / panes;
  fillRect(frame, x + 3, BASE - 5, right - 3, BASE - 4, P.slate);
  fillRect(frame, x + 3, eaves, right - 3, eaves + 1, P.slate);
  for (let k = 0; k < panes; k++) {
    const px = Math.round(x + 3 + k * pane);
    for (const [dx, length] of [[7, 9], [11, 5]] as const) for (let d = 0; d < length; d++) setPixel(frame, px + dx + length - d, eaves + 3 + d, P.ice);
    if (k) post(frame, px - 1, eaves, BASE, 2, P.slate, P.grey);
  }
  post(frame, x + 1, eaves, BASE, 3, P.slate, P.grey);
  post(frame, right - 4, eaves, BASE, 3, P.slate, P.grey);
  // The roof, wider than what stands on it, with a strip of light under its lip.
  const [, roofLit, roof] = PAINT[prop.paint % PAINT.length];
  boxed(frame, x - 4, eaves - 5, right + 4, eaves, roof);
  fillRect(frame, x - 3, eaves - 4, right + 3, eaves - 3, roofLit);
  for (let u = 6; u < prop.w - 4; u += 12) fillRect(frame, x + u, eaves - 2, x + u + 6, eaves - 1, Math.floor(l.time * 6 + u) % 23 ? P.cream : P.grey);
  // The board on it, on two brackets.
  const sign = headsignWidth(prop.line, prop.destination), half = Math.ceil(Math.max(sign, wide(prop.clock) + 16) / 2) + 5, mid = Math.round(x + prop.w / 2);
  boxed(frame, mid - half - 1, board - 3, mid + half + 1, board + 35, P.slate);
  fillRect(frame, mid - half + 1, board - 1, mid + half - 1, board + 33, P.ink);
  drawHeadsign(frame, Math.round(x + prop.w / 2 - sign / 2), board + 1, prop.line, prop.destination, liveryOf(prop.livery));
  // The next one: a clock's face, and the time.
  const clock = wide(prop.clock) + 16, cx = Math.round(x + prop.w / 2 - clock / 2), cy = board + 26;
  fillEllipse(frame, cx + 5.5, cy + 0.5, 5.5, 5.5, P.white);
  fillEllipse(frame, cx + 5.5, cy + 0.5, 3.5, 3.5, P.ink);
  fillRect(frame, cx + 5, cy - 2, cx + 6, cy + 1, P.white);
  fillRect(frame, cx + 5, cy, cx + 8, cy + 1, P.white);
  words(frame, prop.clock, cx + 16, board + 19, P.white);
}

// The stop's flag: a bus, and the line that calls here.
function drawStop(frame: Frame, l: Level, x: number, prop: Of<'stop'>) {
  const half = Math.max(8, Math.ceil(smallWide(prop.line) / 2) + 3);
  post(frame, x, BASE - 30, BASE, 2, P.grey, P.silver);
  boxed(frame, x + 1 - half - 1, BASE - 53, x + 1 + half + 1, BASE - 31, P.yellow);
  drawSprite(frame, BUS_ICON, x - 4, BASE - 50);
  small(frame, prop.line, x + 1 - smallWide(prop.line) / 2, BASE - 42, P.ink);
}

// Words in the air over an obstacle, or a bus's sign, as its blind has it.
function drawTag(frame: Frame, l: Level, x: number, prop: Of<'tag'>) {
  if (!prop.line) {
    centred(frame, prop.text, x, prop.y, P.white, P.ink);
    return;
  }
  const half = Math.ceil(headsignWidth(prop.line, prop.text) / 2) + 3;
  boxed(frame, x - half - 1, prop.y - 3, x + half + 1, prop.y + SIGN_HEIGHT + 3, P.slate);
  fillRect(frame, x - half + 1, prop.y - 1, x + half - 1, prop.y + SIGN_HEIGHT + 1, P.ink);
  drawHeadsign(frame, x - half + 3, prop.y, prop.line, prop.text, liveryOf(prop.livery ?? LIVERY_NONE));
}
