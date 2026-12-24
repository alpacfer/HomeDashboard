// Her poses at the newer obstacles: off a wall, in the water, round a loop,
// tiny, giant and the rest. One function each, and TRICKS says which is whose.
// The obstacles themselves are in obstacles-*.ts.

import { paint } from './columns';
import { drawHalf, drawTurned, moved, type Her, type Poses } from './hero-stance';
import { mod } from './maths';
import { BALL_SIZE, DASH_HEIGHT, HERO, HERO_BALL, HERO_CART, HERO_CROUCH, HERO_DASH, HERO_HEIGHT, HERO_LAUNCH, HERO_RUN, HERO_SURF, HERO_WIDTH, RUN_STEP } from '@/lib/level/art';
import { WATER_TOP, type Level } from '@/lib/level/world';
import type { Light } from '@/lib/shared/light';
import { drawLine, drawSprite, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const TRICKS = {
  kick: drawKick,
  rope: (frame, l, { put }) => put(HERO.up),
  swim: drawSwim,
  grind: drawGrind,
  loop: drawLoop,
  tiny: drawTiny,
  giant: drawGiant,
  pogo: drawPogo,
  soar: drawSoar,
  ride: drawSeated,
  // Braced, for what is about to happen.
  brace: (frame, l, { put }) => put(HERO_CROUCH, 0, [0, 3]),
} satisfies Poses;

// Off a wall: the push, and the dust it leaves on the wall.
function drawKick(frame: Frame, l: Level, { hx, feet, put }: Her) {
  const move = l.jump, kicked = moved(l);
  put(kicked < 0.3 ? HERO_LAUNCH : HERO.rise);
  if (move && kicked < 0.45 && move.dx0 !== undefined && move.dx1 !== undefined && move.dx1 !== move.dx0) {
    const way = Math.sign(move.dx1 - move.dx0), wall = hx - Math.round((move.dx1 - move.dx0) * kicked) - way * 9;
    setPixel(frame, wall, feet - 3, P.white);
    setPixel(frame, wall - way, feet - 6, P.silver);
    setPixel(frame, wall, feet - 9, P.white);
  }
}

const SWIM_WATER = (light: Light) => light === 'night' ? P.navy : P.blue;
const SWIM_TOP = (light: Light) => light === 'night' ? P.blue : P.sky;
// Head and back out of the water, paddling, the water over the rest of her.
function drawSwim(frame: Frame, l: Level, { hx, feet, left, draw }: Her) {
  const bob = Math.floor(l.time * 4) % 2, dx = left - 8, dy = feet - DASH_HEIGHT - 2 + bob;
  draw(HERO_DASH, dx, dy, [10, 0], [5, 8, 99, 12]);
  for (let x = dx - 4; x < dx + 30; x++) {
    const wave = mod(x + Math.floor(l.time * 10), 6) < 3 ? 0 : 1;
    paint(frame, x, WATER_TOP + wave, feet + 3, SWIM_WATER);
    paint(frame, x, WATER_TOP + wave, WATER_TOP + wave + 1, SWIM_TOP);
  }
  const stroke = Math.floor(l.time * 5) % 2;
  fillRect(frame, hx + 6 + stroke * 3, WATER_TOP - 2 - stroke, hx + 8 + stroke * 3, WATER_TOP, P.orange);
  for (let k = 1; k <= 3; k++) setPixel(frame, dx - 4 - k * 4 + (Math.floor(l.time * 10) + k) % 2, WATER_TOP - (k % 2), P.white);
}

// Down a rail on her feet, crouched, sparks off it behind her.
function drawGrind(frame: Frame, l: Level, { hx, feet, left, top, draw }: Her) {
  const surf = HERO_SURF[0];
  draw(surf, left, top + HERO.stand.height - surf.height, [0, 2]);
  for (let k = 0; k < 5; k++) {
    const age = mod(l.time * 5 + k / 5, 1);
    setPixel(frame, hx - 6 - Math.round(age * 16), feet - 1 - Math.round(age * 7) + (k % 2) * 3, k % 3 === 0 ? P.white : k % 2 ? P.yellow : P.orange);
  }
}

// Round a loop: on her feet at the bottom, curled up up the sides, and
// upside down at the top.
function drawLoop(frame: Frame, l: Level, { hx, feet, top, draw }: Her) {
  const move = l.jump, progress = moved(l);
  if (!move) return false;
  const a = 2 * Math.PI * progress, s = Math.sin(a), c = Math.cos(a);
  const centre = hx + Math.round((move.x0 + move.x1) / 2 - l.x);
  const fx = centre + Math.round(move.h * s);
  const stride = HERO_RUN[Math.floor(l.time * 14) % HERO_RUN.length].art;
  if (c > 0.96) draw(stride, fx - HERO_WIDTH / 2 + Math.round((progress < 0.5 ? -1 : 1) * 6 * (c - 0.96) / 0.04), top, [0, 0]);
  else if (c < -0.96) drawTurned(frame, stride, fx - Math.ceil(stride.width / 2), feet);
  else drawSprite(frame, HERO_BALL[Math.floor(progress * 16) % 4], centre + Math.round((move.h - BALL_SIZE / 2) * s) - BALL_SIZE / 2, move.y0 - move.h + Math.round((move.h - BALL_SIZE / 2) * c) - BALL_SIZE / 2);
}

// Small: half her size, running twice as fast on her little legs.
function drawTiny(frame: Frame, l: Level, { hx, feet }: Her) {
  const stride = HERO_RUN[Math.floor(l.travel * 2 / RUN_STEP) % HERO_RUN.length];
  drawHalf(frame, stride.art, hx - HERO_WIDTH / 4, feet - HERO_HEIGHT / 2 - Math.floor(stride.lift / 2));
}

// Big: twice her size, the ground shaking under each step.
function drawGiant(frame: Frame, l: Level, { hx, feet }: Her) {
  const step = Math.floor(l.travel / (RUN_STEP * 2)), stride = HERO_RUN[step % HERO_RUN.length];
  drawSprite(frame, stride.art, hx - HERO_WIDTH, feet - HERO_HEIGHT * 2 - stride.lift * 2, 2);
  if (step % 4 === 0) for (const side of [-1, 1]) setPixel(frame, hx + side * (10 + Math.floor(l.time * 20) % 3), feet - 1, P.silver);
}

// On a pogo stick, the spring squashed as it lands and takes off.
function drawPogo(frame: Frame, l: Level, { hx, feet, top, put }: Her) {
  const move = l.jump, progress = moved(l);
  const squash = !move || progress < 0.12 || progress > 0.88 ? 3 : 0, lift = 10 - squash, sx = hx - 1;
  put(move && progress < 0.5 ? HERO.rise : HERO.jump, lift);
  fillRect(frame, sx - 1, top - lift + 12, sx + 2, feet, P.ink);
  fillRect(frame, sx, top - lift + 12, sx + 1, feet - 1, P.slate);
  fillRect(frame, sx - 5, top - lift + 12, sx + 6, top - lift + 14, P.red);
  fillRect(frame, sx - 4, feet - lift - 1, sx + 5, feet - lift + 1, P.ink);
  for (let y = feet - 7 + squash; y < feet - 1; y += 2) fillRect(frame, sx - 1, y, sx + 2, y + 1, P.silver);
}

// Off the end of a ski jump, leaning out over her skis.
function drawSoar(frame: Frame, l: Level, { hx, feet, top, put }: Her) {
  put(HERO.jump);
  drawLine(frame, hx - 10, feet + 1, hx + 11, feet - 3, P.red);
  setPixel(frame, hx + 12, feet - 4, P.wine);
  for (let k = 0; k < 3; k++) setPixel(frame, hx - 14 - k * 5 - Math.floor(l.time * 20) % 3, top + 6 + k * 5, P.white);
}

// Sitting, on a chairlift.
function drawSeated(frame: Frame, l: Level, { hx, feet, left, draw }: Her) {
  draw(HERO_CART, left, feet - 14, [0, 0], [1, 8, 99, 11]);
  const swing = Math.round(Math.sin(l.time * 6) * 2);
  for (const leg of [1, 5]) {
    drawLine(frame, hx + leg, feet - 2, hx + leg + swing, feet + 4, P.ink);
    fillRect(frame, hx + leg + swing, feet + 3, hx + leg + swing + 3, feet + 5, P.ink);
  }
}
