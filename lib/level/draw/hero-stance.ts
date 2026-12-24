// Where she is this frame, and the two ways of putting a drawing of her there.
// Every drawing of her goes through `put` or `draw`, so that her coat, her hat
// and the lamp in a dark tunnel follow whatever pose she is in.

import { drawCoat, drawOutfit, upright, type Box } from './hero-dress';
import { HERO_HEIGHT, HERO_PAWS, HERO_WIDTH, type Look } from '@/lib/level/art';
import type { Level, Pose } from '@/lib/level/world';
import { drawSprite, setPixel, type Frame, type Rgb, type Sprite } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// Every pose is drawn on the standing fox's grid, whose corner is `left`,
// `top`. `head` is where a pose puts her head's grid, for her hat, and `box`
// where her body is, for her coat. `put` draws on that corner, `lift` pixels
// up; `draw` draws anywhere.
type Put = (art: Sprite, lift?: number, head?: readonly [number, number], box?: Box) => void;
type Draw = (art: Sprite, x: number, y: number, head: readonly [number, number], box?: Box) => void;
export type Her = {
  // Her middle, and the ground under her.
  hx: number; feet: number;
  left: number; top: number;
  // Her paws, held up.
  hpx: number; hpy: number;
  put: Put; draw: Draw;
};

// Draws her in one pose. False when it has not: she is then drawn by how she
// moves, as in hero.ts.
export type PosePainter = (frame: Frame, l: Level, her: Her) => void | false;
export type Poses = { [K in Pose]?: PosePainter };

// Where her eye was last drawn, for the dark of a tunnel: none in a pose with no face.
export const eye = [-99, 0];
export const NO_EYE = [-99, 0] as const;

export function stance(frame: Frame, l: Level, hx: number, worn: Look | null): Her {
  const feet = Math.round(l.y), left = hx - HERO_WIDTH / 2, top = feet - HERO_HEIGHT;
  eye[0] = -99;
  const draw: Draw = (art, x, y, head, box = upright(art, head[0], head[1])) => {
    eye[0] = x + head[0] + 10;
    eye[1] = y + head[1] + 5;
    drawSprite(frame, art, x, y);
    if (worn?.coat) drawCoat(frame, art, x, y, worn.coat, box);
    drawOutfit(frame, worn, x + head[0], y + head[1], l.time);
  };
  const put: Put = (art, lift = 0, head = [0, 0], box) => draw(art, left, top - lift, head, box);
  return { hx, feet, left, top, hpx: left + HERO_PAWS[0], hpy: top + HERO_PAWS[1], put, draw };
}

// How far through the move she is making she is, from 0 to 1.
export function moved(l: Level) {
  const move = l.jump;
  return move ? Math.max(0, Math.min(1, (l.x - move.x0) / (move.x1 - move.x0))) : 0;
}

// Where her paws are drawn, from where she is drawn, for what she holds on to.
export const PAWS_X = -2, PAWS_Y = 26;

// A drawing turned upside down, as she is at the top of a loop: `x`, `y` is
// its top left corner as drawn.
export function drawTurned(frame: Frame, art: Sprite, x: number, y: number) {
  for (let j = 0; j < art.height; j++) for (let i = 0; i < art.width; i++) {
    const colour = art.pixels[j * art.width + i];
    if (colour) setPixel(frame, x + art.width - 1 - i, y + art.height - 1 - j, colour);
  }
}
// A drawing at half its size, each pixel the most of the four it stands for:
// outline where two or more are outline, and nothing where three are nothing.
export function drawHalf(frame: Frame, art: Sprite, x: number, y: number) {
  for (let j = 0; j + 1 < art.height; j += 2) for (let i = 0; i + 1 < art.width; i += 2) {
    let filled = 0, inked = 0, colour: Rgb | null = null;
    for (let k = 0; k < 4; k++) {
      const c = art.pixels[(j + (k >> 1)) * art.width + i + (k & 1)];
      if (!c) continue;
      filled++;
      if (c === P.ink) inked++;
      else if (!colour) colour = c;
    }
    if (filled >= 2) setPixel(frame, x + i / 2, y + j / 2, inked >= 2 || !colour ? P.ink : colour);
  }
}
