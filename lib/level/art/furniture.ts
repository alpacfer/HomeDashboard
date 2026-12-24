// The street furniture she vaults, low and tall, drawn as ASCII: a, b and c
// are the shade, base and light of whichever ramp one is given, and the other
// letters the colours that never change (FIXED in things.ts). A new one is its
// drawing and its place in a list at the bottom of this file. How big it may
// be is THING_LIMITS in things.ts.

import type { Drawing } from './things';

// ---------- low: a hop or a quick vault ----------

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

// ---------- tall: up it and over ----------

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

// ---------- the lists ----------

const still = (name: string, rows: readonly string[]): Drawing => ({ name, frames: [rows] });
// In the order a thing's `skin` number picks them, wrapped to how many there are.
export const LOW: readonly Drawing[] = [
  still('crate', CRATE), still('barrel', BARREL), still('bin', BIN), still('cone', CONE), still('hydrant', HYDRANT),
  still('suitcase', SUITCASE), still('rock', ROCK), still('parcel', PARCEL),
];
export const TALL: readonly Drawing[] = [
  still('postbox', POSTBOX), still('crates', [...CRATE, ...CRATE]), still('barrels', [...BARREL, ...BARREL]), still('signal', SIGNAL),
  still('cactus', CACTUS),
];
