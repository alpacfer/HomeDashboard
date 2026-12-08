import { drawSprite, fillRect, sprite, type Frame } from './pixel';
import { PALETTE as P } from './tv-art';

export const PETS = ['mushroom-frog', 'teacup-octopus', 'lantern-bat', 'pocket-dragon', 'slime-rabbit'] as const;
export type Pet = typeof PETS[number];
export const PET_ROUTES = ['gap', 'wall', 'tunnel', 'bridge', 'hurdles'] as const;
export const PET_COLORS = 3;
export const PET_TRAIL = 20;
export const EGG_HEIGHT = 19;
export const SHELL_BREAK = 0.22;
export const HATCH_REVEAL = 0.33;
export const HATCH_PAUSE = 0.62;
export type PetEncounter = { pet: Pet; color: number; hatchedAt: number | null };
export type PetPose = 'walk' | 'air' | 'climb' | 'low' | 'sleep' | 'peek';

const RAMPS = [
  [P.wine, P.red, P.orange, P.cream], [P.forest, P.green, P.leaf, P.lime],
  [P.navy, P.blue, P.azure, P.ice], [P.plum, P.violet, P.lilac, P.petal],
  [P.wine, P.magenta, P.pink, P.blush], [P.wood, P.oak, P.amber, P.cream],
] as const;
const COLORS: Record<Pet, readonly number[]> = {
  'mushroom-frog': [0, 3, 5], 'teacup-octopus': [2, 4, 1],
  'lantern-bat': [3, 2, 4], 'pocket-dragon': [1, 0, 3], 'slime-rabbit': [1, 4, 2],
};
// Each silhouette has one large identifying shape at normal dashboard scale:
// the frog's canopy, the octopus's porcelain cup, the bat's scalloped wings,
// the dragon's swept tail and wing, and the rabbit's two jelly ears.
const SHAPES: Record<Exclude<Pet, 'lantern-bat'>, readonly string[]> = {
  'mushroom-frog': [
    '.......cccccc.......',
    '.....ccLbLLbbba.....',
    '...ccbbLbbbbbbbaa...',
    '..cLbbbbbbLLbbbbaa..',
    '.cbbbbLbbbbbbbbbaaa.',
    'cbbbbbbbbbbbbbbbaaa.',
    'aLLLLLaaaaaaaaaaaaa.',
    '...addtglggtlda.....',
    '....dtgeggtged.....',
    '...dttgeggtgedd....',
    '..dttggggggggrdd...',
    '.dttttgggggddddd...',
    '.dtgggddggggd......',
    '..dddd...dddd......',
  ],
  'teacup-octopus': [
    '.......cccccc.......',
    '.....ccLLLbbbaa.....',
    '....ccLbbbbbbbaa....',
    '....cbbbbbbbbbaa....',
    '...ccbbebbbebbaa....',
    '...cbbberbbebbaa....',
    '...aabbbbbbbbba.....',
    '...WWWWWWWWWWWssss..',
    '...WsWWWWWWWWs..ss..',
    '...WsssssssssA..sA..',
    '....ssWWWWssAAsAA...',
    '..cc.AAssAAA.......',
    '.cbaccbA.baa.aba....',
    'cbaa.aba.baa..aba...',
    '.aa...aa.aaa...aa...',
  ],
  'pocket-dragon': [
    '............LL..L....',
    '.......c....cc..c....',
    '......cca..ccbccb....',
    '......cbca.cbLbbba...',
    '.....cbcba.cbbebbaa..',
    '....ccbbcaacbbebbbba.',
    '...acbccaaabgggbraba.',
    'c..aaacbbaaaggggccaa.',
    'bc..aabcbbaagggggba..',
    'cbcaaabbbbaaaggga....',
    '.bcccbbbbbbaagaa.....',
    '..aabbbbbbaaada......',
    '....aabbaa.aada......',
    '.....aaa....aaa......',
  ],
  'slime-rabbit': [
    '.....cc.....cc......',
    '....cLLc...cLcc.....',
    '....cLbc..cLLbc.....',
    '....cbbca.cLbbca....',
    '....cbbba.ccbbca....',
    '.....cbbcccbbbaa....',
    '....ccbbbbbbbbbaa...',
    '...cLbbbbbbbbbaa....',
    '...cLbbbbbbebbaa....',
    '..cLbbbbbbbeebaa....',
    '.cLbbbbbbbbbbbraa...',
    'cbbbbbbbccbbbbbba...',
    'aabbbbbccccbbbbba...',
    '.aaabbbbbbbabbaaa...',
    '...aaaaaaaaaaaa.....',
  ],
};

// Body and wings share an anchor but are authored separately. The alternating
// downstroke keeps the scallops and both ears, rather than erasing half a bat.
const BAT_BODY = [
  'ba.....ab',
  'bLa...aLb',
  'bcbbbbbcb',
  '.bbbbbbb.',
  'cbWbbbWba',
  'cbebbbeaa',
  '.bbWrWba.',
  '..aaaaa..',
  '....i....',
  '...aza...',
  '..zYYYa..',
  '..zYLAa..',
  '...aaa...',
];
const BAT_WINGS = [
  [
    '.........................',
    'c.......................c',
    'cb.....................bc',
    'cbb...................bbc',
    'abbcc...............ccbba',
    'acbbbbcc.........ccbbbbca',
    'aabacbbbac.....cabbbcabaa',
    'aa...abbcaa...aacbba...aa',
    'a.....abaa.....aaba.....a',
    '.......aa.......aa.......',
  ],
  [
    '.........................',
    '..........................',
    '..........................',
    '..........................',
    '...cc...............cc...',
    '..cbbcc...........ccbbc..',
    '.cbbcbbaa.......aabbcbbc.',
    'cbbabcbbaa.....aabbcbabbc',
    'abaa.abbca.....acbba.aaba',
    'aa....aaa.......aaa....aa',
    'a.......................a',
  ],
];
const BAT_TUCKED = [
  '.....b.....b.....',
  '.....bL...Lb.....',
  '....bcbbbbbcb....',
  '...cbbWbbbWbba...',
  '..cbaebbbbeaaba..',
  '..abbaWrWbaabba..',
  '...aabbbbbbba....',
  '.....aaza........',
  '.....zYYa........',
  '......aa.........',
];

const LAG: Record<Pet, number> = {
  'mushroom-frog': 15, 'teacup-octopus': 12, 'lantern-bat': 16, 'pocket-dragon': 12, 'slime-rabbit': 14,
};
export const petLag = (pet: Pet) => LAG[pet];

function petRamp(pet: Pet, color: number) {
  return RAMPS[COLORS[pet][color]];
}

const MODES = ['walk', 'air', 'climb', 'low', 'sleep', 'peek'] as const;
const sprites = Object.fromEntries(PETS.map(pet => [pet, COLORS[pet].map((_, color) => {
  const [a, b, c, L] = petRamp(pet, color);
  const isLow = (mode: PetPose) => mode === 'low' || mode === 'sleep' || mode === 'peek';
  return Object.fromEntries(MODES.map(mode => [mode, [0, 1].map(beat => {
    const low = isLow(mode);
    let rows: readonly string[];
    if (pet === 'lantern-bat') {
      rows = low ? BAT_TUCKED : BAT_BODY.map((body, y) => Array.from({ length: 25 }, (_, x) => {
        return (body[x - 8] !== undefined && body[x - 8] !== '.') ? body[x - 8] : BAT_WINGS[beat][y]?.[x] ?? '.';
      }).join(''));
    } else {
      rows = SHAPES[pet];
      // Keep the eye and the identifying shape. Compress between them and
      // the feet for a low roof, not by sawing off the head or ears.
      if (low) rows = rows.filter((_, y) => ![1, 3, 5, 11].includes(y));
    }
    if (mode === 'sleep') rows = rows.map(row => row.replaceAll('e', 'i'));
    const edits: [number, number, string][] = [];
    if (!low && pet !== 'lantern-bat') {
      const row = rows.length - 1;
      const foot = pet === 'mushroom-frog' ? 'd' : 'a';
      if (beat) edits.push([pet === 'teacup-octopus' ? 3 : 7, row - 1, foot], [12, row, foot]);
      if (mode === 'climb') edits.push([15, rows.length - 4 - beat, foot]);
    }
    const width = Math.max(...rows.map(row => row.length));
    return { art: sprite(rows, {
      a, b, c, L, d: P.forest, t: P.green, g: P.leaf, l: P.lime, A: P.blue, s: P.sky,
      e: P.ink, i: P.bark, r: P.blush, W: P.white, z: P.wood, Y: P.yellow,
    }, P.ink, edits), width, height: rows.length };
  })]));
})]));

export function drawPet(frame: Frame, x: number, y: number, encounter: PetEncounter, pose: PetPose, time: number) {
  const { pet, color } = encounter;
  const beat = Math.floor(time * (pet === 'lantern-bat' ? 8 : pet === 'teacup-octopus' ? 7 : 9)) % 2;
  const { art, width, height } = sprites[pet][color][pose][beat];
  const rest = pose === 'sleep' || pose === 'peek';
  const low = pose === 'low' || rest;
  const hop = pose === 'walk' ? Math.sin(time * Math.PI * (pet === 'mushroom-frog' ? 7 : 5)) ** 2 : 0;
  const lift = low ? 0
    : pet === 'lantern-bat' ? 6 + beat
    : pet === 'mushroom-frog' ? Math.round(hop * 4)
    : pet === 'slime-rabbit' ? Math.round(hop * 2)
    : pet === 'pocket-dragon' && pose === 'air' ? beat : 0;
  drawSprite(frame, art, Math.round(x) - Math.floor(width / 2), Math.round(y) - height - lift);
}

const EGG = [
  '......WWWWW......',
  '....WWWLLLWWa....',
  '...WWLLLLLLLLa...',
  '..WWLLLccLLLLLa..',
  '..WLLLcbbcaLLLL..',
  '.WWLLLcbbaLLLLLa.',
  '.WLLLLLcLLLLLLLa.',
  '.WLLLLLLLccLLLLa.',
  'WWLLcccLLcbbLLLaa',
  'WLLLcbaLLLcLLLLaa',
  'WLLLcbaLLLLLLLLaa',
  'WLLLLLLLLLLccLLaa',
  'WLLLccLLLLLbbaaaa',
  '.LLLLcaLLLLcaaaa.',
  '.LLLLLLLLLLaaaaa.',
  '..WLLLLLLLaaaaa..',
  '...LLLaaaaaaaa...',
];
const CRACK: readonly [number, number, string][] = [
  [9, 2, 'k'], [8, 3, 'k'], [8, 4, 'k'], [7, 5, 'k'], [8, 6, 'k'], [9, 6, 'k'],
  [10, 7, 'k'], [10, 8, 'k'], [11, 9, 'k'], [12, 9, 'k'], [13, 10, 'k'], [14, 11, 'k'],
  [9, 8, 'k'], [8, 9, 'k'], [7, 9, 'k'], [6, 10, 'k'], [5, 11, 'k'], [4, 11, 'k'],
];
const SHELL_HALF = [
  'W...........W',
  'WL..L......WL',
  'WL.Wb...W.LLa',
  'WWLWWL.WWLcba',
  '.WLLLLLLLcbaa',
  '..LLLaaaaaaa.',
];
const CHIPS = [
  ['WW..', 'WLW.', '.LLb', '..La'],
  ['..WW', '.WLb', 'WLLb', 'LLb.', 'a...'],
  ['.W.', 'WLb', '.ba'],
  ['WW..', 'WLWa', '..aa'],
];
const eggSprites = RAMPS.map(([a, b, c]) => {
  const palette = { b, c, a: P.tan, L: P.cream, W: P.white, k: P.ink };
  // Pull the crown down by up to three pixels while the ground stays fixed.
  const squashed = [0, 1, 2, 3].map(pixels => {
    const rows = EGG.filter((_, n) => n < 4 || n >= 4 + pixels);
    return [
      sprite(rows, palette, P.ink),
      sprite(rows, palette, P.ink, CRACK.filter(([, y]) => y < 4 || y >= 4 + pixels).map(([x, y, value]) => [x, y >= 4 ? y - pixels : y, value])),
    ] as const;
  });
  return { squashed, half: sprite(SHELL_HALF, palette, P.ink), chips: CHIPS.map(rows => sprite(rows, palette, a)) };
});
const NEST = sprite([
  '...g...............g...', '..gg...ooooooo....ggg..', '.gd..ooooooooooo..gdd..',
  'g..oowwoooowwooooww..d.', '.oowoowwoowwoowwwbwoow.', '.wwoowwbbwooowwbbwwwwb.',
  '..bwbwwbwwbwwwbwwbwb...', '....bbbbwwwbwwbbbb.....',
], { g: P.leaf, d: P.green, o: P.oak, w: P.wood, b: P.bark }, P.ink);

export function eggFootLift(age: number) {
  if (age <= 0) return EGG_HEIGHT;
  if (age < SHELL_BREAK) return EGG_HEIGHT - Math.min(3, Math.round(age * 27));
  // Once the shell gives, the fox sinks down onto the nest instead of
  // teleporting to the ground on the crack frame.
  return Math.max(0, Math.round((EGG_HEIGHT - 3) * (1 - (age - SHELL_BREAK) / 0.25)));
}

export function drawPetNest(frame: Frame, x: number, y: number, encounter: PetEncounter, time: number) {
  const age = encounter.hatchedAt === null ? -1 : time - encounter.hatchedAt;
  const { squashed, half, chips } = eggSprites[COLORS[encounter.pet][encounter.color]];
  if (age < SHELL_BREAK) {
    const squash = EGG_HEIGHT - eggFootLift(age);
    const cracked = age >= 0.067 ? 1 : 0;
    const bounce = age < 0.067 && age >= 0 ? 1 : 0;
    drawSprite(frame, squashed[squash][cracked], x - 8 + bounce, y - EGG_HEIGHT + 1 + squash);
  } else {
    drawSprite(frame, half, x - 6, y - 9);
  }
  drawSprite(frame, NEST, x - 11, y - 8);
  if (age >= 0 && age < 0.13) {
    const reach = 10 + Math.floor(age * 42);
    fillRect(frame, x - reach - 4, y - 20, x - reach, y - 19, P.cream);
    fillRect(frame, x + reach, y - 21, x + reach + 4, y - 20, P.white);
    fillRect(frame, x + reach + 1, y - 15, x + reach + 3, y - 14, P.cream);
  }
  const burst = age - SHELL_BREAK;
  if (burst >= 0 && burst < 0.57) {
    for (let i = 0; i < chips.length; i++) {
      const side = i % 2 ? 1 : -1;
      const dx = side * Math.round(5 + (24 + i * 6) * burst);
      const dy = Math.min(-3, Math.round(-13 - (28 + (i % 3) * 13) * burst + 143 * burst * burst));
      drawSprite(frame, chips[i], x + dx - 1, y + dy);
    }
  }
}

const HUT = [
  '........ooooooo........', '......ooOOOoOOOOo......', '....ooOOOoooOOOOOOo....', '..ooOOoOOooOOoOOOOOOo..',
  '.oOOoooOOooOOOoOOOoooO.', 'oOoOOOoOOOOoOOOooOOoooo', '..wLwwwwwwwwwwwwbbb....',
  '..wwoow.......Lbwob....', '..woow..iiiii..bwob....', '..wwo...iiiii...wob....',
  '..wwL..iiiiiii..wob....', '..wow..iiiiiii..wob....', '..wowo.iiiiiii.bwob....', '..wwwwiiiiiiiiibbob....',
  '.booooboooboooboooob...',
];
// The same snug opening under different roofs, so the pet always fits.
export function drawPetShelter(frame: Frame, x: number, y: number, encounter: PetEncounter, time: number, settled: boolean) {
  drawSprite(frame, shelters[encounter.pet][encounter.color], x - 11, y - 16);
  if (settled && Math.floor(time * 2) % 4 === 1) {
    fillRect(frame, x + 7, y - 13, x + 10, y - 12, P.cream);
    fillRect(frame, x + 8, y - 14, x + 9, y - 11, P.cream);
  }
}
const shelters = Object.fromEntries(PETS.map(pet => [pet, COLORS[pet].map((_, color) => {
  const [o, O, L] = petRamp(pet, color);
  return sprite(HUT, { o, O, L, w: P.wood, b: P.bark, i: P.night }, P.ink);
})]));
