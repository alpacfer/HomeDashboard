// The gear she finds and keeps for a stretch (a skateboard, roller skates, an
// umbrella, a jetpack): where it lies, and on her, under her and over her.

import type { At, Drawings, Of } from './painter';
import { HERO_HEIGHT, HERO_WIDTH, UMBRELLA, UMBRELLA_GRIP } from '@/lib/level/art';
import { BASE, type Gear, type Level } from '@/lib/level/world';
import { drawLine, drawSprite, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const GEAR_FOUND = { gear: { street: drawGearFound } } satisfies Drawings;

// Where she finds it until she has it, and where she leaves it after.
function drawGearFound(frame: Frame, l: Level, x: number, prop: Of<'gear'>, at: At) {
  if (l.x < prop.x) drawGearItem(frame, prop.item, x, BASE, l.time);
  else if (l.x >= prop.x + prop.w) drawGearItem(frame, prop.item, at(prop.x + prop.w), BASE, l.time);
}

// What she finds, where she finds it, and where she leaves it.
function drawGearItem(frame: Frame, item: Gear, x: number, y: number, time: number, glint = true) {
  switch (item) {
    case 'skateboard':
      fillRect(frame, x - 8, y - 4, x + 9, y - 2, P.ink);
      fillRect(frame, x - 7, y - 4, x + 8, y - 3, P.red);
      for (const wheel of [x - 5, x + 5]) fillRect(frame, wheel - 1, y - 2, wheel + 2, y, P.ink);
      break;
    case 'skates':
      for (const sx of [x - 6, x + 1]) {
        fillRect(frame, sx, y - 7, sx + 4, y - 2, P.ink);
        fillRect(frame, sx + 1, y - 6, sx + 3, y - 2, P.white);
        fillRect(frame, sx, y - 2, sx + 6, y, P.ink);
        setPixel(frame, sx + 1, y - 1, P.magenta);
        setPixel(frame, sx + 4, y - 1, P.magenta);
      }
      break;
    case 'umbrella':
      drawLine(frame, x - 6, y - 1, x + 5, y - 9, P.ink);
      drawLine(frame, x - 5, y - 1, x + 6, y - 9, P.red);
      drawLine(frame, x - 4, y - 1, x + 6, y - 8, P.red);
      setPixel(frame, x - 7, y - 2, P.slate);
      break;
    case 'jetpack':
      fillRect(frame, x - 5, y - 11, x + 4, y, P.ink);
      fillRect(frame, x - 4, y - 10, x - 1, y - 1, P.grey);
      fillRect(frame, x, y - 10, x + 3, y - 1, P.grey);
      fillRect(frame, x - 4, y - 10, x + 3, y - 9, P.red);
      break;
  }
  // It glints, to be found.
  if (glint && Math.floor(time * 3) % 3 === 0) { setPixel(frame, x + 6, y - 12, P.white); setPixel(frame, x + 5, y - 12, P.yellow); setPixel(frame, x + 7, y - 12, P.yellow); setPixel(frame, x + 6, y - 13, P.yellow); setPixel(frame, x + 6, y - 11, P.yellow); }
}

// The gear she is using now, if any: found at the start of a stretch and
// left at its end. On a climb or a roll it rides on her back.
export function gearOn(l: Level): Gear | null {
  if (l.pose === 'pipe' || l.pose === 'warp') return null;
  for (const prop of l.props) if (prop.kind === 'gear' && l.x >= prop.x && l.x < prop.x + prop.w) return prop.item;
  return null;
}
// How far each lifts her off the street.
export const BOARD_LIFT = 3, SKATE_LIFT = 2;

// What goes under or behind her: the board, the skates, the jetpack.
export function drawGearUnder(frame: Frame, l: Level, hx: number) {
  const gear = gearOn(l);
  if (!gear || l.hidden) return;
  const feet = Math.round(l.y);
  if (l.pose !== 'run' && l.pose !== 'tiptoe') {
    drawGearOnBack(frame, l, hx, gear);
    return;
  }
  if (gear === 'skateboard') {
    const y = l.airborne ? feet : feet - BOARD_LIFT;
    fillRect(frame, hx - 10, y, hx + 11, y + 2, P.ink);
    fillRect(frame, hx - 9, y, hx + 10, y + 1, P.red);
    setPixel(frame, hx - 10, y - 1, P.ink);
    setPixel(frame, hx + 10, y - 1, P.ink);
    for (const wheel of [hx - 6, hx + 6]) { fillRect(frame, wheel - 1, y + 2, wheel + 2, y + 3, P.ink); setPixel(frame, wheel, y + 2, P.grey); }
    if (!l.airborne && Math.floor(l.time * 10) % 2) setPixel(frame, hx - 14, y + 1, P.silver);
  }
  if (gear === 'skates') {
    const y = l.airborne ? feet : feet - SKATE_LIFT;
    for (const sx of [hx - 6, hx + 1]) {
      fillRect(frame, sx, y - 1, sx + 5, y + 1, P.white);
      fillRect(frame, sx, y + 1, sx + 5, y + 2, P.ink);
      setPixel(frame, sx + 1, y + 1, P.magenta);
      setPixel(frame, sx + 3, y + 1, P.magenta);
    }
  }
  if (gear === 'jetpack') {
    const left = hx - HERO_WIDTH / 2, top = feet - HERO_HEIGHT;
    fillRect(frame, left - 3, top + 10, left + 4, top + 20, P.ink);
    fillRect(frame, left - 2, top + 11, left, top + 19, P.grey);
    fillRect(frame, left + 1, top + 11, left + 3, top + 19, P.grey);
    fillRect(frame, left - 2, top + 11, left + 3, top + 12, P.red);
    // Fire under it in the air, a pilot light on the ground.
    const long = l.airborne ? 3 + (Math.floor(l.time * 20) % 3) : 1;
    for (let k = 0; k < long; k++) {
      setPixel(frame, left - 1, top + 20 + k, k < 1 ? P.yellow : k < 3 ? P.orange : P.red);
      setPixel(frame, left + 2, top + 20 + k, k < 1 ? P.yellow : k < 3 ? P.orange : P.red);
    }
  }
}

// Strap the item to her back when both paws are busy.
function drawGearOnBack(frame: Frame, l: Level, hx: number, gear: Gear) {
  const move = l.jump;
  if (move && (l.pose === 'loop' || l.pose === 'kick')) {
    const p = (l.x - move.x0) / (move.x1 - move.x0);
    hx += Math.round(l.pose === 'loop' ? (move.h - 7) * Math.sin(p * Math.PI * 2) : (move.dx0 ?? 0) * (1 - p) + (move.dx1 ?? 0) * p);
  }
  const low = l.pose === 'loop' || l.pose === 'duck' || l.pose === 'dash' || l.pose === 'tiny' || l.pose === 'roll';
  const y = l.pose === 'loop' && move
    ? Math.round(move.y0 - move.h + (move.h - 7) * Math.cos(2 * Math.PI * (l.x - move.x0) / (move.x1 - move.x0))) + 4
    : Math.round(l.y) - (low ? 2 : 4);
  if (gear === 'skateboard') {
    const h = low ? 8 : 15;
    fillRect(frame, hx - 10, y - h, hx - 7, y, P.ink);
    fillRect(frame, hx - 9, y - h + 1, hx - 8, y - 1, P.red);
    for (const v of [y - 3, y - h + 1]) fillRect(frame, hx - 12, v, hx - 10, v + 2, P.ink);
  } else drawGearItem(frame, gear, hx - 8, y, l.time, false);
}

// An umbrella over her in the rain.
export function drawGearOver(frame: Frame, l: Level, hx: number) {
  if ((l.pose !== 'run' && l.pose !== 'tiptoe') || gearOn(l) !== 'umbrella' || l.hidden) return;
  const left = hx - HERO_WIDTH / 2, top = Math.round(l.y) - HERO_HEIGHT;
  const hpx = left + 12, hpy = top - 2;
  drawLine(frame, hpx + 1, hpy, hpx + 1, top + 13, P.slate);
  drawSprite(frame, UMBRELLA, hpx + 1 - UMBRELLA_GRIP[0], hpy - UMBRELLA_GRIP[1]);
}
