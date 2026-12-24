// The fox: how she is drawn, standing, in the air and running. Her other moves
// are in fox-moves.ts and what she wears in clothes.ts, both on this grid.

import { sprite } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';

const P = PALETTE;

// ---------- her grid, and how a pose is put on it ----------

// The level's own character, seen from the side and facing the way she runs:
// a fox on two legs in a blue scarf. Home TV's head-half-her-height proportions,
// one outline, a dot for the one eye a profile shows. o her coat, O the inside
// of her ears, c cream, e the eye, n the nose, s the scarf, S its knot, f feet.
export const FOX_LEGEND = { o: P.orange, O: P.wine, c: P.cream, e: P.ink, n: P.ink, s: P.azure, S: P.blue, f: P.bark };
export const FOX = [
  '...oo.....oo....',
  '..oOoo...oOoo...',
  '..oOooo.ooOoo...',
  '..ooooooooooo...',
  '.oooooooooooo...',
  '.oooooooooeooo..',
  '.oooooooooeoooon',
  '.ooooooocccccccc',
  '..ooooocccccccc.',
  '...oooccccccc...',
  '....occcccc.....',
  '...ssssssss.....',
  '.sssSsssssss....',
  'ss..ooooooo.....',
  '....ooocccoo....',
  '.c..ooocccoo....',
  'cco.ooocccoo....',
  'ooo.oooccco.....',
  '.oooooooooo.....',
  '..o..oo..oo.....',
  '.....oo..oo.....',
  '....fff.fff.....',
];
// 16 wide and 22 tall before the outline; every pose is placed by that grid.
export const HERO_WIDTH = 16;
export const HERO_HEIGHT = 22;

type Edits = ReadonlyArray<readonly [number, number, string]>;
// A whole row replaced, as the edits the sprite builder takes.
const row = (y: number, text: string): Edits => [...text.padEnd(HERO_WIDTH, '.')].map((ch, x) => [x, y, ch] as const);
const fox = (...edits: Edits[]) => sprite(FOX, FOX_LEGEND, P.ink, edits.flat());
// Rows set down somewhere other than the grid's corner. Every pose below is
// placed on the standing fox's grid, feet on row 21 and her middle at column
// 8, so the drawing code puts all of them down at the same corner and a pose
// that is lower, longer or hung from a ledge carries its own offset.
export const placed = (rows: readonly string[], dx = 0, dy = 0): Edits => rows.flatMap((line, y) => [...line].flatMap((ch, x) => ch === '.' ? [] : [[x + dx, y + dy, ch] as const]));
export const drawn = (...parts: Edits[]) => sprite([], FOX_LEGEND, P.ink, parts.flat());
export const HEAD = FOX.slice(0, 11);
// Her eye shut, wherever her head has been put.
const shut = (dx = 0, dy = 0): Edits => [[10 + dx, 5 + dy, 'o'], [9 + dx, 6 + dy, 'e'], [11 + dx, 6 + dy, 'e']];

// ---------- standing, waiting and in the air ----------

// Both paws straight up between her ears: what she hangs from a wire by, and
// what holds an umbrella or a bunch of balloons.
const PAWS_UP: Edits = [[6, -4, 'c'], [7, -4, 'c'], ...[-3, -2, -1, 0, 1].flatMap(y => [[6, y, 'o'], [7, y, 'o']] as const), [7, 2, 'o']];

export const HERO = {
  stand: fox(),
  // In the air: legs tucked forward, the tail streaming.
  jump: fox(row(14, '....ooocccooo'), row(15, '....ooocccoo'), row(16, 'c...ooocccoo'), row(17, 'ooo.oooccco'), row(18, '.ooooooooooo'), row(19, '.....oo...oof'), row(20, '....oof'), row(21, '')),
  up: fox(PAWS_UP),
  // Going up: a paw reaching ahead, legs tucked, the tail down behind.
  rise: fox(
    row(12, '.sssSsssssss.cc'), row(13, 's...oooooooooc'), row(14, 's...ooocccoo'), row(15, '....ooocccoo'), row(16, 'c...ooocccoo'),
    row(17, 'oo..oooccco'), row(18, '.ooooooooooo'), row(19, '....ooo.ooof'), row(20, '.....ff'), row(21, ''),
  ),
  // Coming down: legs reaching for the ground, the tail and scarf up behind.
  fall: fox(
    row(11, 'ss.ssssssss'), row(12, '.ssssSsssssss'), row(13, 'c...oooooooocc'), row(14, 'co..ooocccooo'), row(15, '.oo.ooocccoo'),
    row(16, '..ooooocccoo'), row(17, '....oooccco'), row(18, '....oooooooo'), row(19, '....oo...oo'), row(20, '...oo.....oo'), row(21, '...ff......ff'),
  ),
  // The same a moment later, for a long way down: the scarf and the tail whip.
  drop: fox(
    row(11, 's..ssssssss'), row(12, 'sssssSsssssss'), row(13, '.c..oooooooocc'), row(14, 'cco.ooocccooo'), row(15, '.oo.ooocccoo'),
    row(16, '..ooooocccoo'), row(17, '....oooccco'), row(18, '....oooooooo'), row(19, '...ooo...oo'), row(20, '...oo.....oo'), row(21, '..ff.......ff'),
  ),
} as const;

// Waiting at a stop for a late bus: standing, and tapping her front foot.
export const HERO_WAIT = [
  fox(),
  fox(row(20, '.....oo..off'), row(21, '....fff')),
] as const;

// ---------- the run ----------

// Four drawings to a step, and two steps to the cycle: she pushes off, is in
// the air with her legs apart, lands on the front foot, and gathers with her
// legs under her and her head a pixel lower. `lift` is how far off the ground
// the whole of her is on that frame, which is the bob in her run. Her arm
// leads on one step and trails on the other, and her tail and the end of her
// scarf follow her up and down a frame late.
const RUN_PUSH = [
  '...ssssssss.....',
  '.sssSsssssss....',
  's...ooooooo.....',
  '....ooocccoo....',
  '.c..ooocccooo...',
  'cco.ooocccoo....',
  'ooo.oooccco.....',
  '.oooooooooo.....',
  '....oo..ooo.....',
  '...oo....oof....',
  '..ff............',
];
const RUN_FLIGHT = [
  '...ssssssss.....',
  'ssssSsssssss....',
  '....ooooooo.....',
  'c...ooocccooo...',
  'co..ooocccoo....',
  '.oo.ooocccoo....',
  '..oooooccco.....',
  '....ooooooo.....',
  '....oo....oo....',
  '...oo......oo...',
  '..ff.......fff..',
];
const RUN_LAND = [
  '...ssssssss.....',
  '.sssSsssssss....',
  's...ooooooo.....',
  '....ooocccoo....',
  'c...ooocccoo....',
  'cco.ooocccoo....',
  '.oo.oooccco.....',
  '..ooooooooo.....',
  '....ooo..oo.....',
  '..foo....oo.....',
  '.........fff....',
];
// Ten rows, not eleven: her head and scarf sit a pixel lower over them.
const RUN_PASS = [
  '...ssssssss.....',
  '.sssSsssssss....',
  'ss..ooooooo.....',
  's...ooocccoo....',
  '.c..ooocccoo....',
  'cco.oooccco.....',
  'ooooooooooo.....',
  '.....oooo.......',
  '.....oo.oof.....',
  '.....fff........',
];
// The other step: the arm that led now trails.
const trailing = (rows: readonly string[]) => rows.map(line => line.replace('ooocccooo', 'ooocccoo.').replace(/^(.{3})\.ooocccoo/, '$1oooocccoo'));
const step = (body: readonly string[], lift: number) => {
  const head = 22 - 11 - body.length, parts = [placed(HEAD, 0, head), placed(body, 0, 22 - body.length)];
  return { art: drawn(...parts), blink: drawn(...parts, shut(0, head)), lift };
};
/** The run, a drawing for every `RUN_STEP` pixels she covers. */
export const HERO_RUN = [
  step(RUN_PUSH, 0), step(RUN_FLIGHT, 1), step(RUN_LAND, 0), step(RUN_PASS, 0),
  step(trailing(RUN_PUSH), 0), step(trailing(RUN_FLIGHT), 1), step(trailing(RUN_LAND), 0), step(trailing(RUN_PASS), 0),
] as const;
export const RUN_STEP = 4;
