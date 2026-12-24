// The creatures, the ones that fly, and the snowman, drawn as ASCII: a, b and
// c are the shade, base and light of whichever ramp one is given, and the
// other letters the colours that never change (FIXED in things.ts). A new one
// is its drawing and its place in a list at the bottom of this file. How big
// it may be is THING_LIMITS in things.ts.

import type { Drawing } from './things';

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

// ---------- the snowman ----------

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

// ---------- the lists ----------

// In the order a thing's `skin` number picks them, wrapped to how many there are.
export const CRITTERS: readonly Drawing[] = [
  { name: 'slime', frames: SLIME }, { name: 'hedgehog', frames: HEDGEHOG }, { name: 'snail', frames: SNAIL }, { name: 'crab', frames: CRAB },
  { name: 'pigeon', frames: PIGEON }, { name: 'ladybug', frames: LADYBUG }, { name: 'frog', frames: FROG },
];
export const FLYERS: readonly Drawing[] = [
  { name: 'crow', frames: CROW }, { name: 'gull', frames: GULL }, { name: 'bat', frames: BAT }, { name: 'bee', frames: BEE },
  { name: 'owl', frames: OWL },
];
export const SNOWMEN: readonly Drawing[] = [{ name: 'snowman', frames: [SNOWMAN] }];
