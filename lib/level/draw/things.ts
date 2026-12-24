// The creatures and the things in her way: which drawing of each is shown, and
// where. The drawings themselves are in lib/level/art.ts.

import { arrivalLift } from './bus';
import { mod } from './maths';
import type { At, Drawings, Of } from './painter';
import { thingSize, thingSprite, type ThingFrame } from '@/lib/level/art';
import { DRONE_LOWER, HUD_HEIGHT, RACK, RIDE_AT, slidOf, thingLift, thingX, type Level } from '@/lib/level/world';
import { drawLine, drawSprite, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const THINGS = { thing: { over: drawThing } } satisfies Drawings;

// Whether creatures are bowing this frame: set once a frame, by drawLevel.
let bowing = false;
export function bow(now: boolean) {
  bowing = now;
}

function drawThing(frame: Frame, l: Level, x: number, prop: Of<'thing'>, at: At) {
  const time = l.time;
  const landed = prop.squashAt !== null && l.x >= prop.squashAt;
  // Wings beat faster than feet shuffle; a hovering flyer bobs up a pixel.
  const flying = prop.cls === 'flyer';
  // Every few seconds, a blink: each on its own beat.
  // Asleep, eyes shut; bowing on the hour, eyes shut and a pixel down.
  const bows = bowing && !landed && !prop.rush && !prop.carried;
  const blink = prop.asleep || bows || (prop.wiggle || prop.cls === 'snowman') && mod(time + prop.skin * 0.37, 3.3) < 0.16;
  const pose: ThingFrame = landed ? 'flat' : blink ? 'blink' : prop.wiggle && Math.floor(time * (flying ? 8 : 3) + prop.skin) % 2 ? 1 : 0;
  const size = thingSize(prop.cls, prop.skin, pose);
  const lift = Math.round(thingLift(l, prop)) + (flying && !prop.rush && Math.floor(time * 2 + prop.skin) % 2 ? 1 : 0) - (bows ? 1 : 0);
  // A case slid off the back of its bus is gone.
  if (prop.carried && prop.rush && slidOf(l, prop) < -12) return;
  const art = thingSprite(prop.cls, prop.skin, prop.ramp, pose, prop.rush > 0 && !flying);
  const cx = at(thingX(l, prop)), top = Math.round(prop.y) - lift - size.height - (prop.carried ? arrivalLift(l, prop.carried) : 0);
  drawSprite(frame, art, cx - Math.floor(size.width / 2), top);
  if (prop.drone) drawDrone(frame, l, prop, cx, top);
  if (prop.asleep && !landed) drawSnore(frame, cx + Math.floor(size.width / 2), top, time + prop.skin);
}

// Zs going up off a creature asleep, one after another.
function drawSnore(frame: Frame, x: number, top: number, t: number) {
  for (let k = 0; k < 2; k++) {
    const age = mod(t * 0.6 + k * 0.5, 1), zx = x + 1 + Math.round(age * 6), zy = top - 3 - Math.round(age * 10), big = k === 0 && age > 0.5;
    const s = big ? 4 : 3;
    fillRect(frame, zx, zy, zx + s + 1, zy + 1, P.white);
    drawLine(frame, zx + s, zy, zx, zy + s, P.white);
    fillRect(frame, zx, zy + s, zx + s + 1, zy + s + 1, P.white);
  }
}

// A drone that lowers a parcel onto the rack and then is off up and away.
function drawDrone(frame: Frame, l: Level, t: Of<'thing'>, cx: number, parcelTop: number) {
  const raw = RIDE_AT.bus + (t.x - l.x) * (1 + t.rush), away = Math.max(0, RACK - raw);
  const dx = cx + Math.round(away * 0.6), dy = parcelTop - 6 - Math.round(away * 0.7) - (thingLift(l, t) >= DRONE_LOWER ? Math.round(Math.sin(l.time * 4)) : 0);
  if (dy < HUD_HEIGHT) return;
  if (!away) drawLine(frame, dx, dy + 2, cx, parcelTop, P.slate);
  fillRect(frame, dx - 4, dy - 1, dx + 5, dy + 3, P.ink);
  fillRect(frame, dx - 3, dy, dx + 4, dy + 2, P.grey);
  setPixel(frame, dx, dy + 1, Math.floor(l.time * 3) % 2 ? P.red : P.lime);
  const spin = Math.floor(l.time * 20) % 2;
  for (const arm of [-6, 6]) {
    fillRect(frame, dx + arm - (arm < 0 ? 0 : 1), dy - 2, dx + arm + (arm < 0 ? 1 : 0), dy, P.slate);
    fillRect(frame, dx + arm - 3 + spin, dy - 3, dx + arm + 3 - spin, dy - 2, P.silver);
  }
}
