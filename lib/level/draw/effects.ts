// What her running leaves in the air: the coins she takes, and the dust.

import { mod } from './maths';
import type { At } from './painter';
import { COIN } from '@/lib/level/art';
import { COIN_FADE, LEVEL_WIDTH as W, PUFF_SECONDS, type Level } from '@/lib/level/world';
import { drawSprite, fillEllipse, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// Dust where she leaves the ground, and a burst either side where she lands.
export function drawPuffs(frame: Frame, l: Level, at: At) {
  for (const puff of l.puffs) {
    const age = (l.time - puff.at) / PUFF_SECONDS, x = at(puff.x), y = Math.round(puff.y);
    const spread = Math.round(2 + age * 9), size = age < 0.5 ? 2 : 1;
    const colour = age < 0.4 ? P.white : P.silver;
    if (puff.landing) {
      for (const side of [-1, 1]) fillEllipse(frame, x + side * spread, y - 1 - Math.round(age * 3), size, size, colour);
    } else {
      fillEllipse(frame, x - spread, y - 1 - Math.round(age * 4), size, size, colour);
      if (age < 0.6) setPixel(frame, x - Math.round(spread / 2), y - 1, P.silver);
    }
  }
}

// A coin: turning, glinting now and then; once taken, it flies up spinning
// fast and bursts into a star.
export function drawCoins(frame: Frame, l: Level, at: At) {
  for (const piece of l.coins) {
    const x = at(piece.x);
    if (x < -12 || x > W + 12) continue;
    if (piece.taken) {
      const age = (l.time - piece.takenAt) / COIN_FADE, rise = Math.round(16 * (1 - (1 - age) * (1 - age))), y = Math.round(piece.y) - rise;
      if (age < 0.55) {
        const turn = Math.floor(l.time * 24) % 3;
        drawSprite(frame, COIN[turn], x - 3 + turn, y - 3);
      } else {
        const burst = Math.round((age - 0.55) * 14);
        setPixel(frame, x, y, P.white);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          for (let k = 1; k <= 1 + burst; k++) setPixel(frame, x + dx * k, y + dy * k, k > burst ? P.yellow : P.cream);
          setPixel(frame, x + (dx + dy) * (2 + burst), y + (dy - dx) * (2 + burst), P.cream);
        }
      }
      continue;
    }
    const turn = [0, 1, 2, 1][mod(Math.floor(l.time * 6 + piece.x / 8), 4)];
    drawSprite(frame, COIN[turn], x - 3 + turn, Math.round(piece.y) - 3);
    if (mod(l.time * 0.7 + piece.x / 37, 2.2) < 0.12) {
      setPixel(frame, x + 2, Math.round(piece.y) - 5, P.white);
      setPixel(frame, x + 1, Math.round(piece.y) - 5, P.cream);
      setPixel(frame, x + 3, Math.round(piece.y) - 5, P.cream);
      setPixel(frame, x + 2, Math.round(piece.y) - 6, P.cream);
      setPixel(frame, x + 2, Math.round(piece.y) - 4, P.cream);
    }
  }
}
