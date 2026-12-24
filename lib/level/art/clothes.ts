// What she wears: coats, hats, and what goes with them, by the weather
// (WARDROBE) and by the day (HOLIDAY_HATS). A new outfit is a `look` in the
// weather's list in WARDROBE, made of the hats and COATS above it.

import { sprite, type Rgb, type Sprite } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';
import type { SpecialDayKind } from '@/lib/level/calendar';

const P = PALETTE;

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

// ---------- coats ----------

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

// ---------- hats, hoods, muffs and glasses ----------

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

// ---------- what goes with what, by the weather ----------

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
