import { drawSprite, fillRect, sprite, type Frame } from './pixel';
import { PALETTE as P } from './tv-art';

export const PETS = ['mushroom-frog', 'teacup-octopus', 'lantern-bat', 'pocket-dragon', 'slime-rabbit'] as const;
export type Pet = typeof PETS[number];
export const PET_ROUTES = ['gap', 'wall', 'tunnel', 'bridge', 'hurdles'] as const;
export const PET_COLORS = 3;
export const PET_TRAIL = 20;
export const EGG_HEIGHT = 11;
export const HATCH_PAUSE = 0.34;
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
const SHAPES: Record<Pet, readonly string[]> = {
  'mushroom-frog': [
    '.....cccc......', '....cLbbbc.....', '..ccbbLbbba....', '.cLbbbbLbbba...',
    'cbbbbbbbbbaaa..', '..aaaattata....', '....tgtegte....', '...ttgggggr....',
    '..ttgggggd.....', '.dddgggddd.....',
  ],
  'teacup-octopus': [
    '......ccc......', '....ccbbba.....', '...ccbbLbaa....', '...cbbebeba....',
    '....bbbrbba....', '..LLLLLLLLL.e..', '.lgggggggdlle..', '..tgggggd.ee...',
    '..dtgdgdt......', '.aa.ddd.aa.....',
  ],
  'lantern-bat': [
    '....c....c.....', '...cca..aca....', '.c..cccccc..c..', 'caccaaccbacca..',
    'cbbbbcbbebbbea.', '.abbcbbbgbbaa..', '..aa.abbb.a....', '......L........',
    '.....LrL.......', '......d........',
  ],
  'pocket-dragon': [
    '........c..c...', '....c...cacca..', '....c..ccbbba..', '...ca.ccbbeba..',
    'c..cbcbbbbbbba.', 'accaabbbtttada.', '.aabbbbbtg.....', '..aabbbtg......',
    '....abbgg......', '....aa..dd.....',
  ],
  'slime-rabbit': [
    '......c...c....', '.....cbc.cb....', '....cbLc.ba....', '....cbbcbba....',
    '....ccbbbba....', '...cLbbbbeba...', '..cLbbbbbbbba..', '.cbbbbbbbbLba..',
    '.cbbbbbbbbbra..', '..aabbaabbaa...',
  ],
};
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
  const [d, t, g, l] = pet === 'mushroom-frog' ? RAMPS[1] : pet === 'teacup-octopus' ? RAMPS[2] : RAMPS[5];
  return Object.fromEntries(MODES.map(mode => [mode, [0, 1].map(beat => {
    let rows = SHAPES[pet].map(row => mode === 'sleep' ? row.replaceAll('e', 'a').replaceAll('r', 'b') : row);
    if (mode === 'low' || mode === 'sleep' || mode === 'peek') rows = [...rows.slice(2, 7), ...rows.slice(8)];
    if (pet === 'lantern-bat' && beat && mode !== 'sleep' && mode !== 'peek') {
      rows = rows.map((row, i) => i <= 5 && i > 0 ? row.replace(/^.{3}/, i === 4 ? 'cca' : '...') : row);
    }
    const foot = pet === 'mushroom-frog' ? 'd' : 'a';
    const edits: [number, number, string][] = [];
    if (mode !== 'sleep' && mode !== 'peek' && pet !== 'lantern-bat') {
      const row = rows.length - 1;
      edits.push([beat ? 5 : 6, row, foot], [beat ? 9 : 10, row, foot]);
      if (mode === 'climb') edits.push([12, rows.length - 3 - beat, foot]);
    }
    return sprite(rows, { a, b, c, L, d, t, g, l, e: P.ink, r: P.amber }, P.ink, edits);
  })]));
})]));

export function drawPet(frame: Frame, x: number, y: number, encounter: PetEncounter, pose: PetPose, time: number) {
  const { pet, color } = encounter;
  const beat = Math.floor(time * (pet === 'lantern-bat' ? 12 : pet === 'teacup-octopus' ? 7 : 9)) % 2;
  const art = sprites[pet][color][pose][beat];
  const rest = pose === 'sleep' || pose === 'peek';
  const low = pose === 'low' || rest;
  const hop = pose === 'walk' ? (Math.sin(time * Math.PI * (pet === 'mushroom-frog' ? 7 : 5)) ** 2) : 0;
  const lift = low ? 0
    : pet === 'lantern-bat' ? 2 + beat
    : pet === 'mushroom-frog' ? Math.round(hop * 4)
    : pet === 'slime-rabbit' ? Math.round(hop * 2)
    : pet === 'pocket-dragon' && pose === 'air' ? beat : 0;
  drawSprite(frame, art, Math.round(x) - 7, Math.round(y) - (low ? 8 : 11) - lift);
}

const EGG = [
  '...LLL...', '..Lcccb..', '.Lcccbba.', '.ccLcbba.', 'cccbcbbaa', 'ccbLbbbaa', '.bbbaaaa.',
];
const eggSprites = RAMPS.map(([a, b, c, L]) => sprite(EGG, { a, b, c, L }, P.ink));
const NEST = sprite([
  '..g.........g..', '.gg.ooooo..ggg.', 'd..ooooooo...d.', '.oooooowwwwwww.', '..wwoowwwbwbb..', '...bbwwwbbbb...',
], { g: P.leaf, d: P.green, o: P.oak, w: P.wood, b: P.bark }, P.ink);

export function drawPetNest(frame: Frame, x: number, y: number, encounter: PetEncounter, time: number) {
  const age = encounter.hatchedAt === null ? -1 : time - encounter.hatchedAt;
  const [, , gleam, tip] = petRamp(encounter.pet, encounter.color);
  if (age < 0) drawSprite(frame, eggSprites[COLORS[encounter.pet][encounter.color]], x - 4, y - EGG_HEIGHT + 1);
  drawSprite(frame, NEST, x - 7, y - 6);
  if (age < 0) return;
  const box = (u: number, v: number, w: number, h: number, colour: typeof P.ink) => fillRect(frame, x + u, y + v, x + u + w, y + v + h, colour);
  box(-4, -5, 3, 2, gleam); box(2, -4, 3, 2, tip); box(-2, -3, 4, 1, tip);
  if (age < 0.38) {
    for (let i = 0; i < 7; i++) {
      const dx = Math.round((i - 3) * (2 + 11 * age));
      const dy = Math.round(-8 - (16 + (i % 3) * 17) * age + 82 * age * age);
      box(dx, dy, 1 + i % 2, 1 + i % 2, i % 2 ? tip : gleam);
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
