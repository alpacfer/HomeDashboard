// Everything Home TV draws that is not a shape: the palette, Ramona, the
// weather icons and the props. Ramona is an EarthBound-style overworld sprite:
// a head half her height, dots for eyes, and one outline added around her fill
// (lib/shared/pixel.ts). See docs/HOME_TV.md.

import type { ConditionKind } from '@/lib/data/weather';
import { hexToRgb, sprite, type Rgb, type Sprite } from './pixel';

// Ramps rather than single colours: a shadow, a base and a light for each
// material, which is what lets a few pixels read as a rounded thing. Every
// colour on screen is one of these; a colour that is not here is not drawn.
export const PALETTE = {
  ink: hexToRgb('#1b1630'), night: hexToRgb('#2d2347'), plum: hexToRgb('#3d2b5e'), purple: hexToRgb('#5a3f86'),
  violet: hexToRgb('#7e5bb0'), lilac: hexToRgb('#a98ad6'),
  wine: hexToRgb('#7a1f5c'), magenta: hexToRgb('#c2337f'), pink: hexToRgb('#ff5aa5'), blush: hexToRgb('#ff9ccb'), petal: hexToRgb('#ffd3e6'),
  red: hexToRgb('#e8475a'), orange: hexToRgb('#ff8a4c'), amber: hexToRgb('#ffb25c'), yellow: hexToRgb('#ffd65c'), cream: hexToRgb('#fff0a8'),
  forest: hexToRgb('#1f5e4e'), green: hexToRgb('#2f8a5e'), leaf: hexToRgb('#5cc46c'), lime: hexToRgb('#a6e87c'),
  navy: hexToRgb('#1e2f6b'), blue: hexToRgb('#2d5bb5'), azure: hexToRgb('#4f9cf0'), sky: hexToRgb('#8fd3ff'), ice: hexToRgb('#d6f3ff'),
  tan: hexToRgb('#f2a77c'), skin: hexToRgb('#ffcfa3'),
  bark: hexToRgb('#5c3a2e'), wood: hexToRgb('#8a5a3c'), oak: hexToRgb('#c08552'),
  slate: hexToRgb('#5d5875'), grey: hexToRgb('#9792ad'), silver: hexToRgb('#d7d3e6'), white: hexToRgb('#fff8f0'),
} as const satisfies Record<string, Rgb>;

export type Colour = keyof typeof PALETTE;

// The street's lit surfaces use RGB555, with the original palette above for
// the instruments. The low bits stay clear even in fog and at night.
const channel = (n: number) => Math.min(255, Math.max(0, n + 4)) & 248;
export function streetColour(r: number, g: number, b: number) {
  return (0xff000000 | channel(b) << 16 | channel(g) << 8 | channel(r)) >>> 0;
}
const P = PALETTE;

// ---------- Ramona ----------

// h hair, H its shade, L its shine, s skin, S skin in shadow, r cheeks,
// e eyes, m mouth, j jacket, J its shade, c and q the stripes, a and Q their
// shades, o the bag strap, d skirt, f legs, b boots, B their shine, g the bag,
// p the star on it.
const RAMONA_LEGEND = {
  h: P.pink, H: P.magenta, L: P.petal, s: P.skin, S: P.tan, r: P.blush, e: P.ink, m: P.wine,
  j: P.navy, J: P.ink, c: P.sky, a: P.azure, q: P.pink, Q: P.magenta, o: P.forest,
  d: P.blue, f: P.magenta, b: P.slate, B: P.grey, g: P.green, p: P.pink,
};
const RAMONA = [
  '....h...h...h.',
  '...hh..hh..hH.',
  '..hhhhhhhhhhH.',
  '.hhLLhhhhhhhhH',
  'hhLhhhhhhhhhhH',
  'hhhhhhhhhhhhHH',
  'hhhhhhhhhhhhHH',
  'hhhsshhhsshhHH',
  'hsssssssssssSH',
  'hsssessssessSH',
  'hsssessssessSH',
  'hsrrssssssrrSH',
  'hHssssmmssssHH',
  '.hHSssssssSHH.',
  '..jjjjjjjjjJ..',
  '.jjjojjjjjjjJ.',
  '.ccccocccccca.',
  '.qqqqqoqqqqqQ.',
  'sjjjjjjojjjJJs',
  '.dddddddodggg.',
  '...ff....fgpg.',
  '...bB....bggg.',
  '..bbb....bbb..',
];
// 14 wide and 23 tall before the outline; every pose is placed by that grid.
export const RAMONA_WIDTH = 14;
export const RAMONA_HEIGHT = 23;

type Edits = ReadonlyArray<readonly [number, number, string]>;
const pose = (edits: Edits = []) => sprite(RAMONA, RAMONA_LEGEND, P.ink, edits);
// Eyes closed: the top of each dot goes, the bottom stays as the lid.
const BLINK: Edits = [[4, 9, 's'], [9, 9, 's']];
const WAVE_ARM: Edits = [
  [13, 18, '.'], [13, 15, 'j'], [14, 14, 'j'], [14, 13, 'j'], [15, 12, 's'], [15, 11, 's'], [16, 11, 's'], [16, 10, 's'], [14, 12, 's'],
];
const WAVE_ARM_LOW: Edits = [
  [13, 18, '.'], [13, 15, 'j'], [14, 14, 'j'], [15, 13, 'j'], [16, 12, 's'], [17, 12, 's'], [17, 11, 's'], [16, 13, 's'],
];
const POINT_ARM: Edits = [
  [0, 18, '.'], [0, 15, 'j'], [-1, 14, 'j'], [-2, 13, 'j'], [-3, 12, 's'], [-3, 11, 's'], [-4, 11, 's'],
];
const RUN_ARMS: Edits = [[0, 18, '.'], [13, 18, '.'], [0, 16, 'j'], [-1, 17, 's'], [13, 16, 'j'], [14, 15, 's']];
const RUN_ARMS_SWAP: Edits = [[0, 18, '.'], [13, 18, '.'], [0, 16, 'j'], [-1, 15, 's'], [13, 16, 'j'], [14, 17, 's']];

const POSE_EDITS = {
  idle: [],
  blink: BLINK,
  wave: WAVE_ARM,
  waveLow: WAVE_ARM_LOW,
  point: POINT_ARM,
  pointBlink: [...POINT_ARM, ...BLINK],
  runA: [...RUN_ARMS, [2, 22, '.'], [3, 22, '.'], [4, 22, '.'], [2, 21, 'b']],
  runB: [...RUN_ARMS_SWAP, [9, 22, '.'], [10, 22, '.'], [11, 22, '.'], [8, 21, 'b']],
} satisfies Record<string, Edits>;
// Talking: the two-pixel smile narrows to a little "o" and back. One pixel is
// all a face this size can take; a dark open mouth read as a wound.
const MOUTH_OPEN: Edits = [[7, 12, 's']];

const poses = (extra: Edits) => Object.fromEntries(Object.entries(POSE_EDITS).map(([name, edits]) => [name, pose([...edits, ...extra])])) as Record<keyof typeof POSE_EDITS, Sprite>;
export const RAMONA_POSES = poses([]);
// Every pose again with her mouth open, swapped in while she is talking.
export const RAMONA_TALKING = poses(MOUTH_OPEN);
export type RamonaPose = keyof typeof RAMONA_POSES;
// Where the pointer is held in the point pose, from the grid's top-left.
export const POINT_HAND = [-4, 10] as const;

// ---------- icons ----------

// y sun, o its rays, Y its glow, w cloud, g cloud shade, s rain, l fog, m moon.
const ICON_LEGEND = { y: P.yellow, o: P.orange, Y: P.cream, w: P.white, g: P.silver, s: P.azure, l: P.lilac, m: P.cream };

// 7 x 6, one per condition, for the hour and week cells.
const ICON_ROWS: Record<'sun' | 'moon' | 'partly' | 'cloud' | 'rain' | 'snow' | 'fog', string[]> = {
  sun: ['o.oyo.o', '..yYy..', 'oyYYyyo', '.yyyyy.', '..yyy..', 'o..o..o'],
  moon: ['..mmm..', '.mm..Y.', 'mm.....', 'mm...Y.', '.mm....', '..mmm..'],
  partly: ['o.y....', '.yyyw..', 'yyYwww.', '.wwwwww', 'wwwwwww', '.ggggg.'],
  cloud: ['.......', '..ww...', '.wwwww.', 'wwwwwww', 'wwwwwwg', '.ggggg.'],
  rain: ['..ww...', '.wwwww.', 'wwwwwwg', '.ggggg.', '.s.s.s.', 's.s.s..'],
  snow: ['..ww...', '.wwwww.', 'wwwwwwg', '.ggggg.', '.w.w.w.', 'w.w.w..'],
  fog: ['lllll..', '.......', '.llllll', '.......', 'lllll..', '.......'],
};
export type IconName = keyof typeof ICON_ROWS;
export const ICONS = Object.fromEntries(Object.entries(ICON_ROWS).map(([name, rows]) => [name, sprite(rows, ICON_LEGEND)])) as Record<IconName, Sprite>;

export function conditionIcon(kind: ConditionKind | null, night = false): IconName {
  switch (kind) {
    case 'clear': return night ? 'moon' : 'sun';
    case 'partly': return night ? 'moon' : 'partly';
    case 'fog': return 'fog';
    case 'drizzle': case 'rain': case 'heavy-rain': return 'rain';
    case 'sleet': case 'snow': return 'snow';
    default: return 'cloud';
  }
}

// ---------- props ----------

// Drawn with their own outlines where the outline is part of the drawing (a
// handle's hole, a mouth); given one by sprite() otherwise.
const PROPS = {
  k: P.ink, w: P.white, W: P.silver, p: P.pink, P: P.magenta, r: P.blush, y: P.yellow, Y: P.cream, o: P.orange, O: P.amber,
  g: P.green, G: P.leaf, L: P.lime, f: P.forest, s: P.sky, S: P.azure, b: P.bark, B: P.wood, n: P.oak, l: P.lilac, v: P.violet,
  t: P.tan, e: P.slate, i: P.grey,
};

// The rain cloud crossing the weather map: shaded underneath, and worried.
export const MAP_CLOUD = sprite([
  '....www.......',
  '..wwwwwwwW....',
  '.wwwwwwwwwwW..',
  'wwwkwwwwkwwwwW',
  'WwwwwwkkwwwwWW',
  '.WWWWWWWWWWWW.',
], PROPS, P.ink);
// The sun with a face, for a dry map.
export const MAP_SUN = sprite([
  '...O...',
  '.O.y.O.',
  '..yyy..',
  'OykyYkO',
  '..yrry.',
  '.O.y.O.',
  '...O...',
], PROPS, P.ink);
export const HOUSE = sprite(['..p..', '.pPp.', 'ppppp', '.pyP.', '.pyP.'], PROPS, P.ink);
// A heart on a mug of something warm.
export const MUG = sprite(['kkkkkk..', 'kwwwwkkk', 'kwpwpk.k', 'kwpppkkk', 'kwWpWk..', '.kkkk...'], PROPS);
// A desk microphone, the round old kind.
export const MIC = sprite(['.kkk.', 'kWwWk', 'kwWwk', 'kWwWk', '.kkk.', '..k..', '..k..', '.kek.', 'kiiik'], PROPS);
// A ginger cat asleep on the desk, in two breaths.
const CAT_ROWS = [
  '.k...k........',
  'kok.kok.......',
  'kooooookkkkk..',
  'koOOooooooook.',
  'kOkOOkooooOOOk',
  'kOOpOOOwwooOok',
  '.kkkkkkkkkkkk.',
];
export const CAT = sprite(CAT_ROWS, PROPS);
export const CAT_BREATH = sprite(['..............', ...CAT_ROWS.slice(0, 2), 'kooooookkkkkk.', 'koOOoooooooook', ...CAT_ROWS.slice(4)], PROPS);
// A cactus in a pink pot, flowering.
export const CACTUS = sprite(['..r..', '.rpr.', '.gGg.', 'g.Gg.', 'gGGgg', '.gGg.', 'kPPPk', '.pPp.', '.PPP.'], PROPS);
// A leafy plant for the windowsill.
export const PLANT = sprite([
  '..G...G..',
  '.GLG.GLG.',
  'GLGgGgLGG',
  '.gGGgGGg.',
  '..gggfg..',
  '..oooO...',
  '..oooO...',
  '...ooO...',
], PROPS, P.ink);
// A studio spotlight on its rail.
export const SPOTLIGHT = sprite(['..k..', '.kek.', 'keiek', 'kiiik', '.YyY.'], PROPS);
export const SWEAT = sprite(['.k.', 'ksk', 'ksk', '.k.'], PROPS);
// The channel's house, hung on the backdrop behind the desk.
export const BACKDROP_HOUSE = sprite(['....kk....', '...kppk...', '..kppppk..', '.kpPppppk.', 'kppppppPPk', '.kppyyPPk.', '.kppyyPPk.', '.kkkkkkkk.'], PROPS);
// The bus in the ticker's corner.
export const BUS_ICON = sprite(['.kkkkkkkk.', 'kskskskSyk', 'kyyyyyyyyk', 'kkkkkkkkkk', '.kk....kk.'], PROPS);
