// What is in her way or after her: spikes, a boulder, a crab, a chimney and its
// smoke, an avalanche.

import { mod, rnd } from './maths';
import type { At, Drawings, Of } from './painter';
import { materialOf, paintOf } from './paints';
import { puff } from './shapes';
import { AVALANCHE_TALL, avalancheFront, BASE, BOULDER_RADIUS, boulderX, boulderY, CRAB_TALL, crabX, type Level } from '@/lib/level/world';
import { drawLine, fillEllipse, fillRect, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const HAZARDS = {
  spikes: { street: drawSpikes },
  boulder: { street: drawBoulder },
  crab: { street: drawCrab },
  chimney: { street: drawChimney },
  avalanche: { street: drawAvalanche },
} satisfies Drawings;

// What the cannon throws her over: steel teeth on a plate, a bed of fire, or brambles.
function drawSpikes(frame: Frame, l: Level, x: number, prop: Of<'spikes'>) {
  const time = l.time, kind = prop.skin % 3;
  for (let u = 0; u < prop.w; u++) {
    const px = x + u;
    if (kind === 0) {
      const height = 3 + Math.round(6 - Math.abs((u % 8) - 3.5) * 1.6);
      setPixel(frame, px, BASE - height - 1, P.ink);
      fillRect(frame, px, BASE - height, px + 1, BASE - 2, u % 8 < 4 ? P.silver : P.grey);
      if (u % 8 === 3) setPixel(frame, px, BASE - height, P.white);
      fillRect(frame, px, BASE - 2, px + 1, BASE, P.slate);
    } else if (kind === 1) {
      // Tongues of flame seven across, each leaping on its own beat over a bed of coals.
      const tongue = Math.floor(u / 7), within = u % 7, beat = Math.floor(time * 7 + tongue * 3);
      const reach = 6 + Math.floor(rnd(tongue * 31 + beat * 17) * 5), lean = (beat + tongue) % 2;
      const height = Math.max(2, Math.round(reach * (1 - Math.abs(within - 3 - lean) / 4)));
      fillRect(frame, px, BASE - height, px + 1, BASE, P.red);
      fillRect(frame, px, BASE - height + 1, px + 1, BASE, P.orange);
      if (height > 4) fillRect(frame, px, BASE - height + 3, px + 1, BASE, P.yellow);
      if (height > 7) fillRect(frame, px, BASE - height + 6, px + 1, BASE, P.cream);
      setPixel(frame, px, BASE - 1, u % 3 ? P.wine : P.bark);
      // An ember goes up from every other tongue.
      const age = mod(time * 1.1 + rnd(tongue * 7), 1);
      if (within === 3 && tongue % 2 === 0) setPixel(frame, px + Math.round(Math.sin(age * 9 + tongue) * 2), BASE - 12 - Math.round(age * 14), age < 0.5 ? P.yellow : P.orange);
    } else {
      // Brambles: lumps of thorn bush, a thorn every few pixels and a berry here and there.
      const lump = 5 + Math.round(3 * Math.abs(Math.sin((u + prop.skin % 7) * Math.PI / 11)));
      setPixel(frame, px, BASE - lump - 1, P.ink);
      fillRect(frame, px, BASE - lump, px + 1, BASE, P.green);
      setPixel(frame, px, BASE - lump, P.leaf);
      fillRect(frame, px, BASE - 2, px + 1, BASE, P.forest);
      if (u % 5 === 2) { setPixel(frame, px, BASE - lump - 1, P.cream); setPixel(frame, px, BASE - lump - 2, P.ink); }
      if (rnd(u * 7 + prop.skin) < 0.12) setPixel(frame, px, BASE - 3 - Math.floor(rnd(u + prop.skin) * 2), P.red);
    }
  }
  if (kind !== 1) for (const end of [x - 1, x + prop.w]) fillRect(frame, end, BASE - (kind ? 6 : 4), end + 1, BASE, P.ink);
}

// A boulder off its ledge and after her, turning as it rolls.
function drawBoulder(frame: Frame, l: Level, x: number, prop: Of<'boulder'>, at: At) {
  const [top, stone, mortar, lit] = materialOf(prop.tint);
  fillRect(frame, x - 41, BASE - 31, x - 5, BASE - 26, P.ink);
  fillRect(frame, x - 40, BASE - 30, x - 6, BASE - 27, stone);
  fillRect(frame, x - 40, BASE - 30, x - 6, BASE - 29, top);
  fillRect(frame, x - 37, BASE - 27, x - 15, BASE, mortar);
  fillRect(frame, x - 37, BASE - 27, x - 34, BASE, stone);
  const world = boulderX(l, prop), cx = at(world), cy = Math.round(boulderY(l, prop)), r = BOULDER_RADIUS;
  fillEllipse(frame, cx, cy, r + 1, r + 1, P.ink);
  fillEllipse(frame, cx, cy, r, r, stone);
  fillEllipse(frame, cx - 3, cy - 3, 5, 4, lit);
  const turn = world / r;
  for (let k = 0; k < 3; k++) {
    const a = turn + k * 2.1;
    drawLine(frame, cx + Math.round(Math.cos(a) * 3), cy + Math.round(Math.sin(a) * 3), cx + Math.round(Math.cos(a) * 9), cy + Math.round(Math.sin(a) * 9), mortar);
  }
  // Dust off the ground behind it while it rolls.
  if (cy === BASE - r && world > prop.x && world < prop.x + prop.w) {
    for (let k = 0; k < 3; k++) {
      const age = mod(l.time * 3 + k / 3, 1);
      fillEllipse(frame, cx - r - 2 - age * 14, BASE - 2 - age * 6, 2 - age, 2 - age, age < 0.5 ? P.tan : P.silver);
    }
  }
}

// A crab, its claws up, keeping under her; dizzy once it has had enough.
function drawCrab(frame: Frame, l: Level, x: number, prop: Of<'crab'>, at: At) {
  const cx = at(crabX(l, prop)), beaten = l.x > prop.x + prop.w + 4, [glint, light, body, shade] = paintOf(prop.paint);
  const squash = !beaten && l.time - l.landedAt < 0.12 && l.x >= prop.x - 1 ? 2 : 0;
  const top = BASE - CRAB_TALL + squash, snap = Math.floor(l.time * 6) % 2;
  for (const side of [-1, 1]) {
    for (let leg = 0; leg < 3; leg++) drawLine(frame, cx + side * (6 + leg * 3), BASE - 6, cx + side * (10 + leg * 3), BASE - (leg % 2), shade);
    const claw = cx + side * 17, cy = BASE - 13 - (beaten ? -6 : snap * 2);
    drawLine(frame, cx + side * 10, BASE - 9, claw, cy + 3, shade);
    fillEllipse(frame, claw, cy, 4, 3, P.ink);
    fillEllipse(frame, claw, cy, 3, 2, light);
    fillRect(frame, claw - 1 + side, cy - 4 + snap, claw + 1 + side, cy - 1, light);
  }
  fillEllipse(frame, cx, top + 9, 14, 9 - squash / 2, P.ink);
  fillEllipse(frame, cx, top + 9, 13, 8 - squash / 2, body === P.wine ? light : body);
  fillEllipse(frame, cx - 3, top + 5, 7, 3, glint);
  fillRect(frame, cx - 13, BASE - 4, cx + 14, BASE, P.ink);
  for (const side of [-1, 1]) {
    const ex = cx + side * 5;
    fillRect(frame, ex, top - 4, ex + 1, top + 1, shade);
    fillEllipse(frame, ex, top - 5, 2, 2, P.white);
    if (beaten) { setPixel(frame, ex - 1, top - 6, P.ink); setPixel(frame, ex + 1, top - 4, P.ink); setPixel(frame, ex + 1, top - 6, P.ink); setPixel(frame, ex - 1, top - 4, P.ink); }
    else setPixel(frame, ex + (l.x < prop.x ? -1 : 0), top - 5, P.ink);
  }
  if (beaten) for (let k = 0; k < 3; k++) {
    const a = l.time * 6 + k * 2.1;
    setPixel(frame, Math.round(cx + Math.cos(a) * 9), Math.round(top - 10 + Math.sin(a) * 3), P.yellow);
  }
}

// A brick chimney on the roof, smoking.
function drawChimney(frame: Frame, l: Level, x: number, prop: Of<'chimney'>) {
  const t = l.time, top = prop.y - 14, [, body, mortar] = materialOf(prop.tint);
  fillRect(frame, x - 4, top, x + 4, prop.y, P.ink);
  fillRect(frame, x - 3, top + 1, x + 3, prop.y, body);
  for (let y = top + 4; y < prop.y; y += 3) fillRect(frame, x - 3, y, x + 3, y + 1, mortar);
  fillRect(frame, x - 5, top - 2, x + 5, top + 1, P.ink);
  fillRect(frame, x - 4, top - 1, x + 4, top + 1, P.grey);
  for (let k = 0; k < 4; k++) {
    const age = mod(t * 0.6 + k / 4, 1);
    puff(frame, x - Math.round(age * 16), top - 4 - Math.round(age * 26), 1 + Math.round(age * 3), age < 0.5 ? P.silver : P.grey, P.grey);
  }
}

// A wall of snow down the mountain, after her and then past her.
function drawAvalanche(frame: Frame, l: Level, x: number, prop: Of<'avalanche'>, at: At) {
  const front = at(avalancheFront(l, prop));
  for (let u = 0; u < 90; u++) {
    const px = front - u, tall = Math.round(AVALANCHE_TALL * Math.min(1, u / 10) * (1 - Math.max(0, u - 50) / 80));
    if (px < 0 || px >= 320 || tall <= 0) continue;
    fillRect(frame, px, BASE - tall, px + 1, BASE, P.white);
    setPixel(frame, px, BASE - tall, P.ice);
    if ((u * 7 + Math.floor(l.time * 20)) % 9 === 0) setPixel(frame, px, BASE - tall + 3, P.silver);
  }
  // Billows rolling over and over along its top, and snow thrown up off it.
  for (let k = 0; k < 7; k++) {
    const along = mod(k * 13 + l.time * 40, 84), r = 4 + (k % 3) * 2 - Math.round(along / 30);
    if (r < 2) continue;
    const bx = front - 6 - along, by = BASE - Math.round(AVALANCHE_TALL * Math.min(1, along / 10) * (1 - Math.max(0, along - 50) / 80)) + 2;
    fillEllipse(frame, bx, by, r + 1, r + 1, P.ice);
    fillEllipse(frame, bx - 1, by - 1, r, r, P.white);
  }
  for (let k = 0; k < 10; k++) {
    const age = mod(l.time * 2 + k / 10, 1);
    setPixel(frame, front - 4 - k * 7 + Math.round(age * 6), BASE - AVALANCHE_TALL - 4 - Math.round(age * 14), k % 2 ? P.white : P.ice);
  }
}
