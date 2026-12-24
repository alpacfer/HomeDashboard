// The week: a column for each day, what is on top of it, and the ways from one
// to the next. CROSSINGS in lib/level/world.ts is what the gaps can roll.

import { mod } from './maths';
import type { At, Drawings, Of } from './painter';
import { centred, degrees, TEXT_SCALE } from './words';
import { HERO_HEIGHT, HERO_PAWS, HERO_WIDTH } from '@/lib/level/art';
import { COLUMN_WIDTH, GLIDE_DROP, GLIDE_UP, PARASOL_TALL, SERPENT_EDGE, WATER_TOP, WEEK_SINK, weekSink, type Level } from '@/lib/level/world';
import { drawLine, drawSprite, fillEllipse, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { conditionIcon, ICONS, PALETTE as P } from '@/lib/shared/tv-art';

export const WEEK = {
  day: { street: drawDay },
  summit: { street: drawSummit },
  rope: { street: drawRope },
  serpent: { street: drawSerpent },
  whale: { street: drawWhale },
  bunting: { street: drawBunting },
  glider: { over: drawGlider },
} satisfies Drawings;

// A day, written down its column: the name, the weather, the high, the low.
function drawDay(frame: Frame, l: Level, x: number, prop: Of<'day'>) {
  const sink = weekSink(l, prop.x);
  // Coming up out of the water: foam where it breaks the surface.
  if (sink > 0 && sink < WEEK_SINK) {
    for (let u = -COLUMN_WIDTH / 2 - 2; u < COLUMN_WIDTH / 2 + 2; u += 2) setPixel(frame, x + u + (Math.floor(l.time * 12) % 2), WATER_TOP - 1, P.white);
  }
  if (sink) prop = { ...prop, top: prop.top + sink };
  if (prop.hot) fillRect(frame, x - COLUMN_WIDTH / 2, prop.top, x + COLUMN_WIDTH / 2, prop.top + 2, P.amber);
  centred(frame, prop.day.label, x, prop.top + 5, P.white);
  drawSprite(frame, ICONS[conditionIcon(prop.day.kind)], x - 7, prop.top + 22, TEXT_SCALE);
  centred(frame, degrees(prop.day.high), x + 1, prop.top + 36, prop.hot ? P.yellow : P.amber);
  centred(frame, degrees(prop.day.low), x + 1, prop.top + 52, P.sky);
}

// What is on a column's top, by the day's weather, risen with the column: one
// drawing for each `what` a summit can be.
type Summit = (frame: Frame, l: Level, x: number, top: number, prop: Of<'summit'>) => void;
const SUMMITS: Record<Of<'summit'>['what'], Summit> = { parasol: drawParasol, snowcap: drawSnowcap, waterfall: drawWaterfall, picnic: drawPicnic, lighthouse: drawLighthouse };
const HALF = COLUMN_WIDTH / 2;
function drawSummit(frame: Frame, l: Level, x: number, prop: Of<'summit'>) {
  SUMMITS[prop.what](frame, l, x, prop.top + weekSink(l, prop.x), prop);
}
// A beach parasol she lands on and is thrown off; it dips under her.
function drawParasol(frame: Frame, l: Level, x: number, top: number, prop: Of<'summit'>) {
  const after = l.x - prop.x, dip = after >= -1 && after < 18 ? Math.round(2 * (1 - Math.max(0, after) / 18)) : 0;
  const y = top - PARASOL_TALL + dip, [stripe, plain] = prop.x % 2 ? [P.red, P.white] : [P.azure, P.white];
  fillRect(frame, x, y + 2, x + 1, top, P.silver);
  fillRect(frame, x + 1, y + 2, x + 2, top, P.grey);
  const rows: ReadonlyArray<readonly [number, number]> = [[0, 5], [1, 9], [2, 12], [3, 12]];
  for (const [v, span] of rows) {
    fillRect(frame, x - span - 1, y + v - 1, x + span + 2, y + v + 1, P.ink);
  }
  for (const [v, span] of rows) {
    for (let u = -span; u <= span; u++) setPixel(frame, x + u, y + v, mod(u + 64, 8) < 4 ? stripe : plain);
  }
  for (let u = -12; u <= 12; u += 4) setPixel(frame, x + u, y + 4, mod(u + 64, 8) < 4 ? stripe : plain);
}
function drawSnowcap(frame: Frame, l: Level, x: number, top: number) {
  fillRect(frame, x - HALF, top, x + HALF, top + 3, P.white);
  fillRect(frame, x - HALF, top + 3, x + HALF, top + 4, P.ice);
  for (let u = -HALF + 2; u < HALF - 1; u += 5) fillRect(frame, x + u, top + 4, x + u + 2, top + 5 + (u & 3 ? 2 : 0), P.white);
  fillRect(frame, x - HALF, top - 1, x - HALF + 5, top, P.white);
  fillRect(frame, x + HALF - 6, top - 1, x + HALF, top, P.white);
}
// A spring on the top that spills over the far edge and down into the sea.
function drawWaterfall(frame: Frame, l: Level, x: number, top: number) {
  fillRect(frame, x + 6, top, x + HALF - 1, top + 2, P.azure);
  fillRect(frame, x + 8, top, x + HALF - 1, top + 1, P.sky);
  for (let y = top; y < WATER_TOP; y++) {
    for (let u = 0; u < 4; u++) setPixel(frame, x + HALF - 1 + u, y, mod(y - Math.floor(l.time * 40) + u * 3, 7) < 3 ? P.white : u === 3 ? P.azure : P.sky);
  }
  for (let i = 0; i < 3; i++) fillEllipse(frame, x + HALF + 1 + (i - 1) * 3, WATER_TOP - 1 - (Math.floor(l.time * 8 + i) % 2), 2, 1, P.white);
}
// A blanket, a basket, an apple and a sandwich.
function drawPicnic(frame: Frame, l: Level, x: number, top: number) {
  for (let u = 7; u < HALF - 1; u++) for (let v = 0; v < 2; v++) setPixel(frame, x + u, top - 1 + v, ((u >> 1) + v) % 2 ? P.red : P.white);
  fillRect(frame, x + 15, top - 5, x + 20, top - 1, P.ink);
  fillRect(frame, x + 16, top - 4, x + 19, top - 1, P.wood);
  fillRect(frame, x + 16, top - 4, x + 19, top - 3, P.oak);
  setPixel(frame, x + 16, top - 6, P.bark);
  setPixel(frame, x + 18, top - 6, P.bark);
  setPixel(frame, x + 17, top - 7, P.bark);
  setPixel(frame, x + 10, top - 2, P.red);
  setPixel(frame, x + 10, top - 3, P.leaf);
  fillRect(frame, x + 12, top - 3, x + 14, top - 1, P.cream);
  setPixel(frame, x + 12, top - 2, P.leaf);
}
// Red and white, tapering, its lamp turning: the beam swings one way and the other.
function drawLighthouse(frame: Frame, l: Level, x: number, top: number) {
  const lx = x - 17;
  for (let v = 0; v < 30; v++) {
    const w = 4 - Math.floor(v / 12), y = top - 1 - v;
    fillRect(frame, lx - w - 1, y, lx + w + 1, y + 1, P.ink);
    fillRect(frame, lx - w, y, lx + w, y + 1, Math.floor(v / 5) % 2 ? P.red : P.white);
  }
  fillRect(frame, lx - 4, top - 32, lx + 4, top - 30, P.ink);
  fillRect(frame, lx - 3, top - 37, lx + 3, top - 32, P.ink);
  fillRect(frame, lx - 2, top - 36, lx + 2, top - 32, P.yellow);
  for (let v = 0; v < 4; v++) fillRect(frame, lx - 4 + v, top - 41 + v, lx + 4 - v, top - 40 + v, v ? P.red : P.ink);
  const turn = Math.cos(l.time * 1.3), reach = Math.round(Math.abs(turn) * 64), way = turn > 0 ? 1 : -1, ly = top - 34;
  for (let u = 3; u < reach; u++) {
    const spread = 1 + Math.floor(u / 9);
    for (let dv = -spread; dv <= spread; dv++) {
      if (dv === 0) setPixel(frame, lx + way * u, ly, P.cream);
      else if ((u + dv) % 2 === 0 && Math.abs(dv) < spread) setPixel(frame, lx + way * u, ly + dv, P.cream);
    }
  }
}

// A rope bridge between two columns: a deck of planks, posts, and a rope rail
// sagging between them.
function drawRope(frame: Frame, l: Level, x: number, prop: Of<'rope'>) {
  const y = prop.y + weekSink(l, prop.x + prop.w + COLUMN_WIDTH / 2), w = prop.w;
  for (let u = 0; u < w; u++) {
    fillRect(frame, x + u, y, x + u + 1, y + 3, u % 4 === 3 ? P.ink : u % 4 === 0 ? P.oak : P.wood);
    setPixel(frame, x + u, y + 3, P.ink);
  }
  for (const post of [x - 1, x + w - 1]) fillRect(frame, post, y - 10, post + 2, y, P.bark);
  for (let u = 0; u <= w; u++) {
    const sag = Math.round(4 * Math.sin(Math.PI * u / w));
    setPixel(frame, x + u, y - 10 + sag, P.oak);
    if (u % 4 === 2) fillRect(frame, x + u, y - 9 + sag, x + u + 1, y, P.wood);
  }
}
// A sea serpent arched over the water between two columns, its back where she
// runs, its tail going down into the sea and its head resting on the far column.
function drawSerpent(frame: Frame, l: Level, x: number, prop: Of<'serpent'>) {
  const sink = weekSink(l, prop.x + prop.w + SERPENT_EDGE), { w, h } = prop;
  const back = (u: number) => { const p = Math.max(0, Math.min(1, u / w)); return Math.round(prop.y0 + (prop.y1 - prop.y0) * p - 4 * h * p * (1 - p)) + sink; };
  // The tail, going down into the water, its tip curled out of it.
  const tail = back(3);
  fillRect(frame, x + 1, tail, x + 9, WATER_TOP, P.ink);
  fillRect(frame, x + 2, tail, x + 8, WATER_TOP, P.green);
  fillRect(frame, x + 6, tail, x + 8, WATER_TOP, P.lime);
  for (let v = tail + 4; v < WATER_TOP; v += 4) fillRect(frame, x + 3, v, x + 5, v + 1, P.forest);
  // The back she runs along: green, a yellow belly, scales, a ridge of fins.
  for (let u = 0; u <= w; u++) {
    const y = back(u);
    fillRect(frame, x + u, y, x + u + 1, y + 10, P.ink);
    fillRect(frame, x + u, y + 1, x + u + 1, y + 7, P.green);
    fillRect(frame, x + u, y + 7, x + u + 1, y + 9, P.lime);
    setPixel(frame, x + u, y + 1, P.leaf);
    if (u % 4 === 1) setPixel(frame, x + u, y + 4, P.forest);
    if (u % 4 === 3) setPixel(frame, x + u, y + 3, P.forest);
    if (u % 6 === 2 && u > 4 && u < w - 4) { setPixel(frame, x + u, y - 1, P.orange); setPixel(frame, x + u + 1, y - 1, P.ink); }
  }
  // The head, resting its chin on the far column, looking back at her, its
  // tongue flicking out now and then.
  const hy = back(w), hx = x + w;
  fillRect(frame, hx - 2, hy, hx + 9, hy + 9, P.ink);
  fillRect(frame, hx - 1, hy + 1, hx + 8, hy + 7, P.green);
  fillRect(frame, hx - 1, hy + 6, hx + 8, hy + 8, P.lime);
  setPixel(frame, hx - 1, hy + 1, P.leaf);
  fillRect(frame, hx + 1, hy - 2, hx + 5, hy + 2, P.ink);
  fillRect(frame, hx + 2, hy - 1, hx + 4, hy + 1, P.white);
  setPixel(frame, hx + 2, hy, mod(l.time, 3.1) < 0.15 ? P.white : P.ink);
  setPixel(frame, hx + 7, hy + 3, P.forest);
  if (Math.floor(l.time * 2) % 3 === 0) { setPixel(frame, hx + 9, hy + 6, P.red); setPixel(frame, hx + 10, hy + 6, P.red); setPixel(frame, hx + 11, hy + 5, P.red); setPixel(frame, hx + 11, hy + 7, P.red); }
}

// A whale between two columns. Its spout lifts her from one to the other; the
// rest of the time it blows now and then.
function drawWhale(frame: Frame, l: Level, x: number, prop: Of<'whale'>, at: At, hx: number) {
  const y = WATER_TOP;
  for (let dy = -6; dy <= 1; dy++) {
    for (let dx = -15; dx <= 15; dx++) {
      const d = (dx / 15) ** 2 + ((dy - 1) / 7) ** 2;
      if (d > 1) continue;
      setPixel(frame, x + dx, y + dy, d > 0.8 ? P.ink : dy < -4 ? P.azure : P.blue);
    }
  }
  setPixel(frame, x + 9, y - 3, P.white);
  setPixel(frame, x + 9, y - 2, P.ink);
  fillRect(frame, x + 10, y, x + 15, y + 1, P.navy);
  // The tail, up out of the water behind it.
  const flap = Math.floor(l.time * 2) % 2;
  fillRect(frame, x - 19, y - 4 - flap, x - 16, y, P.ink);
  fillRect(frame, x - 22, y - 7 - flap, x - 19, y - 4 - flap, P.blue);
  fillRect(frame, x - 16, y - 7 - flap, x - 13, y - 4 - flap, P.blue);
  const blowing = l.pose === 'lift' && l.x >= prop.x0 && l.x < prop.x1;
  const hole = x + 2;
  if (blowing) {
    const feet = Math.round(l.y) + 1;
    for (let v = y - 6; v > feet; v--) {
      const along = (y - 6 - v) / Math.max(1, y - 6 - feet), cx = Math.round(hole + (hx - hole) * along);
      fillRect(frame, cx - 2, v, cx + 3, v + 1, mod(v + Math.floor(l.time * 30), 5) < 2 ? P.white : P.sky);
    }
    for (let i = 0; i < 6; i++) setPixel(frame, hx - 6 + i * 2 + (Math.floor(l.time * 10) % 2), feet - 1 - (i % 3), P.white);
  } else if (mod(l.time, 2.4) < 0.5) {
    const puff = Math.round(mod(l.time, 2.4) * 16);
    fillRect(frame, hole, y - 6 - puff, hole + 1, y - 6, P.sky);
    fillEllipse(frame, hole, y - 7 - puff, 3, 2, P.white);
  }
}

// The weekend's bunting, on a pole on each of its two columns.
const BUNTING = [P.red, P.yellow, P.azure, P.leaf, P.pink, P.orange];
function drawBunting(frame: Frame, l: Level, x: number, prop: Of<'bunting'>) {
  const a = x + 18, b = x + prop.w - 18;
  const ya = prop.y + weekSink(l, prop.x), yb = prop.y + weekSink(l, prop.x + prop.w);
  fillRect(frame, a, ya, a + 1, prop.top0 + weekSink(l, prop.x), P.bark);
  fillRect(frame, b, yb, b + 1, prop.top1 + weekSink(l, prop.x + prop.w), P.bark);
  for (let u = 0, flag = 0; u <= b - a; u++) {
    const y = Math.round(ya + (yb - ya) * u / (b - a) + 6 * Math.sin(Math.PI * u / (b - a)));
    setPixel(frame, a + u, y, P.slate);
    if (u % 6 === 3 && u < b - a - 2) {
      const flutter = Math.floor(l.time * 5 + flag) % 2;
      for (let v = 1; v <= 4; v++) fillRect(frame, a + u - 2 + Math.floor(v / 2), y + v, a + u + 3 - Math.floor(v / 2) + (v === 4 ? flutter : 0), y + v + 1, BUNTING[flag % BUNTING.length]);
      flag++;
    }
  }
}

// A hang-glider's wing, its bar at (`px`, `py`): a long red sail with a yellow
// stripe and the frame down to the bar.
export function drawWing(frame: Frame, px: number, py: number) {
  const nose = px + 16, back = px - 18;
  for (let x = back; x <= nose; x++) {
    const t = (nose - x) / (nose - back), y0 = Math.round(py - 14 - 5 * t), y1 = Math.round(py - 12 + 3 * t);
    fillRect(frame, x, y0, x + 1, y1 + 1, P.ink);
    if (y1 - y0 > 1) fillRect(frame, x, y0 + 1, x + 1, y1, x % 6 < 2 ? P.yellow : P.red);
  }
  drawLine(frame, px, py, px + 1, py - 11, P.slate);
  drawLine(frame, px - 5, py, px + 1, py - 11, P.slate);
  fillRect(frame, px - 6, py, px + 4, py + 1, P.slate);
}
// The glider parked on the warmest column until she takes it, and flying on
// by itself after she lets go of it.
function drawGlider(frame: Frame, l: Level, x: number, prop: Of<'glider'>, at: At) {
  const paws = HERO_PAWS[1] - HERO_HEIGHT, sink = weekSink(l, prop.x);
  if (l.x < prop.x) {
    const px = at(prop.x) - HERO_WIDTH / 2 + HERO_PAWS[0];
    drawWing(frame, px, prop.y + paws + sink);
    // Its legs, down to the column.
    fillRect(frame, px - 6, prop.y + paws + sink, px - 5, prop.y + sink, P.slate);
    fillRect(frame, px + 3, prop.y + paws + sink, px + 4, prop.y + sink, P.slate);
    return;
  }
  const off = l.x - (prop.land - GLIDE_DROP);
  if (off < 0) return;
  drawWing(frame, at(prop.land - GLIDE_DROP + off * 2.2) - HERO_WIDTH / 2 + HERO_PAWS[0], Math.round(prop.y - GLIDE_UP + paws - off * 0.8));
}
