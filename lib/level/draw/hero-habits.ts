// Her habits, stopped on the flat for a moment: a yawn, a sneeze, a shake and
// a wave. `through` is how far through one she is, from 0 to 1.

import type { Her, Poses } from './hero-stance';
import { HERO, HERO_CROUCH } from '@/lib/level/art';
import { HABIT_SECONDS, type Habit, type Level } from '@/lib/level/world';
import { drawLine, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const HABITS_DRAWN = { yawn: drawYawn, sneeze: drawSneeze, shake: drawShake, wave: drawWave } satisfies Poses & Record<Habit, unknown>;

const through = (l: Level, habit: Habit) => 1 - l.holdLeft / HABIT_SECONDS[habit];
const shutEyes = (frame: Frame, { left, top }: Her) => setPixel(frame, left + 10, top + 5, P.orange);

// Arms up in a long stretch, eyes shut, mouth wide.
function drawYawn(frame: Frame, l: Level, her: Her) {
  const { left, top, put } = her, p = through(l, 'yawn');
  if (p < 0.15 || p > 0.85) { put(HERO.stand); return; }
  put(HERO.up);
  shutEyes(frame, her);
  const wide = p > 0.3 && p < 0.7 ? 1 : 0;
  fillRect(frame, left + 11, top + 7, left + 15, top + 10 + wide, P.ink);
  fillRect(frame, left + 12, top + 8, left + 14, top + 9 + wide, P.wine);
  if (p > 0.4) for (let k = 0; k < 3; k++) setPixel(frame, left + 17 + k, top + 2 - k + (k % 2), P.white);
}

// Head back, eyes shut, and then all at once.
function drawSneeze(frame: Frame, l: Level, her: Her) {
  const { left, top, put } = her, p = through(l, 'sneeze');
  if (p < 0.55) {
    put(HERO.stand, 1 + Math.round(p * 2));
    shutEyes(frame, her);
    return;
  }
  if (p < 0.75) {
    put(HERO_CROUCH, 0, [0, 3]);
    // A spray that fans out the further it goes.
    const far = Math.round((p - 0.55) * 30);
    for (let k = 0; k < 9; k++) setPixel(frame, left + 17 + Math.floor(k / 3) * 3 + far, top + 8 + ((k % 3) - 1) * (1 + Math.floor(k / 3)), k % 2 ? P.ice : P.white);
    return;
  }
  put(HERO.stand);
}

// A shake from nose to tail, water flying off both sides.
function drawShake(frame: Frame, l: Level, { left, top, draw }: Her) {
  const p = through(l, 'shake');
  const shaking = p > 0.1 && p < 0.9, side = shaking ? (Math.floor(l.time * 20) % 2 ? 1 : -1) : 0;
  draw(HERO.stand, left + side, top, [0, 0]);
  if (shaking) {
    for (let k = 0; k < 10; k++) {
      const a = k * 0.63 + p * 4, r = 10 + ((k * 3 + Math.floor(p * 12)) % 6);
      setPixel(frame, left + 8 + Math.round(Math.cos(a) * r) + side, top + 12 + Math.round(Math.sin(a) * r * 0.7), k % 2 ? P.white : P.ice);
    }
  }
}

// Both paws up to the sofa, swaying, and a heart.
function drawWave(frame: Frame, l: Level, { left, top, put }: Her) {
  const p = through(l, 'wave');
  const sway = Math.round(Math.sin(p * Math.PI * 6));
  if (p < 0.1 || p > 0.9) { put(HERO.stand); return; }
  put(HERO.stand);
  // One paw up and going to and fro.
  const px = left + 16 + sway, py = top + 5;
  drawLine(frame, left + 11, top + 13, px, py + 2, P.ink);
  drawLine(frame, left + 12, top + 13, px + 1, py + 2, P.orange);
  fillRect(frame, px - 1, py - 1, px + 3, py + 3, P.ink);
  fillRect(frame, px, py, px + 2, py + 2, P.cream);
  const hy = top - 12 - Math.round(p * 6), hx = left + 6;
  for (const [dx, dy] of [[0, 0], [1, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [2, 3]] as const) setPixel(frame, hx + dx, hy + dy, P.red);
  setPixel(frame, hx, hy, P.blush);
}
