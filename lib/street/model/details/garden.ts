// What stands on the terraces and the lawns: furniture, what one plays on, and what one
// builds oneself.
import type { Model, Point } from '@/lib/street/render';
import { glass, lamp, lawn, PI, reflection, tile, white } from '../materials';
import { boards } from '../town/homes/shell';
import { disc, lathe, net, plate, rod, twigs, type Draw } from './kit';

const TEAK = 0x9a6b42, GREY = 0x8d8a82, STEEL = 0x9aa0a6, BLACK = 0x2c2e34;

function chair(m: Model, colour: number, rich: boolean) {
  if (!rich) {
    m.floor(-0.22, 0.44, -0.22, 0.44, 0.44, colour);
    m.wall(-0.22, 0.05, -0.22, 0.44, 0.83, colour);
    return;
  }
  m.box(-0.23, 0.42, -0.23, 0.46, 0.04, 0.46, colour);
  for (const x of [-0.21, 0.21]) {
    rod(m, [x, 0, 0.2], [x, 0.62, 0.2], 0.018, colour);
    rod(m, [x, 0, -0.2], [x, 0.9, -0.26], 0.018, colour);
    m.box(x - 0.025, 0.62, -0.22, 0.05, 0.03, 0.46, colour);
  }
  for (const y of [0.56, 0.7, 0.84]) m.box(-0.2, y, -0.255, 0.4, 0.07, 0.02, colour);
}
// A table with as many chairs as it likes, round or long.
export const table: Draw = (m, r, rich) => {
  const round = r.rng() < 0.45, colour = r.pick([TEAK, TEAK, white, BLACK, GREY]), seats = r.pick([TEAK, white, BLACK, colour]), n = r.pick([2, 3, 4, 4]), turned = r.rng() * 0.5, cloth = r.rng() < 0.2;
  const long = round ? 1 : 1.5;
  if (round) {
    if (rich) lathe(m, 0, 0, [[0.52, 0.74], [0.52, 0.7]], 10, colour);
    plate(m, 0, 0.74, 0, 0.52, colour, rich ? 8 : 6);
  } else m.box(-long / 2, 0.7, -0.42, long, 0.04, 0.84, colour, rich ? boards : undefined);
  if (rich) {
    for (const x of round ? [-0.3, 0.3] : [-long / 2 + 0.08, long / 2 - 0.08]) for (const z of [-0.32, 0.32]) rod(m, [x, 0, z], [x, 0.7, z], 0.025, colour);
    // Something was left on it.
    if (cloth) m.box(-0.2, 0.745, -0.15, 0.4, 0.02, 0.3, 0xd9c79c);
    else lathe(m, 0.1, 0.06, [[0.05, 0.93], [0.07, 0.8], [0.05, 0.74]], 6, 0x9fb4bd);
  } else m.box(-0.06, 0, -0.06, 0.12, 0.7, 0.12, colour);
  const places: Point[] = round ? [[0, 0, 0.8], [0.8, 0, 0], [0, 0, -0.8], [-0.8, 0, 0]] : [[-0.35, 0, 0.72], [0.4, 0, -0.72], [0.42, 0, 0.74], [-0.38, 0, -0.7]];
  for (const [x, , z] of places.slice(0, n)) {
    const away = Math.atan2(-x, z) + PI + (turned - 0.25) * (x + z);
    chair(m.at(x * 1.02, 0, z * 1.02, round ? away : z > 0 ? PI + turned * 0.3 : turned * 0.3), seats, rich);
  }
};
export const parasol: Draw = (m, r, rich) => {
  const open = r.rng() < 0.4, colour = r.pick([0xe2d8bd, 0xe2d8bd, 0x7a3b30, 0x31463f, 0x3d5f86, 0xd9c79c]);
  rod(m, [0, 0, 0], [0, 2.45, 0], 0.025, open ? white : TEAK);
  m.box(-0.22, 0, -0.22, 0.44, 0.08, 0.44, GREY);
  if (open) lathe(m, 0, 0, [[0, 2.55], [1.35, 2.05], ...(rich ? [[1.35, 1.93] as const] : [])], rich ? 8 : 6, colour);
  else lathe(m, 0, 0, rich ? [[0.02, 2.6], [0.08, 2.4], [0.13, 1.5], [0.17, 1.15], [0.05, 1.12]] : [[0.04, 2.55], [0.15, 1.15]], rich ? 8 : 4, colour);
};
export const bench: Draw = (m, r, rich) => {
  const colour = r.pick([TEAK, TEAK, white, 0x31463f, GREY]);
  if (!rich) {
    m.box(-0.75, 0.36, -0.22, 1.5, 0.06, 0.46, colour);
    m.wall(-0.75, 0.42, -0.2, 1.5, 0.45, colour);
    for (const x of [-0.7, 0.62]) m.box(x, 0, -0.2, 0.08, 0.38, 0.42, colour);
    return;
  }
  for (const z of [-0.2, -0.05, 0.1]) m.box(-0.75, 0.4, z, 1.5, 0.04, 0.12, colour);
  for (const y of [0.52, 0.66, 0.8]) m.box(-0.75, y, -0.26, 1.5, 0.09, 0.03, colour);
  for (const x of [-0.72, 0.64]) {
    m.box(x, 0, 0.12, 0.08, 0.62, 0.08, colour);
    m.box(x, 0, -0.27, 0.08, 0.9, 0.08, colour);
    m.box(x - 0.01, 0.62, -0.25, 0.1, 0.04, 0.48, colour);
  }
};
export const grill: Draw = (m, r, rich) => {
  const gas = r.rng() < 0.45, colour = r.pick([BLACK, BLACK, 0x7a2f2a]);
  if (gas) {
    m.box(-0.5, 0.1, -0.22, 1, 0.65, 0.44, 0x4a4c53);
    m.box(-0.32, 0.75, -0.24, 0.64, 0.3, 0.46, colour);
    if (!rich) return;
    m.box(-0.62, 0.74, -0.2, 0.3, 0.03, 0.4, STEEL);
    m.box(0.32, 0.74, -0.2, 0.3, 0.03, 0.4, STEEL);
    m.box(-0.22, 0.9, 0.23, 0.44, 0.03, 0.04, STEEL);
    for (const x of [-0.2, 0, 0.2]) disc(m, x, 0.69, 0.235, 0.03, STEEL, 6);
    m.wall(-0.01, 0.12, 0.225, 0.02, 0.5, BLACK);
    return;
  }
  lathe(m, 0, 0, rich ? [[0, 1.02], [0.17, 0.98], [0.28, 0.82], [0.29, 0.78], [0.29, 0.74], [0.2, 0.58], [0, 0.52]] : [[0, 1.02], [0.29, 0.78], [0, 0.52]], rich ? 8 : 5, colour);
  for (const a of [0, 2.1, 4.2]) rod(m, [0.14 * Math.sin(a), 0.6, 0.14 * Math.cos(a)], [0.3 * Math.sin(a), 0, 0.3 * Math.cos(a)], 0.015, STEEL);
  if (rich) m.box(-0.06, 1.03, -0.02, 0.12, 0.04, 0.04, TEAK);
};

export const trampoline: Draw = (m, r, rich) => {
  const w = r.between(1.45, 1.85), rim = r.pick([0x3f7fb5, 0x3f7fb5, 0x4f8a4a, BLACK]), high = r.rng() < 0.8, n = rich ? 12 : 8;
  lathe(m, 0, 0, [[w, 0.8], [w, 0.68]], n, rim);
  plate(m, 0, 0.76, 0, w * 0.97, 0x24262c);
  // The padding, lighter than what one jumps on.
  if (rich) for (let i = 0; i < n; i++) {
    const at = (k: number, s: number): Point => [w * s * Math.cos((2 * PI * k) / n), 0.8, w * s * Math.sin((2 * PI * k) / n)];
    m.face([at(i, 1), at(i + 1, 1), at(i + 1, 0.84), at(i, 0.84)], rim, undefined, 1.04);
  }
  const posts = rich ? 6 : 4;
  for (let i = 0; i < posts; i++) {
    const a = (2 * PI * i) / posts, x = w * 1.02 * Math.cos(a), z = w * 1.02 * Math.sin(a);
    rod(m, [x, 0, z], [x, high ? 2.5 : 0.7, z], rich ? 0.03 : 0.045, high && i % 2 === 0 && rich ? 0x3f7fb5 : 0x5a5d64);
  }
  if (high && rich) for (let i = 0; i < 6; i++) {
    const p = (k: number, y: number): Point => [w * 0.98 * Math.cos((2 * PI * k) / 6), y, w * 0.98 * Math.sin((2 * PI * k) / 6)];
    m.face([p(i, 2.45), p(i + 1, 2.45), p(i + 1, 0.8), p(i, 0.8)], 0x3a3d45, net);
  }
};
export const greenhouse: Draw = (m, r, rich) => {
  const frame = r.pick([STEEL, STEEL, 0x31463f, BLACK]), w = 1.05, d = r.between(1.1, 1.5), pane = 0xa9c4c2, h = 1.65, top = 2.35;
  m.box(-w - 0.05, -0.1, -d - 0.05, 2 * w + 0.1, 0.25, 2 * d + 0.1, 0x8d8a82);
  const wall = (p: Model, long: number, gable: boolean) => {
    p.wall(-long, 0.15, 0, 2 * long, h - 0.15, pane, reflection);
    if (gable) p.face([[0, top, 0], [long, h, 0], [-long, h, 0]], pane, reflection, 0.95);
    if (!rich) return;
    for (let x = -long; x <= long + 0.01; x += long / 2) p.box(x - 0.02, 0.12, -0.01, 0.04, h - 0.12 + (gable ? (1 - Math.abs(x) / long) * (top - h) : 0), 0.04, frame);
    for (const y of [0.15, 0.9, h]) p.wall(-long, y - 0.02, 0.035, 2 * long, 0.04, frame);
  };
  for (const [x, z, a, long, gable] of [[0, d, 0, w, true], [0, -d, PI, w, true], [w, 0, -PI / 2, d, false], [-w, 0, PI / 2, d, false]] as const) wall(m.at(x, 0, z, a), long, gable);
  for (const s of [-1, 1]) m.face([[0, top, -s * d], [0, top, s * d], [s * w, h, s * d], [s * w, h, -s * d]], 0xb6cecb, reflection, s > 0 ? 1.08 : 0.9);
  if (!rich) return;
  rod(m, [0, top, -d], [0, top, d], 0.03, frame);
  for (const s of [-1, 1]) for (let z = -d; z <= d + 0.01; z += d / 2) rod(m, [0, top + 0.01, z], [s * w, h + 0.01, z], 0.02, frame);
  // Tomatoes, seen through the glass from the door.
  m.wall(-0.9, 0.2, d + 0.01, 0.7, 1.1, 0x5f7f38, twigs);
  m.box(-0.02, 0.8, d + 0.03, 0.04, 0.1, 0.04, BLACK);
};
export const playhouse: Draw = (m, r, rich) => {
  const wall = r.pick([0xa5423a, 0x4f7f9a, 0xd9b45a, TEAK]), roof = r.pick([0x5d4a3c, 0x40434d]);
  m.box(-0.75, 0, -0.65, 1.5, 1.25, 1.3, wall, boards);
  for (const s of [-1, 1]) m.face([[0, 1.95, -s * 0.78], [0, 1.95, s * 0.78], [s * 0.92, 1.18, s * 0.78], [s * 0.92, 1.18, -s * 0.78]], roof, tile, s > 0 ? 1.05 : 0.8);
  for (const z of [0.65, -0.65]) m.face([[0, 1.92, z], [0.75, 1.25, z], [-0.75, 1.25, z]], wall, boards);
  m.wall(-0.6, 0, 0.67, 0.5, 1, 0x3a2f2a);
  m.wall(0.15, 0.55, 0.67, 0.45, 0.4, white);
  if (rich) {
    m.wall(0.19, 0.59, 0.69, 0.37, 0.32, glass, reflection);
    m.wall(0.355, 0.55, 0.7, 0.04, 0.4, white);
    for (const x of [-0.65, -0.12]) m.wall(x, 0, 0.69, 0.05, 1.05, white);
    m.box(0.1, 0.46, 0.66, 0.55, 0.1, 0.12, 0xb5443c);
  }
};
export const woodpile: Draw = (m, r, rich) => {
  const h = r.between(0.8, 1.25), roofed = r.rng() < 0.6;
  m.box(-0.9, 0.08, -0.2, 1.8, h, 0.4, 0x8c6b4e, lawn);
  if (rich) for (let y = 0.18; y < h; y += 0.17) for (let x = -0.8 + (Math.round(y * 6) % 2) * 0.09; x < 0.85; x += 0.19)
    disc(m, x, y, 0.215, 0.075, (Math.round(x * 31 + y * 17) & 1) ? 0xd2ab7a : 0xb98e5e, 6);
  for (const x of [-0.97, 0.91]) m.box(x, 0, -0.2, 0.06, h + 0.25, 0.4, 0x5d4a3c);
  if (roofed) m.face([[-1.05, h + 0.42, -0.35], [1.05, h + 0.42, -0.35], [1.05, h + 0.22, 0.4], [-1.05, h + 0.22, 0.4]], 0x4a4b50, boards, 1.05);
};
export const pool: Draw = (m, r, rich) => {
  const n = rich ? 14 : 8;
  lathe(m, 0, 0, [[2, 0.8], [2.05, 0]], n, 0xb9c3c4);
  plate(m, 0, 0.82, 0, 2.06, 0x2f6fa8);
  if (rich) for (const [x, z] of [[-0.6, 0.4], [0.5, -0.2]]) plate(m, x, 0.835, z, 0.35, 0x3f7fb5, 6);
};
export const swing: Draw = (m, r, rich) => {
  const colour = r.pick([TEAK, 0x4f7a4a, 0x3d5f86]);
  rod(m, [-1.2, 2.05, 0], [1.2, 2.05, 0], 0.05, colour);
  for (const x of [-1.2, 1.2]) for (const z of [-0.75, 0.75]) rod(m, [x * 1.05, 0, z], [x, 2.05, 0], 0.045, colour);
  for (const x of rich ? [-0.5, 0.5] : [0]) {
    for (const u of rich ? [-0.2, 0.2] : [0]) m.wire([x + u, 2.02, 0], [x + u, 0.5, 0.05], 0x3b3d42);
    m.box(x - 0.24, 0.46, -0.06, 0.48, 0.04, 0.2, 0xb5443c);
  }
};
// A party tent or a gazebo.
export const tent: Draw = (m, r, rich) => {
  const cloth = r.pick([0xe9e4d6, 0xe9e4d6, 0x5d7a4f, 0xd9c79c]), post = r.pick([white, STEEL]);
  for (const x of [-1.45, 1.45]) for (const z of [-1.45, 1.45]) rod(m, [x, 0, z], [x, 2.05, z], 0.035, post);
  lathe(m, 0, 0, [[0, 2.8], [2.18, 2.1], [2.18, 1.88]], 4, cloth, undefined, 1, 1, PI / 4);
  if (rich) for (const x of [-1.3, 1.3]) m.box(x - 0.06, 0.4, 1.42, 0.12, 1.5, 0.08, cloth);
};
// Bare for the most part. Some fly the long thin one, and a few the flag.
export const flagpole: Draw = (m, r, rich) => {
  const h = r.between(7, 8.8), what = r.rng();
  lathe(m, 0, 0, [[0.03, h], [0.055, 0]], rich ? 6 : 3, white);
  m.wire([0, 0, 0], [0, h, 0], white);
  if (rich) {
    m.box(-0.1, 0, -0.1, 0.2, 0.5, 0.2, GREY);
    lathe(m, 0, 0, [[0, h + 0.16], [0.08, h + 0.08], [0, h]], 6, 0xd9b45a);
    m.wire([0.07, h, 0], [0.09, 1, 0], 0xcfcac0);
  }
  if (what > 0.5) return;
  if (what > 0.12) {
    for (const [z, shade] of [[0.02, 1], [-0.02, 0.8]] as const) {
      m.face([[0.06, h - 0.15, z], [2.6, h - 0.75, z], [0.06, h - 0.42, z]], 0xc0273a, undefined, shade);
      if (rich) m.face([[0.06, h - 0.24, z * 1.6], [2.3, h - 0.72, z * 1.6], [0.06, h - 0.33, z * 1.6]], white, undefined, shade);
    }
    return;
  }
  m.box(0.06, h - 1.4, -0.015, 1.65, 1.25, 0.03, 0xc0273a);
  for (const side of [0.025, -0.025]) {
    m.wall(0.52, h - 1.4, side, 0.2, 1.25, white);
    m.wall(0.06, h - 0.87, side, 1.65, 0.19, white);
  }
};
export const pathLamp: Draw = (m, _, rich, night) => {
  rod(m, [0, 0, 0], [0, 0.5, 0], 0.025, BLACK);
  lathe(m, 0, 0, [[0.02, 0.68], [0.09, 0.62], [0.09, 0.5], [0.03, 0.48]], rich ? 6 : 4, night ? lamp : 0xd9d2c0);
};
export const garden = { table, parasol, bench, grill, trampoline, greenhouse, playhouse, woodpile, pool, swing, tent, flagpole, pathLamp } as const;
