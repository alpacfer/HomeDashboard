// Who is on the bus: the drivers and the passengers. A new one is a line in
// DRIVER_LOOKS or PASSENGER_LOOKS, and a drawing in the ROWS above it if none
// of those there will do.

import { sprite, type Rgb } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';

const P = PALETTE;

// ---------- drivers ----------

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

// ---------- passengers ----------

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
