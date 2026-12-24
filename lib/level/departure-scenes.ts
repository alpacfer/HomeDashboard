import { drawLine, drawSprite, fillEllipse, fillRect, setPixel, sprite, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';
import type { Pose } from './world';

export const DEPARTURE_SCENES = ['harbour-lock', 'fox-subway', 'clockwork-station', 'rooftop-post', 'night-bus'] as const;
export type DepartureScene = typeof DEPARTURE_SCENES[number];
export type SetPiece = Exclude<DepartureScene, 'night-bus'>;

type Move = { start: number; end: number; from: number; to: number; pose: Pose; arc?: number; pace?: number; ladder?: boolean };
const deck = 142;
const harbour = { lowerGate: 76, upperGate: 238, rise: 110, full: 132, transfer: 213, quay: 98 };
const subway = { recess: 88, board: 126, pipe: 155, open: 199, dismount: 211, ladder: 240, street: 90 };
const clock = { lift: 105, top: 127, floor: 99, hand: 173, balcony: 230, sill: 90 };
const post = { roof: 89, catch: 117, chute: 128, end: 231, ledge: 127, handoff: 254 };

export const DEPARTURE_STAGES: Record<SetPiece, {
  width: number;
  moves: readonly Move[];
  platforms: readonly (readonly [x: number, width: number, top: number])[];
  pause: { x: number; seconds: number };
}> = {
  'harbour-lock': {
    width: 350,
    platforms: [[244, 47, harbour.quay]],
    pause: { x: 106, seconds: 0.38 },
    moves: [
      { start: 66, end: 106, from: deck, to: 138, arc: 12, pose: 'run' },
      { start: 106, end: harbour.rise, from: 138, to: 138, pose: 'brace' },
      { start: harbour.rise, end: harbour.full, from: 138, to: harbour.quay, pose: 'brace', pace: 0.22 },
      { start: harbour.full, end: harbour.transfer, from: harbour.quay, to: harbour.quay, pose: 'surf', pace: 0.78 },
      { start: harbour.transfer, end: 253, from: harbour.quay, to: harbour.quay, arc: 12, pose: 'run' },
      { start: 283, end: 324, from: harbour.quay, to: deck, arc: 12, pose: 'run' },
    ],
  },
  'fox-subway': {
    width: 347,
    platforms: [[257, 28, subway.street]],
    pause: { x: subway.recess, seconds: 0.72 },
    moves: [
      { start: 100, end: subway.board, from: deck, to: 137, arc: 7, pose: 'run' },
      { start: subway.board, end: 143, from: 137, to: 137, pose: 'surf' },
      { start: 143, end: subway.dismount, from: 137, to: 137, pose: 'duck', pace: 1.22 },
      { start: subway.dismount, end: 234, from: 137, to: deck, arc: 6, pose: 'run' },
      { start: 234, end: 257, from: deck, to: subway.street, pose: 'climb', pace: 0.36, ladder: true },
      { start: 278, end: 330, from: subway.street, to: deck, arc: 14, pose: 'run' },
    ],
  },
  'clockwork-station': {
    width: 357,
    platforms: [[clock.hand - 11, 26, clock.floor], [clock.balcony, 62, clock.sill]],
    pause: { x: clock.lift, seconds: 0.3 },
    moves: [
      { start: clock.lift, end: clock.top, from: deck, to: clock.floor, pose: 'brace', pace: 0.24 },
      { start: clock.top, end: clock.hand, from: clock.floor, to: clock.floor, arc: 15, pose: 'run' },
      { start: clock.hand + 9, end: clock.balcony + 7, from: clock.floor, to: clock.sill, arc: 15, pose: 'run' },
      { start: 283, end: 332, from: clock.sill, to: deck, arc: 13, pose: 'run' },
    ],
  },
  'rooftop-post': {
    width: 342,
    platforms: [[102, 31, post.roof], [post.end, 60, post.ledge]],
    pause: { x: post.handoff, seconds: 0.48 },
    moves: [
      { start: 80, end: 102, from: deck, to: post.roof, pose: 'climb', pace: 0.36, ladder: true },
      { start: post.chute, end: post.end, from: post.roof, to: post.ledge, pose: 'grind', pace: 1.23 },
      { start: 282, end: 316, from: post.ledge, to: deck, arc: 8, pose: 'run' },
    ],
  },
};

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const span = (x: number, a: number, b: number) => clamp((x - a) / (b - a), 0, 1);
const lerp = (a: number, b: number, p: number) => Math.round(a + (b - a) * p);

export function lockWater(local: number) {
  return lerp(144, harbour.quay + 6, span(local, harbour.rise, harbour.full));
}

function masonry(frame: Frame, x: number, y: number, w: number, bottom: number, base: Rgb, seam: Rgb, ledge: Rgb) {
  fillRect(frame, x, y, x + w, bottom, base);
  for (let row = y + 7; row < bottom; row += 8) {
    fillRect(frame, x, row, x + w, row + 1, seam);
    for (let u = (row % 3) * 5 + 6; u < w; u += 19) {
      fillRect(frame, x + u, row + 1, x + u + 1, Math.min(bottom, row + 8), seam);
    }
  }
  fillRect(frame, x, y, x + w, y + 2, ledge);
}

const TENDER = sprite([
  '...iiiiiiiiii......................',
  '...irrrrrrrri..................c...',
  '....iwwbbwii...................cf..',
  '....iwbbbwii...................c...',
  'iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii',
  '.crccccccccccccccccccccccccccccccci.',
  '.irrarrrrrrrrrrrrrrrrrrrrrrrrrrrri..',
  '..iarrrrrrrrrrrrrrrrrrrrrrrrrrai...',
  '...iaaaaaaaaaaaaaaaaaaaaaaaaaai....',
  '....iiiiiiiiiiiiiiiiiiiiiiiiii......',
], { i: P.ink, r: P.red, c: P.cream, a: P.wine, w: P.silver, b: P.blue, f: P.orange });
const PIGEON = sprite(['.......bb.', '......cbte', '..b..cbbb.', '.bbbbbbba.', 'abbsbbba..', '.aaabaaa..', '.....t.t..'],
  { a: P.slate, b: P.grey, c: P.silver, e: P.amber, s: P.plum, t: P.orange }, P.ink);

function drawLock(frame: Frame, x: number, local: number, time: number) {
  const water = lockWater(local);
  // A low reach outside the chamber and a raised reach inside, with a sill
  // under each gate. The lower gate is shut before the chamber starts to fill.
  masonry(frame, x, deck, harbour.lowerGate, 158, P.wood, P.bark, P.tan);
  fillRect(frame, x + 24, 150, x + harbour.lowerGate, 157, P.navy);
  fillRect(frame, x + 24, 150, x + harbour.lowerGate, 151, P.azure);
  for (const u of [29, 49, 69]) {
    fillRect(frame, x + u, 146, x + u + 3, 158, P.bark);
    setPixel(frame, x + u, 146, P.oak);
  }
  masonry(frame, x + harbour.lowerGate, 102, harbour.upperGate - harbour.lowerGate, 158, P.slate, P.night, P.grey);
  for (const u of [115, 163, 209]) {
    fillRect(frame, x + u, 102, x + u + 3, 145, P.night);
    fillRect(frame, x + u, 103, x + u + 1, 145, P.grey);
  }
  // Slate-roofed keeper's hut with a lit window and a little chimney.
  const hut = x + 250;
  masonry(frame, hut - 2, 89, 37, harbour.quay, P.grey, P.slate, P.silver);
  fillRect(frame, hut, 57, hut + 33, 91, P.ink);
  fillRect(frame, hut + 1, 59, hut + 32, 90, P.wood);
  fillRect(frame, hut + 27, 44, hut + 31, 57, P.bark);
  for (let y = 47; y <= 58; y++) {
    fillRect(frame, hut + 15 - (y - 47) * 2, y, hut + 18 + (y - 47) * 2, y + 1, y === 58 ? P.ink : P.plum);
  }
  fillRect(frame, hut + 5, 65, hut + 18, 75, P.bark);
  fillRect(frame, hut + 6, 66, hut + 17, 74, P.cream);
  fillRect(frame, hut + 11, 66, hut + 12, 74, P.wood);
  fillRect(frame, hut + 23, 71, hut + 30, 90, P.bark);
  setPixel(frame, hut + 24, 81, P.amber);
  fillRect(frame, x + harbour.lowerGate + 4, water, x + harbour.upperGate, 158, P.blue);
  fillRect(frame, x + harbour.lowerGate + 4, water, x + harbour.upperGate, water + 2, P.sky);
  for (let u = 97; u < harbour.upperGate - 10; u += 11) {
    const row = water + 4 + (u * 17) % Math.max(1, 150 - water);
    const glint = u + Math.floor(time * 6 + u) % 4;
    fillRect(frame, x + glint, row, x + glint + 4 + u % 5, row + 1, P.azure);
  }
  masonry(frame, x + 244, harbour.quay, 47, 158, P.wood, P.bark, P.tan);
  masonry(frame, x + 291, deck, 59, 158, P.slate, P.night, P.grey);
  // The gates are drawn in front of the water where they seal against the sill.
  const gate = (at: number, top: number) => {
    fillRect(frame, x + at - 1, top, x + at + 7, 158, P.ink);
    fillRect(frame, x + at, top + 1, x + at + 5, 157, P.wood);
    fillRect(frame, x + at + 2, top + 2, x + at + 3, 157, P.oak);
    for (let y = top + 4; y < 154; y += 14) fillRect(frame, x + at, y, x + at + 5, y + 2, P.amber);
  };
  gate(harbour.lowerGate, lerp(149, 91, span(local, 99, harbour.rise)));
  gate(harbour.upperGate, lerp(86, water + 1, span(local, 194, harbour.transfer)));
  fillRect(frame, x + 245, 76, x + 255, 84, P.ink);
  fillRect(frame, x + 248, 80, x + 251, harbour.quay, P.bark);
  fillRect(frame, x + 247, 78, x + 252, 81, local >= 194 ? P.leaf : P.red);
  for (let u = 251; u < 287; u += 11) {
    fillRect(frame, x + u, 88, x + u + 2, 98, P.wood);
    fillRect(frame, x + u - 1, 87, x + u + 3, 89, P.cream);
  }
  // A walkway lowers from the upper gate once its two sides are level.
  const hinge = x + 244, lowered = span(local, 192, harbour.transfer);
  const reach = lerp(0, 15, lowered), lift = lerp(14, 0, lowered);
  drawLine(frame, hinge, harbour.quay, hinge - reach, harbour.quay - lift, P.ink);
  drawLine(frame, hinge, harbour.quay + 1, hinge - reach, harbour.quay - lift + 1, P.oak);
  const boat = clamp(local, 106, harbour.transfer);
  drawSprite(frame, TENDER, x + Math.round(boat) - 21, water - 10);
}

function drawSubway(frame: Frame, x: number, local: number, hold: number) {
  // A cutaway platform with an open stairwell at the far end. The roof
  // ends before the ladder, leaving daylight above the street landing.
  const left = x + 26, right = x + 236;
  masonry(frame, left, 60, right - left, deck, P.night, P.ink, P.grey);
  masonry(frame, left, deck, 227, 158, P.slate, P.night, P.grey);
  for (const u of [26, 228]) {
    masonry(frame, x + u, 55, 9, deck, P.grey, P.slate, P.silver);
    fillRect(frame, x + u - 2, 135, x + u + 11, deck, P.slate);
  }
  for (let i = 0; i < 5; i++) {
    fillRect(frame, left + 9, 64 + i * 4, left + 29 - i * 4, 68 + i * 4, P.slate);
    fillRect(frame, right - 28 + i * 4, 64 + i * 4, right - 8, 68 + i * 4, P.slate);
  }
  masonry(frame, x + 20, 48, 219, 63, P.slate, P.plum, P.silver);
  fillRect(frame, x + 18, 46, x + 240, 49, P.ink);
  fillRect(frame, x + 19, 46, x + 239, 47, P.grey);
  fillRect(frame, x + 20, 52, x + 239, 55, P.azure);
  for (let u = 25; u < 236; u += 13) setPixel(frame, x + u, 59, P.silver);
  // Tiled skirting and a band of inset arches make the cutaway read as a
  // station. The ladder rises above the street to give her a handhold.
  for (const at of [51, 119, 205]) {
    fillEllipse(frame, x + at, 91, 13, 14, P.slate);
    fillEllipse(frame, x + at, 92, 11, 12, P.plum);
    fillRect(frame, x + at - 11, 91, x + at + 12, 113, P.plum);
    fillRect(frame, x + at + 10, 93, x + at + 13, 113, P.slate);
  }
  fillRect(frame, x + 26, 127, x + 254, 129, P.grey);
  for (let u = 27; u < 254; u += 9) {
    fillRect(frame, x + u, 130, x + u + 8, 138, u % 3 === 0 ? P.slate : P.plum);
  }
  masonry(frame, x + 253, subway.street, 32, 158, P.slate, P.night, P.grey);
  const recess = x + subway.recess - 16;
  fillRect(frame, recess, 98, recess + 34, 141, P.ink);
  fillRect(frame, recess + 3, 101, recess + 31, 141, P.plum);
  fillRect(frame, recess + 5, 104, recess + 29, 131, P.purple);
  fillRect(frame, recess + 3, 135, recess + 31, 140, P.slate);
  for (const at of [50, 90, 133, 216]) {
    fillRect(frame, x + at - 4, 63, x + at + 8, 67, P.bark);
    fillRect(frame, x + at, 64, x + at + 5, 66, P.cream);
    fillRect(frame, x + at - 2, 67, x + at + 7, 68, P.oak);
  }
  const pipe = x + subway.pipe, open = x + subway.open;
  fillRect(frame, pipe + 3, 63, pipe + 7, 111, P.slate);
  fillRect(frame, open - 8, 63, open - 4, 111, P.slate);
  fillRect(frame, pipe, 106, open, 115, P.ink);
  fillRect(frame, pipe + 1, 107, open - 1, 113, P.wood);
  fillRect(frame, pipe + 1, 108, open - 1, 109, P.amber);
  for (let u = pipe + 3; u < open - 3; u += 6) fillRect(frame, u, 110, u + 3, 113, P.yellow);
  fillRect(frame, x + 237, 82, x + 241, 142, P.oak);
  fillRect(frame, x + 249, 82, x + 253, 142, P.oak);
  for (let y = 87; y < 141; y += 6) fillRect(frame, x + 239, y, x + 251, y + 2, P.amber);
  fillRect(frame, x + 26, 142, x + 254, 154, P.slate);
  for (let u = 31; u < 254; u += 11) fillRect(frame, x + u, 144, x + u + 4, 153, P.ink);
  for (const y of [145, 151]) fillRect(frame, x + 26, y, x + 254, y + 1, P.grey);

  // Enamel platform roundel, tiled route band and a bench in the alcove.
  fillRect(frame, x + 36, 82, x + 151, 84, P.azure);
  fillEllipse(frame, x + 115, 93, 8, 8, P.red);
  fillEllipse(frame, x + 115, 93, 5, 5, P.silver);
  fillRect(frame, x + 104, 91, x + 127, 95, P.navy);
  fillRect(frame, x + 109, 92, x + 122, 93, P.ice);
  fillRect(frame, x + 42, 122, x + 69, 125, P.oak);
  fillRect(frame, x + 42, 127, x + 69, 130, P.wood);
  for (const foot of [46, 64]) fillRect(frame, x + foot, 130, x + foot + 2, 140, P.slate);
  // A pair of lit arrows marks the ladder to street level.
  for (const y of [81, 87]) {
    drawLine(frame, x + 222, y + 3, x + 225, y, P.lime);
    drawLine(frame, x + 225, y, x + 228, y + 3, P.lime);
  }

  const cart = local < subway.board
    ? lerp(181, subway.board, local < subway.recess ? span(local, 45, subway.recess) * 0.4
      : hold > 0 ? 0.4 + (1 - hold / 0.72) * 0.6 : 1)
    : clamp(local, subway.board, subway.dismount);
  const cx = x + Math.round(cart);
  fillRect(frame, cx - 15, 137, cx + 15, 146, P.ink);
  fillRect(frame, cx - 14, 138, cx + 14, 144, P.orange);
  fillRect(frame, cx - 13, 138, cx + 13, 139, P.cream);
  fillRect(frame, cx + 12, 139, cx + 15, 142, P.yellow);
  for (const d of [-10, 8]) {
    fillEllipse(frame, cx + d, 146, 3, 3, P.ink);
    setPixel(frame, cx + d, 146, P.grey);
  }
  for (let k = 0; local >= subway.board && local < subway.dismount && k < 13; k += 2) {
    setPixel(frame, cx + 15 + k, 140 - (k >> 2), P.oak);
    setPixel(frame, cx + 15 + k, 140 + (k >> 2), P.amber);
  }
}

function drawClockwork(frame: Frame, x: number, local: number, time: number) {
  // A sawtooth roof and lit clerestory leave gaps of sky between bays.
  const left = x + 29, right = x + 297;
  for (let bay = 0; bay < 5; bay++) {
    const column = left + bay * 54;
    for (let k = 0; k < 9; k++) {
      const top = 43 - 2 * k;
      fillRect(frame, column + k * 6, top, column + k * 6 + 6, 48, P.night);
      fillRect(frame, column + k * 6, top, column + k * 6 + 6, top + 2, P.lilac);
      if (k > 2) fillRect(frame, column + k * 6, top + 4, column + k * 6 + 4, 45, k % 2 ? P.oak : P.amber);
    }
  }
  fillRect(frame, left - 4, 46, right + 6, 50, P.wood);
  masonry(frame, left, 49, 268, deck, P.plum, P.night, P.lilac);
  masonry(frame, left, deck, 268, 158, P.slate, P.night, P.grey);
  for (const column of [left, right - 6]) {
    fillRect(frame, column, 49, column + 6, deck, P.slate);
    fillRect(frame, column + 1, 50, column + 3, deck, P.grey);
    for (let y = 52; y < deck; y += 14) setPixel(frame, column + 4, y, P.silver);
  }
  fillRect(frame, x + 96, 59, x + 139, 151, P.ink);
  fillRect(frame, x + 99, 60, x + 101, 149, P.oak);
  fillRect(frame, x + 135, 60, x + 137, 149, P.wood);
  for (const [u, y, radius] of [[63, 83, 21], [81, 118, 14], [54, 133, 10]]) {
    fillEllipse(frame, x + u, y, radius + 1, radius + 1, P.ink);
    fillEllipse(frame, x + u, y, radius - 2, radius - 2, P.oak);
    fillEllipse(frame, x + u, y, radius - 7, radius - 7, P.bark);
    for (let tooth = 0; tooth < 10; tooth++) {
      const turn = tooth * Math.PI / 5 + time * (u === 81 ? -12 : 12) / radius;
      const tx = x + u + Math.round(Math.cos(turn) * radius), ty = y + Math.round(Math.sin(turn) * radius);
      fillRect(frame, tx - 2, ty - 2, tx + 3, ty + 3, P.oak);
    }
    fillEllipse(frame, x + u, y, 4, 4, P.amber);
  }
  const centre = x + 177;
  fillEllipse(frame, centre, 97, 32, 32, P.ink);
  fillEllipse(frame, centre, 97, 29, 29, P.oak);
  fillEllipse(frame, centre, 97, 25, 25, P.cream);
  for (let mark = 0; mark < 12; mark++) {
    const tx = centre + Math.round(Math.cos(mark * Math.PI / 6) * 21), ty = 97 + Math.round(Math.sin(mark * Math.PI / 6) * 21);
    fillRect(frame, tx - 1, ty - 1, tx + 2, ty + 2, P.bark);
  }
  drawLine(frame, centre, 97, centre + Math.round(18 * Math.sin(time * 0.5)), 97 - Math.round(18 * Math.cos(time * 0.5)), P.bark);
  fillRect(frame, x + clock.hand - 11, 99, x + clock.hand + 15, 103, P.bark);
  fillRect(frame, x + clock.hand - 11, 99, x + clock.hand + 15, 100, P.wood);
  fillEllipse(frame, centre, 99, 3, 3, P.wood);
  masonry(frame, x + clock.balcony, clock.sill, 62, 158, P.wood, P.bark, P.tan);
  for (let u = 235; u < 291; u += 9) fillRect(frame, x + u, 79, x + u + 1, 89, P.oak);
  fillRect(frame, x + 233, 78, x + 291, 80, P.tan);
  const lift = span(local, clock.lift, clock.top);
  const cx = x + 116, y = lerp(deck, clock.floor, lift);
  for (const cable of [cx - 14, cx + 14]) fillRect(frame, cable, 55, cable + 2, y + 3, P.amber);
  fillRect(frame, cx - 16, y, cx + 17, y + 7, P.ink);
  fillRect(frame, cx - 15, y, cx + 16, y + 4, P.oak);
  fillRect(frame, cx - 14, y, cx + 15, y + 1, P.cream);
}

function drawPost(frame: Frame, x: number, local: number, hold: number) {
  // The sorting office steps down to the dispatch quay. Leave sky
  // between the buildings and carry the chute on trestles in the gap.
  masonry(frame, x + 48, 111, 47, deck, P.wine, P.plum, P.petal);
  fillRect(frame, x + 45, 108, x + 96, 111, P.bark);
  fillRect(frame, x + 46, 108, x + 96, 109, P.cream);
  fillRect(frame, x + 57, 118, x + 77, deck, P.plum);
  fillRect(frame, x + 59, 120, x + 75, deck, P.red);
  fillRect(frame, x + 61, 123, x + 73, 131, P.cream);
  drawLine(frame, x + 61, 123, x + 67, 128, P.wood);
  drawLine(frame, x + 67, 128, x + 72, 123, P.wood);
  setPixel(frame, x + 72, 136, P.amber);
  masonry(frame, x + 95, post.roof, 38, 158, P.wine, P.plum, P.petal);
  masonry(frame, x + post.end, post.ledge, 60, 158, P.wine, P.plum, P.petal);
  for (const rail of [84, 95]) fillRect(frame, x + rail, post.roof, x + rail + 2, deck, P.bark);
  for (let y = post.roof; y < deck; y += 6) fillRect(frame, x + 85, y, x + 96, y + 2, P.oak);
  for (const at of [105, 242, 267]) {
    const y = at < 130 ? 111 : 139;
    fillRect(frame, x + at, y, x + at + 11, y + 11, P.ink);
    fillRect(frame, x + at + 1, y + 1, x + at + 10, y + 10, P.amber);
    fillRect(frame, x + at + 5, y, x + at + 6, y + 10, P.bark);
  }
  fillRect(frame, x + 98, 55, x + 107, 89, P.slate);
  fillRect(frame, x + 100, 54, x + 103, 89, P.grey);
  fillRect(frame, x + 103, 55, x + 116, 62, P.ink);
  fillRect(frame, x + 104, 55, x + 113, 57, P.silver);
  for (let u = post.chute; u <= post.end; u++) {
    const y = lerp(post.roof, post.ledge, span(u, post.chute, post.end));
    fillRect(frame, x + u, y, x + u + 1, y + 6, P.bark);
    setPixel(frame, x + u, y, P.cream);
    setPixel(frame, x + u, y + 1, P.oak);
    if ((u - post.chute) % 28 === 12) fillRect(frame, x + u, y + 5, x + u + 2, deck, P.wood);
  }
  const pass = local < post.handoff ? 0 : local > post.handoff ? 1 : span(0.48 - hold, 0.03, 0.36);
  const handoff = pass === 1;
  const delivery = handoff ? Math.max(0, local - post.handoff) / 41 : 0;
  const bird = 269 + Math.round(delivery * 54), flight = Math.round(delivery * 71);
  if (delivery > 0) {
    const wing = (Math.floor(local / 5) % 2 ? -1 : 1) * 4;
    drawLine(frame, x + bird + 4, 121 - flight, x + bird - 4, 121 - flight + wing, P.ink);
    drawLine(frame, x + bird + 4, 120 - flight, x + bird - 3, 120 - flight + wing, P.silver);
  }
  drawSprite(frame, PIGEON, x + bird, 116 - flight);
  if (local > 101) {
    const parcel = handoff ? bird + 4 : local < post.catch ? lerp(114, post.catch + 10, span(local, 101, post.catch)) : lerp(local + 10, 273, pass);
    const y = handoff ? 123 - flight : local < post.catch ? lerp(61, 81, span(local, 101, post.catch))
      : lerp(81, 119, span(local, post.chute, post.end)) + Math.round(4 * pass - 4 * Math.sin(pass * Math.PI));
    if (local >= post.catch - 4 && !handoff) {
      const paw = x + parcel - 3;
      drawLine(frame, x + Math.round(local) + 4, y + 3, paw, y + 1, P.ink);
      fillRect(frame, paw - 1, y + 1, paw + 2, y + 4, P.ink);
      fillRect(frame, paw, y + 1, paw + 2, y + 3, P.cream);
    }
    fillRect(frame, x + parcel - 4, y - 5, x + parcel + 4, y + 2, P.bark);
    fillRect(frame, x + parcel - 3, y - 4, x + parcel + 3, y + 1, P.oak);
    fillRect(frame, x + parcel, y - 4, x + parcel + 1, y + 1, P.cream);
  }
}

export function drawDepartureSet(frame: Frame, scene: SetPiece, x: number, local: number, t: number, hold: number) {
  switch (scene) {
    case 'harbour-lock': drawLock(frame, x, local, t); break;
    case 'fox-subway': drawSubway(frame, x, local, hold); break;
    case 'clockwork-station': drawClockwork(frame, x, local, t); break;
    case 'rooftop-post': drawPost(frame, x, local, hold); break;
  }
}
