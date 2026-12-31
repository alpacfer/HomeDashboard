// What stands in front of the Lidl and the shops.
import { solid, type Point } from '@/lib/street/render';
import { letters, metal, PI, white } from '../materials';
import { boards } from '../town/homes/shell';
import { cage, disc, lathe, plate, rod, type Draw } from './kit';
import { ball, heather } from './planting';

const SCARLET = 0xd8232a, SUN = 0xf6d32b, BLUE = 0x1f4fa3, STEEL = 0xa8adb3;
// A row of them pushed into each other, along x.
export const trolleys: Draw = (m, r, rich) => {
  const n = 5 + Math.floor(5 * r.rng());
  if (!rich) {
    m.box(-1.4, 0.08, -0.27, 0.3 * n, 0.82, 0.54, STEEL, cage);
    m.wall(-1.4, 0.9, 0.28, 0.3 * n, 0.08, SCARLET);
    return;
  }
  for (let i = 0; i < n; i++) {
    const p = m.at(-1.4 + i * 0.28, 0, 0);
    for (const z of [-0.26, 0.26]) p.face([[0, 0.98, z], [0.75, 0.88, z], [0.7, 0.5, z], [0.05, 0.42, z]], STEEL, cage);
    p.face([[0.75, 0.88, 0.26], [0.75, 0.88, -0.26], [0.7, 0.5, -0.2], [0.7, 0.5, 0.2]], STEEL, cage);
    p.box(-0.06, 0.98, -0.28, 0.05, 0.05, 0.56, SCARLET);
    for (const z of [-0.22, 0.22]) {
      p.wire([0.05, 0.42, z], [0.62, 0.12, z], 0x7a7f86);
      disc(p, 0.62, 0.07, z, 0.07, 0x24262c, 6);
    }
  }
};
export const picnic: Draw = (m, _, rich) => {
  const wood = 0x8a6a4a;
  if (rich) for (const z of [-0.3, -0.1, 0.1, 0.3]) m.box(-0.95, 0.7, z - 0.09, 1.9, 0.05, 0.18, wood);
  else m.box(-0.95, 0.7, -0.38, 1.9, 0.05, 0.76, wood, boards);
  for (const z of [-0.68, 0.68]) m.box(-0.95, 0.42, z - 0.13, 1.9, 0.05, 0.26, wood);
  for (const x of [-0.7, 0.7]) {
    for (const s of [-1, 1]) rod(m, [x, 0, s * 0.62], [x, 0.7, s * 0.22], 0.045, wood);
    if (rich) m.box(x - 0.04, 0.36, -0.72, 0.08, 0.07, 1.44, wood);
  }
};
// Two boards that lean on each other.
export const board: Draw = (m, r, rich) => {
  const words = r.pick(['TILBUD', 'VIND', 'FRISK BAGT']), ground = r.pick([SCARLET, SCARLET, SUN]);
  for (const turned of [0, PI]) {
    const f = m.at(0, 0, 0, turned);
    f.face([[-0.42, 1.3, 0.04], [0.42, 1.3, 0.04], [0.42, 0.04, 0.32], [-0.42, 0.04, 0.32]], ground);
    f.face([[-0.36, 0.72, 0.18], [0.36, 0.72, 0.18], [0.36, 0.2, 0.295], [-0.36, 0.2, 0.295]], ground === SUN ? 0xd87a3c : SUN);
    if (!rich) continue;
    f.wall(-0.34, 0.96, 0.135, 0.68, 0.2, ground === SUN ? BLUE : white, letters(words), true);
    disc(f, 0.1, 0.45, 0.26, 0.14, 0xc4783a, 8);
    disc(f, -0.14, 0.42, 0.265, 0.12, 0x8a4a2c, 8);
  }
};
export const whiteBand: Draw = (m, _, rich) => {
  const n = rich ? 8 : 4;
  lathe(m, 0, 0, [[0, 1], [0.08, 0.96], [0.08, 0]], n, 0x7f848b);
  lathe(m, 0, 0, [[0.085, 0.86], [0.085, 0.74]], n, white);
};
export const whiteBin: Draw = (m, _, rich) => {
  m.box(-0.22, 0, -0.22, 0.44, 1.02, 0.44, 0xdedacd);
  m.box(-0.24, 1.02, -0.24, 0.48, 0.1, 0.48, metal);
  if (rich) {
    m.wall(-0.15, 0.8, 0.225, 0.3, 0.14, 0x15161a);
    m.wall(-0.1, 0.35, 0.225, 0.2, 0.25, 0x4f8a4a);
  }
};
export const bowl: Draw = (m, r, rich, night) => {
  lathe(m, 0, 0, [[0.52, 0.48], [0.56, 0.42], [0.3, 0]], rich ? 10 : 6, 0x8d8a82);
  plate(m, 0, 0.44, 0, 0.5, 0x5b4636);
  const p = m.at(0, 0.42, 0);
  (r.rng() < 0.5 ? ball : heather)(p, r, rich, night);
};
// On the glass round the trolleys and in the windows, its foot at the height it hangs.
export const poster: Draw = (m, r, rich) => {
  const ground = r.pick([SUN, SCARLET, 0x4f8a4a, 0xe8e2d4]), fruit = r.pick([0xe07a2c, 0xb5344a, 0x7a9a3c]);
  m.wall(-0.5, 0, 0, 1, 1.5, ground);
  if (!rich) return m.wall(-0.3, 0.5, 0.01, 0.6, 0.6, fruit);
  disc(m, -0.1, 0.85, 0.01, 0.27, fruit);
  disc(m, 0.18, 0.72, 0.015, 0.2, fruit === 0xe07a2c ? 0xf2b04c : 0xe8c85a);
  m.wall(-0.42, 0.12, 0.01, 0.5, 0.26, ground === SCARLET ? SUN : SCARLET);
  m.wall(-0.36, 0.17, 0.02, 0.36, 0.16, white, letters('12,-'), true);
};
export const guardRail: Draw = (m, _, rich) => {
  for (const y of rich ? [1, 0.55, 0.15] : [1, 0.5]) rod(m, [-1.2, y, 0], [1.2, y, 0], 0.025, STEEL);
  for (const x of [-1.18, 0, 1.18]) rod(m, [x, 0, 0], [x, 1, 0], 0.03, STEEL);
  if (rich) for (let x = -1; x < 1.1; x += 0.2) m.wire([x, 0.15, 0] as Point, [x, 1, 0], STEEL);
};
// Pots with flowers on three steps, as the kiosk puts them out in the morning.
export const flowerRack: Draw = (m, r, rich) => {
  const colours = [0xd84a5a, 0xf0b830, 0xb15ab0, 0xf2efe4, 0xe8803c];
  for (let i = 0; i < 3; i++) {
    const y = 0.25 + i * 0.35, z = 0.18 - i * 0.24;
    m.box(-0.92, y, z - 0.12, 1.84, 0.04, 0.26, 0x7a6248);
    if (!rich) {
      m.box(-0.88, y + 0.04, z - 0.1, 1.76, 0.27, 0.21, 0x5f8038);
      m.box(-0.8, y + 0.31, z - 0.08, 0.75, 0.07, 0.17, colours[i]);
      m.box(0.05, y + 0.31, z - 0.08, 0.75, 0.07, 0.17, colours[i + 2]);
      continue;
    }
    for (let k = 0, n = 4; k < n; k++) {
      const w = 1.7 / n, x = -0.85 + k * w, colour = r.pick(colours);
      m.box(x + 0.05, y + 0.04, z - 0.08, w - 0.1, 0.13, 0.17, 0x9a5a3a);
      m.box(x + 0.02, y + 0.17, z - 0.11, w - 0.04, 0.16, 0.23, 0x5f8038);
      m.box(x + 0.05, y + 0.31, z - 0.08, w - 0.1, 0.07, 0.17, colour);
    }
  }
  for (const x of [-0.92, 0.88]) m.face([[x, 0, 0.3], [x + 0.04, 0, 0.3], [x + 0.04, 1.05, -0.36], [x, 1.05, -0.36]], 0x5f4c38);
};
// Fruit and greens in boxes that lean towards whoever goes by.
export const crates: Draw = (m, r, rich) => {
  for (let i = 0; i < 2; i++) for (let k = 0; k < (rich ? 3 : 2); k++) {
    const w = rich ? 0.5 : 0.76, x = -0.78 + k * (w + 0.03), y = 0.42 + i * 0.26, z = 0.3 - i * 0.4, colour = r.pick([0xd8432f, 0xe8a030, 0x7fa03a, 0xf0cf45, 0x8a3a5a, 0xd96a2c]);
    m.face([[x, y + 0.2, z - 0.34], [x + w, y + 0.2, z - 0.34], [x + w, y, z], [x, y, z]], colour, solid, 1.05);
    m.wall(x, y - 0.18, z + 0.01, w, 0.2, 0xa9834f, boards);
  }
  m.box(-0.8, 0, -0.36, 1.6, 0.26, 0.66, 0x3f6e4a);
};
// White, with a flap: for clothes that somebody else can wear.
export const clothesBin: Draw = (m, r, rich) => {
  const band = r.pick([0xc0392b, 0x2f6fae, 0x3d8a4c]);
  m.box(-0.55, 0.05, -0.5, 1.1, 1.95, 1, 0xe6e2d6);
  m.wall(-0.45, 1.3, 0.51, 0.9, 0.4, 0x5b6066);
  m.wall(-0.55, 0.75, 0.515, 1.1, 0.3, band);
  if (rich) m.wall(-0.4, 0.8, 0.525, 0.8, 0.2, white, letters('TOEJ'), true);
};
export const shops = { flowerRack, crates, clothesBin, trolleys, picnic, board, whiteBand, whiteBin, bowl, poster, guardRail } as const;
