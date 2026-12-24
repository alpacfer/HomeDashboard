// What crosses the far sky, one at a time, behind the hills: something for any
// day of the year, and a few that come for a reason. The bus that was cancelled
// is drawn in ghost-bus.ts.

import { drawGhostBus } from './ghost-bus';
import { GHOST_BUS, LEVEL_WIDTH as W, SLEIGH, VISITOR_SECONDS, WITCH, type Level, type Visitor, type VISITORS } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

type Sight = (frame: Frame, l: Level, x: number, y: number, visitor: Visitor) => void;
// Any day's, by Visitor's `kind`: as many as VISITORS in lib/level/world.ts
// rolls among, or this does not compile.
const ANY_DAY = [drawBalloon, drawPlane, drawGeese, drawAirship, drawSaucer, drawHelicopter, drawHangGlider] as const satisfies readonly Sight[] & { length: typeof VISITORS };
// Those the level sends for by name.
const SENT_FOR = new Map<number, Sight>([[GHOST_BUS, drawGhostBus], [SLEIGH, drawSleigh], [WITCH, drawWitch]]);

export function drawVisitor(frame: Frame, l: Level) {
  const visitor = l.visitor;
  if (!visitor || l.time < visitor.at) return;
  const progress = (l.time - visitor.at) / VISITOR_SECONDS;
  const x = Math.round(W + 40 - progress * (W + 80)), y = visitor.y;
  (SENT_FOR.get(visitor.kind) ?? ANY_DAY[visitor.kind])(frame, l, x, y, visitor);
}

function drawBalloon(frame: Frame, l: Level, x: number, y: number) {
  const bob = Math.round(Math.sin(l.time * 1.5) * 2);
  fillEllipse(frame, x, y + bob, 9, 10, P.ink);
  fillEllipse(frame, x, y + bob, 8, 9, P.red);
  fillRect(frame, x - 3, y - 9 + bob, x + 3, y + 9 + bob, P.yellow);
  fillRect(frame, x - 1, y - 9 + bob, x + 1, y + 9 + bob, P.red);
  drawLine(frame, x - 4, y + 9 + bob, x - 2, y + 14 + bob, P.bark);
  drawLine(frame, x + 4, y + 9 + bob, x + 2, y + 14 + bob, P.bark);
  fillRect(frame, x - 3, y + 14 + bob, x + 4, y + 18 + bob, P.wood);
}

function drawPlane(frame: Frame, l: Level, x: number, y: number) {
  for (let trail = 8; trail < 70; trail += 1) if (trail % 9 < 6) setPixel(frame, x + trail, y + 1, P.white);
  fillRect(frame, x - 8, y - 1, x + 11, y + 4, P.ink);
  fillRect(frame, x + 6, y - 5, x + 11, y, P.ink);
  fillRect(frame, x - 1, y + 3, x + 7, y + 7, P.ink);
  fillRect(frame, x - 6, y, x + 10, y + 3, P.silver);
  fillRect(frame, x - 7, y + 1, x - 5, y + 3, P.white);
  fillRect(frame, x + 7, y - 4, x + 10, y, P.red);
  fillRect(frame, x, y + 2, x + 6, y + 6, P.grey);
  for (let window = -3; window < 6; window += 2) setPixel(frame, x + window, y + 1, P.azure);
}

function drawGeese(frame: Frame, l: Level, x: number, y: number) {
  const flap = Math.floor(l.time * 5) % 2;
  for (let goose = 0; goose < 5; goose++) {
    const gx = x + Math.abs(goose - 2) * 9 + goose * 3, gy = y + Math.abs(goose - 2) * 5;
    setPixel(frame, gx, gy, P.ink);
    setPixel(frame, gx + 1, gy, P.ink);
    setPixel(frame, gx - 1, gy - 1 + flap * 2, P.ink);
    setPixel(frame, gx + 2, gy - 1 + flap * 2, P.ink);
  }
}

function drawAirship(frame: Frame, l: Level, x: number, y: number) {
  fillEllipse(frame, x, y, 18, 6, P.ink);
  fillEllipse(frame, x, y, 17, 5, P.silver);
  fillRect(frame, x - 14, y - 2, x + 12, y - 1, P.white);
  fillRect(frame, x + 14, y - 6, x + 19, y + 6, P.slate);
  fillRect(frame, x - 4, y + 6, x + 5, y + 9, P.slate);
  fillRect(frame, x - 8, y - 1, x + 8, y + 2, P.red);
}

function drawSaucer(frame: Frame, l: Level, x: number, y: number) {
  const wobble = Math.round(Math.sin(l.time * 3) * 3);
  fillEllipse(frame, x, y + wobble, 12, 3, P.ink);
  fillEllipse(frame, x, y + wobble, 11, 2, P.grey);
  fillEllipse(frame, x, y - 3 + wobble, 5, 4, P.sky);
  setPixel(frame, x - 2, y - 5 + wobble, P.ice);
  const lamp = Math.floor(l.time * 4) % 3;
  for (let i = 0; i < 3; i++) setPixel(frame, x - 6 + i * 6, y + 1 + wobble, i === lamp ? P.yellow : P.lime);
}

// A helicopter: its rotor a blur one way and then the other, a lamp on its tail.
function drawHelicopter(frame: Frame, l: Level, x: number, y: number) {
  const bob = Math.round(Math.sin(l.time * 2) * 2), hy = y + bob, turn = Math.floor(l.time * 12) % 2;
  fillRect(frame, x - (turn ? 12 : 5), hy - 8, x + (turn ? 12 : 5), hy - 7, P.slate);
  fillRect(frame, x - 1, hy - 7, x + 1, hy - 5, P.ink);
  fillEllipse(frame, x, hy, 8, 5, P.ink);
  fillEllipse(frame, x, hy, 7, 4, P.red);
  fillRect(frame, x - 6, hy - 2, x - 1, hy + 1, P.ice);
  fillRect(frame, x + 6, hy - 2, x + 19, hy + 1, P.ink);
  fillRect(frame, x + 6, hy - 1, x + 18, hy, P.red);
  fillRect(frame, x + 16, hy - 5, x + 19, hy - 1, P.ink);
  fillRect(frame, x + 17, hy - 4, x + 18, hy - 1, P.wine);
  if (Math.floor(l.time * 2) % 2) setPixel(frame, x + 19, hy - 5, P.yellow);
  fillRect(frame, x - 6, hy + 6, x + 6, hy + 7, P.ink);
  setPixel(frame, x - 3, hy + 5, P.ink);
  setPixel(frame, x + 3, hy + 5, P.ink);
}

// A hang glider: a wing in two colours, and whoever is under it.
function drawHangGlider(frame: Frame, l: Level, x: number, y: number) {
  const bob = Math.round(Math.sin(l.time * 1.2) * 3), gy = y + bob;
  for (let k = 0; k < 14; k++) {
    const drop = Math.round(Math.abs(k - 4) * 0.6), deep = k < 2 || k > 11 ? 3 : 5;
    fillRect(frame, x - 6 + k * 2, gy - 6 + drop, x - 4 + k * 2, gy - 5 + drop + deep, P.ink);
    fillRect(frame, x - 6 + k * 2, gy - 5 + drop, x - 4 + k * 2, gy - 6 + drop + deep, Math.floor(k / 2) % 2 ? P.yellow : P.red);
  }
  drawLine(frame, x + 3, gy, x + 7, gy + 8, P.ink);
  drawLine(frame, x + 14, gy + 2, x + 10, gy + 8, P.ink);
  fillRect(frame, x + 3, gy + 7, x + 16, gy + 11, P.ink);
  fillRect(frame, x + 4, gy + 8, x + 15, gy + 10, P.azure);
  fillRect(frame, x + 1, gy + 6, x + 5, gy + 11, P.ink);
  fillRect(frame, x + 2, gy + 7, x + 4, gy + 10, P.skin);
  setPixel(frame, x + 2, gy + 8, P.ink);
}

// Two reindeer at a gallop, the lead one's nose lit, pulling the nisse's
// red sleigh with its sack of presents.
function drawSleigh(frame: Frame, l: Level, x: number, y: number) {
  const gallop = Math.floor(l.time * 6) % 2, bob = Math.round(Math.sin(l.time * 3) * 2);
  for (const [index, rx] of [[0, x], [1, x + 14]] as const) {
    const ry = y + bob + (index === gallop ? 1 : 0);
    fillRect(frame, rx - 1, ry - 1, rx + 10, ry + 5, P.ink);
    fillRect(frame, rx, ry, rx + 9, ry + 4, P.wood);
    fillRect(frame, rx, ry + 3, rx + 9, ry + 4, P.oak);
    fillRect(frame, rx - 4, ry - 4, rx, ry, P.ink);
    fillRect(frame, rx - 3, ry - 3, rx, ry, P.wood);
    setPixel(frame, rx - 2, ry - 3, P.ink);
    for (const [ax, ay] of [[-3, -5], [-2, -6], [-4, -6], [-1, -5], [0, -6]] as const) setPixel(frame, rx + ax, ry + ay, P.bark);
    setPixel(frame, rx - 4, ry - 1, index === 0 ? P.red : P.ink);
    for (const leg of [1, 3, 6, 8]) setPixel(frame, rx + leg + (gallop === (leg > 4 ? 1 : 0) ? -1 : 1), ry + 5, P.bark);
  }
  const sx = x + 30, sy = y + bob;
  drawLine(frame, x + 9, sy + 1, sx, sy + 1, P.bark);
  fillRect(frame, sx - 1, sy - 3, sx + 16, sy + 5, P.ink);
  fillRect(frame, sx, sy - 2, sx + 15, sy + 4, P.red);
  fillRect(frame, sx, sy - 2, sx + 15, sy - 1, P.blush);
  drawLine(frame, sx - 3, sy + 6, sx + 16, sy + 6, P.yellow);
  setPixel(frame, sx - 3, sy + 5, P.yellow);
  // The nisse: a red hat, a white beard, and the sack behind him.
  fillRect(frame, sx + 2, sy - 7, sx + 6, sy - 2, P.skin);
  fillRect(frame, sx + 2, sy - 4, sx + 6, sy - 1, P.white);
  fillRect(frame, sx + 2, sy - 10, sx + 7, sy - 7, P.red);
  setPixel(frame, sx + 7, sy - 9, P.white);
  setPixel(frame, sx + 3, sy - 6, P.ink);
  fillEllipse(frame, sx + 11, sy - 4, 4, 4, P.oak);
  setPixel(frame, sx + 11, sy - 8, P.bark);
}

// A witch on a broom, her cape flapping, a cat on the back of it.
function drawWitch(frame: Frame, l: Level, x: number, y: number) {
  const bob = Math.round(Math.sin(l.time * 2.5) * 3), wy = y + bob, flap = Math.floor(l.time * 5) % 2;
  drawLine(frame, x - 6, wy + 4, x + 18, wy + 2, P.oak);
  fillRect(frame, x + 16, wy, x + 22, wy + 6, P.amber);
  for (let k = 0; k < 3; k++) setPixel(frame, x + 22, wy + 1 + k * 2, P.yellow);
  fillRect(frame, x + 2, wy - 6, x + 9, wy + 3, P.purple);
  fillRect(frame, x + 8, wy - 5 + flap, x + 13, wy + flap, P.plum);
  fillRect(frame, x + 1, wy - 10, x + 5, wy - 6, P.lime);
  setPixel(frame, x + 1, wy - 8, P.ink);
  fillRect(frame, x - 1, wy - 11, x + 8, wy - 10, P.night);
  fillRect(frame, x + 2, wy - 15, x + 6, wy - 11, P.night);
  setPixel(frame, x + 6, wy - 16, P.night);
  fillRect(frame, x + 13, wy - 2, x + 17, wy + 2, P.ink);
  setPixel(frame, x + 14, wy - 3, P.ink);
  setPixel(frame, x + 16, wy - 3, P.ink);
  setPixel(frame, x + 14, wy - 1, P.lime);
}
