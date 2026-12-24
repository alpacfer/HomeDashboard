// The backdrop: the strips behind the street.
//
// The backdrops a section can roll, by number: a town, a forest, a city, a
// harbour, mountains. Each is five strips, farthest first: a pale ridge, the
// hills or peaks or sea, what stands in the middle distance, and the bank.
// Everything in them is two tones: a body and where the light catches it.
//
// The strips farthest off and nearest are here. What stands in the middle
// distance, which is what tells one backdrop from another, is in
// backdrop-middle.ts.

import { drawMiddle, MID_HALF, MID_PACE } from './backdrop-middle';
import { columnLight, paint, sceneAt, sceneShare, tinted } from './columns';
import { hash, lerp, mod, smooth } from './maths';
import { LEVEL_WIDTH as W, WATER_TOP, type Level } from '@/lib/level/world';
import type { Light } from '@/lib/shared/light';
import { setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

const DIST: Record<Light, Rgb> = { day: P.sky, dawn: P.lilac, dusk: P.magenta, night: P.plum };
const FAR: Record<Light, readonly [Rgb, Rgb]> = { day: [P.azure, P.blue], dawn: [P.violet, P.purple], dusk: [P.purple, P.plum], night: [P.purple, P.plum] };
const NEAR: Record<Light, readonly [Rgb, Rgb]> = { day: [P.green, P.leaf], dawn: [P.forest, P.green], dusk: [P.plum, P.purple], night: [P.ink, P.night] };
const SAND: Record<Light, readonly [Rgb, Rgb]> = { day: [P.amber, P.cream], dawn: [P.oak, P.tan], dusk: [P.wood, P.oak], night: [P.bark, P.wood] };
const SEA: Record<Light, readonly [Rgb, Rgb, Rgb]> = {
  day: [P.azure, P.sky, P.ice], dawn: [P.lilac, P.blush, P.petal], dusk: [P.magenta, P.pink, P.amber], night: [P.night, P.plum, P.purple],
};
const SNOWCAP: Record<Light, readonly [Rgb, Rgb]> = { day: [P.white, P.silver], dawn: [P.petal, P.blush], dusk: [P.blush, P.pink], night: [P.grey, P.slate] };

// How fast each strip goes by, as a share of the ground's speed, and how wide
// the change from one backdrop to the next is on it.
const DIST_PACE = 0.15, FAR_PACE = 0.25, NEAR_PACE = 0.6;
const FAR_HALF = 30, NEAR_HALF = 26;

const saw = (u: number, span: number) => Math.abs(mod(u, span) - span / 2) / (span / 2);
const PEAK = 74;
// The top of the far strip at a point, for each backdrop: hills, a skyline of
// peaks, or, for the harbour, none at all: its sea is a strip of its own.
function farTop(theme: number, far: number) {
  if (theme === 4) return WATER_TOP - (46 + 30 * (1 - saw(far, PEAK)) - 10 * saw(far + 19, 31));
  if (theme === 3) return WATER_TOP;
  return WATER_TOP - (34 + 9 * Math.sin(far / 41) + 5 * Math.sin(far / 17 + 2));
}
// And of the pale ridge behind it: higher hills, higher peaks, low islands.
function distTop(theme: number, d: number) {
  if (theme === 4) return WATER_TOP - (56 + 26 * (1 - saw(d, 97)) - 8 * saw(d + 11, 41));
  if (theme === 3) return WATER_TOP - 30 - Math.max(0, 9 * Math.sin(d / 37) + 5 * Math.sin(d / 13) - 4);
  return WATER_TOP - (47 + 8 * Math.sin(d / 53) + 4 * Math.sin(d / 23 + 1));
}

const sea = tinted(SEA, 0), wave = tinted(SEA, 1), farBody = tinted(FAR, 0), farShade = tinted(FAR, 1), snowLit = tinted(SNOWCAP, 0), snowShade = tinted(SNOWCAP, 1);
const distant = (light: Light) => DIST[light];

export function drawBackdrop(frame: Frame, l: Level) {
  for (let x = 0; x < W; x++) {
    const there = sceneAt(x, DIST_PACE, FAR_HALF), d = l.travel * DIST_PACE + x;
    const ridge = Math.round(lerp(distTop(there.left, d), distTop(there.right, d), there.share));
    // The harbour's sea, with the hills of whatever is beside it running
    // down into it: a place on the strip, where the land ends.
    const here = sceneAt(x, FAR_PACE, FAR_HALF), a = here.left, b = here.right, t = here.share;
    const far = l.travel * FAR_PACE + x, whole = Math.floor(far);
    const harbour = (a === 3 ? 1 - t : 0) + (b === 3 ? t : 0);
    const horizon = Math.round(WATER_TOP - 34 * smooth(harbour));
    const top = Math.round(lerp(farTop(a, far), farTop(b, far), t));
    // The pale ridge, a long way off: as much of it as shows over what is in front.
    paint(frame, x, ridge, Math.min(top, horizon), distant);
    if (harbour > 0) {
      paint(frame, x, horizon, WATER_TOP, sea);
      paint(frame, x, horizon, horizon + 1, wave);
      // Waves, in rows, each a dash long and slow to go by; and a glint here and there.
      for (let row = 0; row < 4; row++) {
        const y = horizon + 5 + row * 7;
        if (y < WATER_TOP - 8 && mod(whole + row * 17 + Math.floor(l.time * (1 + row * 0.5)), 23) < 5 + row) paint(frame, x, y, y + 1, wave);
      }
      if (harbour > 0.9 && mod(whole + Math.floor(l.time * 2), 13) < 3 && mod(whole, 5) < 2) setPixel(frame, x, horizon + 3 + mod(whole, 3) * 7, SEA[columnLight(x)][2]);
    }
    // The far strip: hills, or peaks with their far side in shade and snow on them.
    if (top < WATER_TOP) {
      paint(frame, x, top, WATER_TOP, farBody);
      const peaks = (a === 4 ? 1 - t : 0) + (b === 4 ? t : 0);
      if (peaks > 0.5) {
        // Each peak has a ridge running down from it, a little to the right:
        // what is right of that is out of the light.
        const within = mod(far, PEAK), summit = farTop(4, far - within + PEAK / 2), snowline = WATER_TOP - 62 - [0, 1, 2, 3, 2, 1][mod(whole, 6)];
        const shaded = Math.round(summit + Math.max(0, (within - PEAK / 2) / 0.45));
        const dark = within > PEAK / 2 ? Math.min(WATER_TOP, Math.max(top, Math.min(shaded, top + 44))) : top;
        if (within > PEAK / 2 && dark > top) paint(frame, x, top, dark, farShade);
        if (top < snowline) {
          paint(frame, x, top, snowline, snowLit);
          if (within > PEAK / 2) paint(frame, x, top, Math.min(snowline, dark), snowShade);
        }
      }
    }
    // Boats on the sea, where it is all sea: part of its strip, so they keep their moorings.
    if (harbour > 0) {
      const boat = Math.floor(whole / 46), within = whole - boat * 46;
      if (hash(boat) < 60 && within < 18 && sceneShare(3, boat * 46 + 9 - l.travel * FAR_PACE, FAR_PACE, FAR_HALF) > 0.99) {
        const deck = WATER_TOP - 34 + (Math.sin(l.time * 2 + boat) > 0.3 ? 1 : 0), mast = 9;
        paint(frame, x, deck - 3, deck + 1, light => light === 'night' ? P.ink : within < 2 || within > 15 ? P.bark : P.wood);
        if (within === mast) paint(frame, x, deck - 18, deck - 3, light => light === 'night' ? P.ink : P.bark);
        else if (within >= 2 && within < mast) {
          const sail = hash(boat * 3) < 50;
          paint(frame, x, Math.round(deck - 3 - (within - 1) * 1.6), deck - 3, light => light === 'night' ? P.slate : sail ? P.white : P.blush);
        }
      }
    }
    // The middle strip: what is left of one backdrop, and what there is yet of the next.
    const middle = sceneAt(x, MID_PACE, MID_HALF), first = middle.left, second = middle.right;
    drawMiddle(frame, l, x, first);
    if (second !== first) drawMiddle(frame, l, x, second);
    // The near bank: grass, or at the harbour a low beach, each with the
    // light along its top.
    const bank = sceneAt(x, NEAR_PACE, NEAR_HALF), near = l.travel * NEAR_PACE + x;
    const sandy = (bank.left === 3 ? 1 - bank.share : 0) + (bank.right === 3 ? bank.share : 0);
    const grassy = Math.round((15 + 5 * Math.sin(near / 29) + 3 * Math.sin(near / 11 + 1)) * (1 - sandy));
    const beach = Math.round((9 + 2 * Math.sin(near / 23)) * sandy);
    const banks: ReadonlyArray<readonly [number, Record<Light, readonly [Rgb, Rgb]>]> = [[grassy, NEAR], [beach, SAND]];
    for (const [height, tones] of grassy > beach ? [banks[1], banks[0]] : banks) {
      if (height < 1) continue;
      paint(frame, x, WATER_TOP - height, WATER_TOP, light => tones[light][0]);
      paint(frame, x, WATER_TOP - height, WATER_TOP - height + 1, light => tones[light][1]);
    }
  }
}
