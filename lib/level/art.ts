// Who runs the level and what stands in her way: the fox, the creatures, the
// street furniture and the coin. The furniture is drawn once as ASCII in three
// letters of shading -- a shade, b base, c light -- and then recoloured through
// every ramp of the palette, which is how eighteen drawings become a level
// where the same crate seldom comes round twice. See docs/LEVEL.md.

import { sprite, type Rgb, type Sprite } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';
import type { SpecialDayKind } from './calendar';
import type { ThingClass } from './world';

const P = PALETTE;

// Shade, base, light. A sprite's a, b and c are whichever of these it is given.
export const RAMPS: ReadonlyArray<readonly [Rgb, Rgb, Rgb]> = [
  [P.wine, P.red, P.orange],
  [P.forest, P.green, P.leaf],
  [P.navy, P.blue, P.azure],
  [P.bark, P.wood, P.oak],
  [P.plum, P.purple, P.violet],
  [P.wine, P.magenta, P.pink],
  [P.orange, P.amber, P.yellow],
  [P.slate, P.grey, P.silver],
  [P.green, P.leaf, P.lime],
  [P.blue, P.azure, P.sky],
];

// The letters that are the same whatever the ramp: k ink, w white, v silver,
// g grey, s slate, y yellow, m cream, r red, o orange, t tan, f bark, d wood,
// O oak, l leaf, u azure, e an eye.
const FIXED = {
  k: P.ink, w: P.white, v: P.silver, g: P.grey, s: P.slate, y: P.yellow, m: P.cream, r: P.red, o: P.orange,
  t: P.tan, f: P.bark, d: P.wood, O: P.oak, l: P.leaf, u: P.azure, e: P.ink,
};

// ---------- creatures: two frames each, so they shuffle as they wait ----------

const SLIME = [[
  '....cccc....',
  '..ccbbbbbb..',
  '.cbbbbbbbbb.',
  '.cbwebbwebb.',
  'cbbwebbwebba',
  'cbbbbbbbbbba',
  'bbbbbbbbbbaa',
  '.baabbaabba.',
], [
  '............',
  '...cccccc...',
  '.ccbbbbbbbb.',
  'cbbwebbwebbb',
  'cbbwebbwebba',
  'bbbbbbbbbbba',
  'bbbbbbbbbbaa',
  'abaabbaabbaa',
]];

const HEDGEHOG_BODY = [
  '...a.a.a.a....',
  '..ababababa...',
  '.ababababatt..',
  'abababababttt.',
  'bababababttetk',
  'abababababtttt',
  '.babababatttt.',
];
const HEDGEHOG = [[...HEDGEHOG_BODY, '..f..f...f.f..'], [...HEDGEHOG_BODY, '...f.f..f...f.']];

const SNAIL_SHELL = [
  '.bcbbbbcb...yyy',
  '.bcbaabcb..yyey',
  '.bcbabbcb..yyyy',
  '.bbcccbba.yyyy.',
  'yyyyyyyyyyyyy..',
  '.yyyyyyyyyyy...',
];
const SNAIL = [
  ['...bbbb.....y.y', '..bccccb....y.y', ...SNAIL_SHELL],
  ['...bbbb....y..y', '..bccccb....y.y', ...SNAIL_SHELL],
];

const CRAB_BODY = [
  '.bb.w....w.bb.',
  '..bbebbbbebb..',
  '.bbcbbbbbbcbb.',
  '.bbbbbbbbbbbb.',
  '..abbbbbbbba..',
];
const CRAB = [
  ['bb..........bb', 'b.b........b.b', ...CRAB_BODY, '.a.a.a..a.a.a.'],
  ['.b..........b.', 'bbb........bbb', ...CRAB_BODY, 'a.a.a....a.a.a'],
];

const PIGEON_BODY = [
  '..abbbbccb..',
  '.abbbbbccb..',
  'aabbbbbbbb..',
  '.aabbbbbb...',
  '...bbbbb....',
];
const PIGEON = [
  ['.......bbb..', '......bbwebo', '......bbbb..', ...PIGEON_BODY, '....r..r....', '...rr.rr....'],
  ['........bbb.', '.......bbweo', '.......bbbb.', ...PIGEON_BODY, '....r..r....', '....rr.rr...'],
];

const LADYBUG_BODY = [
  '...cbbbbb....',
  '..cbbkbbkbkk.',
  '.cbbbbbbbkkkk',
  '.bbkbbkbbkwkk',
  '.bbbbbbbbkkkk',
  '.abbkbbkbakk.',
];
const LADYBUG = [[...LADYBUG_BODY, '..k..k..k....'], [...LADYBUG_BODY, '...k..k..k...']];

const FROG = [[
  '.bb......bb.',
  'bwebbbbbbweb',
  'bbbbbbbbbbbb',
  'bccccccccccb',
  '.bccccccccb.',
  'abbbbbbbbbba',
  'aab.bbbb.baa',
  'aa........aa',
], [
  '............',
  '.bb......bb.',
  'bwebbbbbbweb',
  'bbbbbbbbbbbb',
  'bccccccccccb',
  'abccccccccba',
  'aabbbbbbbbaa',
  'aa........aa',
]];

// ---------- flyers: wings up and wings down, facing the way they come ----------

const CROW = [[
  '.......ccb....',
  '......cbba....',
  '.bbb.cbba.....',
  'bwebbbbbbbbaa.',
  'ybbbbbbbbbbbaa',
  '.yabbbbbbbaa..',
  '...aaaa.......',
  '..............',
], [
  '..............',
  '..............',
  '.bbb..........',
  'bwebbbbbbbbaa.',
  'ybbbbbbbbbbbaa',
  '..abbcbbbbaa..',
  '....cbbba.....',
  '.....cba......',
]];

// White, whatever the ramp; the ramp is the wings.
const GULL = [[
  '........cb....',
  '.......cba....',
  '.ww...cba.....',
  'wewwwwbbwwww..',
  'owwwwwwwwwwvv.',
  '..vwwwwwwvv...',
  '..............',
  '..............',
], [
  '..............',
  '..............',
  '.ww...........',
  'wewwwwwwwwww..',
  'owwwwbbwwwwvv.',
  '..vwwcbawvv...',
  '.....cba......',
  '......ca......',
]];

const BAT = [[
  'b............b',
  'bb..........bb',
  'bbb..b..b..bbb',
  'abbbbbbbbbbbba',
  '.aabbwbbwbbaa.',
  '....abbbba....',
  '.....a..a.....',
  '..............',
], [
  '..............',
  '.....b..b.....',
  '.....bbbb.....',
  '..abbbbbbbba..',
  '.abbbwbbwbbba.',
  'abba.bbbb.abba',
  'ba...a..a...ab',
  'b............b',
]];

const BEE = [[
  '....wwv.wwv...',
  '....wwv.wwv...',
  '..bbkkbbkkbb..',
  '.bebkkbbkkbbbk',
  '.bbbkkbbkkbbk.',
  '..aakkaakkaa..',
  '..............',
  '..............',
], [
  '..............',
  '.....wwvwwv...',
  '..bbkkbbkkbb..',
  '.bebkkbbkkbbbk',
  '.bbbkkbbkkbbk.',
  '..aakkaakkaa..',
  '..............',
  '..............',
]];

const OWL = [[
  '......cbb.....',
  '.....cbbba....',
  '.bb.cbbba.....',
  'bwwbbbbbbbaa..',
  'bwebbbbbbbbbaa',
  'ybbcccbbbbaa..',
  '.bbcccbba.....',
  '..aaaaa.......',
], [
  '..............',
  '..............',
  '.bb...........',
  'bwwbbbbbbbaa..',
  'bwebbbbbbbbbaa',
  'ybbcccbcbbaa..',
  '.bbccccbba....',
  '..aaaacbba....',
]];

// ---------- street furniture ----------

const CRATE = [
  'cccccccccccc',
  'cbbbbbbbbbba',
  'cbabbbbbbaba',
  'cbbabbbbabba',
  'cbbbabbabbba',
  'cbbbbaabbbba',
  'cbbbbaabbbba',
  'cbbbabbabbba',
  'cbbabbbbabba',
  'cbabbbbbbaba',
  'cbbbbbbbbbba',
  'aaaaaaaaaaaa',
];
const BARREL = [
  '..bbbbbb..',
  '.bccbbbba.',
  'vvvvvvvvvg',
  'bccbbbbbba',
  'bccbbbbbba',
  'bccbbbbbba',
  'vvvvvvvvvg',
  'bccbbbbbba',
  'bccbbbbbba',
  'bccbbbbbba',
  'vvvvvvvvvg',
  '.bccbbbba.',
  '..bbbbbb..',
];
const BIN = [
  '.aaaaaaaa.',
  'cbbbbbbbba',
  'cbbbbbbbba',
  '.bcbbbbba.',
  '.bcbabbab.',
  '.bcbabbab.',
  '.bcbabbab.',
  '.bcbabbab.',
  '.bcbabbab.',
  '.bcbabbab.',
  '.bcbbbbba.',
  '.bbbbbbbb.',
  '..s....s..',
];
const CONE = [
  '....cb....',
  '....cb....',
  '...cbba...',
  '...wwwv...',
  '..cbbbba..',
  '..cbbbba..',
  '.wwwwwwwv.',
  '.cbbbbbba.',
  'cbbbbbbbba',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
];
const HYDRANT = [
  '...bbbb...',
  '..bccbba..',
  '..bcbbba..',
  '.bbbbbbbb.',
  '..bcbbba..',
  'bbbcbbbabb',
  'bcbcbbbaba',
  'bbbcbbbabb',
  '..bcbbba..',
  '..bcbbba..',
  '..bcbbba..',
  '.bbbbbbbb.',
  '.aaaaaaaa.',
];
const SUITCASE = [
  '.....gggg.....',
  '.....g..g.....',
  'bbbbbbbbbbbbbb',
  'bccccccccccccb',
  'bcbbybbbbybbba',
  'bcbbybbbbybbba',
  'bcbbybbbbybbba',
  'bcbbybbbbybbba',
  'bcbbybbbbybbba',
  'baaaaaaaaaaaaa',
];
// A parcel, taped and labelled: what a drone lowers onto a bus.
const PARCEL = [
  '....mmmm....',
  '.cccccmccccc',
  'cbbbbbmbbbba',
  'cbbbbbmbbbba',
  'cbwwwbmbbbba',
  'cbwkwbmbbbba',
  'cbbbbbmbbbba',
  'aaaaaaaaaaaa',
];
const ROCK = [
  '....bbbb......',
  '..bbccccbb....',
  '.bccccbbbbbb..',
  '.bccbbbbbbbab.',
  'bccbbbbbbbbaab',
  'bcbbbbbabbbbab',
  'bbbbbbaabbbaab',
  'abbbaaabbbaaaa',
  'aaaaaaaaaaaaaa',
];

const POSTBOX = [
  '..bbbbbbbb..',
  '.bccccccccb.',
  'bccbbbbbbbba',
  'bcbbbbbbbbba',
  'bcbyyyyyybba',
  'bcbbbbbbbbba',
  'bcbkkkkkkbba',
  'bcbbbbbbbbba',
  'bcbbbbbbbbba',
  'bcbwwwwwwbba',
  'bcbwwwwwwbba',
  'bcbbbbbbbbba',
  'bcbbbbbbbbba',
  'bcbbbbbbbbba',
  'aaaaaaaaaaaa',
  '.bcbbbbbbba.',
  '.bcbbbbbbba.',
  '.bcbbbbbbba.',
  '.bcbbbbbbba.',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
];
// The lamps are its own; the ramp is the housing.
const SIGNAL = [
  '.bbbbbb.',
  '.brrrra.',
  '.brrrra.',
  '.bbbbba.',
  '.byyyya.',
  '.byyyya.',
  '.bbbbba.',
  '.blllla.',
  '.blllla.',
  '.baaaaa.',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '...ss...',
  '..ssss..',
  '.ssssss.',
];
const CACTUS = [
  '....bbb.....',
  '...bcbba....',
  '...bcbba....',
  '...bcbba.bb.',
  'bb.bcbba.bcb',
  'bcbbcbba.bca',
  'bcbbcbbabbca',
  'bcabcbbabbba',
  'bbbbcbbaaaa.',
  '.aabcbba....',
  '...bcbba....',
  '...bcbba....',
  '...bcbba....',
  '...bcbba....',
  '..dddddddd..',
  '..dOOOOOOd..',
  '...dOOOOd...',
  '...dddddd...',
];

// Always white: a snowman in another colour is not a snowman.
const SNOWMAN = [
  '....ssssss....',
  '....ssssss....',
  '...ssssssss...',
  '....wwwwww....',
  '...wwewwewww..',
  '...wwwwooww...',
  '...wwwwwwww...',
  '....wwwwww....',
  '..rrrrrrrrr...',
  '.wwwwwwwrrwww.',
  'wwwwwwkwwrwwww',
  'wwwwwwwwwwwwwv',
  'wwwwwwkwwwwwwv',
  'wwwwwwwwwwwwvv',
  '.wwwwwkwwwwvv.',
  '.wwwwwwwwwvvv.',
  '..vvvvvvvvvv..',
];

type Drawing = { name: string; frames: readonly (readonly string[])[] };
const still = (name: string, rows: readonly string[]): Drawing => ({ name, frames: [rows] });

/** Every skin of every class, in the order a thing's `skin` number picks them. */
export const SKINS: Record<ThingClass, readonly Drawing[]> = {
  critter: [
    { name: 'slime', frames: SLIME }, { name: 'hedgehog', frames: HEDGEHOG }, { name: 'snail', frames: SNAIL }, { name: 'crab', frames: CRAB },
    { name: 'pigeon', frames: PIGEON }, { name: 'ladybug', frames: LADYBUG }, { name: 'frog', frames: FROG },
  ],
  low: [
    still('crate', CRATE), still('barrel', BARREL), still('bin', BIN), still('cone', CONE), still('hydrant', HYDRANT),
    still('suitcase', SUITCASE), still('rock', ROCK), still('parcel', PARCEL),
  ],
  tall: [
    still('postbox', POSTBOX), still('crates', [...CRATE, ...CRATE]), still('barrels', [...BARREL, ...BARREL]), still('signal', SIGNAL),
    still('cactus', CACTUS),
  ],
  snowman: [still('snowman', SNOWMAN)],
  flyer: [
    { name: 'crow', frames: CROW }, { name: 'gull', frames: GULL }, { name: 'bat', frames: BAT }, { name: 'bee', frames: BEE },
    { name: 'owl', frames: OWL },
  ],
};

// What a jump has to clear, outline included. The generator's arcs are sized
// for these (lib/level/world.ts), and the test holds every drawing to them.
export const THING_LIMITS: Record<ThingClass, { width: number; height: number }> = {
  critter: { width: 17, height: 12 },
  low: { width: 16, height: 15 },
  tall: { width: 14, height: 28 },
  snowman: { width: 16, height: 19 },
  // Its lowest pixel is its line: DUCK_CLEAR over her ground when she dashes under it.
  flyer: { width: 16, height: 10 },
};

// Flattened: three rows of the standing drawing, the eyes among them.
function squashed(rows: readonly string[]): string[] {
  return [rows[1], rows[Math.floor(rows.length / 2)], rows[rows.length - 2]];
}

const cache = new Map<string, Sprite>();

// The other way round: a creature running at her faces her.
function mirrored(rows: readonly string[]): string[] {
  const width = Math.max(...rows.map(line => line.length));
  return rows.map(line => [...line.padEnd(width, '.')].reverse().join(''));
}

/**
 * The sprite of one thing: its class, which of the class's skins, which ramp,
 * and which frame -- 0 and 1 to shuffle, 'flat' once it has been landed on --
 * and whether it is turned round. Skin and ramp wrap, so any number the
 * generator rolled picks something.
 */
// Eyes shut: the eye, and the glint beside it, painted over in whatever the
// face is nearest it. Furniture has no eyes and is unchanged.
function blinking(rows: readonly string[]): string[] {
  const face = (line: string, from: number, step: number) => {
    for (let x = from, n = 0; n < 2 && x >= 0 && x < line.length; x += step, n++) if (!'.ew'.includes(line[x])) return line[x];
    return null;
  };
  return rows.map(line => {
    const cells = [...line];
    cells.forEach((ch, x) => {
      if (ch !== 'e') return;
      const skin = face(line, x - 1, -1) ?? face(line, x + 1, 1) ?? (line[x - 1] === 'w' || line[x + 1] === 'w' ? 'w' : 'b');
      cells[x] = skin;
      if (cells[x - 1] === 'w') cells[x - 1] = skin;
    });
    return cells.join('');
  });
}
export type ThingFrame = 0 | 1 | 'flat' | 'blink';

export function thingSprite(cls: ThingClass, skin: number, ramp: number, frame: ThingFrame = 0, flip = false): Sprite {
  const drawings = SKINS[cls];
  const drawing = drawings[skin % drawings.length];
  const colours = RAMPS[ramp % RAMPS.length];
  const key = cls + ':' + drawing.name + ':' + (ramp % RAMPS.length) + ':' + frame + ':' + flip;
  let made = cache.get(key);
  if (!made) {
    const authored = frame === 'flat' ? squashed(drawing.frames[0]) : frame === 'blink' ? blinking(drawing.frames[0]) : drawing.frames[frame % drawing.frames.length];
    const rows = flip ? mirrored(authored) : authored;
    made = sprite(rows, { ...FIXED, a: colours[0], b: colours[1], c: colours[2] }, P.ink);
    cache.set(key, made);
  }
  return made;
}

/** Whether she can put her paws on a thing and go over it: furniture, but not a creature, a snowman or a cactus. */
export function thingGrip(cls: ThingClass, skin: number) {
  return (cls === 'low' || cls === 'tall') && SKINS[cls][skin % SKINS[cls].length].name !== 'cactus';
}

/** The authored size of a drawing, which is what places it: its feet are its last row. */
export function thingSize(cls: ThingClass, skin: number, frame: ThingFrame = 0) {
  const drawings = SKINS[cls];
  const drawing = drawings[skin % drawings.length];
  const rows = frame === 'flat' ? squashed(drawing.frames[0]) : drawing.frames[frame === 'blink' ? 0 : frame % drawing.frames.length];
  return { width: Math.max(...rows.map(row => row.length)), height: rows.length };
}

// ---------- the fox ----------

// The level's own character, seen from the side and facing the way she runs:
// a fox on two legs in a blue scarf. Home TV's head-half-her-height proportions,
// one outline, a dot for the one eye a profile shows. o her coat, O the inside
// of her ears, c cream, e the eye, n the nose, s the scarf, S its knot, f feet.
const FOX_LEGEND = { o: P.orange, O: P.wine, c: P.cream, e: P.ink, n: P.ink, s: P.azure, S: P.blue, f: P.bark };
const FOX = [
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

// ---------- what she wears ----------

// Hats, hoods, muffs and glasses, each drawn on the grid of her head (the
// first eleven rows of the standing fox, whose ear tips are columns 3 and 10
// of row 0, her eye column 10 of rows 5 and 6 and her nose column 15 of row
// 6) and set down `dx`, `dy` from its corner. Each look is a list of pieces,
// worn in order, and says what else goes with it: her breath in the cold,
// drips off a brim in a downpour, a lamp's beam in the fog.
export type OutfitKind = 'drizzle' | 'rain' | 'downpour' | 'sleet' | 'snow' | 'freezing' | 'cold' | 'wind' | 'fog' | 'mild' | 'sun';
// `hat` is anything on top of her head, which a holiday's own hat replaces;
// glasses, a scarf over her nose or a lamp stay on under it.
export type Piece = { art: Sprite; dx: number; dy: number; hat: boolean };
// A coat is her body's fur and cream drawn over in its colours: `main` for
// the fur, `light` for her front, `shade` and `trim` for the pattern. The
// pattern is laid on her body's grid, so it travels with her.
export type CoatPattern = 'plain' | 'gloss' | 'puffer' | 'stripes' | 'check' | 'buttons' | 'toggles' | 'hivis' | 'zip';
export type Coat = { main: Rgb; light: Rgb; shade: Rgb; trim: Rgb; pattern: CoatPattern };
export type Look = { pieces: readonly Piece[]; coat: Coat | null; breath: boolean; drips: boolean; beam: boolean };
const coat = (pattern: CoatPattern, main: Rgb, light: Rgb, shade: Rgb, trim: Rgb = P.ink): Coat => ({ main, light, shade, trim, pattern });

// Raincoats, shiny, the colour of the hat that goes with them.
export const COATS = {
  raincoatYellow: coat('gloss', P.yellow, P.cream, P.amber),
  raincoatRed: coat('gloss', P.red, P.blush, P.wine),
  raincoatGreen: coat('gloss', P.leaf, P.lime, P.green),
  raincoatBlue: coat('gloss', P.azure, P.ice, P.blue),
  // Padded, in bands.
  pufferNavy: coat('puffer', P.blue, P.azure, P.navy),
  pufferRed: coat('puffer', P.red, P.blush, P.wine),
  pufferSilver: coat('puffer', P.silver, P.white, P.grey),
  pufferPurple: coat('puffer', P.purple, P.lilac, P.plum),
  // Wool: a duffel with toggles, a pea coat with brass buttons, a parka zipped up.
  duffel: coat('toggles', P.oak, P.cream, P.wood, P.bark),
  duffelNavy: coat('toggles', P.navy, P.blue, P.night, P.cream),
  peacoat: coat('buttons', P.night, P.slate, P.ink, P.yellow),
  peacoatRed: coat('buttons', P.wine, P.red, P.plum, P.yellow),
  parka: coat('zip', P.forest, P.green, P.ink, P.silver),
  parkaSand: coat('zip', P.oak, P.tan, P.wood, P.silver),
  // Knitted, striped.
  jumperRed: coat('stripes', P.red, P.cream, P.white),
  jumperBlue: coat('stripes', P.blue, P.ice, P.white),
  jumperGreen: coat('stripes', P.forest, P.lime, P.cream),
  // A lumberjack's check, a leather flying jacket, a windcheater, hi-vis for the fog.
  flannel: coat('check', P.red, P.blush, P.ink),
  flannelGreen: coat('check', P.green, P.lime, P.ink),
  leather: coat('zip', P.wood, P.oak, P.bark, P.silver),
  windcheater: coat('zip', P.lime, P.cream, P.leaf, P.white),
  hivis: coat('hivis', P.lime, P.cream, P.leaf, P.silver),
  denim: coat('buttons', P.blue, P.sky, P.navy, P.silver),
} as const;

type Colours = Readonly<Record<string, Rgb>>;
const piece = (rows: readonly string[], legend: Colours, dx: number, dy: number, outline = true, hat = true): Piece => ({ art: sprite(rows, legend, outline ? P.ink : undefined), dx, dy, hat });
const look = (pieces: readonly Piece[], extra: Partial<Look> = {}): Look => ({ pieces, coat: null, breath: false, drips: false, beam: false, ...extra });

// Over her ears with the long brim down behind: rain.
const SOUWESTER = ['.....hhhhhhh.....', '....hhlhhhhhh....', '...hhhhhhhhhhh...', '...hhhhhhhhhhh...', '...ddddddddddd...', 'bbbbbbbbbbbbbbbb.'];
const souwester = (h: Rgb, l: Rgb, d: Rgb) => piece(SOUWESTER, { h, l, d, b: d }, -1, -2);
// A raincoat's hood up, her face looking out of it.
const HOOD = [
  '.....hhhhhh......', '...hhhhhhhhhh....', '..hhhhhhhhhhhh...', '.hhhhhhhhhhhhh...', '.hhhhhhhhhhhhh...', '.hhhrrrrrrrrrr...',
  '.hhr.............', '.hhr.............', '.hhr.............', '..hr.............', '..tt.............',
];
const hood = (h: Rgb, r: Rgb) => piece(HOOD, { h, r, t: P.white }, -1, -2);
// A bucket hat, its brim drooping at both ends.
const bucket = (h: Rgb, d: Rgb) => piece(['....hhhhhhh......', '...hhhhhhhhh.....', '...hhhhhhhhh.....', '...ddddddddd.....', '.bbbbbbbbbbbbb...', 'bb...........bb..'], { h, d, b: h }, -1, -2);
// A woolly hat with a bobble, pulled down over her ears.
const BEANIE = ['......www.....', '......www.....', '....hhhhhhh...', '...hhhhhhhhh..', '..hhhhhhhhhhh.', '..hkhkhkhkhkh.', '..rrrrrrrrrrr.', '..rsrsrsrsrsr.'];
const beanie = (h: Rgb, k: Rgb, w: Rgb = P.white) => piece(BEANIE, { h, k, w, r: P.cream, s: P.silver }, 0, -4);
// Earmuffs: a big round fluffy muff over the side of her head, shaded at the
// bottom, and the band arching up over the top of it to the other side.
const earmuffs = (m: Rgb, l: Rgb, d: Rgb) => piece([
  '.....bbbbbb.....', '....b......b....', '....b.......b...',
  '...mmmm.........', '..mmllmm........', '.mmlmmmmm.......', '.mlmmmmmm.......', '.mmmmmmdm.......', '..mmmmdd........', '...mddd.........',
], { b: P.slate, m, l, d }, 0, -1);
// A trapper hat: a fur rim, a flap down behind, and snow on top if it is snowing.
const USHANKA = ['....sssss.....', '...ccccccc....', '..ccccccccc...', '..ccccccccccc.', '.fffffffffffff', '.fffffffffffff', 'fff...........', 'fff...........', 'fff...........', 'fff...........', '.ff...........'];
const ushanka = (c: Rgb, f: Rgb, s: Rgb | null) => piece(s ? USHANKA : ['.'.repeat(14), ...USHANKA.slice(1)], { c, f, s: s ?? c }, 0, -4);
// Her scarf pulled up over her nose.
// Her own outline still goes round it, so it has none of its own.
const MUFFLE = piece(['........ssssssss', '.......sSssssss.', '........sssss...'], { s: P.azure, S: P.blue }, 0, 7, false, false);
// A flying cap with its goggles up on her forehead, for a gale.
const aviator = (c: Rgb, l: Rgb) => piece([
  '.....cccccc....', '...ccccccccc...', '..cccccccccccc.', '..ccccgggggcc..', '..cccgllllgc...', '.cccccgggggc...', 'ccc............', 'ccc............', '.cc............',
], { c, g: P.silver, l }, 0, -2);
// A lamp on a band round her head, for the fog.
const HEADLAMP = piece(['...........ss..', 'bbbbbbbbbbbsys.', '...........ss..'], { b: P.slate, s: P.grey, y: P.yellow }, 1, 2, true, false);
// A flat cap, a beret, a cap with a peak: the mild grey days.
const flatcap = (c: Rgb, s: Rgb) => piece(['...cccscc.......', '..ccsccccscc....', '..cccccscccccccc', '..ssssssssss....'], { c, s }, 0, -1);
const beret = (b: Rgb) => piece(['.......t......', '...bbbbbbbb...', '.bbbbbbbbbbbb.', '..bbbbbbbbbbb.'], { b, t: b }, 0, -3);
const cap = (c: Rgb, p: Rgb) => piece(['....ccccccc.....', '...ccwcccccc....', '...cccccccccpppp', '...ddddddddd....'], { c, p, w: P.white, d: p }, 0, -1);
// Sun: dark glasses, or a straw hat with a ribbon.
const SHADES = piece(['....gggg', 'ggggglWg', '....ggg.'], { g: P.ink, l: P.white, W: P.slate }, 5, 4, false, false);
const STRAW = piece(['......ssssss......', '.....sossssss.....', '.....rrrrrrrr.....', 'ssssssssssssssssss'], { s: P.yellow, o: P.amber, r: P.red }, -2, -3);

// ---------- what she wears on a holiday ----------

// A nisse's hat, its tip flopping down behind with a bobble on it.
const NISSE = piece([
  'pp...............', 'ppr..............', '..rrrr...........', '...rrrrrr........', '....rrrrrrr......', '....rrdrrrrrr....', '...rrrrrrrrrrrr..',
  '..wwwwwwwwwwwwww.', '..wcwwwcwwwcwwww.',
], { p: P.white, r: P.red, d: P.wine, w: P.white, c: P.silver }, -2, -6);
// A party hat in stripes, with a star on top.
const PARTY = piece([
  '......y.....', '.....yyy....', '......p.....', '.....bbb....', '.....ppp....', '....bbbbb...', '....ppppp...', '...bbbbbbb..', '...ppppppp..',
], { y: P.yellow, p: P.magenta, b: P.azure }, 0, -9);
// A witch's hat, crooked, with a buckle on its band.
const WITCH = piece([
  '.........kk......', '........kk.......', '.......kkk.......', '......kkkk.......', '......kkkkk......', '.....kkkkkk......',
  '.....bbbybb......', '.....kkkkkkk.....', 'kkkkkkkkkkkkkkkkk',
], { k: P.purple, b: P.lime, y: P.yellow }, -2, -9);
// A ring of summer flowers.
const FLOWERS = piece(['.p..y..w..b.', 'pPpyYywWwbBb', 'gggggggggggg'], { p: P.pink, P: P.yellow, y: P.yellow, Y: P.orange, w: P.white, W: P.yellow, b: P.sky, B: P.white, g: P.leaf }, 1, -2);
// A cat king's crown, for Fastelavn.
const CROWN = piece(['y....y....y', 'yy..yyy..yy', 'yyyyyyyyyyy', 'yyryyByyryy', 'aaaaaaaaaaa'], { y: P.yellow, a: P.amber, r: P.red, B: P.azure }, 2, -4);
// Bunny ears on a band, for Easter.
const BUNNY = piece([
  '.ww....ww.', 'wpw...wpw.', 'wpw...wpw.', 'wpw...wpw.', 'wpw...wpw.', 'wpw...wpw.', '.ww....ww.', '..w....w..', 'kkkkkkkkkk',
], { w: P.white, p: P.blush, k: P.pink }, 2, -8);
// Lucia's crown of candles in a wreath.
const LUCIA = piece([
  '..y...y...y..', '..o...o...o..', '..w...w...w..', '..w...w...w..', '..w...w...w..', 'gggrgggrgggrg', 'ggggggggggggg',
], { y: P.yellow, o: P.orange, w: P.white, g: P.forest, r: P.red }, 1, -7);
// A Dannebrog on a stick, for Grundlovsdag.
const FLAG = piece([
  '.prrrwrrrr', '.prrrwrrrr', '.pwwwwwwww', '.prrrwrrrr', '.prrrwrrrr', '.p........', '.p........', '.p........', '.p........', '.p........',
], { p: P.bark, r: P.red, w: P.white }, -1, -12);

// What she wears on each day the calendar knows. December is the nisse's
// month: she wears his hat every other loop of it, and on the named days
// every loop.
export const HOLIDAY_HATS: Readonly<Record<SpecialDayKind, Piece | null>> = {
  'christmas-eve': NISSE, 'christmas-day': NISSE, 'advent-1': NISSE, 'advent-2': NISSE, 'advent-3': NISSE, 'advent-4': NISSE,
  'winter-solstice': NISSE, december: NISSE, lucia: LUCIA,
  'new-years-eve': PARTY, 'new-years-day': PARTY, halloween: WITCH, fastelavn: CROWN, 'easter-sunday': BUNNY, 'easter-monday': BUNNY,
  'sankt-hans': FLOWERS, 'summer-solstice': FLOWERS, whitsun: FLOWERS, 'whit-monday': FLOWERS, ascension: FLOWERS,
  grundlovsdag: FLAG, mortensaften: null,
};

const C = COATS;
export const WARDROBE: Record<OutfitKind, readonly Look[]> = {
  drizzle: [
    look([hood(P.yellow, P.cream)], { coat: C.raincoatYellow }), look([bucket(P.oak, P.wood)], { coat: C.parkaSand }),
    look([hood(P.azure, P.ice)], { coat: C.raincoatBlue }), look([bucket(P.leaf, P.forest)], { coat: C.jumperGreen }),
    look([flatcap(P.grey, P.slate)], { coat: C.peacoat }),
  ],
  rain: [
    look([souwester(P.yellow, P.cream, P.amber)], { coat: C.raincoatYellow }), look([souwester(P.red, P.blush, P.wine)], { coat: C.raincoatRed }),
    look([hood(P.red, P.blush)], { coat: C.raincoatRed }), look([souwester(P.leaf, P.lime, P.green)], { coat: C.raincoatGreen }),
    look([hood(P.leaf, P.lime)], { coat: C.parka }), look([souwester(P.azure, P.ice, P.blue)], { coat: C.raincoatBlue }),
  ],
  downpour: [
    look([souwester(P.yellow, P.cream, P.amber)], { coat: C.raincoatYellow, drips: true }), look([hood(P.red, P.blush)], { coat: C.raincoatRed, drips: true }),
    look([souwester(P.azure, P.ice, P.blue)], { coat: C.raincoatBlue, drips: true }), look([hood(P.leaf, P.lime)], { coat: C.raincoatGreen, drips: true }),
  ],
  sleet: [
    look([hood(P.yellow, P.cream), MUFFLE], { coat: C.raincoatYellow, breath: true }), look([souwester(P.red, P.blush, P.wine)], { coat: C.pufferRed, breath: true, drips: true }),
    look([hood(P.azure, P.ice)], { coat: C.pufferNavy, breath: true }),
  ],
  snow: [
    look([ushanka(P.wood, P.cream, P.white)], { coat: C.parkaSand, breath: true }), look([beanie(P.red, P.wine)], { coat: C.pufferRed, breath: true }),
    look([ushanka(P.red, P.white, P.white), MUFFLE], { coat: C.pufferSilver, breath: true }), look([beanie(P.azure, P.white, P.red), MUFFLE], { coat: C.jumperBlue, breath: true }),
    look([beanie(P.leaf, P.forest)], { coat: C.flannelGreen, breath: true }),
  ],
  freezing: [
    look([ushanka(P.bark, P.cream, null), MUFFLE], { coat: C.parka, breath: true }), look([beanie(P.leaf, P.forest), MUFFLE], { coat: C.pufferNavy, breath: true }),
    look([ushanka(P.slate, P.silver, null)], { coat: C.pufferPurple, breath: true }), look([beanie(P.red, P.wine), MUFFLE], { coat: C.duffel, breath: true }),
  ],
  cold: [
    look([beanie(P.red, P.wine)], { coat: C.duffel, breath: true }), look([earmuffs(P.pink, P.petal, P.magenta)], { coat: C.peacoatRed, breath: true }),
    look([beanie(P.leaf, P.forest)], { coat: C.jumperRed, breath: true }), look([beanie(P.purple, P.plum, P.yellow)], { coat: C.pufferNavy, breath: true }),
    look([earmuffs(P.white, P.white, P.silver)], { coat: C.peacoat, breath: true }), look([beanie(P.azure, P.blue)], { coat: C.duffelNavy, breath: true }),
    look([flatcap(P.oak, P.wood)], { coat: C.flannel, breath: true }),
  ],
  wind: [look([aviator(P.wood, P.azure)], { coat: C.leather }), look([aviator(P.slate, P.lime)], { coat: C.windcheater }), look([beanie(P.grey, P.slate)], { coat: C.windcheater })],
  fog: [look([HEADLAMP], { coat: C.hivis, beam: true }), look([beanie(P.grey, P.slate), HEADLAMP], { coat: C.peacoat, beam: true }), look([hood(P.lime, P.cream), HEADLAMP], { coat: C.hivis, beam: true })],
  mild: [
    look([flatcap(P.grey, P.slate)], { coat: C.peacoat }), look([beret(P.red)], { coat: C.jumperBlue }), look([]), look([cap(P.azure, P.blue)], { coat: C.denim }),
    look([flatcap(P.oak, P.wood)], { coat: C.flannel }), look([beret(P.navy)], { coat: C.jumperRed }), look([], { coat: C.windcheater }),
  ],
  sun: [look([SHADES]), look([STRAW]), look([cap(P.red, P.wine), SHADES]), look([STRAW, SHADES])],
};

// Rows set down somewhere other than the grid's corner. Every pose below is
// placed on the standing fox's grid, feet on row 21 and her middle at column
// 8, so the drawing code puts all of them down at the same corner and a pose
// that is lower, longer or hung from a ledge carries its own offset.
const placed = (rows: readonly string[], dx = 0, dy = 0): Edits => rows.flatMap((line, y) => [...line].flatMap((ch, x) => ch === '.' ? [] : [[x + dx, y + dy, ch] as const]));
const drawn = (...parts: Edits[]) => sprite([], FOX_LEGEND, P.ink, parts.flat());
const HEAD = FOX.slice(0, 11);
// Her eye shut, wherever her head has been put.
const shut = (dx = 0, dy = 0): Edits => [[10 + dx, 5 + dy, 'o'], [9 + dx, 6 + dy, 'e'], [11 + dx, 6 + dy, 'e']];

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

// ---------- parkour ----------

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

// Surfing a bus: crouched two rows lower, knees bent and feet planted wide,
// a paw out ahead and one behind for balance, the tail flying; the scarf
// streams straight back in the wind, high on one frame and low on the other.
const CROUCHED = ['.'.repeat(16), '.'.repeat(16), ...FOX.slice(0, 11)];
const SURF_LEGS = ['....oooccccoo...', 'cc.ooooooooo....', '.ooo.ooooo......', '...ooo...ooo....', '..oo.......oo...', '.fff.......fff..'];
export const HERO_SURF = [
  sprite([...CROUCHED, '..sssssSssss....', 'sss..ooooooo.ooc', 'cooooooccccoo...', ...SURF_LEGS], FOX_LEGEND, P.ink),
  sprite([...CROUCHED, 'sssssssSssss....', '.....oooooooooc.', 'cooooooccccoo...', ...SURF_LEGS], FOX_LEGEND, P.ink),
] as const;
// Ducking on a bus roof: flat to it, ears laid back, paws down, ten rows and
// its outline, which is under anything she dashes under.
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

// ---------- small things ----------

const COIN_LEGEND = { y: P.yellow, m: P.cream, o: P.amber };
// A coin turning: face on, three-quarters, edge on.
export const COIN = [
  sprite(['.yyyy.', 'ymmyyo', 'ymyyyo', 'yyyyyo', 'yyyyoo', '.oooo.'], COIN_LEGEND, P.ink),
  sprite(['.yyy.', 'ymyyo', 'ymyyo', 'yyyyo', 'yyyoo', '.ooo.'], COIN_LEGEND, P.ink),
  sprite(['.y.', 'ymo', 'ymo', 'yyo', 'yyo', '.o.'], COIN_LEGEND, P.ink),
] as const;

const UMBRELLA_LEGEND = { r: P.red, w: P.white, p: P.wine, s: P.slate };
export const UMBRELLA = sprite([
  '.....rrwwwrr.....',
  '...rrrrwwwrrrr...',
  '.rrrrrrwwwrrrrrr.',
  'rrrrrrwwwwwrrrrrr',
  'rprrprwwpwwrprrpr',
  '........s........',
  '........s........',
  '........s........',
  '........s........',
  '........s........',
], UMBRELLA_LEGEND, P.ink);
// The umbrella's handle, and so the hand that holds it, from its top-left.
export const UMBRELLA_GRIP = [8, 10] as const;

// ---------- who is on the bus ----------

// Whoever is at the wheel, seen from the side through the windscreen, facing
// the way the bus goes, an arm out to the wheel. s skin or fur, h the cap and
// H its peak, r hair, e eye, n nose, l light fur, u the uniform and U the
// fold of its sleeve. Every driver wears the cap, whatever they are; each is
// recoloured by the driver's number.
const DRIVER_ROWS = {
  person: [
    '..hhhhh...',
    '.hhhhhhHH.',
    '.rrssss...',
    '.rssses...',
    '.rsssssn..',
    '..sssss...',
    '...ss.....',
    '.uuuuuu...',
    'uuUuuuuuus',
    'uuUuuuu...',
  ],
  bear: [
    '.shhhhs...',
    '.hhhhhhHH.',
    'ssssssss..',
    'sssssesll.',
    'ssssssslln',
    '.sssssss..',
    '..sssss...',
    '.uuuuuu...',
    'uuUuuuuuus',
    'uuUuuuu...',
  ],
  cat: [
    '.s...s....',
    '.shhhhs...',
    '.hhhhhhHH.',
    'sssssess..',
    'ssssssssn.',
    '.slllss...',
    '..sss.....',
    '.uuuuuu...',
    'uuUuuuuuus',
    'uuUuuuu...',
  ],
  frog: [
    '.hhh.ss...',
    'hhhhswes..',
    '.ssssssss.',
    'ssssssssss',
    '.sllllllns',
    '..ssssss..',
    '...ss.....',
    '.uuuuuu...',
    'uuUuuuuuus',
    'uuUuuuu...',
  ],
  rabbit: [
    'ss........',
    '.ss.......',
    '.sshhhh...',
    '.hhhhhhHH.',
    '.sssses...',
    '.sssssln..',
    '..sssll...',
    '.uuuuuu...',
    'uuUuuuuuus',
    'uuUuuuu...',
  ],
  duck: [
    '..hhhh....',
    '.hhhhhhHH.',
    '.ssssss...',
    '.sssses...',
    '.sssssnnn.',
    '.ssssnn...',
    '..sss.....',
    '.uuuuuu...',
    'uuUuuuuuus',
    'uuUuuuu...',
  ],
} as const;
type DriverKind = keyof typeof DRIVER_ROWS;
// Everyone on a bus is drawn down to the lap: the rows above, and three more
// of what they wear.
const seated = (rows: readonly string[]) => [...rows, rows[rows.length - 1], rows[rows.length - 1], rows[rows.length - 1]];
const DRIVER_LOOKS: ReadonlyArray<readonly [DriverKind, Record<string, Rgb>]> = [
  ['person', { s: P.skin, r: P.bark, h: P.navy, H: P.ink, u: P.blue, U: P.navy, e: P.ink, n: P.tan, l: P.cream }],
  ['person', { s: P.tan, r: P.ink, h: P.red, H: P.wine, u: P.slate, U: P.night, e: P.ink, n: P.orange, l: P.cream }],
  ['bear', { s: P.wood, r: P.bark, h: P.navy, H: P.ink, u: P.leaf, U: P.green, e: P.ink, n: P.ink, l: P.oak }],
  ['person', { s: P.oak, r: P.ink, h: P.green, H: P.forest, u: P.navy, U: P.ink, e: P.ink, n: P.wood, l: P.cream }],
  ['cat', { s: P.grey, r: P.slate, h: P.navy, H: P.ink, u: P.blue, U: P.navy, e: P.ink, n: P.pink, l: P.white }],
  ['rabbit', { s: P.white, r: P.silver, h: P.red, H: P.wine, u: P.purple, U: P.plum, e: P.ink, n: P.pink, l: P.silver }],
  ['person', { s: P.wood, r: P.grey, h: P.slate, H: P.night, u: P.red, U: P.wine, e: P.ink, n: P.bark, l: P.cream }],
  ['frog', { s: P.leaf, r: P.green, h: P.navy, H: P.ink, u: P.orange, U: P.red, e: P.ink, n: P.green, l: P.lime }],
  ['duck', { s: P.cream, r: P.yellow, h: P.navy, H: P.ink, u: P.azure, U: P.blue, e: P.ink, n: P.orange, l: P.white }],
  ['cat', { s: P.orange, r: P.wine, h: P.navy, H: P.ink, u: P.navy, U: P.ink, e: P.ink, n: P.pink, l: P.cream }],
];
const blinked = (rows: readonly string[]) => rows.map(line => line.replace('e', line.includes('s') ? 's' : 'l'));
/** Every driver there is, eyes open and shut. A bus's `driver` number picks one. */
export const DRIVERS = DRIVER_LOOKS.map(([kind, legend]) => ({
  kind,
  open: sprite(seated(DRIVER_ROWS[kind]), { w: P.white, ...legend }, P.ink),
  shut: sprite(seated(blinked(DRIVER_ROWS[kind])), { w: P.white, ...legend }, P.ink),
  hand: legend.s,
  sleeve: legend.u,
}));
export const DRIVER_HEIGHT = 13;

// Who sits in the windows that have no time in them: seen from the side like
// the driver, and drawn the same way. s skin or fur, r hair, e eye, n nose,
// l light fur or a beard, u what they wear, h a hat and H its band, w its
// bobble, k headphones, g glasses.
const PASSENGER_ROWS = {
  short: [
    '..rrrrr...',
    '.rrrrrrr..',
    '.rrsssss..',
    '.rsssess..',
    '.rsssssn..',
    '..sssss...',
    '...sss....',
    '.uuuuuuu..',
    'uuuuuuuuu.',
    'uuuuuuuuu.',
  ],
  long: [
    '..rrrrr...',
    '.rrrrrrr..',
    'rrrsssss..',
    'rrsssess..',
    'rrsssssn..',
    'rrrssss...',
    'rrr.sss...',
    'rruuuuuu..',
    'ruuuuuuuu.',
    'uuuuuuuuu.',
  ],
  bun: [
    'rr........',
    'rrrrrrr...',
    '.rrrrrrr..',
    '.rsssess..',
    '.rsssssn..',
    '..sssss...',
    '...sss....',
    '.uuuuuuu..',
    'uuuuuuuuu.',
    'uuuuuuuuu.',
  ],
  beanie: [
    '...ww.....',
    '..hhhhh...',
    '.hhhhhhh..',
    '.HHHHHHH..',
    '.rsssess..',
    '.rsssssn..',
    '..sssss...',
    '.uuuuuuu..',
    'uuuuuuuuu.',
    'uuuuuuuuu.',
  ],
  elder: [
    '..........',
    '...rrrr...',
    '.rrsssss..',
    '.rsssgeg..',
    '.rsssssn..',
    '..sslll...',
    '...sll....',
    '.uuuuuuu..',
    'uuuuuuuuu.',
    'uuuuuuuuu.',
  ],
  kid: [
    '..........',
    '..........',
    '..rrrrr...',
    '.rrrrrrr..',
    '.rsssess..',
    '.rsssssn..',
    '..sssss...',
    '..uuuuu...',
    '.uuuuuuu..',
    '.uuuuuuu..',
  ],
  listener: [
    '..kkkkk...',
    '.krrrrrk..',
    '.rrsssss..',
    '.kksess...',
    '.kkssssn..',
    '..sssss...',
    '...sss....',
    '.uuuuuuu..',
    'uuuuuuuuu.',
    'uuuuuuuuu.',
  ],
  bear: [
    '.s...s....',
    'sssssss...',
    'ssssssss..',
    'sssssesll.',
    'ssssssslln',
    '.sssssss..',
    '..sssss...',
    '.uuuuuuu..',
    'uuuuuuuuu.',
    'uuuuuuuuu.',
  ],
  cat: [
    '.s...s....',
    '.ss.ss....',
    '.sssss....',
    'sssssess..',
    'ssssssssn.',
    '.slllss...',
    '..sss.....',
    '.uuuuuuu..',
    'uuuuuuuuu.',
    'uuuuuuuuu.',
  ],
  rabbit: [
    'ss........',
    '.ss.s.....',
    '.ss.s.....',
    '.sssss....',
    '.sssses...',
    '.sssssln..',
    '..sssll...',
    '.uuuuuuu..',
    'uuuuuuuuu.',
    'uuuuuuuuu.',
  ],
} as const;
const PASSENGER_LOOKS: ReadonlyArray<readonly [keyof typeof PASSENGER_ROWS, Record<string, Rgb>]> = [
  ['short', { s: P.skin, r: P.bark, u: P.red, n: P.tan }],
  ['long', { s: P.tan, r: P.ink, u: P.leaf, n: P.orange }],
  ['beanie', { s: P.skin, r: P.amber, u: P.azure, n: P.tan, h: P.red, H: P.wine, w: P.white }],
  ['bun', { s: P.oak, r: P.ink, u: P.pink, n: P.wood }],
  ['elder', { s: P.skin, r: P.silver, u: P.slate, n: P.tan, l: P.white, g: P.ink }],
  ['kid', { s: P.tan, r: P.red, u: P.yellow, n: P.orange }],
  ['cat', { s: P.grey, u: P.purple, n: P.pink, l: P.white }],
  ['listener', { s: P.wood, r: P.ink, u: P.orange, n: P.bark, k: P.silver }],
  ['long', { s: P.skin, r: P.yellow, u: P.purple, n: P.tan }],
  ['short', { s: P.oak, r: P.ink, u: P.cream, n: P.wood }],
  ['bear', { s: P.wood, u: P.green, n: P.ink, l: P.oak }],
  ['beanie', { s: P.wood, r: P.ink, u: P.magenta, n: P.bark, h: P.yellow, H: P.amber, w: P.white }],
  ['bun', { s: P.skin, r: P.wine, u: P.sky, n: P.tan }],
  ['rabbit', { s: P.white, u: P.red, n: P.pink, l: P.silver }],
  ['kid', { s: P.skin, r: P.amber, u: P.leaf, n: P.tan }],
  ['elder', { s: P.oak, r: P.grey, u: P.wine, n: P.wood, l: P.silver, g: P.ink }],
  ['listener', { s: P.skin, r: P.orange, u: P.navy, n: P.tan, k: P.red }],
  ['short', { s: P.tan, r: P.grey, u: P.blue, n: P.orange }],
];
/** Everyone who might be riding. A seat's own number picks who is in it. */
export const PASSENGERS = PASSENGER_LOOKS.map(([kind, legend]) => ({ kind, art: sprite(seated(PASSENGER_ROWS[kind]), { e: P.ink, ...legend }, P.ink) }));
export const PASSENGER_HEIGHT = 13;
