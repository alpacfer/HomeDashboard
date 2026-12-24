// What she stops at: the station she changes in, and the nest and the shelter
// of the pet that runs with her in between. Their drawings are in
// lib/level/wardrobe.ts and lib/level/pets.ts; what they are at is here.

import type { At, Drawings, Of } from './painter';
import { HERO_BALL } from '@/lib/level/art';
import { drawPet, drawPetNest, drawPetShelter } from '@/lib/level/pets';
import { drawWardrobeStation } from '@/lib/level/wardrobe';
import { BASE, doorProgress, LEVEL_WIDTH as W, petPosition, WARDROBE_SECONDS, type Level } from '@/lib/level/world';
import { drawSprite, type Frame } from '@/lib/shared/pixel';

export const STATIONS = {
  wardrobe: { street: drawWardrobe },
  'pet-nest': { street: (frame, l, x, prop) => drawPetNest(frame, x, BASE, prop.encounter, l.time) },
  'pet-shelter': { street: (frame, l, x, prop) => drawPetShelter(frame, x, BASE, prop.encounter, l.time, petPosition(l, prop) !== null) },
} satisfies Drawings;

function drawWardrobe(frame: Frame, l: Level, x: number, prop: Of<'wardrobe'>) {
  const distance = l.x - prop.x, inside = distance === 0 && l.pose === 'change';
  const closed = inside && l.hidden;
  const flash = inside ? Math.abs(l.holdLeft - WARDROBE_SECONDS / 2) < 0.14 : distance > 0 && distance < 20;
  drawWardrobeStation(frame, x, BASE, prop.station, prop.w, prop.trim, closed, flash, inside ? doorProgress(l.holdLeft) : 0);
  if (closed && prop.station === 'laundromat') {
    const angle = (WARDROBE_SECONDS - l.holdLeft) * 12;
    drawSprite(frame, HERO_BALL[Math.floor(angle * 2) % 4], x - 7 + Math.round(3 * Math.cos(angle)), BASE - 24 + Math.round(2 * Math.sin(angle)));
  }
}

// The pets out of their shell and not yet asleep, each where it is on the
// screen.
export function drawPets(frame: Frame, l: Level, at: At) {
  for (const prop of l.props) {
    if (prop.kind !== 'pet-nest' && prop.kind !== 'pet-shelter') continue;
    const position = petPosition(l, prop);
    if (!position) continue;
    const px = at(position.x);
    if (px >= -12 && px <= W + 12) drawPet(frame, px, position.y, prop.encounter, position.pose, l.time, position.settle);
  }
}

// The station she is at, if she is at one: what she is drawn in there, cut off
// at its rim, and the station itself while she is changing.
export function atStation(frame: Frame, l: Level) {
  let actor = frame;
  let changing: Of<'wardrobe'> | undefined;
  for (const prop of l.props) {
    if (prop.kind !== 'wardrobe' || Math.abs(prop.x - l.x) > 16) continue;
    const rim = prop.station === 'mimic-chest' ? 19 : prop.station === 'laundromat' ? 8 : 5;
    if (l.pose === 'change') changing = prop;
    const sink = changing && prop.station === 'mimic-chest' ? Math.round(5 * doorProgress(l.holdLeft)) : 0;
    actor = { ...frame, height: BASE - rim - sink };
  }
  return { actor, changing };
}
