// The weather that falls and blows in front of everything, and the fog, which
// also lies behind it.

import { MID_HALF, MID_PACE } from './backdrop-middle';
import { cols, columnLight, PAD, sceneShare } from './columns';
import { mod, rnd } from './maths';
import type { LevelFacts } from '@/lib/level/facts';
import { FOOTER_TOP, HUD_HEIGHT, LEVEL_WIDTH as W, type Level } from '@/lib/level/world';
import { fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// Rain in three depths: far drops short and dim and slow to cross, near ones
// long and bright and quick. Every drop falls from a new place each time
// round, slanted by the wind, and a near one splashes where it lands.
const DROPS = 150;
const RAIN: Record<'day' | 'night', readonly (readonly [Rgb, Rgb])[]> = {
  day: [[P.sky, P.sky], [P.ice, P.sky], [P.white, P.ice]],
  night: [[P.blue, P.blue], [P.azure, P.blue], [P.sky, P.azure]],
};
// How far a falling drop moves sideways for every pixel it falls, from the
// wind: rightward when it blows east. With no wind known, the slant it always had.
export function windDrift(facts: LevelFacts) {
  if (!facts.wind) return -0.3;
  return Math.max(-1.2, Math.min(1.2, facts.wind.across * 0.07));
}
function drawRain(frame: Frame, l: Level, drift: number) {
  const span = FOOTER_TOP - HUD_HEIGHT;
  for (let i = 0; i < DROPS; i++) {
    const depth = i % 3, speed = 125 + depth * 55 + rnd(i * 13) * 30, length = 2 + depth * 2;
    const fall = l.time * speed + rnd(i * 7) * span, round = Math.floor(fall / span), y = HUD_HEIGHT + Math.floor(fall - round * span);
    const seed = i * 131 + round * 977;
    const x = Math.floor(mod(rnd(seed) * (W + 60) - l.travel * (0.3 + depth * 0.3) + (y - HUD_HEIGHT) * drift, W + 60)) - 30;
    if (x < 0 || x >= W || rnd(seed + 1) >= cols.wet[x + PAD]) continue;
    const [head, tail] = RAIN[columnLight(x) === 'night' ? 'night' : 'day'][depth], ground = cols.surface[x];
    if (y >= ground) {
      // Down: a near drop splashes for a frame or two, a far one is simply gone.
      if (depth === 2 && y - ground < 12) {
        const wide = y - ground < 6 ? 1 : 2;
        setPixel(frame, x - wide, ground - 1 - (wide - 1), head);
        setPixel(frame, x + wide, ground - 1 - (wide - 1), head);
        if (wide === 1) setPixel(frame, x, ground - 2, tail);
      }
      continue;
    }
    // In a gale the drops are longer: streaks.
    const streak = length + Math.round(Math.abs(drift) * 3);
    for (let k = 0; k < streak && y - k >= HUD_HEIGHT; k++) setPixel(frame, x - Math.round(k * drift), y - k, k < 2 ? head : tail);
  }
}

// Snow in two depths, drifting from side to side, each flake from a new place every fall.
const FLAKES = 80;
function drawSnow(frame: Frame, l: Level, drift: number) {
  const span = FOOTER_TOP - HUD_HEIGHT;
  for (let i = 0; i < FLAKES; i++) {
    const near = i % 2, speed = 14 + near * 12 + rnd(i * 3) * 8;
    const fall = l.time * speed + rnd(i * 5) * span, round = Math.floor(fall / span), y = HUD_HEIGHT + Math.floor(fall - round * span);
    const seed = i * 71 + round * 613;
    const sway = Math.round(Math.sin(l.time * (1 + rnd(seed + 2)) + i) * (2 + near * 2));
    const x = Math.floor(mod(rnd(seed) * (W + 40) - l.travel * (0.3 + near * 0.5) + (y - HUD_HEIGHT) * (drift + 0.3) * 1.5, W + 40)) - 20 + sway;
    if (x < 0 || x >= W || rnd(seed + 1) >= cols.snow[x + PAD] || y >= cols.surface[x]) continue;
    if (near) fillRect(frame, x, y, x + 2, y + 2, P.white);
    else setPixel(frame, x, y, P.silver);
  }
}

// Leaves coming down over a forest, turning as they fall.
function drawLeaves(frame: Frame, l: Level, drift: number) {
  const span = FOOTER_TOP - HUD_HEIGHT;
  for (let i = 0; i < 14; i++) {
    const fall = l.time * (16 + rnd(i) * 10) + rnd(i * 9) * span, round = Math.floor(fall / span), y = HUD_HEIGHT + Math.floor(fall - round * span);
    const seed = i * 53 + round * 331;
    const x = Math.floor(mod(rnd(seed) * (W + 40) - l.travel * 0.8 + (y - HUD_HEIGHT) * (drift + 0.3) * 2, W + 40)) - 20 + Math.round(Math.sin(l.time * 2 + i) * 5);
    if (x < 0 || x >= W || y >= cols.surface[x] || rnd(seed + 1) >= sceneShare(1, x, MID_PACE, MID_HALF)) continue;
    const colour = [P.orange, P.amber, P.red, P.yellow][i % 4];
    const flat = Math.floor(l.time * 3 + i) % 2;
    setPixel(frame, x, y, colour);
    setPixel(frame, x + (flat ? 1 : 0), y + (flat ? 0 : 1), colour);
  }
}

// Wind you can see: streaks of air going over, more and longer the harder it
// blows, from a fresh breeze up. Only in the sky, behind nothing.
const STREAKS_FROM = 6;
function drawGusts(frame: Frame, l: Level, facts: LevelFacts) {
  const wind = facts.wind;
  if (!wind || wind.speed < STREAKS_FROM) return;
  const count = Math.min(14, Math.round((wind.speed - STREAKS_FROM) * 1.5) + 3), pace = 40 + Math.abs(wind.across) * 14, way = wind.across >= 0 ? 1 : -1;
  for (let i = 0; i < count; i++) {
    const span = W + 80, length = 8 + Math.round(rnd(i * 5) * 10 + (wind.gust - wind.speed));
    const run = l.time * pace * (0.8 + rnd(i * 3) * 0.4) + rnd(i * 11) * span, round = Math.floor(run / span);
    const x = way > 0 ? Math.floor(run - round * span) - 40 : W + 40 - Math.floor(run - round * span);
    const y = HUD_HEIGHT + 8 + Math.floor(rnd(i * 7 + round * 13) * 70);
    // A little curl at the head of some, as air goes round.
    for (let k = 0; k < length; k++) {
      const px = x - way * k;
      if (px < 0 || px >= W || y >= cols.surface[px]) continue;
      setPixel(frame, px, y + (k > length - 3 && i % 3 === 0 ? -1 : 0), k < 3 ? P.white : P.ice);
    }
  }
}

export function drawWeather(frame: Frame, l: Level, facts: LevelFacts) {
  const drift = windDrift(facts);
  drawGusts(frame, l, facts);
  drawLeaves(frame, l, drift);
  drawRain(frame, l, drift);
  drawSnow(frame, l, drift);
  // Fog in front of everything is only a few threads of it: what carries
  // the times is never hidden.
  drawFog(frame, l, FOG_FRONT, 1);
}

// Fog: banks of it lying across the backdrop, long and round-ended, each
// drifting at its own pace, thick where the fog is and thinning to nothing
// across its edge. Drawn solid, in two tones: nothing in it flickers.
const FOG: Record<'day' | 'night', readonly [Rgb, Rgb]> = { day: [P.silver, P.white], night: [P.slate, P.grey] };
type Bank = readonly [y: number, deep: number, pace: number, period: number];
export const FOG_BEHIND: readonly Bank[] = [[58, 5, 0.2, 150], [78, 7, 0.3, 190], [98, 8, 0.45, 170], [120, 10, 0.6, 230], [136, 8, 0.8, 200]];
const FOG_FRONT: readonly Bank[] = [[70, 1, 1.1, 130], [104, 1, 1.25, 170]];
export function drawFog(frame: Frame, l: Level, banks: readonly Bank[], salt: number) {
  for (let x = 0; x < W; x++) {
    const fog = cols.fog[x + PAD];
    if (fog <= 0) continue;
    const [body, lit] = FOG[columnLight(x) === 'night' ? 'night' : 'day'];
    banks.forEach(([y, deep, pace, period], k) => {
      const u = x + l.travel * pace + l.time * (3 + k * 2) + k * 61, bank = Math.floor(u / period), within = u - bank * period;
      const length = period * (0.45 + 0.4 * rnd(bank * 13 + k + salt * 100));
      if (within >= length) return;
      const rows = Math.round(deep * Math.min(1, Math.sin(Math.PI * within / length) * 1.8) * fog);
      if (rows < 1) return;
      const top = y + Math.floor((deep - rows) / 2) + Math.floor(rnd(bank * 7 + k) * 5);
      fillRect(frame, x, top, x + 1, top + rows, body);
      if (rows > 1) setPixel(frame, x, top, lit);
    });
  }
}
