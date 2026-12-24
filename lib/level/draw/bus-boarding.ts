// The ways onto a bus's roof and off it again: up a lamp post and along a wire,
// off a shop's awning, out of a flying saucer, onto a lorry. One of these is one
// of ENTRIES or EXITS in lib/level/world.ts.

import { arrivalLift } from './bus';
import { mod } from './maths';
import type { At, Drawings, Of } from './painter';
import { HERO_HEIGHT, HERO_PAWS } from '@/lib/level/art';
import { BASE, BEAM_CARRY, BEAM_TRAVEL, busLag, busX, HUD_HEIGHT, LEVEL_WIDTH as W, truckX, ZIP_MAST, type Level } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const BOARDING = {
  pylon: { street: drawPylon },
  wire: { street: drawWire },
  awning: { street: drawAwning },
  saucer: { over: drawSaucer },
  truck: { over: drawTruck },
} satisfies Drawings;

// A lamp post she is sprung up onto, its lamp the perch the wire leaves from.
function drawPylon(frame: Frame, l: Level, x: number, { y }: Of<'pylon'>) {
  // The mast the wire is made fast to, as high as her paws are on it.
  fillRect(frame, x, y + HERO_PAWS[1] - HERO_HEIGHT - 1, x + 2, y, P.slate);
  fillRect(frame, x - 1, y + HERO_PAWS[1] - HERO_HEIGHT - 2, x + 3, y + HERO_PAWS[1] - HERO_HEIGHT, P.ink);
  fillRect(frame, x - 1, y + 4, x + 2, BASE, P.slate);
  fillRect(frame, x - 1, y + 4, x, BASE, P.grey);
  fillRect(frame, x - 3, BASE - 3, x + 4, BASE, P.slate);
  fillRect(frame, x - 6, y, x + 7, y + 4, P.ink);
  fillRect(frame, x - 5, y + 1, x + 6, y + 3, P.grey);
  fillRect(frame, x - 5, y + 1, x + 6, y + 2, P.silver);
  fillRect(frame, x - 4, y + 4, x + 5, y + 6, P.ink);
  fillRect(frame, x - 3, y + 4, x + 4, y + 5, Math.floor(l.time * 7) % 13 ? P.yellow : P.amber);
}

// The wire from the lamp to the roof, at the height of her paws on it, until
// she is down; then its loose end hangs from the lamp.
function drawWire(frame: Frame, l: Level, x: number, prop: Of<'wire'>, at: At) {
  const paw = HERO_PAWS[1] - HERO_HEIGHT;
  if (!prop.bus) return;
  // The bus's mast, a pennant on it, carried along with the bus.
  const mast = at(busX(l, prop.bus)) + ZIP_MAST, lift = arrivalLift(l, prop.bus), roof = BASE - prop.bus.height - lift, tip = prop.y1 + paw - 1 - lift;
  fillRect(frame, mast - 1, tip, mast + 1, roof, P.slate);
  fillRect(frame, mast + 1, tip, mast + 6, tip + 3, prop.bus.livery % 2 ? P.red : P.azure);
  setPixel(frame, mast + 6 + (Math.floor(l.time * 6) % 2), tip + 1, prop.bus.livery % 2 ? P.red : P.azure);
  if (l.x < prop.x + prop.w + 4 && !busLag(l, prop.bus)) drawLine(frame, x + 1, prop.y0 + paw, mast, tip + 1, P.slate);
  else drawLine(frame, x + 1, prop.y0 + paw, x + 4, prop.y0 + paw + 12, P.slate);
}

const AWNINGS: ReadonlyArray<readonly [Rgb, Rgb]> = [[P.red, P.white], [P.leaf, P.white], [P.azure, P.white], [P.pink, P.cream], [P.amber, P.cream]];
// A shop front by the stop, its striped awning a trampoline: it dips as she
// leaves it.
function drawAwning(frame: Frame, l: Level, x: number, prop: Of<'awning'>) {
  const [stripe, plain] = AWNINGS[prop.skin % AWNINGS.length], after = l.x - prop.x;
  const dip = after >= 0 && after < 24 ? Math.round(3 * (1 - after / 24)) : 0, y = prop.y + dip;
  // The shop under it: a wall, a lit window with a cat in it, a door.
  fillRect(frame, x - 16, prop.y + 4, x + 17, BASE, P.ink);
  fillRect(frame, x - 15, prop.y + 5, x + 16, BASE, prop.skin % 2 ? P.blush : P.cream);
  fillRect(frame, x - 12, prop.y + 9, x + 2, BASE - 6, P.ink);
  fillRect(frame, x - 11, prop.y + 10, x + 1, BASE - 7, P.yellow);
  fillRect(frame, x - 11, BASE - 9, x + 1, BASE - 7, P.oak);
  fillRect(frame, x - 6, BASE - 12, x - 2, BASE - 9, P.slate);
  setPixel(frame, x - 6, BASE - 13, P.slate);
  setPixel(frame, x - 3, BASE - 13, P.slate);
  fillRect(frame, x + 5, Math.max(prop.y + 9, BASE - 16), x + 13, BASE, P.ink);
  fillRect(frame, x + 6, Math.max(prop.y + 10, BASE - 15), x + 12, BASE, P.wood);
  setPixel(frame, x + 10, BASE - 8, P.yellow);
  // The awning, in stripes, with a scalloped edge.
  fillRect(frame, x - 18, y - 1, x + 19, y + 5, P.ink);
  for (let u = -17; u < 18; u++) {
    const colour = mod(u, 6) < 3 ? stripe : plain;
    fillRect(frame, x + u, y, x + u + 1, y + 4, colour);
    if (mod(u, 6) === 1 || mod(u, 6) === 4) setPixel(frame, x + u, y + 4, colour);
  }
}

// A flying saucer: it waits over the road, beams her up, and lets her go over
// the back of the bus; then it is off up and away.
function drawSaucer(frame: Frame, l: Level, x: number, prop: Of<'saucer'>) {
  const after = l.x - prop.x, gone = Math.max(0, after - BEAM_CARRY);
  const cx = x + Math.round(Math.max(0, after) + gone * 0.6);
  const cy = prop.y - HERO_HEIGHT - 7 - Math.round(gone * 0.9) + Math.round(Math.sin(l.time * 3));
  if (cy < HUD_HEIGHT - 12) return;
  if (after >= 0 && after < BEAM_TRAVEL) {
    const fade = 1 - gone / (BEAM_TRAVEL - BEAM_CARRY);
    const bottom = Math.round(cy + 4 + (l.y - cy - 4) * fade);
    for (let y = cy + 4; y < bottom; y++) {
      const half = 3 + Math.floor((y - cy) / 5);
      for (let dx = -half; dx <= half; dx++) if ((dx + y + Math.floor(l.time * 12)) % 3 === 0) setPixel(frame, cx + dx, y, (y + Math.floor(l.time * 20)) % 6 < 3 ? P.lime : P.cream);
    }
  }
  fillEllipse(frame, cx, cy, 15, 4, P.ink);
  fillEllipse(frame, cx, cy, 14, 3, P.grey);
  fillRect(frame, cx - 13, cy - 1, cx + 14, cy, P.silver);
  fillEllipse(frame, cx, cy - 4, 6, 5, P.ink);
  fillEllipse(frame, cx, cy - 4, 5, 4, P.sky);
  setPixel(frame, cx - 2, cy - 6, P.white);
  // Someone small and green at the controls.
  fillRect(frame, cx - 1, cy - 4, cx + 2, cy - 1, P.leaf);
  setPixel(frame, cx + 1, cy - 3, P.ink);
  const lamp = Math.floor(l.time * 6) % 4;
  for (let i = 0; i < 4; i++) setPixel(frame, cx - 9 + i * 6, cy + 1, i === lamp ? P.yellow : P.lime);
}

const TARPS: ReadonlyArray<readonly [Rgb, Rgb, Rgb]> = [[P.forest, P.green, P.leaf], [P.navy, P.blue, P.azure], [P.wine, P.red, P.orange], [P.bark, P.wood, P.oak]];
// A lorry coming the other way, cab first: she lands on its tarp, which
// dents, and bounces off it.
function drawTruck(frame: Frame, l: Level, x: number, prop: Of<'truck'>, at: At) {
  const cx = at(truckX(prop, l.x));
  if (cx < -80 || cx > W + 80) return;
  const [shade, base, light] = TARPS[prop.skin % TARPS.length], after = l.x - prop.x;
  const dent = after >= 0 && after < 18 ? Math.round(4 * (1 - after / 18)) : 0, top = prop.y;
  // The bed and its tarp, bowed over hoops.
  fillRect(frame, cx - 27, top, cx + 28, BASE - 8, P.ink);
  fillRect(frame, cx - 26, top + 1, cx + 27, BASE - 9, base);
  fillRect(frame, cx - 26, top + 1, cx + 27, top + 3, light);
  for (let u = -18; u < 27; u += 11) fillRect(frame, cx + u, top + 3, cx + u + 1, BASE - 9, shade);
  if (dent) { fillRect(frame, cx - 6, top, cx + 7, top + dent, P.ink); fillRect(frame, cx - 5, top + dent - 1, cx + 6, top + dent + 1, shade); }
  fillRect(frame, cx - 27, BASE - 9, cx + 28, BASE - 6, P.slate);
  // Ropes lashing the tarp down between the hoops.
  for (let u = -24; u < 27; u += 11) { setPixel(frame, cx + u + 2, BASE - 10, shade); setPixel(frame, cx + u + 3, BASE - 11, shade); }
  // The cab, on the left: it is coming this way. White, shaded low, a driver
  // at the window, a mirror out, a grille and a bumper.
  fillRect(frame, cx - 46, top + 4, cx - 27, BASE - 6, P.ink);
  fillRect(frame, cx - 45, top + 5, cx - 28, BASE - 7, P.white);
  fillRect(frame, cx - 45, BASE - 13, cx - 28, BASE - 7, P.silver);
  fillRect(frame, cx - 30, top + 5, cx - 28, BASE - 7, P.silver);
  fillRect(frame, cx - 45, top + 6, cx - 37, top + 14, P.sky);
  fillRect(frame, cx - 45, top + 6, cx - 37, top + 7, P.ice);
  setPixel(frame, cx - 44, top + 8, P.white);
  fillRect(frame, cx - 40, top + 10, cx - 38, top + 12, P.skin);
  fillRect(frame, cx - 40, top + 9, cx - 37, top + 10, P.blue);
  fillRect(frame, cx - 40, top + 12, cx - 37, top + 14, P.leaf);
  fillRect(frame, cx - 36, top + 7, cx - 35, BASE - 8, P.grey);
  fillRect(frame, cx - 49, top + 7, cx - 46, top + 12, P.ink);
  fillRect(frame, cx - 48, top + 8, cx - 47, top + 11, P.grey);
  for (let y = BASE - 12; y < BASE - 8; y += 2) fillRect(frame, cx - 45, y, cx - 42, y + 1, P.slate);
  fillRect(frame, cx - 48, BASE - 8, cx - 40, BASE - 5, P.ink);
  fillRect(frame, cx - 47, BASE - 7, cx - 41, BASE - 6, P.grey);
  fillRect(frame, cx - 47, BASE - 12, cx - 45, BASE - 10, Math.floor(l.time * 4) % 2 ? P.cream : P.yellow);
  for (const wheel of [cx - 38, cx + 6, cx + 19]) {
    fillEllipse(frame, wheel, BASE - 4, 5, 5, P.ink);
    fillEllipse(frame, wheel, BASE - 4, 3, 3, P.grey);
    setPixel(frame, wheel + (Math.floor(truckX(prop, l.x) / 3) % 2 ? 1 : -1), BASE - 4, P.slate);
  }
}
