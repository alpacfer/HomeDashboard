// Who runs the level and what stands in her way: the fox, the creatures, the
// street furniture and the coin. The furniture is drawn once as ASCII in three
// letters of shading -- a shade, b base, c light -- and then recoloured through
// every ramp of the palette, which is how eighteen drawings become a level
// where the same crate seldom comes round twice. See docs/LEVEL.md.

import { sprite, type Rgb, type Sprite } from './pixel';
import { PALETTE } from './tv-art';
import type { ThingClass } from './level-world';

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
    still('suitcase', SUITCASE), still('rock', ROCK),
  ],
  tall: [
    still('postbox', POSTBOX), still('crates', [...CRATE, ...CRATE]), still('barrels', [...BARREL, ...BARREL]), still('signal', SIGNAL),
    still('cactus', CACTUS),
  ],
  snowman: [still('snowman', SNOWMAN)],
};

// What a jump has to clear, outline included. The generator's arcs are sized
// for these (lib/level-world.ts), and the test holds every drawing to them.
export const THING_LIMITS: Record<ThingClass, { width: number; height: number }> = {
  critter: { width: 17, height: 12 },
  low: { width: 16, height: 15 },
  tall: { width: 14, height: 28 },
  snowman: { width: 16, height: 19 },
};

// Flattened: three rows of the standing drawing, the eyes among them.
function squashed(rows: readonly string[]): string[] {
  return [rows[1], rows[Math.floor(rows.length / 2)], rows[rows.length - 2]];
}

const cache = new Map<string, Sprite>();

/**
 * The sprite of one thing: its class, which of the class's skins, which ramp,
 * and which frame -- 0 and 1 to shuffle, 'flat' once it has been landed on.
 * Skin and ramp wrap, so any number the generator rolled picks something.
 */
export function thingSprite(cls: ThingClass, skin: number, ramp: number, frame: 0 | 1 | 'flat' = 0): Sprite {
  const drawings = SKINS[cls];
  const drawing = drawings[skin % drawings.length];
  const colours = RAMPS[ramp % RAMPS.length];
  const key = cls + ':' + drawing.name + ':' + (ramp % RAMPS.length) + ':' + frame;
  let made = cache.get(key);
  if (!made) {
    const rows = frame === 'flat' ? squashed(drawing.frames[0]) : drawing.frames[frame % drawing.frames.length];
    made = sprite(rows, { ...FIXED, a: colours[0], b: colours[1], c: colours[2] }, P.ink);
    cache.set(key, made);
  }
  return made;
}

/** The authored size of a drawing, which is what places it: its feet are its last row. */
export function thingSize(cls: ThingClass, skin: number, frame: 0 | 1 | 'flat' = 0) {
  const drawings = SKINS[cls];
  const drawing = drawings[skin % drawings.length];
  const rows = frame === 'flat' ? squashed(drawing.frames[0]) : drawing.frames[frame % drawing.frames.length];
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
  // The stride open, a paw reaching forward; and the legs passing under her.
  runA: fox(row(14, '....ooocccooo'), row(19, '..o.oo....oo'), row(20, '...oo......oo'), row(21, '..ff.......fff')),
  runB: fox(row(14, '...oooocccoo'), row(15, 'c...ooocccoo'), row(16, 'oc..ooocccoo'), row(19, '..o...ooo'), row(20, '......oo.oo'), row(21, '......ff..ff')),
  // In the air: legs tucked forward, the tail streaming.
  jump: fox(row(14, '....ooocccooo'), row(15, '....ooocccoo'), row(16, 'c...ooocccoo'), row(17, 'ooo.oooccco'), row(18, '.ooooooooooo'), row(19, '.....oo...oof'), row(20, '....oof'), row(21, '')),
  up: fox(PAWS_UP),
} as const;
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
