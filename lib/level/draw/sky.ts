// The sky and what is always in it: its colours, the stars, the sun or the
// moon, fireworks, a rainbow, the clouds. What crosses it is in visitors.ts.

import { cellOf, cols, LIGHT_ORDER, lightAt } from './columns';
import { mod, rnd } from './maths';
import type { LevelFacts, Sky } from '@/lib/level/facts';
import { HUD_HEIGHT, LEVEL_WIDTH as W, WATER_TOP, type Level } from '@/lib/level/world';
import type { Light } from '@/lib/shared/light';
import { fillEllipse, fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// Top to bottom. The last is the horizon's.
const SKY: Record<Light, readonly Rgb[]> = {
  day: [P.azure, P.sky, P.sky, P.ice],
  dawn: [P.violet, P.lilac, P.blush, P.petal],
  dusk: [P.plum, P.purple, P.magenta, P.orange],
  night: [P.ink, P.night, P.night, P.plum],
};
const CLOUD: Record<Light, readonly [Rgb, Rgb]> = { day: [P.white, P.silver], dawn: [P.white, P.petal], dusk: [P.blush, P.pink], night: [P.purple, P.plum] };

export function drawSky(frame: Frame) {
  const span = WATER_TOP - HUD_HEIGHT, bands = 4, band = span / bands;
  for (let y = HUD_HEIGHT; y < WATER_TOP; y++) {
    const index = Math.min(bands - 1, Math.floor((y - HUD_HEIGHT) / band));
    // The last rows of a band are a checker of it and the next: a blend in two colours.
    const blend = index < bands - 1 && (index + 1) * band - (y - HUD_HEIGHT) <= 4;
    // A stretch of columns under one light is one run of one colour; where
    // two lights meet, and in the blend, it is taken pixel by pixel.
    for (let k = 0; k < cols.stretches; k++) {
      const from = cols.stretch[k * 3], to = cols.stretch[k * 3 + 1], whole = cols.stretch[k * 3 + 2];
      if (whole >= 0 && !blend) { fillRect(frame, from, y, to, y + 1, SKY[LIGHT_ORDER[whole]][index]); continue; }
      for (let x = from; x < to; x++) {
        const sky = SKY[whole >= 0 ? LIGHT_ORDER[whole] : lightAt(x, y)];
        setPixel(frame, x, y, blend && (x + y) % 2 === 0 ? sky[index + 1] : sky[index]);
      }
    }
  }
}

// Fireworks over the night on New Year's Eve and Day: a rocket goes up, and
// bursts into a ring of sparks that falls and fades.
const SPARKS = [P.red, P.yellow, P.lime, P.azure, P.pink, P.white];
export function drawFireworks(frame: Frame, time: number) {
  for (let lane = 0; lane < 3; lane++) {
    const every = 1.7 + lane * 0.4, round = Math.floor((time + lane * 0.6) / every), age = (time + lane * 0.6 - round * every) / every;
    const seed = round * 7 + lane * 131, cx = 30 + Math.floor(rnd(seed) * 260), cy = HUD_HEIGHT + 14 + Math.floor(rnd(seed + 1) * 40);
    const colour = SPARKS[Math.floor(rnd(seed + 2) * SPARKS.length)];
    if (age < 0.3) {
      const ry = Math.round(WATER_TOP - 20 - (WATER_TOP - 20 - cy) * (age / 0.3));
      if (lightAt(cx, ry) === 'night') { setPixel(frame, cx, ry, P.cream); setPixel(frame, cx, ry + 2, P.amber); }
      continue;
    }
    // Sixteen spokes, each a streak of three pixels: a ring of dots alone
    // reads as a smudge from the sofa.
    const t = (age - 0.3) / 0.7, r = 4 + t * 18, fall = Math.round(t * t * 8);
    for (let k = 0; k < 16; k++) {
      if (t > 0.7 && (k + Math.floor(time * 12)) % 2) continue;
      const a = k * Math.PI / 8;
      for (let s = 0; s < 3; s++) {
        const d = r - s * 2.5;
        if (d < 1) break;
        const px = cx + Math.round(Math.cos(a) * d), py = cy + Math.round(Math.sin(a) * d) + fall;
        if (px < 0 || px >= W || py < HUD_HEIGHT || py >= WATER_TOP || lightAt(px, py) !== 'night') continue;
        setPixel(frame, px, py, s === 0 ? (t < 0.5 ? P.white : colour) : s === 1 ? colour : (k % 2 ? colour : P.cream));
      }
    }
  }
}

export function drawStars(frame: Frame, time: number) {
  for (let i = 0; i < 44; i++) {
    const x = (i * 53 + 17) % W, y = HUD_HEIGHT + 3 + (i * 29) % 74;
    if (lightAt(x, y) !== 'night' || (i + Math.floor(time * 2)) % 9 === 0) continue;
    setPixel(frame, x, y, i % 5 === 0 ? P.cream : P.lilac);
    if (i % 11 === 0) { setPixel(frame, x + 1, y, P.cream); setPixel(frame, x, y + 1, P.cream); setPixel(frame, x - 1, y, P.cream); setPixel(frame, x, y - 1, P.cream); }
  }
  // Now and then a shooting star, wherever it is night.
  const every = 9, round = Math.floor(time / every), age = (time - round * every) / 0.7;
  if (age >= 1) return;
  const sx = 60 + Math.floor(rnd(round) * 200) - Math.round(age * 60), sy = HUD_HEIGHT + 8 + Math.floor(rnd(round + 7) * 30) + Math.round(age * 24);
  if (lightAt(sx, sy) !== 'night') return;
  for (let k = 0; k < 9; k++) setPixel(frame, sx + k, sy - Math.round(k * 0.4), k < 2 ? P.white : k < 5 ? P.cream : P.lilac);
}

const SUN_X = 266;
// How high in the picture a body this many degrees up is: on the horizon
// behind the hills at none, and near the header at the most the sun climbs
// over Copenhagen, which is about 58 degrees at midsummer. In December it
// barely clears the hills at noon.
const HORIZON = WATER_TOP - 24, SKY_TOP = HUD_HEIGHT + 16;
const skyY = (degrees: number) => Math.round(Math.max(SKY_TOP, HORIZON - degrees * (HORIZON - SKY_TOP) / 58));
export function drawSunOrMoon(frame: Frame, sky: Sky | null) {
  // Where two skies meet over it, each has its own sun or moon, in its own pixels.
  const ends = [cellOf(SUN_X - 12), cellOf(SUN_X + 12)];
  const sides = new Map<number, number>();
  for (const i of ends) {
    const edge = cols.lightEdge[i];
    if (edge < 0) sides.set(cols.light[i], i);
    else { sides.set(cols.light[Math.max(0, edge - 1)], Math.max(0, edge - 1)); sides.set(cols.light[edge], edge); }
  }
  for (const [index, column] of sides) {
    const light = LIGHT_ORDER[index], sun = cols.sun[column], moon = cols.moon[column];
    const clip = sides.size > 1 ? (px: number, py: number) => px >= 0 && px < W && lightAt(px, py) === light : undefined;
    if (light === 'night') {
      if (!sky || Number.isNaN(moon)) {
        fillEllipse(frame, SUN_X, 42, 8, 8, P.cream, clip);
        fillEllipse(frame, SUN_X + 4, 39, 7, 7, SKY.night[0], clip);
      } else if (moon > -2) drawMoon(frame, SUN_X, skyY(moon), sky.lit, sky.waxing, clip);
      // The real moon, if it is up, lit as much as it is and on the side it is.
      continue;
    }
    const y = Number.isNaN(sun) ? (light === 'day' ? 42 : 100) : skyY(sun);
    fillEllipse(frame, SUN_X, y, 11, 11, light === 'day' ? P.cream : P.amber, clip);
    fillEllipse(frame, SUN_X, y, 8, 8, P.yellow, clip);
    fillEllipse(frame, SUN_X - 2, y - 2, 3, 3, P.cream, clip);
  }
}
// A moon `lit` lit, on the right while it waxes and the left as it wanes; the
// dark of it a shade off the sky, so a thin moon still has its round.
const MOON_R = 8;
function drawMoon(frame: Frame, cx: number, cy: number, lit: number, waxing: boolean, clip?: (x: number, y: number) => boolean) {
  for (let dy = -MOON_R; dy <= MOON_R; dy++) {
    const half = Math.sqrt(Math.max(0, MOON_R * MOON_R - dy * dy) + 0.3);
    for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
      if (clip && !clip(cx + dx, cy + dy)) continue;
      const across = (waxing ? dx : -dx) / Math.max(1, half);
      const on = across > 1 - 2 * lit;
      if (on) setPixel(frame, cx + dx, cy + dy, (dx - dy) % 5 === 0 && Math.abs(dx) < 4 ? P.silver : P.cream);
      else if (Math.abs(dx) >= Math.floor(half) || Math.abs(dy) === MOON_R) setPixel(frame, cx + dx, cy + dy, P.purple);
    }
  }
}

// An arc over the hours where the rain stops: six bands, two pixels each,
// standing on the far hills.
const BOW = [P.red, P.orange, P.yellow, P.leaf, P.azure, P.violet];
export function drawRainbow(frame: Frame, x: number, w: number) {
  const cx = x + w / 2, r = w / 2, base = WATER_TOP - 20;
  for (let px = Math.max(0, Math.floor(x)); px < Math.min(W, Math.ceil(x + w)); px++) {
    for (let py = Math.max(HUD_HEIGHT, Math.round(base - r)); py < base; py++) {
      const d = Math.hypot(px + 0.5 - cx, py + 0.5 - base), band = Math.floor((r - d) / 2);
      if (band >= 0 && band < BOW.length && lightAt(px, py) !== 'night') setPixel(frame, px, py, BOW[band]);
    }
  }
}

// Clouds, behind whatever crosses the sky: a ghost bus carries a time, and
// nothing drifts in front of that.
export function drawClouds(frame: Frame, l: Level, facts: LevelFacts) {
  // More cloud in the sky the more there is in the forecast.
  const cloudy = facts.kind === null || facts.kind === 'clear' ? 2 : facts.kind === 'partly' ? 4 : 7;
  for (let i = 0; i < cloudy; i++) {
    const x = Math.round(mod(i * 97 - l.travel * 0.12 + l.time * (facts.wind?.across ?? 0) * 0.6, W + 120)) - 60, y = 28 + (i * 23) % 44;
    // Across an edge of the sky a cloud is lit by both, each in its own pixels.
    const ends = [cellOf(Math.max(0, x - 18)), cellOf(Math.min(W - 1, x + 18))];
    const lights = [...new Set(ends.flatMap(i => [cols.lightLeft[i], cols.lightRight[i]]))];
    for (const index of lights) {
      const light = LIGHT_ORDER[index], [lit, shade] = CLOUD[light];
      const clip = lights.length > 1 ? (px: number, py: number) => px >= 0 && px < W && lightAt(px, py) === light : undefined;
      fillEllipse(frame, x, y + 3, 16, 4, shade, clip);
      fillEllipse(frame, x - 6, y, 8, 5, lit, clip);
      fillEllipse(frame, x + 5, y - 2, 9, 6, lit, clip);
      fillEllipse(frame, x + 1, y + 2, 14, 3, lit, clip);
    }
  }
}
