// The fox. `drawHero` is who draws her in the pose she is in: the poses
// themselves are in hero-poses.ts, hero-tricks.ts and hero-habits.ts, and what
// is left here is how she is drawn when she only runs, jumps and lands.

import { BOARD_LIFT, gearOn, SKATE_LIFT } from './hero-gear';
import { wornBy } from './hero-dress';
import { HABITS_DRAWN } from './hero-habits';
import { POSES } from './hero-poses';
import { drawHalf, moved, stance, type Her, type PosePainter } from './hero-stance';
import { TRICKS } from './hero-tricks';
import { mod } from './maths';
import { BALL_SIZE, HERO, HERO_BALL, HERO_CROUCH, HERO_LAUNCH, HERO_RUN, HERO_SURF, RUN_STEP } from '@/lib/level/art';
import type { SpecialDay } from '@/lib/level/calendar';
import type { Outfit } from '@/lib/level/facts';
import { cubDistance, ROLL_SECONDS, trailY, type Jump, type Level, type Pose } from '@/lib/level/world';
import { drawSprite, setPixel, type Frame } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// Every pose has a drawing of its own, or null where how she moves says it all.
const DRAWN: { readonly [K in Pose]: PosePainter | null } = {
  ...POSES, ...TRICKS, ...HABITS_DRAWN,
  run: null, tiptoe: null, surf: null, roll: null, spin: null, arch: null,
  // Not seen at all.
  pipe: null, warp: null,
};

export function drawHero(frame: Frame, l: Level, hx: number, outfit: Outfit = null, special: SpecialDay | null = null) {
  // In a pipe and between two doors she is not seen at all.
  if (l.hidden || l.pose === 'pipe' || l.pose === 'warp') return;
  // Up a shaft she is drawn against one wall and then the other.
  const kick = l.pose === 'kick' ? l.jump : null;
  if (kick) hx += Math.round((kick.dx0 ?? 0) + ((kick.dx1 ?? 0) - (kick.dx0 ?? 0)) * moved(l));
  const her = stance(frame, l, hx, wornBy(l, outfit, special)), { put } = her, move = l.jump;
  const posed = DRAWN[l.pose];
  if (posed && posed(frame, l, her) !== false) return;
  // Fired from a barrel, or the second of a run of jumps: curled up and turning.
  // And along the ground, once over, out of a long drop.
  if (l.pose === 'roll' || l.pose === 'spin' || (l.airborne && l.chain > 0 && l.pose !== 'arch' && move?.from === undefined)) drawCurled(frame, l, her);
  else if (l.airborne && move && l.pose !== 'arch') drawJump(l, her, move);
  else if (l.time === 0) put(HERO.stand);
  else if (gathered(l)) put(HERO_CROUCH, 0, [0, 3]);
  else if (l.pose === 'surf') drawSurf(l, her);
  else {
    drawResized(frame, l, her);
    drawRun(frame, l, her);
  }
}

function drawCurled(frame: Frame, l: Level, { hx, feet }: Her) {
  const rolling = l.pose === 'roll', progress = moved(l);
  const turn = rolling ? (l.time - l.landedAt) / ROLL_SECONDS : progress * (l.pose === 'spin' ? 3 : 1);
  const art = HERO_BALL[Math.floor(turn * 4) % 4];
  // The last and first turns touch the surface between linked jumps.
  const tuck = rolling ? 0 : Math.round(4 * Math.sin(Math.PI * progress));
  const cy = feet - BALL_SIZE / 2 - tuck;
  if (rolling) {
    if (Math.floor(l.time * 15) % 2) { setPixel(frame, hx - 10, feet - 1, P.white); setPixel(frame, hx - 13, feet - 3, P.silver); }
  } else for (let trail = 1; trail <= 3; trail++) setPixel(frame, hx - 6 - trail * 4, cy + trail * 2 - 2, trail % 2 ? P.cream : P.yellow);
  drawSprite(frame, art, hx - BALL_SIZE / 2, cy - BALL_SIZE / 2);
}

function drawJump(l: Level, { put }: Her, move: Jump) {
  const progress = moved(l);
  // By how fast she is rising or falling, not by how far along she is: a
  // jump down off a roof is nearly all fall, and one up onto a spring all rise.
  const speed = (move.y1 - move.y0 - 4 * move.h * (1 - 2 * progress)) / Math.max(1, 4 * move.h + Math.abs(move.y1 - move.y0));
  const falling = Math.floor(l.time * 10) % 2 ? HERO.drop : HERO.fall;
  put(l.x - move.x0 < 6 && speed < 0 ? HERO_LAUNCH : speed < -0.3 ? HERO.rise : speed > 0.3 ? falling : HERO.jump);
}

// Gathered just before she springs, and squashed for a moment as she lands
// or comes up out of a roll.
function gathered(l: Level) {
  const next = l.jumps[0], since = l.time - l.landedAt - (l.landing === 'roll' ? ROLL_SECONDS : 0);
  const sprung = next && (next.pose === 'run' || next.pose === 'vault' || next.pose === 'climb') && next.x0 - l.x >= 0 && next.x0 - l.x < 4;
  return (since >= 0 && since < 0.1) || sprung;
}

// Riding a moving bus she does not run: she surfs it, her scarf snapping in the wind.
function drawSurf(l: Level, { left, top, draw }: Her) {
  const surf = HERO_SURF[Math.floor(l.time * 7) % 2], sy = top + HERO.stand.height - surf.height;
  draw(surf, left, sy, [0, 2]);
}

// Back to her own size, in a puff.
function drawResized(frame: Frame, l: Level, { hx, feet }: Her) {
  for (const zone of l.zones) {
    if ((zone.pose !== 'tiny' && zone.pose !== 'giant') || l.x < zone.x1 || l.x - zone.x1 > 10) continue;
    const age = (l.x - zone.x1) / 10;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + age;
      setPixel(frame, Math.round(hx + Math.cos(a) * (6 + age * 10)), Math.round(feet - 11 + Math.sin(a) * (6 + age * 10)), k % 2 ? P.yellow : P.white);
    }
  }
}

function drawRun(frame: Frame, l: Level, { hx, left, top, put, draw }: Her) {
  const index = Math.floor(l.travel / RUN_STEP) % HERO_RUN.length, stride = HERO_RUN[index];
  // The last drawing of each step carries her head a pixel lower. On her toes
  // past a creature asleep she is a pixel up, and shushes.
  const toes = l.pose === 'tiptoe' && !l.airborne ? 1 : 0;
  // On a board she rides it crouched; on skates she glides a step at a time.
  const riding = !l.airborne && (l.pose === 'tiptoe' || l.pose === 'run') ? gearOn(l) : null;
  if (riding === 'skateboard') {
    const surf = HERO_SURF[Math.floor(l.time * 4) % 2];
    draw(surf, left, top + HERO.stand.height - surf.height - BOARD_LIFT, [0, 2]);
    return;
  }
  const skating = riding === 'skates';
  put(mod(l.time, 3.7) < 0.14 ? stride.blink : skating ? HERO_RUN[index < 4 ? 1 : 5].art : stride.art, stride.lift + toes + (skating ? SKATE_LIFT : 0), [0, index % 4 === 3 ? 1 : 0]);
  if (toes) for (let k = 0; k < 3; k++) if (mod(l.time * 2, 3) >= k) setPixel(frame, hx + 9 + k * 2, top - 3 - k, P.white);
}

// A fox cub following her, half her size, a few steps behind, jumping where
// she jumped a moment ago.
// Thirteen samples of both axes keep her on the route through speed changes.
const CUB_LAG = 13;
export function drawCub(frame: Frame, l: Level, hx: number) {
  const feet = Math.round(trailY(l, CUB_LAG)), art = HERO_RUN[Math.floor(l.travel / RUN_STEP) % HERO_RUN.length].art;
  drawHalf(frame, art, hx - Math.round(cubDistance(l, CUB_LAG)) - Math.floor(art.width / 4), feet - Math.ceil(art.height / 2));
}
