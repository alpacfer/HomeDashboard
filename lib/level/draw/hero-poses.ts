// The poses she has always had: waiting, sliding, dashing, ducking, hanging,
// flying, and going over and up things. One function each, and POSES says
// which is whose. The newer obstacles' are in hero-tricks.ts.

import type { Her, Poses } from './hero-stance';
import { drawWing } from './week';
import { TEXT_HEIGHT, wide, words } from './words';
import {
  DASH_GHOST, DASH_HEIGHT, DUCK_HEIGHT, HERO, HERO_CART, HERO_CLIMB, HERO_CROUCH, HERO_DASH, HERO_DIVE, HERO_DUCK, HERO_HEIGHT, HERO_KONG, HERO_LAUNCH,
  HERO_RUN, HERO_SLIDE, HERO_SURF, HERO_THROUGH, HERO_WAIT, HERO_WIDTH, SLIDE_HEIGHT, UMBRELLA, UMBRELLA_GRIP,
} from '@/lib/level/art';
import { BEAM_CARRY, GLIDE_DROP, GRAB, HANG_SECONDS, VAULT_PLANT, type Jump, type Level } from '@/lib/level/world';
import { drawLine, drawSprite, fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export const POSES = {
  wait: drawWait,
  change: (frame, l, { put }) => put(HERO_CROUCH, 0, [0, 3]),
  beam: drawBeamed,
  slide: drawSlide,
  dash: drawDash,
  duck: drawDuck,
  swing: drawSwing,
  hang: drawHang,
  float: drawFloat,
  glide: drawGlide,
  lift: drawLift,
  ski: drawSki,
  vault: drawVault,
  climb: drawClimb,
} satisfies Poses;

// How long a move's way in and way out are drawn for, in pixels of it.
const EASE_IN = 7, EASE_OUT = 6;

function drawWait(frame: Frame, l: Level, { hx, top, put }: Her) {
  put(HERO_WAIT[Math.floor(l.time * 4) % 2]);
  drawLateBubble(frame, l, hx, top);
}
// A bubble over her head while she waits for a late bus: how late it is.
function drawLateBubble(frame: Frame, l: Level, hx: number, top: number) {
  const bus = l.props.find(prop => prop.kind === 'bus' && prop.waitX === l.x);
  const scene = l.props.find(prop => prop.kind === 'departure-set' && prop.x + 20 === l.x);
  const first = scene?.kind === 'departure-set' ? scene.board.times.find(time => !time.cancelled) : undefined;
  const delay = bus?.kind === 'bus' ? bus.late : first?.late ? Math.max(1, first.delay ?? 0) : 0;
  if (!delay) return;
  const text = '+' + delay + ' MIN', width = wide(text) + 8, x = hx - 4, y = top - 26;
  fillRect(frame, x - 1, y - 1, x + width + 1, y + TEXT_HEIGHT + 5, P.ink);
  fillRect(frame, x, y, x + width, y + TEXT_HEIGHT + 4, P.cream);
  for (let k = 0; k < 3; k++) fillRect(frame, x + 3 + k, y + TEXT_HEIGHT + 4 + k, x + 7 - k, y + TEXT_HEIGHT + 5 + k, k === 2 ? P.ink : P.cream);
  words(frame, text, x + 4, y + 2, P.orange);
}

function drawBeamed(frame: Frame, l: Level, { put }: Her) {
  const released = l.jump && l.x - l.jump.x0 > BEAM_CARRY;
  put(released ? HERO.fall : HERO.up);
}

function drawSlide(frame: Frame, l: Level, { hx, feet, left, put, draw }: Her) {
  // Down the ramp off a bus's roof she sits.
  if (l.jump?.pose === 'slide') {
    if (l.zoneIn < 5) put(HERO_CROUCH, 0, [0, 3]);
    else {
      draw(HERO_CART, left, feet - 14, [0, 0], [1, 8, 99, 11]);
      drawLine(frame, hx + 2, feet - 4, hx + 8, feet - 2, P.ink);
      fillRect(frame, hx + 7, feet - 4, hx + 10, feet - 1, P.ink);
    }
    return;
  }
  // Down onto her back legs first, and up again off her haunches.
  if (l.zoneIn < EASE_IN) { put(HERO_THROUGH, 0, [0, 4]); return; }
  if (l.zoneLeft < EASE_OUT) { put(HERO_CROUCH, 0, [0, 3]); return; }
  draw(HERO_SLIDE, left - 6, feet - SLIDE_HEIGHT, [0, 0], [3, 9, 99, 12]);
  // What she kicks up.
  if (Math.floor(l.time * 10) % 2) { setPixel(frame, left - 9, feet - 1, P.white); setPixel(frame, left - 12, feet - 3, P.silver); }
  return;
}

function drawDash(frame: Frame, l: Level, { left, feet, put, draw }: Her) {
  // She dives into it and pushes up out of it.
  if (l.zoneIn < EASE_IN || l.zoneLeft < EASE_OUT) { put(HERO_DIVE, 0, [1, 5]); return; }
  // Low and quick: where she was a moment ago behind her, and the air streaming past.
  const dx = left - 8, dy = feet - DASH_HEIGHT;
  drawSprite(frame, DASH_GHOST, dx - 16, dy);
  drawSprite(frame, DASH_GHOST, dx - 8, dy);
  const flow = Math.floor(l.time * 30) % 6;
  for (const [row, length] of [[4, 9], [8, 6], [11, 11]] as const) fillRect(frame, dx - 30 + flow * 2 - row, feet - row, dx - 30 + flow * 2 - row + length, feet - row + 1, P.white);
  draw(HERO_DASH, dx, dy, [10, 0], [5, 8, 99, 12]);
}

// Down flat on a bus roof, under what comes at her head.
function drawDuck(frame: Frame, l: Level, { left, feet, draw }: Her) {
  if (l.jump?.pose === 'duck') {
    // A seated tuck leaves room for the ears below the subway pipe.
    draw(HERO_CART, left, feet - 14, [0, 0], [1, 8, 99, 11]);
    return;
  }
  // Off the ground she is drawn as she jumps.
  if (l.airborne) return false;
  draw(HERO_DUCK, left, feet - DUCK_HEIGHT, [0, 0], [2, 6, 99, 8]);
}

function drawSwing(frame: Frame, l: Level, { left, top, hpx, hpy, draw }: Her) {
  // From a bus's wing mirror, swaying, before she lets go.
  const p = 1 - l.holdLeft / 0.45;
  const sway = Math.round(-5 * Math.sin(2 * Math.PI * p));
  draw(HERO.up, left + sway, top - Math.round(sway * sway / 10), [0, 0]);
  drawLine(frame, hpx, hpy, hpx + sway, hpy + 4, P.ink);
  fillRect(frame, hpx - 1, hpy - 1, hpx + 2, hpy + 1, P.cream);
}

function drawHang(frame: Frame, l: Level, { hpx, hpy, put }: Her) {
  fillRect(frame, hpx - 1, hpy - 1, hpx + 3, hpy + 1, P.slate);
  put(HERO.up);
}

function drawFloat(frame: Frame, l: Level, { hpx, hpy, put }: Her) {
  if (l.weather?.wet) {
    drawSprite(frame, UMBRELLA, hpx + 1 - UMBRELLA_GRIP[0], hpy - UMBRELLA_GRIP[1]);
  } else {
    const bunch: ReadonlyArray<readonly [number, number, Rgb, Rgb]> = [[-8, -20, P.red, P.blush], [1, -26, P.yellow, P.cream], [9, -19, P.azure, P.ice]];
    for (const [dx, dy] of bunch) drawLine(frame, hpx + 1, hpy, hpx + 1 + dx, hpy + dy + 5, P.slate);
    for (const [dx, dy, colour, shine] of bunch) {
      fillEllipse(frame, hpx + 1 + dx, hpy + dy, 5, 6, P.ink);
      fillEllipse(frame, hpx + 1 + dx, hpy + dy, 4, 5, colour);
      setPixel(frame, hpx + dx - 1, hpy + dy - 2, shine);
    }
  }
  put(HERO.up);
}

// Under the hang-glider, and dropping once she has let go of it.
function drawGlide(frame: Frame, l: Level, { hpx, hpy, put }: Her) {
  if (!l.jump) return false;
  if (l.jump.x1 - l.x < GLIDE_DROP) put(HERO.fall);
  else {
    drawWing(frame, hpx, hpy);
    put(HERO.up);
  }
}

// Up a thermal, arms up, turning slowly in the warm air.
function drawLift(frame: Frame, l: Level, { hx, top, put }: Her) {
  put(HERO.up, 0);
  for (let i = 0; i < 3; i++) {
    const turn = l.time * 5 + i * 2.1;
    setPixel(frame, hx + Math.round(Math.cos(turn) * 12), top + 12 + Math.round(Math.sin(turn) * 4), i % 2 ? P.cream : P.white);
  }
}

// Down a slope on skis, crouched, poles back, snow off the tails.
function drawSki(frame: Frame, l: Level, { hx, feet, left, top, hpx, hpy, draw }: Her) {
  if (!l.jump) return false;
  const slope = (l.jump.y1 - l.jump.y0) / (l.jump.x1 - l.jump.x0), surf = HERO_SURF[0];
  draw(surf, left, top + HERO.stand.height - surf.height, [0, 2]);
  for (let d = -10; d <= 10; d++) setPixel(frame, hx + d, feet + Math.round(d * slope), d === 10 ? P.wine : P.red);
  drawLine(frame, hpx + 1, hpy + 2, hpx - 8, feet - 1 - Math.round(8 * slope), P.slate);
  if (Math.floor(l.time * 12) % 2) { setPixel(frame, hx - 12, feet - 2 - Math.round(10 * slope), P.white); setPixel(frame, hx - 15, feet - 4 - Math.round(12 * slope), P.ice); }
}

// Over a thing on her paws. The arc is where the lowest of her is, and each
// drawing is as tall as the arc is high where it is shown, so her head goes
// over level: a dive up to the thing, flat out across it with her paws on
// it, her knees pulled through, her legs swung down, and onto her feet.
function drawVault(frame: Frame, l: Level, { put }: Her) {
  const move = l.jump;
  if (!move) return false;
  const across = move.x1 - move.x0 - move.up - move.down, over = l.x - move.x0 - move.up, off = over - across;
  // How far she has come down off the top: her legs are let down that far
  // before the arc has dropped her, so her head does not bob as they come.
  const sunk = Math.round(l.y - (move.y0 - move.h));
  if (over < 0) put(HERO_DIVE, 0, [1, 5]);
  else if (over < across * VAULT_PLANT) put(HERO_KONG[0], 0, [2, 7], [-3, 15, 99, 18]);
  else if (off < move.down * 0.3) put(HERO_KONG[1], 0, [2, 7], [-3, 15, 99, 18]);
  else if (move.y1 - l.y > 3) put(HERO_THROUGH, Math.min(0, sunk - 3), [0, 4]);
  else put(HERO_CROUCH, 0, [0, 3]);
}

// Up a ledge: the leap at it, and then each drawing set down from the
// ledge's corner, where her paws have hold of it.
function drawClimb(frame: Frame, l: Level, her: Her) {
  const { hx, put, draw } = her, move = l.jump;
  if (!move) return false;
  if (move.ladder) return drawLadder(frame, l, her, move);
  const grab = move.x1 - GRAB;
  if (l.x < grab) {
    put(l.x - move.x0 < 6 ? HERO_LAUNCH : HERO.rise);
    return;
  }
  const pulled = (l.x - grab) / GRAB;
  const which = l.holdLeft > HANG_SECONDS / 2 ? 0 : l.holdLeft > 0 || pulled < 0.25 ? 1 : pulled < 0.6 ? 2 : 3, hold = HERO_CLIMB[which];
  const cx = hx + Math.round(move.x1 - l.x) - hold.dx - HERO_WIDTH / 2, cy = Math.round(move.y1) + hold.drop - HERO_HEIGHT;
  draw(hold.art, cx, cy, [which === 3 ? 1 : 0, 0]);
}
function drawLadder(frame: Frame, l: Level, { hx, feet, left, top, draw }: Her, move: Jump) {
  // Stay on the rungs through the vertical part, then step onto the lip.
  const p = (l.x - move.x0) / (move.x1 - move.x0);
  const shift = Math.round((move.x1 - move.x0) * (Math.min(0.5, p * 2.5) + Math.max(0, p - 0.8) * 2.5 - p));
  const phase = Math.floor((move.y0 - l.y) / 6) % 2;
  if (p > 0.82) {
    draw(HERO_CROUCH, left + shift, top, [0, 3]);
  } else {
    draw(HERO_RUN[phase ? 1 : 5].art, left + shift, top, [0, 0]);
    const paw = hx + shift + 4, rung = move.y1 + Math.round((feet - 12 - move.y1) / 6) * 6;
    drawLine(frame, paw - 2, feet - 9, paw + 1, rung, P.ink);
    fillRect(frame, paw, rung - 1, paw + 3, rung + 1, P.cream);
  }
  return;
}
