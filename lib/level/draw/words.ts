// Every word in the level, and how every sign in it names a bus.
//
// Words in the level are FONT_TEXT at twice its size: fourteen grid pixels,
// which at four screen pixels each is the 56 that Home TV's words are. The
// header and footer are the same font at its own size, half that: they are the
// glance between two buses, and at full size they crowded the level.

import { mod } from './maths';
import { drawText, fillRect, FONT_TEXT, textWidth, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const TEXT_SCALE = 2;
export const TEXT_HEIGHT = FONT_TEXT.height * TEXT_SCALE;
export const wide = (text: string) => textWidth(FONT_TEXT, text, TEXT_SCALE);
export function words(frame: Frame, text: string, x: number, y: number, colour: Rgb, shadow?: Rgb) {
  return drawText(frame, FONT_TEXT, text, Math.round(x), Math.round(y), colour, { scale: TEXT_SCALE, shadow });
}
export const centred = (frame: Frame, text: string, cx: number, y: number, colour: Rgb, shadow?: Rgb) => words(frame, text, cx - wide(text) / 2, y, colour, shadow);
export const degrees = (value: number) => value + '°';
// The header's and footer's size.
export const HUD_TEXT_HEIGHT = FONT_TEXT.height;
export const smallWide = (text: string) => textWidth(FONT_TEXT, text);
export const small = (frame: Frame, text: string, x: number, y: number, colour: Rgb) => drawText(frame, FONT_TEXT, text, Math.round(x), Math.round(y), colour);

// A line's own colour: the stripe along its bus, the box its number is in on
// every sign, and the mark beside its name in the footer. None of them is a
// colour a departure is written in, so a green number is never read as on time.
export const LIVERY = [P.leaf, P.pink, P.azure, P.violet, P.silver];
export const liveryOf = (index: number) => LIVERY[mod(index, LIVERY.length)];

// How every sign in the level names a bus: its number in a box of its line's
// colour, an arrow, and where it is going. The bus's blind, the shelter's
// board and the stop's flag all say it this way.
export const SIGN_HEIGHT = TEXT_HEIGHT + 2;
export const headsignWidth = (line: string, destination: string) => wide(line) + 6 + (destination ? 14 + wide(destination) : 0);
export function drawHeadsign(frame: Frame, x: number, y: number, line: string, destination: string, colour: Rgb) {
  const box = wide(line) + 6;
  fillRect(frame, x, y, x + box, y + SIGN_HEIGHT, colour);
  words(frame, line, x + 3, y + 1, P.ink);
  if (!destination) return;
  const arrow = x + box + 4;
  for (let k = 0; k < 3; k++) fillRect(frame, arrow + k * 2, y + 3 + k * 2, arrow + k * 2 + 2, y + 13 - k * 2, P.white);
  words(frame, destination, arrow + 10, y + 1, P.amber);
}
