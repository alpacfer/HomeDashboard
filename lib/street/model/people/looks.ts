// Who is who: 64 people, by their number in lib/street/who.ts. Everything about
// them is decided here. Next to each other they differ in most of it, so that two
// who come along together do not look related.

import type { Bottom, Gear, Hem, Sleeve, Top } from './clothes';
import type { Figure } from './figure';
import type { Feature, Hair, Hat } from './head';
import type { BuildName } from './stance';

// Few enough colours that the renderer has little to mix when the light changes.
export const cloth = {
  white: 0xf0ece0, cream: 0xe4ddca, sand: 0xcbb083, camel: 0xb98450, brown: 0x80483b, chocolate: 0x4a3228, black: 0x26252e, charcoal: 0x44454f,
  grey: 0x8d8f98, silver: 0xb9bcc2, red: 0xc9473b, wine: 0x7a2f3c, coral: 0xe07a5a, orange: 0xe07f2c, mustard: 0xd9a22f, yellow: 0xf2cf3f,
  lime: 0xa9bf3f, olive: 0x626438, forest: 0x2f5e46, green: 0x38856b, mint: 0x9fd0b0, teal: 0x236779, sky: 0x7fb4d6, blue: 0x3f74b5,
  royal: 0x2c4fa0, navy: 0x2b3552, denim: 0x4a6a96, faded: 0x8aa4c0, violet: 0x6f5596, plum: 0x5a3557, pink: 0xd98aa6, magenta: 0xb8437a,
  // Only the clothes of those who come to help.
  signal: 0xdcec48,
};
export type Cloth = keyof typeof cloth;
// From the lightest to the darkest.
export const skins = [0xf6d3b6, 0xf2bd8e, 0xe4a278, 0xd08f60, 0xb87a4c, 0x9a5d40, 0x77412e, 0x5a3426];
export const hairs = {
  black: 0x1e1b21, dark: 0x3a2622, brown: 0x6b4226, chestnut: 0x8f4a28, ginger: 0xc8642c, straw: 0xb08a4e, blond: 0xe3bb66, platinum: 0xeadfbe,
  grey: 0x9c9ba0, white: 0xe2e0da, rose: 0xd9688f,
};
type Shade = keyof typeof hairs;

// The panels of an umbrella, by turns. Everybody has one of these.
const umbrellas: [Cloth, Cloth][] = [
  ['black', 'charcoal'], ['red', 'red'], ['navy', 'white'], ['mustard', 'mustard'], ['green', 'mint'], ['black', 'black'], ['violet', 'pink'],
  ['sky', 'sky'], ['coral', 'cream'], ['royal', 'royal'], ['wine', 'wine'],
];

type More = {
  hat?: [Hat, Cloth, Cloth?];
  face?: Feature[];
  gear?: [Gear, Cloth, Cloth?];
  scarf?: Cloth;
  aid?: Figure['aid'];
  // Gloves, or mittens.
  hands?: Cloth;
};
// A top is its kind, its colour, and then those of its trimmings and its sleeves.
// What is on the shins is of the trousers, unless it is boots, tights or nothing.
export function person(
  build: BuildName, skin: number, [hair, shade]: [Hair, Shade], [top, colour, trim = colour, sleeve = colour]: [Top, Cloth, Cloth?, Cloth?],
  [bottom, below, shin]: [Bottom, Cloth, (Cloth | 'bare')?], shoes: Cloth, more: More = {},
): Figure {
  const { hat, gear, scarf } = more, tone = skins[skin];
  const dye = (name: Cloth | undefined) => (name ? cloth[name] : 0);
  const sleeves: Sleeve = top === 'jersey' || top === 'plain' ? 'short' : top === 'puffer' || top === 'snowsuit' ? (sleeve === colour ? 'thick' : 'long') : 'long';
  const hems: Hem[] = top === 'coat' || top === 'parka' || top === 'dress' ? [top] : bottom === 'skirt' ? [bottom] : [];
  if (bottom === 'gown') hems.push(bottom);
  return {
    build, hair, hat: hat?.[0], features: more.face ?? [], top, sleeve: sleeves, bottom, hems, gear: gear?.[0], scarf: !!scarf, aid: more.aid,
    dyes: [
      tone, hairs[shade], dye(hat?.[1]), dye(hat?.[2] ?? hat?.[1]), cloth[colour], cloth[sleeve], cloth[trim], more.hands ? cloth[more.hands] : tone,
      cloth[below], shin === 'bare' ? tone : cloth[shin ?? below], cloth[shoes], dye(gear?.[1]), dye(gear?.[2] ?? gear?.[1]), dye(scarf), cloth.black, cloth.black,
    ],
  };
}

export const under = (one: Figure, first: Cloth, second: Cloth): Figure => ({ ...one, dyes: [...one.dyes.slice(0, -2), cloth[first], cloth[second]] });

export const looks: Figure[] = [
  person('medium', 1, ['short', 'chestnut'], ['jacket', 'red', 'cream'], ['pant', 'denim'], 'white', { gear: ['backpack', 'navy', 'faded'] }),
  person('tall', 6, ['cropped', 'black'], ['coat', 'camel', 'brown'], ['slim', 'black'], 'brown', { scarf: 'mustard' }),
  person('small', 3, ['long', 'dark'], ['puffer', 'mustard'], ['slim', 'black'], 'white', { hat: ['beanie', 'cream', 'cream'] }),
  person('round', 0, ['ring', 'ginger'], ['sweater', 'forest', 'cream'], ['pant', 'sand'], 'brown', { face: ['beard'] }),
  person('slim', 4, ['long', 'dark'], ['coat', 'plum', 'pink'], ['gown', 'charcoal'], 'black', { hat: ['headscarf', 'teal'], gear: ['messenger', 'sand', 'camel'] }),
  person('broad', 1, ['short', 'blond'], ['hoodie', 'grey', 'silver'], ['pant', 'faded'], 'red', { hat: ['cap', 'royal', 'royal'] }),
  person('medium', 7, ['afro', 'black'], ['yoke', 'orange', 'cream'], ['slim', 'navy'], 'white'),
  person('slim', 0, ['bun', 'dark'], ['blazer', 'navy', 'navy'], ['skirt', 'wine', 'black'], 'black', { gear: ['messenger', 'brown'] }),
  person('tall', 3, ['short', 'black'], ['jersey', 'royal'], ['shorts', 'white', 'royal'], 'black'),
  person('medium', 1, ['bob', 'ginger'], ['dress', 'green', 'forest'], ['skirt', 'green', 'black'], 'chocolate', { hat: ['beret', 'wine'], scarf: 'cream' }),
  person('small', 5, ['ponytail', 'black'], ['yoke', 'magenta', 'black', 'black'], ['slim', 'charcoal'], 'lime', { hat: ['headphones', 'white'] }),
  person('broad', 0, ['none', 'brown'], ['plaid', 'red', 'black'], ['pant', 'navy'], 'camel', { face: ['beard'] }),
  person('slim', 1, ['long', 'blond'], ['parka', 'olive', 'cream'], ['slim', 'black'], 'white'),
  person('medium', 5, ['bun', 'black'], ['puffer', 'navy'], ['wide', 'cream'], 'white', { hat: ['headscarf', 'mustard'] }),
  person('round', 3, ['curly', 'dark'], ['coat', 'red', 'wine'], ['slim', 'black'], 'black', { gear: ['tote', 'cream', 'cream'] }),
  person('tall', 0, ['short', 'grey'], ['blazer', 'charcoal', 'red'], ['pant', 'charcoal'], 'black', { face: ['glasses'], gear: ['messenger', 'chocolate'] }),
  person('small', 1, ['mop', 'rose'], ['hoodie', 'black', 'violet'], ['skirt', 'red', 'black'], 'black'),
  person('broad', 6, ['short', 'black'], ['puffer', 'teal'], ['pant', 'faded'], 'white', { hat: ['beanie', 'red', 'red'] }),
  person('slim', 2, ['topknot', 'dark'], ['sweater', 'cream', 'navy'], ['pant', 'denim'], 'brown', { face: ['beard'], gear: ['backpack', 'mustard', 'brown'] }),
  person('medium', 0, ['bob', 'chestnut'], ['coat', 'sky', 'white'], ['wide', 'charcoal'], 'white', { scarf: 'coral' }),
  person('tall', 5, ['ponytail', 'black'], ['parka', 'yellow', 'yellow'], ['slim', 'navy', 'red'], 'red'),
  person('round', 1, ['short', 'brown'], ['plain', 'sky'], ['shorts', 'sand', 'bare'], 'white', { hat: ['cap', 'green', 'green'], gear: ['crossbody', 'black'] }),
  person('small', 6, ['long', 'black'], ['blazer', 'magenta', 'white'], ['wide', 'white'], 'black', { gear: ['tote', 'mustard'] }),
  person('medium', 3, ['quiff', 'black'], ['jacket', 'black', 'silver'], ['slim', 'faded'], 'brown', { face: ['shades'] }),
  person('slim', 0, ['long', 'ginger'], ['jacket', 'mint', 'white'], ['pant', 'denim'], 'sand', { hat: ['helmet', 'white', 'coral'], gear: ['backpack', 'coral', 'wine'] }),
  person('broad', 5, ['cropped', 'black'], ['coat', 'navy', 'black'], ['pant', 'grey'], 'brown', { face: ['beard'], scarf: 'red' }),
  person('medium', 1, ['long', 'chestnut'], ['dress', 'coral', 'white', 'white'], ['skirt', 'coral', 'bare'], 'camel', { hat: ['sunhat', 'sand', 'wine'] }),
  person('tall', 0, ['ponytail', 'blond'], ['puffer', 'red', 'red', 'cream'], ['slim', 'navy', 'camel'], 'camel'),
  person('small', 3, ['curly', 'chestnut'], ['hoodie', 'orange', 'brown'], ['wide', 'olive'], 'white', { hat: ['headphones', 'black'] }),
  person('round', 7, ['short', 'black'], ['jacket', 'brown', 'sand'], ['pant', 'denim'], 'black', { hat: ['flatcap', 'charcoal'] }),
  person('slim', 1, ['long', 'straw'], ['coat', 'cream', 'camel'], ['slim', 'black', 'chocolate'], 'chocolate', { hat: ['beanie', 'navy', 'navy'] }),
  person('medium', 5, ['short', 'black'], ['hoodie', 'forest', 'green'], ['pant', 'black'], 'red', { hat: ['hood', 'forest'] }),
  person('tall', 4, ['afro', 'dark'], ['sailor', 'white'], ['pant', 'mustard'], 'white', { gear: ['crossbody', 'navy'] }),
  person('broad', 0, ['short', 'white'], ['jacket', 'blue', 'navy'], ['pant', 'sand'], 'brown', { face: ['glasses'], gear: ['backpack', 'olive', 'black'] }),
  person('small', 2, ['bun', 'brown'], ['coat', 'mustard', 'brown'], ['slim', 'plum'], 'chocolate', { gear: ['messenger', 'wine'] }),
  person('slim', 7, ['pigtails', 'black'], ['yoke', 'denim', 'faded'], ['gown', 'coral', 'bare'], 'white'),
  person('medium', 0, ['none', 'grey'], ['sweater', 'plum', 'violet'], ['pant', 'charcoal'], 'brown', { face: ['glasses', 'moustache'] }),
  person('round', 4, ['bun', 'black'], ['coat', 'teal', 'mint'], ['wide', 'black'], 'white', { hat: ['headscarf', 'pink'], gear: ['tote', 'black'] }),
  person('tall', 1, ['long', 'brown'], ['parka', 'navy', 'orange'], ['pant', 'faded'], 'sand', { face: ['beard'] }),
  person('small', 2, ['bob', 'black'], ['puffer', 'wine'], ['wide', 'cream'], 'black', { face: ['glasses'], scarf: 'white' }),
  person('broad', 1, ['quiff', 'blond'], ['plain', 'white'], ['shorts', 'navy', 'bare'], 'orange', { face: ['shades'] }),
  person('slim', 6, ['cropped', 'black'], ['yoke', 'violet', 'white'], ['slim', 'violet'], 'white', { gear: ['messenger', 'black', 'grey'] }),
  person('medium', 1, ['ponytail', 'ginger'], ['sweater', 'silver', 'grey'], ['skirt', 'denim', 'wine'], 'brown', { scarf: 'forest' }),
  person('tall', 5, ['short', 'black'], ['coat', 'olive', 'chocolate'], ['pant', 'faded'], 'white', { hat: ['cap', 'wine', 'wine'] }),
  person('round', 0, ['curly', 'straw'], ['hoodie', 'pink', 'magenta'], ['slim', 'charcoal'], 'sand', { gear: ['tote', 'green'] }),
  person('small', 7, ['afro', 'black'], ['jacket', 'yellow', 'navy'], ['pant', 'denim'], 'coral', { gear: ['backpack', 'magenta', 'violet'] }),
  person('slim', 3, ['short', 'dark'], ['blazer', 'sand', 'teal'], ['pant', 'sand'], 'brown', { face: ['shades'] }),
  person('broad', 1, ['short', 'ginger'], ['jacket', 'forest', 'lime'], ['pant', 'chocolate'], 'black', { hat: ['beanie', 'orange', 'orange'], face: ['beard'], gear: ['backpack', 'grey', 'charcoal'] }),
  // The old.
  person('oldSmall', 0, ['curly', 'white'], ['coat', 'wine', 'pink'], ['skirt', 'grey', 'sand'], 'black', { aid: 'stick', scarf: 'sky' }),
  person('oldLarge', 1, ['ring', 'grey'], ['jacket', 'sand', 'brown'], ['pant', 'brown'], 'brown', { hat: ['flatcap', 'olive'], face: ['glasses'], aid: 'stick' }),
  person('oldSmall', 5, ['bun', 'grey'], ['puffer', 'violet'], ['wide', 'navy'], 'white', { aid: 'rollator' }),
  person('oldLarge', 3, ['none', 'grey'], ['sweater', 'olive', 'mustard'], ['pant', 'grey'], 'black', { face: ['moustache'] }),
  person('oldSmall', 1, ['bob', 'white'], ['coat', 'sky', 'white'], ['wide', 'cream'], 'sand', { gear: ['messenger', 'red'] }),
  person('oldLarge', 6, ['short', 'grey'], ['blazer', 'charcoal', 'mustard'], ['pant', 'charcoal'], 'brown', { face: ['beard', 'glasses'], aid: 'stick', scarf: 'mustard' }),
  person('oldSmall', 2, ['short', 'white'], ['jacket', 'pink', 'white'], ['pant', 'sand'], 'white', { hat: ['sunhat', 'cream', 'blue'] }),
  person('oldLarge', 0, ['short', 'white'], ['puffer', 'orange'], ['pant', 'denim'], 'black', { hat: ['beanie', 'navy', 'navy'], aid: 'stick' }),
  // The children, the small and the bigger ones by turns.
  person('little', 0, ['mop', 'blond'], ['snowsuit', 'red'], ['pant', 'red'], 'royal', { hat: ['pompom', 'yellow', 'white'], hands: 'yellow' }),
  person('pupil', 5, ['pigtails', 'black'], ['jacket', 'pink', 'white'], ['slim', 'violet'], 'white', { gear: ['satchel', 'teal', 'yellow'] }),
  person('little', 6, ['afro', 'black'], ['parka', 'yellow', 'yellow'], ['pant', 'navy', 'green'], 'green'),
  person('pupil', 1, ['short', 'brown'], ['hoodie', 'blue', 'yellow'], ['pant', 'faded'], 'orange', { hat: ['backwards', 'red', 'red'], gear: ['satchel', 'lime', 'forest'] }),
  person('little', 3, ['mop', 'black'], ['jersey', 'red'], ['shorts', 'white', 'bare'], 'black'),
  person('pupil', 0, ['ponytail', 'ginger'], ['coat', 'mint', 'white'], ['skirt', 'magenta', 'magenta'], 'chocolate', { face: ['glasses'], gear: ['satchel', 'red', 'pink'] }),
  person('little', 2, ['short', 'dark'], ['snowsuit', 'teal'], ['pant', 'teal'], 'orange', { hat: ['helmet', 'orange', 'white'], hands: 'orange' }),
  person('pupil', 7, ['curly', 'black'], ['puffer', 'orange', 'orange', 'navy'], ['pant', 'grey'], 'white', { hat: ['beanie', 'lime', 'lime'], gear: ['satchel', 'navy', 'sky'] }),
].map((one, who) => under(one, ...umbrellas[(who * 7 + (who >> 3)) % umbrellas.length]));
