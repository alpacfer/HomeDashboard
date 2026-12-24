// What she wears: the hat and whatever goes with it for the weather or the
// holiday, and her coat. Which of it she has on is `wornBy`; the pieces
// themselves are WARDROBE and HOLIDAY_HATS in lib/level/art.ts.

import { mod } from './maths';
import { lighten } from './shapes';
import { HOLIDAY_HATS, WARDROBE, type Coat, type Look, type Piece } from '@/lib/level/art';
import type { SpecialDay } from '@/lib/level/calendar';
import type { Outfit } from '@/lib/level/facts';
import type { Level } from '@/lib/level/world';
import { drawSprite, fillRect, setPixel, type Frame, type Rgb, type Sprite } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// What she is wearing now stays the same until the next station. On a
// holiday its hat replaces hers: every look on a named day and every other
// look in a season. The looks with a holiday hat are made once
// and kept, so a frame makes nothing.
const festive = new Map<Look, Map<Piece, Look>>();
const BARE: Look = { pieces: [], coat: null, breath: false, drips: false, beam: false };
export function wornBy(l: Level, outfit: Outfit, special: SpecialDay | null = null): Look | null {
  const wornOutfit = l.dressed ? l.dressed.outfit : outfit, wornDay = l.dressed ? l.dressed.special : special;
  const looks = wornOutfit ? WARDROBE[wornOutfit] : null;
  const worn = looks ? looks[mod(l.wardrobeChanges + l.wardrobe, looks.length)] : null;
  const hat = wornDay ? HOLIDAY_HATS[wornDay.kind] : null;
  if (!hat || (wornDay?.season && mod(l.wardrobeChanges, 2) === 1)) return worn;
  const base = worn ?? BARE;
  let made = festive.get(base);
  if (!made) festive.set(base, made = new Map());
  let look = made.get(hat);
  if (!look) made.set(hat, look = { ...base, pieces: [...base.pieces.filter(piece => !piece.hat), hat] });
  return look;
}

// What she wears for the weather, set on her head wherever a pose has put it:
// `gx`, `gy` is where the corner of her head's grid is on the screen. The look
// changes every minute among those for the weather, so a week of rain is not
// one hat. With it, her breath in the cold, drips off a brim in a downpour,
// or a lamp's beam ahead of her in the fog.
export function drawOutfit(frame: Frame, worn: Look | null, gx: number, gy: number, time: number) {
  if (!worn) return;
  if (worn.beam) {
    // A cone of light: what it falls on a shade lighter, and two near the lamp.
    for (let k = 1; k < 36; k++) {
      const half = 1 + Math.floor(k / 5);
      for (let dy = -half; dy <= half; dy++) {
        lighten(frame, gx + 15 + k, gy + 3 + dy);
        if (k < 16 && Math.abs(dy) < half) lighten(frame, gx + 15 + k, gy + 3 + dy);
      }
    }
  }
  for (const piece of worn.pieces) drawSprite(frame, piece.art, gx + piece.dx, gy + piece.dy);
  if (worn.breath) {
    // A puff from her nose every second or so, drifting up and back as she runs on.
    const age = mod(time, 1.3) / 0.7;
    if (age < 1) {
      const bx = gx + 16 - Math.round(age * 5), by = gy + 6 - Math.round(age * 4), size = age < 0.4 ? 1 : 2;
      fillRect(frame, bx, by, bx + size, by + size, age < 0.6 ? P.white : P.silver);
      if (age > 0.3) setPixel(frame, bx + 2, by - 1, P.silver);
    }
  }
  if (worn.drips) {
    // Off both ends of the brim, one after the other.
    for (const [end, beat] of [[-1, 0], [14, 0.5]] as const) {
      const age = mod(time * 1.8 + beat, 1);
      if (age < 0.7) setPixel(frame, gx + end, gy + 5 + Math.round(age * age * 14), P.sky);
    }
  }
}

// Her coat: the fur and cream of her body, inside `box` on the sprite's own
// grid, drawn over in the coat's colours and pattern. Her head, her tail and
// her legs stay her own.
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];
export function drawCoat(frame: Frame, art: Sprite, x: number, y: number, coat: Coat, box: Box) {
  const [x0, y0, x1, y1] = box;
  for (let j = 0; j < art.height; j++) {
    const gy = j - art.originY;
    if (gy < y0 || gy > y1) continue;
    for (let i = 0; i < art.width; i++) {
      const gx = i - art.originX, fur = art.pixels[j * art.width + i];
      if (gx < x0 || gx > x1 || (fur !== P.orange && fur !== P.cream)) continue;
      setPixel(frame, x + gx, y + gy, coatColour(coat, gx - x0, gy - y0, fur === P.cream));
    }
  }
}
function coatColour(coat: Coat, u: number, v: number, front: boolean): Rgb {
  switch (coat.pattern) {
    case 'gloss': return (u + v) % 6 === 0 ? P.white : front ? coat.light : coat.main;
    case 'puffer': return v % 3 === 2 ? coat.shade : front ? coat.light : coat.main;
    case 'stripes': return v % 3 === 1 ? coat.shade : front ? coat.light : coat.main;
    case 'check': return ((u >> 1) + (v >> 1)) % 2 ? coat.shade : front ? coat.light : coat.main;
    case 'hivis': return v === 3 || v === 4 ? coat.trim : front ? coat.light : coat.main;
    case 'buttons': return front && v % 2 === 1 && u % 4 === 2 ? coat.trim : front ? coat.light : coat.main;
    case 'toggles': return front && v % 3 === 1 && u % 4 === 1 ? coat.trim : front ? coat.light : coat.main;
    case 'zip': return front && u % 4 === 3 ? coat.trim : front ? coat.light : coat.main;
    default: return front ? coat.light : coat.main;
  }
}
// The coat on a pose that stands up, from where its head is: below her chin,
// in front of her tail, above her legs.
export const upright = (art: Sprite, hx: number, hy: number): Box => [hx + 4, hy + 11, 99, art.height - art.originY - 5];
