// What the city and the companies have put along the pavement.
import type { Model } from '@/lib/street/render';
import { dark, letters, metal, PI, white } from '../materials';
import { disc, lathe, plate, rod, type Draw } from './kit';

const STEEL = 0x9aa0a6, BLACK = 0x26272c;
// For cables: no two of a row are the same size. Its door looks at the road.
export const cabinet: Draw = (m, r, rich) => {
  const w = r.pick([0.35, 0.5, 0.5, 0.8]), h = w === 0.35 ? r.between(0.65, 0.85) : r.between(0.8, 1.05), d = 0.3, colour = r.pick([0x8d9095, 0x7f8a84, 0x6f7a70, 0x4a4c53, 0x33353b]), scrawl = r.rng() < 0.18;
  m.box(-w / 2 - 0.02, 0, -d / 2 - 0.02, w + 0.04, 0.08, d + 0.04, 0x8d8a82);
  m.box(-w / 2, 0.08, -d / 2, w, h, d, colour);
  if (!rich) return;
  m.box(-w / 2 - 0.02, h + 0.07, -d / 2 - 0.03, w + 0.04, 0.035, d + 0.06, colour);
  const deep = d / 2 + 0.01, dim = 0x26282e;
  if (w > 0.6) m.wall(-0.008, 0.12, deep, 0.016, h - 0.1, dim);
  for (let y = 0; y < 3; y++) m.wall(-w / 2 + 0.06, h - 0.1 - y * 0.05, deep, w * 0.36, 0.02, dim);
  m.wall(w / 2 - 0.09, h * 0.52, deep, 0.035, 0.09, STEEL);
  m.wall(-w / 2 + 0.06, 0.2, deep, 0.1, 0.07, 0xe0c040);
  if (scrawl) for (const [x, y, u, v] of [[-0.12, 0.35, 0, 0.55], [0, 0.55, 0.05, 0.33], [0.05, 0.33, 0.15, 0.58]]) m.face([[x, y, deep + 0.005], [x + 0.03, y, deep + 0.005], [u + 0.03, v, deep + 0.005], [u, v, deep + 0.005]], 0x5a4a8a);
};
export const manhole: Draw = (m, r) => {
  plate(m, 0, 0.012, 0, 0.34, 0x5b5a5e);
  plate(m, 0, 0.016, 0, 0.29, r.pick([0x47474c, 0x4f4d50]));
  for (let i = -1; i < 2; i++) m.floor(-0.2, 0.02, i * 0.13 - 0.02, 0.4, 0.04, 0x64636a);
};
export const gully: Draw = (m) => {
  m.floor(-0.22, 0.01, -0.17, 0.44, 0.34, 0x56555a);
  for (let i = 0; i < 5; i++) m.floor(-0.19 + i * 0.085, 0.015, -0.14, 0.04, 0.28, 0x1c1d22);
};
// Fat and grey, with a red band and a white one.
export const bollard: Draw = (m, _, rich) => {
  const n = rich ? 10 : 5;
  lathe(m, 0, 0, rich ? [[0, 1.02], [0.12, 0.98], [0.16, 0.9], [0.16, 0.84]] : [[0, 1.02], [0.16, 0.9], [0.16, 0]], n, 0x8d9095);
  if (rich) for (const [y, v, colour] of [[0.84, 0.72, 0xc0392b], [0.72, 0.6, white], [0.6, 0, 0x8d9095]] as const) lathe(m, 0, 0, [[0.16, y], [0.16, v]], n, colour);
  else lathe(m, 0, 0, [[0.165, 0.84], [0.165, 0.62]], n, 0xc0392b);
};
export const parkingSign: Draw = (m, r, rich) => {
  const slash = r.rng() < 0.5;
  rod(m, [0, 0, -0.04], [0, 2.45, -0.04], 0.03, metal);
  disc(m, 0, 2.15, 0, 0.29, 0xc0273a);
  disc(m, 0, 2.15, 0.01, 0.22, 0x2a5fb0);
  for (const a of slash ? [PI / 4, -PI / 4] : [-PI / 4]) {
    const c = Math.cos(a), s = Math.sin(a), t = (x: number, y: number): [number, number, number] => [c * x - s * y, 2.15 + s * x + c * y, 0.02];
    m.face([t(-0.22, 0.03), t(0.22, 0.03), t(0.22, -0.03), t(-0.22, -0.03)], 0xc0273a);
  }
  if (rich) {
    disc(m.at(0, 0, -0.02, PI), 0, 2.15, 0.01, 0.29, 0x8d9095);
    m.wall(-0.2, 1.62, 0, 0.4, 0.18, white);
    m.wall(-0.15, 1.69, 0.01, 0.3, 0.04, dark);
  }
};
export const litterBin: Draw = (m, r, rich) => {
  const colour = r.pick([0x31463f, 0x3b3d42, 0x3b3d42]);
  rod(m, [0, 0, -0.2], [0, 1.2, -0.2], 0.035, metal);
  lathe(m, 0, 0.04, rich ? [[0.2, 1.12], [0.21, 1.08], [0.17, 0.5], [0, 0.48]] : [[0.2, 1.12], [0.17, 0.5]], rich ? 9 : 5, colour);
  if (rich) {
    plate(m, 0, 1.08, 0.04, 0.17, 0x15161a);
    lathe(m, 0, 0.04, [[0, 1.3], [0.24, 1.22]], 9, colour);
    m.box(-0.02, 1.1, -0.2, 0.04, 0.14, 0.04, metal);
    m.wall(-0.07, 0.75, 0.24, 0.14, 0.14, white);
  }
};
// By the flats, two together: most of each is under the ground.
export const deepBins: Draw = (m, r, rich) => {
  const lid = r.pick([0x3b3d42, 0x31463f]);
  for (const x of [-0.75, 0.75]) {
    lathe(m, x, 0, rich ? [[0, 1.3], [0.42, 1.24], [0.56, 1.02], [0.56, 0.98]] : [[0, 1.3], [0.56, 1]], rich ? 10 : 6, lid);
    lathe(m, x, 0, [[0.54, 0.98], [0.54, 0]], rich ? 10 : 6, 0x7a6a58);
    if (rich) {
      m.wall(x - 0.22, 1.02, 0.5, 0.44, 0.16, 0x15161a);
      m.wall(x - 0.14, 0.55, 0.56, 0.28, 0.28, x > 0 ? 0x3d5f86 : 0x4f8a4a);
    }
  }
};
export const saleBoard: Draw = (m, r, rich) => {
  const colour = r.pick([0x2f6a4a, 0xa5322c, 0x24365a]);
  for (const x of [-0.33, 0.33]) m.box(x - 0.025, 0, -0.03, 0.05, 1.5, 0.05, 0x9a7a58);
  m.box(-0.38, 0.75, 0, 0.76, 0.75, 0.03, colour);
  if (rich) {
    m.wall(-0.32, 1.16, 0.035, 0.64, 0.2, white, letters('TIL SALG'), true);
    for (const y of [1, 0.88]) m.wall(-0.26, y, 0.035, 0.52, 0.045, 0xd9d2c0);
  }
};
// The name of a street on its post, to both sides: white, with black letters. Without one
// its lines are too far off to read, or nobody has written down what they say.
export const streetName: Draw = (m, r, rich) => named(m, '', rich);
export function named(m: Model, name: string, rich: boolean) {
  const w = name ? 0.3 + 0.082 * name.length : 1.1;
  rod(m, [0, 0, 0], [0, 2.35, 0], 0.03, STEEL);
  m.box(-w / 2, 2.05, -0.02, w, 0.24, 0.04, 0xf2efe4);
  for (const a of [0, PI]) {
    const p = m.at(0, 0, 0, a);
    if (rich) for (const y of [2.06, 2.265]) p.wall(-w / 2 + 0.01, y, 0.022, w - 0.02, 0.012, BLACK);
    if (name) p.wall(-w / 2 + 0.1, 2.105, 0.025, w - 0.2, 0.13, BLACK, letters(name.toUpperCase()), true);
    else p.wall(-w / 2 + 0.16, 2.14, 0.025, w - 0.32, 0.06, BLACK);
  }
}
// On an island, for those who drive up to it: a blue round sign on a post with a yellow foot.
export const keepRight: Draw = (m) => {
  rod(m, [0, 0, 0], [0, 1.7, 0], 0.035, STEEL);
  m.box(-0.09, 0, -0.09, 0.18, 0.75, 0.18, 0xe8b429);
  disc(m, 0, 1.4, 0.03, 0.3, white);
  disc(m, 0, 1.4, 0.04, 0.27, 0x2a5fb0);
  // The arrow points down to the right of whoever comes.
  m.face([[-0.16, 1.5, 0.05], [-0.1, 1.56, 0.05], [0.09, 1.37, 0.05], [0.03, 1.31, 0.05]], white);
  m.face([[0.15, 1.44, 0.05], [0.15, 1.25, 0.05], [-0.04, 1.25, 0.05]], white);
};
export const hydrant: Draw = (m, _, rich) => {
  const n = rich ? 8 : 5;
  lathe(m, 0, 0, [[0, 0.92], [0.09, 0.86], [0.12, 0.74], [0.1, 0.7], [0.1, 0]], n, 0xc0322b);
  for (const x of [-0.17, 0.09]) m.box(x, 0.5, -0.05, 0.08, 0.11, 0.1, 0xa52a25);
};
// Round and dark, with posters all about it.
export const pillar: Draw = (m, r, rich) => {
  const n = rich ? 10 : 6, bills = [0xc8443a, 0xe3d9bf, 0x2f6a8a, 0xe0a83c, 0x5f8a4a, 0x8a4a7a];
  lathe(m, 0, 0, [[0, 3.55], [0.75, 3], [0.72, 2.85]], n, 0x2f4a40);
  lathe(m, 0, 0, [[0.62, 2.85], [0.62, 0.4], [0.68, 0.38], [0.68, 0]], n, 0x33413b);
  for (let i = 0; i < 5; i++) {
    const p = m.at(0, 0, 0, (i * 2 * PI) / 5), colour = r.pick(bills);
    p.wall(-0.31, 0.75, 0.625, 0.62, 1.8, colour);
    if (rich) {
      p.wall(-0.25, 1.9, 0.64, 0.5, 0.3, colour === 0xe3d9bf ? dark : white, letters(r.pick(['KONCERT', 'CIRKUS', 'LOPPER', 'TEATER'])), true);
      p.wall(-0.22, 0.95, 0.64, 0.44, 0.7, r.pick(bills));
    }
  }
};
// One that anybody can hire, left on its stand.
export const scooter: Draw = (m, r, rich) => {
  const colour = r.pick([0x3fb58a, 0xe8c22f, 0x2a2c33]);
  for (const x of [-0.45, 0.45]) disc(m, x, 0.11, 0, 0.11, dark, rich ? 8 : 6);
  for (const x of [-0.45, 0.45]) disc(m.at(x, 0, 0, PI), 0, 0.11, 0.02, 0.11, dark, rich ? 8 : 6);
  m.box(-0.42, 0.14, -0.08, 0.75, 0.06, 0.16, colour);
  rod(m, [0.44, 0.16, 0], [0.32, 1.1, 0], 0.03, colour);
  rod(m, [0.32, 1.1, -0.24], [0.32, 1.1, 0.24], 0.02, dark);
};
export const pavement = { keepRight, hydrant, pillar, scooter, streetName, cabinet, manhole, gully, bollard, parkingSign, litterBin, deepBins, saleBoard } as const;

