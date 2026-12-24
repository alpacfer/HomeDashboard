// The middle distance: what stands between the far hills and the near bank, and
// tells one backdrop from another. MIDDLES has one drawing for each of THEMES in
// lib/level/world.ts, by its number, and each draws one column of its strip.

import { paint, sceneShare, tinted } from './columns';
import { hash, mod, smooth } from './maths';
import { THEMES, WATER_TOP, type Level } from '@/lib/level/world';
import type { Light } from '@/lib/shared/light';
import { setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

type Middle = (frame: Frame, l: Level, x: number) => void;
const MIDDLES = [drawTown, drawForest, drawCity, drawHarbour, drawFoothills] as const satisfies readonly Middle[] & { length: typeof THEMES };
export function drawMiddle(frame: Frame, l: Level, x: number, theme: number) {
  MIDDLES[theme](frame, l, x);
}

// How fast the strip goes by, as a share of the ground's speed, and how wide
// the change from one backdrop to the next is on it.
export const MID_PACE = 0.4, MID_HALF = 44;

const TOWN: Record<Light, readonly [Rgb, Rgb, Rgb]> = {
  day: [P.lilac, P.ice, P.violet], dawn: [P.purple, P.cream, P.plum], dusk: [P.wine, P.amber, P.plum], night: [P.night, P.yellow, P.ink],
};
const PINE: Record<Light, readonly [Rgb, Rgb]> = { day: [P.forest, P.green], dawn: [P.plum, P.purple], dusk: [P.plum, P.wine], night: [P.ink, P.night] };
const RUSSET: Record<Light, readonly [Rgb, Rgb]> = { day: [P.orange, P.amber], dawn: [P.wine, P.magenta], dusk: [P.wine, P.red], night: [P.night, P.plum] };
const wall = tinted(TOWN, 0), lit = tinted(TOWN, 1), roofing = tinted(TOWN, 2);
const pineLit = tinted(PINE, 1), pineDark = tinted(PINE, 0), russetLit = tinted(RUSSET, 1), russetDark = tinted(RUSSET, 0);

// How much of its height something in the middle distance stands to, by how
// much of its own backdrop there is where it stands: all of it at home, less
// toward the edge of town, and nothing at all once it would be a stub.
const stature = (share: number) => {
  const w = smooth(Math.max(0, Math.min(1, (share - 0.3) / 0.55)));
  return w < 0.25 ? 0 : w;
};

// The lot each backdrop was last asked about: its number, how far into it the
// column is, what its number makes of it, how tall it stands, and when.
const lots: number[][] = Array.from({ length: THEMES }, () => [NaN, 0, 0, 0, NaN]);

// One column of the middle strip of one backdrop. Everything on it is a lot
// `wide` across, and a lot is one thing or nothing, so a house is the same
// house for as long as it is on screen: it is as tall as its own place on the
// strip says, never as tall as the column it is passing.
function lotOf(l: Level, theme: number, x: number, wide: number, salt: number) {
  const crawl = l.travel * MID_PACE, street = Math.floor(crawl) + x;
// A lot is the same lot for every column of it: worked out at its first.
  const block = Math.floor(street / wide), kept = lots[theme];
  if (kept[0] !== block || kept[4] !== crawl) {
    kept[0] = block;
    kept[2] = hash(block + salt);
    kept[3] = stature(sceneShare(theme, block * wide + wide / 2 - crawl, MID_PACE, MID_HALF));
    kept[4] = crawl;
  }
  kept[1] = street - block * wide;
  return kept;
}

// A town of lots fourteen wide: some are empty, most are a house under a
// gable, a stepped gable or a flat roof with a chimney, and now and then
// one is the church.
function drawTown(frame: Frame, l: Level, x: number) {
  const [block, within, lot, weight] = lotOf(l, 0, x, 14, 0);
  if (!weight || within >= 12) return;
  if (lot >= 60 && lot < 66) {
    if (within < 3 || within > 8) return;
    const top = Math.round(WATER_TOP - 40 * weight), spire = within === 5 || within === 6 ? 12 : within === 4 || within === 7 ? 5 : 0;
    paint(frame, x, top, WATER_TOP, wall);
    if (spire) paint(frame, x, top - Math.round(spire * weight), top, roofing);
    if ((within === 5 || within === 6) && weight > 0.7) paint(frame, x, top + 5, top + 9, lit);
    return;
  }
  if (lot >= 60) return;
  const kind = lot % 3, top = Math.round(WATER_TOP - (18 + (lot % 24)) * weight);
  paint(frame, x, top, WATER_TOP, wall);
  if (kind === 0) paint(frame, x, top - Math.round((5 - Math.floor(Math.abs(within - 5.5))) * weight), top + 1, roofing);
  else if (kind === 1) paint(frame, x, top - Math.round((within < 2 || within > 9 ? 0 : within < 4 || within > 7 ? 3 : 6) * weight), top, wall);
  else paint(frame, x, top, top + 1, roofing);
  if ((within === 2 || within === 3 || within === 8 || within === 9) && weight > 0.6) {
    for (let y = top + 4, row = 0; y < WATER_TOP - 14; y += 7, row++) if (hash(block * 7 + row * 3 + (within > 5 ? 1 : 0)) < 62) paint(frame, x, y, y + 3, lit);
  }
  // A chimney on the flat roofs, and what comes out of it.
  if (kind === 2 && (within === 8 || within === 9) && weight > 0.8) {
    paint(frame, x, top - 4, top, wall);
    for (let puff = 0; puff < 3; puff++) {
      const age = mod(l.time * 0.5 + puff / 3 + lot / 7, 1);
      if (within === 8) setPixel(frame, x + Math.round(age * 6), top - 6 - Math.round(age * 14), age < 0.5 ? P.silver : P.grey);
    }
  }
}

// A forest: pines ten apart, as tall as their lot says, and among them a
// round tree that has turned.
function drawForest(frame: Frame, l: Level, x: number) {
  const [, within, lot, weight] = lotOf(l, 1, x, 10, 500);
  if (!weight || lot >= 80) return;
  if (lot % 5 === 0) {
    const tall = (17 + (lot % 9)) * weight, across = (within - 4.5) / 5;
    if (within === 4 || within === 5) paint(frame, x, Math.round(WATER_TOP - tall * 0.5), WATER_TOP, pineDark);
    if (Math.abs(across) >= 1) return;
    const half = tall * 0.36 * Math.sqrt(1 - across * across), middle = WATER_TOP - tall * 0.64;
    paint(frame, x, Math.round(middle - half), Math.round(middle + half), within < 4 ? russetLit : russetDark);
    return;
  }
  const tall = (20 + (lot % 26) - Math.abs(within - 5) * 3) * weight;
  if (tall > 0) paint(frame, x, Math.round(WATER_TOP - tall), WATER_TOP, within < 5 ? pineLit : pineDark);
}

// A city: towers, some with their shoulders set back, their far side in
// shade, lit windows that come and go, and an aerial here and there.
function drawCity(frame: Frame, l: Level, x: number) {
  const [block, within, lot, weight] = lotOf(l, 2, x, 17, 900);
  if (!weight || lot >= 85 || within >= 15) return;
  const roof = Math.round(WATER_TOP - (30 + (lot % 38)) * weight);
  const top = lot % 3 === 0 && (within < 3 || within > 11) ? roof + Math.round(9 * weight) : roof;
  paint(frame, x, top, WATER_TOP, within >= 13 ? roofing : wall);
  if (lot % 4 === 0 && within === 7) {
    paint(frame, x, roof - 7, roof, wall);
    if (Math.floor(l.time * 1.5 + lot) % 2) setPixel(frame, x, roof - 8, P.red);
  }
  if (within < 12 && within % 4 !== 0 && within % 4 !== 3 && weight > 0.6) {
    const pane = within >> 2;
    for (let y = top + 3, row = 0; y < WATER_TOP - 12; y += 5, row++) {
      const phase = Math.floor(l.time / 3 + hash(block * 5 + row) / 25);
      if (hash(block * 11 + row * 7 + pane + phase * 17) < 70) paint(frame, x, y, y + 2, lit);
    }
  }
}

// A harbour: a crane, a lighthouse, a warehouse, the masts of what is
// moored, each on a lot of its own along the quay.
function drawHarbour(frame: Frame, l: Level, x: number) {
  const [, within, lot, weight] = lotOf(l, 3, x, 46, 1300);
  if (!weight || lot >= 80) return;
  const kind = lot % 4, up = (tall: number) => Math.round(WATER_TOP - tall * weight);
  if (kind === 0) {
    if (within >= 18 && within < 22) paint(frame, x, up(40), WATER_TOP, wall);
    if (within >= 8 && within < 36) paint(frame, x, up(40), up(40) + 2, wall);
    if (within >= 16 && within < 24) paint(frame, x, up(40) - 4, up(40), roofing);
    if (within >= 8 && within < 12) paint(frame, x, up(40) + 2, up(40) + 6, roofing);
    if (within === 33) paint(frame, x, up(40) + 2, up(40) + 13, roofing);
    if (within >= 32 && within < 35) paint(frame, x, up(40) + 13, up(40) + 16, wall);
  } else if (kind === 1) {
    const taper = within === 19 || within === 26 ? 14 : 0;
    if (within >= 19 && within < 27) paint(frame, x, up(42) + 6 + taper, WATER_TOP, within >= 24 ? roofing : wall);
    if (within >= 18 && within < 28) paint(frame, x, up(42) + 2, up(42) + 6, lit);
    if (within >= 19 && within < 27) paint(frame, x, up(42) - Math.round((4 - Math.abs(within - 22.5)) * 0.8), up(42) + 2, roofing);
  } else if (kind === 2) {
    if (within < 6 || within >= 38) return;
    paint(frame, x, up(15), WATER_TOP, wall);
    paint(frame, x, up(15) - Math.round((8 - Math.abs(within - 21.5) / 2) * weight * 0.7), up(15) + 1, roofing);
    if (within >= 18 && within < 26 && weight > 0.7) paint(frame, x, up(15) + 5, WATER_TOP, roofing);
  } else {
    // A ship tied up: a long hull, three masts, sails furled along the
    // middle one, and a pennant at its head.
    if (within >= 4 && within < 37) paint(frame, x, up(within < 7 || within > 33 ? 7 : 5), WATER_TOP, wall);
    for (const [mast, tall] of [[10, 25], [20, 34], [30, 22]] as const) if (within === mast) paint(frame, x, up(tall), WATER_TOP, roofing);
    if (within >= 14 && within < 27) paint(frame, x, up(22), up(22) + 2, wall);
    if (within > 20 && within < 24 && weight > 0.7) paint(frame, x, up(34), up(34) + 2, lit);
  }
}

// Under the mountains: a few short pines, and a cabin with its stove lit.
function drawFoothills(frame: Frame, l: Level, x: number) {
  const [, within, lot, weight] = lotOf(l, 4, x, 12, 1700);
  if (!weight) return;
  if (lot >= 50 && lot < 58) {
    if (within < 1 || within > 10) return;
    const top = Math.round(WATER_TOP - 22 * weight);
    paint(frame, x, top, WATER_TOP, wall);
    paint(frame, x, top - Math.round((5 - Math.abs(within - 5.5)) * weight), top + 1, roofing);
    if ((within === 4 || within === 5) && weight > 0.7) paint(frame, x, top + 3, top + 6, lit);
    if (within === 8 && weight > 0.8) for (let puff = 0; puff < 3; puff++) {
      const age = mod(l.time * 0.4 + puff / 3 + lot / 7, 1);
      setPixel(frame, x + Math.round(age * 5), top - 6 - Math.round(age * 12), age < 0.5 ? P.silver : P.grey);
    }
    return;
  }
  if (lot >= 50) return;
  const tall = (26 + (lot % 14) - Math.abs(within - 5) * 3.4) * weight;
  if (tall > 14 * weight) paint(frame, x, Math.round(WATER_TOP - tall), WATER_TOP, within < 5 ? pineLit : pineDark);
}
