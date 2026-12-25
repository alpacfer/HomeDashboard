// What grows in the beds, on the lawns and in pots.
import type { Model } from '@/lib/street/render';
import { lawn, leaves, white } from '../materials';
import { blades, blossom, cards, fallen, lathe, petals, rod, spikes, twigs, type Chance, type Draw } from './kit';

const GREENS = [0x5a7436, 0x6a8040, 0x4c6833, 0x66813f, 0x55703f] as const, BOX = [0x4f6d35, 0x466331, 0x5a7436] as const, SOIL = 0x5b4636;
const ROUND = [[0, 1], [0.32, 0.93], [0.47, 0.68], [0.5, 0.42], [0.36, 0]] as const;
// A shrub: cards of leaves that cross in the middle. Close by there is a dark body inside,
// and smaller cards lean out of it all round, so that it is not the same from every side.
function bush(m: Model, w: number, h: number, colour: number, rich: boolean, spin: number) {
  cards(m, rich ? 3 : 2, w * 1.12, -0.04, h * 1.1, colour, leaves, spin);
  if (!rich) return;
  lathe(m, 0, 0, ROUND.map(([r, y]) => [r * w * 0.7, y * h * 0.8] as const), 6, shadow(colour), lawn, 1, 1, spin);
  for (let i = 0; i < 7; i++) {
    const a = spin + i * 2.4, away = w * (i < 5 ? 0.27 : 0.1), size = w * (i < 5 ? 0.6 : 0.66), y = h * (i < 5 ? 0.02 + 0.17 * (i % 3) : 0.42);
    m.at(away * Math.sin(a), 0, away * Math.cos(a), -a + 0.4 * ((i % 3) - 1)).wall(-size / 2, y, 0, size, Math.min(size, h * 1.1 - y), colour, leaves, true);
  }
}
const shadow = (colour: number) => ((colour >> 1) & 0x7f7f7f) + ((colour >> 2) & 0x3f3f3f);

export const shrub: Draw = (m, r, rich) => {
  const h = r.between(0.8, 1.6);
  bush(m, h * r.between(0.85, 1.15), h, r.pick([...GREENS, 0x748548, 0x7a6238]), rich, r.rng());
};
const flowering = (paint: readonly number[], low: number, high: number, broad: number) => (m: Model, r: Chance, rich: boolean) => {
  const h = r.between(low, high), w = h * broad, colour = r.pick(GREENS), hue = r.pick(paint), spin = r.rng();
  bush(m, w, h, colour, rich, spin);
  if (rich) lathe(m, 0, 0, ROUND.map(([u, y]) => [u * w * 0.98, 0.02 + y * h * 0.98] as const), 7, hue, petals, 1, 1, spin + 0.2);
  else cards(m, 2, w * 1.16, 0.04 * h, h * 1.08, hue, blossom, spin + 0.09);
};
export const rhododendron: Draw = flowering([0x8d5aa3, 0xa873b8, 0xc76a94, 0xe9dfe0, 0xb8486e], 1.2, 1.8, 1.1);
export const rose: Draw = flowering([0xb5343c, 0xd4707c, 0xe8dcc8, 0xe0b450], 0.7, 1.1, 0.75);
export const hydrangea: Draw = flowering([0x7d8fc4, 0xc48aa8, 0xe4e0d4], 0.8, 1, 1.05);
export const forsythia: Draw = flowering([0xe3c23c], 1.3, 1.8, 0.95);

// Clipped: a ball, a cube, or a column.
export const ball: Draw = (m, r, rich) => {
  const w = r.between(0.5, 0.92), colour = r.pick(BOX), h = w * 0.94;
  lathe(m, 0, 0, rich ? [[0, h], [w * 0.3, h * 0.92], [w * 0.47, h * 0.66], [w * 0.49, h * 0.42], [w * 0.36, h * 0.12], [w * 0.2, 0]] : [[0, h], [w * 0.42, h * 0.78], [w * 0.47, h * 0.36], [w * 0.24, 0]], rich ? 8 : 5, colour, lawn);
};
export const cube: Draw = (m, r, rich) => {
  const w = r.between(0.5, 0.75), h = w * r.between(0.8, 1.15), colour = r.pick(BOX);
  m.box(-w / 2, 0, -w / 2, w, h, w, colour, lawn);
  if (rich) for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2).wall(-w / 2 - 0.02, 0, w / 2 + 0.025, w + 0.04, h + 0.04, colour, twigs);
};
export const thuja: Draw = (m, r, rich) => {
  const h = r.between(2.1, 3.2), w = r.between(0.6, 0.85), colour = r.pick([0x3f5e3a, 0x4c6833, 0x46643a, 0x8a8a3c]), spin = r.rng();
  lathe(m, 0, 0, rich ? [[0, h], [w * 0.24, h * 0.86], [w * 0.46, h * 0.5], [w * 0.5, h * 0.2], [w * 0.38, 0]] : [[0, h], [w * 0.46, h * 0.45], [w * 0.42, 0]], rich ? 7 : 4, colour, lawn, 1, 1, spin);
  if (rich) cards(m, 2, w * 1.15, 0.05, h * 1.02, colour, leaves, spin);
};
export const juniper: Draw = (m, r, rich) => {
  const w = r.between(1.2, 1.8), h = r.between(0.4, 0.7), colour = r.pick([0x5d7a5c, 0x51704f, 0x6d8a58]), spin = r.rng();
  lathe(m, 0, 0, [[0, h], [w * 0.3, h * 0.72], [w * 0.5, 0.08], [w * 0.4, 0]], rich ? 8 : 5, colour, lawn, 1, 0.8, spin);
  if (rich) cards(m, 4, w * 1.1, 0, h * 1.35, colour, blades, spin);
};
export const pampas: Draw = (m, r, rich) => {
  const h = r.between(1.1, 1.5), spin = r.rng(), n = 5 + Math.floor(4 * r.rng());
  cards(m, rich ? 4 : 2, h * 1.35, 0, h, 0x9a9a5c, blades, spin);
  for (let i = 0; i < (rich ? n : 3); i++) {
    const a = spin + i * 2.4, u = 0.42 * Math.sin(a), v = 0.42 * Math.cos(a), top = h * 1.35 + 0.12 * (i % 3);
    if (rich) rod(m, [u * 0.3, 0.3, v * 0.3], [u, top - 0.4, v], 0.012, 0xa8a070);
    lathe(m, u, v, [[0.01, top + 0.14], [0.055, top - 0.02], [0.075, top - 0.26], [0.02, top - 0.56]], rich ? 5 : 3, 0xcdbb92, lawn);
  }
};

// Along the edge of a bed, a metre and a half at a time.
export const lavender: Draw = (m, r, rich) => {
  const h = r.between(0.42, 0.58), colour = r.pick([0x7c6aa8, 0x8a78b4, 0x6f6399, 0x9a9488]);
  m.box(-0.74, -0.05, -0.2, 1.48, h * 0.62, 0.4, 0x7f8a68, lawn);
  for (const z of rich ? [-0.2, 0, 0.2] : [0]) m.wall(-0.78, 0, z, 1.56, h + 0.1 * Math.abs(z), colour, spikes, true);
  if (rich) for (const x of [-0.5, 0, 0.5]) m.at(x, 0, 0, Math.PI / 2).wall(-0.3, 0, 0, 0.6, h, colour, spikes, true);
};
export const heather: Draw = (m, r, rich) => {
  const spin = r.rng(), paints = [r.pick([0x9a5a7c, 0xb57a94, 0xd9cdd0]), r.pick([0x8a4a6c, 0xc4a0b0, 0x7a8a4c])];
  for (const [i, x] of (rich ? [-0.38, 0.05, 0.42] : [-0.25, 0.28]).entries())
    lathe(m, x, 0.16 * (i % 2 ? 1 : -1), [[0, 0.32], [0.2, 0.26], [0.32, 0]], rich ? 7 : 4, paints[i % 2], rich ? lawn : undefined, 1, 0.9, spin + i);
};
export const flowers: Draw = (m, r, rich) => {
  const paints = [r.pick([0xc4343c, 0xe0b040, 0xd4708c, 0xe8e0d0]), r.pick([0xe8e0d0, 0x7a6ab0, 0xe07a3c]), r.pick([0xe0b040, 0xb8486e])];
  m.box(-0.9, -0.1, -0.42, 1.8, 0.16, 0.84, SOIL, lawn);
  if (!rich) return m.wall(-0.85, 0.02, 0, 1.7, 0.42, paints[0], spikes, true);
  for (const [i, z] of [-0.26, 0, 0.26].entries()) m.wall(-0.85, 0.04, z, 1.7, 0.5 - 0.09 * i, paints[i], spikes, true);
  for (const x of [-0.6, -0.1, 0.45]) cards(m.at(x, 0, 0.1), 2, 0.5, 0.03, 0.3, 0x5f7f38);
};
export const vegetables: Draw = (m, r, rich) => {
  const green = [r.pick([0x6e8a3f, 0x5a7a4a]), r.pick([0x8aa050, 0x4c6833]), r.pick([0x7a5a6c, 0x7d9447])];
  m.box(-1.25, -0.1, -0.95, 2.5, 0.24, 1.9, rich ? 0x7a5a40 : SOIL, lawn);
  if (rich) m.floor(-1.15, 0.15, -0.85, 2.3, 1.7, SOIL, lawn);
  for (const [i, z] of [-0.55, 0, 0.55].entries()) {
    if (!rich) m.wall(-1.1, 0.1, z, 2.2, 0.36, green[i], spikes, true);
    else for (let x = -0.95; x < 1.1; x += 0.38) cards(m.at(x, 0.12, z), 2, 0.34, 0, 0.26 + 0.06 * i, green[i], i === 2 ? blades : leaves, x);
  }
};
// A young tree tied to its stake, and a small red maple.
export const sapling: Draw = (m, r, rich) => {
  const h = r.between(2, 2.8), w = r.between(1, 1.4), colour = r.pick([0x6e8a3f, 0x7d9447, 0x6c8a3e]), spin = r.rng(), fruit = r.rng() < 0.4;
  rod(m, [0, 0, 0], [0, h * 0.7, 0], 0.03, 0x574032);
  if (rich) {
    rod(m, [0.16, 0, 0.05], [0.16, 1.3, 0.05], 0.03, 0x9a7a58);
    m.box(-0.03, 1.1, 0, 0.2, 0.06, 0.06, 0x3b3d42);
  }
  cards(m, rich ? 4 : 2, w, h * 0.4, h * 0.6, colour, leaves, spin);
  if (rich && fruit) cards(m, 2, w * 0.86, h * 0.42, h * 0.5, 0xb5443c, blossom, spin + 0.3);
};
export const maple: Draw = (m, r, rich) => {
  const h = r.between(1.4, 2.2), colour = r.pick([0x8a3a34, 0x9c4438, 0x7a3440]), spin = r.rng();
  rod(m, [0, 0, 0], [0.05, h * 0.5, 0], 0.035, 0x4a3830);
  cards(m, rich ? 5 : 2, h * 0.95, h * 0.18, h * 0.86, colour, leaves, spin);
  if (rich) for (const a of [0, 2.1, 4.2]) rod(m, [0, h * 0.35, 0], [h * 0.3 * Math.sin(a), h * 0.62, h * 0.3 * Math.cos(a)], 0.02, 0x4a3830);
};

// By a door, on a terrace.
export const pot: Draw = (m, r, rich) => {
  const w = r.between(0.28, 0.44), h = w * r.between(0.8, 1.1), clay = r.pick([0xb06a48, 0x9a5a40, 0x5a5c62, 0xd9d2c0, 0x3b3d42]), kind = r.pick(['ball', 'flowers', 'flowers', 'tree']), paint = r.pick([0xc4343c, 0xd4708c, 0xe8e0d0, 0xe0b040]), n = rich ? 8 : 5;
  lathe(m, 0, 0, rich ? [[w * 0.42, h], [w * 0.5, h], [w * 0.5, h * 0.86], [w * 0.44, h * 0.84], [w * 0.32, 0]] : [[w * 0.5, h], [w * 0.34, 0]], n, clay);
  if (kind === 'ball') lathe(m, 0, 0, [[0, h + w * 1.02], [w * 0.4, h + w * 0.85], [w * 0.54, h + w * 0.45], [w * 0.3, h]], n, 0x4f6d35, lawn);
  else if (kind === 'tree') {
    rod(m, [0, h, 0], [0, h + 0.5, 0], 0.015, 0x574032);
    lathe(m, 0, 0, [[0, h + 0.8], [w * 0.4, h + 0.68], [w * 0.42, h + 0.5], [0, h + 0.4]], n, 0x5a7436, lawn);
  } else {
    cards(m, rich ? 3 : 2, w * 1.3, h - 0.04, w * 0.95, 0x5f7f38);
    cards(m, rich ? 3 : 2, w * 1.35, h, w, paint, blossom, 0.4);
  }
};
// Two or three tufts of grass and weeds where nobody mows.
export const tuft: Draw = (m, r) => {
  const h = r.between(0.14, 0.32), colour = r.pick([0x7d9447, 0x8a8f50, 0x6a8040]);
  cards(m, 2, h * 1.5, 0, h, colour, blades, r.rng());
  cards(m.at(0.2, 0, 0.04), 1, h, 0, h * 0.7, colour, blades, r.rng());
};
export const litter: Draw = (m, r) => {
  const w = r.between(1.4, 2.3), d = w * 0.62;
  m.floor(-w / 2, 0.012, -d / 2, w, d, r.pick([0xb8863c, 0xa86a34, 0x8a6a3c, 0xc4a04c]), fallen);
};
export const stones: Draw = (m, r, rich) => {
  const spin = r.rng(), grey = r.pick([0xa9a093, 0xb5ab98, 0x8f8a82]);
  for (const [i, [x, z, s]] of [[-0.24, 0, 0.3], [0.14, 0.06, 0.22], [0.36, -0.08, 0.15]].entries()) lathe(m, x, z, [[0, s * 0.8], [s * 0.6, s * 0.6], [s * 0.7, 0]], rich ? 6 : 4, grey - 0x040404 * i, undefined, 1.2, 0.85, spin + i);
};
export const planting = { shrub, rhododendron, rose, hydrangea, forsythia, ball, cube, thuja, juniper, pampas, lavender, heather, flowers, vegetables, sapling, maple, pot, tuft, litter, stones } as const;
export const trellis: Draw = (m, r, rich) => {
  const paint = r.pick([white, 0x8c6b4e]), rosy = r.pick([0xd4707c, 0xe8dcc8, 0xb5343c]);
  for (const x of rich ? [-0.75, -0.38, 0, 0.38, 0.72] : [-0.75, 0.72]) m.box(x, 0, 0, 0.04, 2, 0.04, paint);
  for (const y of rich ? [0.3, 0.7, 1.1, 1.5, 1.94] : [0.7, 1.94]) m.box(-0.8, y, 0.02, 1.6, 0.04, 0.03, paint);
  m.wall(-0.8, 0, 0.09, 1.6, 2.1, 0x5a7436, leaves, true);
  m.wall(-0.75, 0.3, 0.12, 1.5, 1.7, rosy, blossom, true);
};
