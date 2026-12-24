// The fox's moves: over things, up ledges, riding, ducking, sliding, dashing.
// Each is drawn on the standing fox's grid (fox.ts), or says where it is put
// instead. Which one is on screen when is decided where she is drawn.

import { sprite } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';
import { drawn, FOX, FOX_LEGEND, HEAD, placed } from './fox';

const P = PALETTE;

// ---------- over things and up them ----------

// Leaving the ground: stretched out, paws thrown up ahead, legs straight behind.
export const HERO_LAUNCH = drawn(placed(HEAD), placed([
  '...ssssssss..cc.',
  '.sssSsssssssoo..',
  's...oooooooo....',
  's...ooocccoo....',
  '....ooocccoo....',
  '....ooocccoo....',
  'c...oooccco.....',
  'oo..ooooooo.....',
  '.oooooo.oo......',
  '...oo..oo.......',
  '..ff..ff........',
], 0, 11));

// Pitched forward, head first and paws reaching: how a vault begins, and how
// she goes down into a dash. Seventeen rows, her head a pixel further on.
const DIVE = [
  ...HEAD.slice(0, 9).map(line => '.......' + line),
  '.....ssssssoooccccccc..',
  '...ssSsoooooooccccoo...',
  '..s.oooooooocccc.ooc...',
  '...ooooooooccc....c....',
  '.cooooooooo............',
  'ccoooo..ooo............',
  '.o..oo....oo...........',
  '....ff.....ff..........',
];
export const HERO_DIVE = drawn(placed(DIVE, -6, 5));
// Over the top on her paws: flat out with her legs behind her and her paws
// down ahead of her on the thing, and then let go, with her knees pulled
// through under her. Fifteen rows; the paws and then the feet are the lowest
// thing in the drawing, and what the vault's arc puts on the obstacle.
const KONG_HEAD = HEAD.slice(0, 8).map(line => '..........' + line);
export const HERO_KONG = [
  drawn(placed([
    ...KONG_HEAD,
    '...ss.ssss..ooooocccccccc.',
    '.ccoo.....ssSssccccccc....',
    '..ooooooooooooooccccc.....',
    'ff.oooooooooooccccoo......',
    '.ff...............ooo.....',
    '...................ooo....',
    '....................cc....',
  ], -8, 7)),
  drawn(placed([
    ...KONG_HEAD,
    '.....ss.sss.ooooocccccccc.',
    '......cc..ssSssccccccc....',
    '......cooooooooooccc......',
    '.......oooooooooccc.......',
    '.........ooo.ooooo........',
    '..........ooo..ooo........',
    '...........ff...ff........',
  ], -8, 7)),
] as const;
// Coming off it: her legs swung through in front of her, reaching for the
// ground. Eighteen rows. It is how she goes into a slide and gets up out of a
// dash as well.
export const HERO_THROUGH = drawn(placed(HEAD, 0, 4), placed([
  '..sssssssss.....',
  'ss.sSooooooo....',
  's...ooocccooo...',
  'c...ooocccoooo..',
  'co..oooccc.ooof.',
  '.oooooooo...of..',
  '..ooo...........',
], 0, 15));
export const VAULT_HEIGHT = 15;

// Up a ledge too high to jump onto. Each drawing is placed from the ledge's
// corner, not from her feet, so her paws stay where they took hold: `dx` is
// how far left of the wall's face her middle is, `drop` how far below its top
// her feet are. She hangs with her chin over the edge and her feet on the
// wall, swings once, pulls up until her paws are at her chest, presses up over
// them with a knee on the top, and is on it.
const HANG_ROWS = [
  ...HEAD.slice(0, 10),
  '....occccccooc..',
  '...ssssssssoo...',
  '.sssSsssssss....',
  'ss..ooooooo.....',
];
export const HERO_CLIMB = [
  { dx: 5, drop: 11, art: drawn(placed([
    ...HANG_ROWS,
    '....ooocccoo....',
    '....ooocccoo....',
    '.c..ooocccoo....',
    'cco.oooccco.....',
    'oooooooooooo....',
    '.....ooo.ooof...',
    '......oof.......',
  ])) },
  { dx: 5, drop: 11, art: drawn(placed([
    ...HANG_ROWS,
    '....ooocccoo....',
    '....ooocccoo....',
    '....ooocccoo....',
    '.c..oooccco.....',
    'ccooooooooooo...',
    'oo...ooo.ooof...',
    '......oof.......',
  ])) },
  { dx: 4, drop: 7, art: drawn(placed(HEAD), placed([
    '...ssssssss.....',
    '.sssSsssssss....',
    'ss..oooooooooo..',
    '....ooocccoooc..',
    '....ooocccoo....',
    '.c..ooocccoo....',
    'cco.oooccco.....',
    'ooooooooooo.....',
    '.....oo..oo.....',
    '.....oo..oof....',
    '....fff.........',
  ], 0, 11)) },
  { dx: 2, drop: 3, art: drawn(placed(HEAD, 1, 0), placed([
    '....ssssssss....',
    '..sssSsssssss...',
    '.ss..oooooooo...',
    '.....ooocccooo..',
    '.c...ooocccooo..',
    'cco..oooccc.oo..',
    'ooo.ooooccc.oc..',
    '.ooooooooooooff.',
    '..o..oo.........',
    '.....oo.........',
    '....fff.........',
  ], 0, 11)) },
] as const;

// ---------- riding, and getting down low ----------

// Surfing a bus: crouched two rows lower, knees bent and feet planted wide,
// a paw out ahead and one behind for balance, the tail flying; the scarf
// streams straight back in the wind, high on one frame and low on the other.
const CROUCHED = ['.'.repeat(16), '.'.repeat(16), ...FOX.slice(0, 11)];
const SURF_LEGS = ['....oooccccoo...', 'cc.ooooooooo....', '.ooo.ooooo......', '...ooo...ooo....', '..oo.......oo...', '.fff.......fff..'];
export const HERO_SURF = [
  sprite([...CROUCHED, '..sssssSssss....', 'sss..ooooooo.ooc', 'cooooooccccoo...', ...SURF_LEGS], FOX_LEGEND, P.ink),
  sprite([...CROUCHED, 'sssssssSssss....', '.....oooooooooc.', 'cooooooccccoo...', ...SURF_LEGS], FOX_LEGEND, P.ink),
] as const;
// Sitting, tucked up: in a mine cart, on a chairlift, under a low pipe.
export const HERO_CART = sprite([
  '..oOOo....oO....',
  '..oOooooooOo....',
  '..ooooooooooo...',
  '.oooooooooooo...',
  '.oooooooooeooo..',
  '.ooooooooccccoon',
  '.ooooooocccccccc',
  '..ooooooccccccc.',
  'ss.sssSssssss...',
  '.cooooooccoo....',
  '.ccooooccccoo...',
  '..ooooooocccoo..',
  '...oooooo...oo..',
  '....fff....fff..',
], FOX_LEGEND, P.ink);
// Ducking on a bus roof: flat to it, ears laid back, paws down, ten rows and
// its outline, which is under anything she dashes under.
export const HERO_DUCK = sprite([
  '..oOOoo.........',
  '..ooooooooooo...',
  '.oooooooooooo...',
  '.oooooooooeooo..',
  '.oooooooooeoooon',
  '.ooooooocccccccc',
  'ss.sssSsscccccc.',
  'cooooooooccco...',
  'ccooooooooooocc.',
  '..ff..ff....ff..',
], FOX_LEGEND, P.ink);
export const DUCK_HEIGHT = 10;

// ---------- springing, landing and turning over ----------

// Gathered to spring, and squashed as she lands: her head three pixels lower,
// knees bent, feet apart.
export const HERO_CROUCH = sprite([
  '', '', '',
  ...FOX.slice(0, 12),
  'ss.ooooooooo....',
  '.cooooccccooo...',
  'ccooooccccooo...',
  'ooooooooooooo...',
  '..ooooo.oooo....',
  '.ffff...ffff....',
], FOX_LEGEND, P.ink);
// Curled up for a somersault, turned a quarter at a time.
const BALL = [
  '....oooooo....',
  '..oOooooOooo..',
  '.oOoooooooOoo.',
  '.ooooooooeooo.',
  'oooooooooeooon',
  'oooooocccccccc',
  'ooooocccccccc.',
  'ooooccccccccoo',
  'sssssssssssooo',
  'oooSsoooooooo.',
  '.cccoooooffoo.',
  '.ccooooooffoo.',
  '..ccoooooooo..',
  '....oooooo....',
];
const turned = (rows: readonly string[]) => rows.map((_, y) => rows.map(line => line[y]).reverse().join(''));
export const HERO_BALL = [BALL, turned(BALL), turned(turned(BALL)), turned(turned(turned(BALL)))].map(rows => sprite(rows, FOX_LEGEND, P.ink));
export const BALL_SIZE = 14;
// Where the raised paws are, from the grid's top-left.
export const HERO_PAWS = [6, -4] as const;

// ---------- low and fast ----------

// Sliding: on her back with her feet out in front, her head where it always
// is. Thirteen pixels tall, which goes under a sign she cannot run under.
export const HERO_SLIDE = sprite([
  ...FOX.slice(0, 9),
  '...ooocccccccsss..........',
  '....occccccsssoooccooo..ff',
  '.co.......sooooccccoooooff',
  '..coooooooooooooooooo.....',
], FOX_LEGEND, P.ink);
export const SLIDE_HEIGHT = 13;

// Dashing: low and stretched out, head first, the scarf and tail streaming
// and her legs out behind. As low as the slide, and facing the way she goes.
const DASH_ROWS = [
  ...FOX.slice(0, 8).map(line => '..........' + line),
  '...ss.ssss..ooooocccccccc.',
  '.ccoo.....ssSssccccccc....',
  '..ooooooooooooooccccc.....',
  'ff.ooooooooooccccooo......',
  '.ff.......oo......off.....',
];
export const HERO_DASH = sprite(DASH_ROWS, FOX_LEGEND, P.ink);
export const DASH_HEIGHT = 13;
// Where she was a moment ago, in one flat colour: what a dash leaves behind.
export const DASH_GHOST = sprite(DASH_ROWS, Object.fromEntries(Object.keys(FOX_LEGEND).map(key => [key, P.lilac])));
