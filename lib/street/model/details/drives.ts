// What stands by the drive: the bins, the letter box, whatever has wheels and no engine.
import type { Model, Point } from '@/lib/street/render';
import { dark, metal, PI, white } from '../materials';
import { boards } from '../town/homes/shell';
import { cage, disc, lathe, net, rod, type Draw } from './kit';

const BLACK = 0x2e3138, STEEL = 0x9aa0a6;
// Two wheels, a lid that slopes to the front and a bar to pull it by, at the back.
export const bin: Draw = (m, r, rich) => {
  const body = r.pick([BLACK, BLACK, BLACK, BLACK, 0x34523a, 0x34523a, 0x4a4f55]), lid = r.pick([body, body, body, 0x3d5f86, 0x4f8a4a, 0x7a4a34]), sticker = r.rng() < 0.4, turned = (r.rng() - 0.5) * 0.24, p = m.at(0, 0, 0, turned);
  if (!rich) {
    p.box(-0.27, 0.04, -0.33, 0.54, 0.94, 0.66, body);
    p.box(-0.3, 0.98, -0.36, 0.6, 0.08, 0.74, lid);
    return;
  }
  const at = (y: number): [number, number, number, number] => [-0.23 - 0.05 * y, 0.23 + 0.05 * y, -0.3 - 0.05 * y, 0.24 + 0.1 * y];
  const low = at(0), high = at(1), y0 = 0.05, y1 = 0.98;
  const side = (a: Point, b: Point, c: Point, d: Point, shade: number) => p.face([a, b, c, d], body, undefined, shade);
  side([high[0], y1, high[3]], [high[1], y1, high[3]], [low[1], y0, low[3]], [low[0], y0, low[3]], 1);
  side([high[1], y1, high[2]], [high[0], y1, high[2]], [low[0], y0, low[2]], [low[1], y0, low[2]], 0.7);
  side([high[1], y1, high[3]], [high[1], y1, high[2]], [low[1], y0, low[2]], [low[1], y0, low[3]], 0.92);
  side([high[0], y1, high[2]], [high[0], y1, high[3]], [low[0], y0, low[3]], [low[0], y0, low[2]], 0.78);
  // The lid, with its lip.
  p.face([[-0.31, 1.1, -0.36], [0.31, 1.1, -0.36], [0.31, 1.02, 0.4], [-0.31, 1.02, 0.4]], lid, undefined, 1.12);
  p.wall(-0.31, 0.95, 0.4, 0.62, 0.07, lid);
  for (const [x, shade] of [[-0.31, 0.8], [0.31, 0.95]] as const) p.face([[x, 1.1, -0.36], [x, 1.02, 0.4], [x, 0.95, 0.4], [x, 1.02, -0.36]], lid, undefined, shade);
  p.box(-0.26, 0.98, -0.45, 0.52, 0.045, 0.05, body);
  for (const x of [-0.25, 0.25]) {
    const wheel = p.at(x, 0, -0.26, x < 0 ? PI / 2 : -PI / 2);
    disc(wheel, 0, 0.13, 0.05, 0.13, 0x1c1d22);
    disc(wheel, 0, 0.13, 0.06, 0.06, 0x5a5d64, 6);
  }
  if (sticker) p.wall(-0.09, 0.6, high[3] - 0.035, 0.18, 0.14, r.pick([0xe8e2d4, 0x7a5a9c, 0x4f8a4a]));
};

const METAL = [BLACK, BLACK, 0x8d9095, 0xc3c7ca, 0xc3c7ca, white, 0x31463f];
function box(p: Model, y: number, colour: number, rich: boolean, lamp: boolean) {
  p.box(-0.19, y, -0.09, 0.38, 0.36, 0.2, colour);
  if (!rich) return;
  p.face([[-0.21, y + 0.42, -0.1], [0.21, y + 0.42, -0.1], [0.21, y + 0.35, 0.15], [-0.21, y + 0.35, 0.15]], colour, undefined, 1.12);
  p.wall(-0.14, y + 0.24, 0.115, 0.28, 0.035, 0x15161a);
  p.wall(-0.06, y + 0.08, 0.115, 0.12, 0.08, colour === white ? BLACK : 0xe8e2d4);
  if (lamp) p.wall(0.1, y + 0.1, 0.116, 0.03, 0.04, 0xd9b45a);
}
// On a post of its own, one or two of them, or one that stands on the ground.
export const letterBox: Draw = (m, r, rich) => {
  const colour = r.pick(METAL), kind = r.rng(), h = r.between(0.82, 0.98), key = r.rng() < 0.5;
  if (kind < 0.25) {
    m.box(-0.17, 0, -0.15, 0.34, 1.05, 0.3, colour);
    if (rich) {
      m.wall(-0.12, 0.86, 0.155, 0.24, 0.035, 0x15161a);
      m.wall(-0.13, 0.12, 0.155, 0.26, 0.42, colour === white ? 0xcfcac0 : 0x4a4c53);
      m.wall(-0.05, 0.62, 0.156, 0.1, 0.1, colour === white ? BLACK : 0xe8e2d4);
      m.box(-0.19, 1.05, -0.17, 0.38, 0.03, 0.36, colour);
    }
    return;
  }
  const posts = kind < 0.4 ? [-0.22, 0.22] : [0];
  for (const x of posts) m.box(x - 0.03, 0, -0.06, 0.06, h + 0.05, 0.06, kind < 0.7 ? colour : 0x5d4a3c);
  if (kind < 0.4) for (const x of posts) box(m.at(x, 0, 0), h, colour, rich, key);
  else box(m, h, colour, rich, key);
};
// The boxes of a whole staircase, by its door.
export const letterBank: Draw = (m, r, rich) => {
  const colour = r.pick([0xc3c7ca, 0x8d9095]);
  m.box(-0.8, 0.5, -0.15, 1.6, 1, 0.3, colour);
  for (const x of [-0.7, 0.64]) m.box(x, 0, -0.05, 0.06, 0.5, 0.06, metal);
  if (rich) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    m.wall(-0.77 + i * 0.39, 0.53 + j * 0.32, 0.16, 0.36, 0.29, j % 2 ? 0xb5b9bd : 0xcfd2d4);
    m.wall(-0.72 + i * 0.39, 0.74 + j * 0.32, 0.165, 0.26, 0.025, 0x15161a);
  }
};

const wheel = (m: Model, x: number, z: number, r: number, side: 1 | -1, rich: boolean) => {
  const p = m.at(x, 0, z, side > 0 ? 0 : PI);
  disc(p, 0, r, 0.09, r, 0x1f2026);
  if (rich) disc(p, 0, r, 0.1, r * 0.55, 0xa8adb3, 6);
};
// An open one with a load or a cover, its bar on a small wheel. Its length goes along z.
export const trailer: Draw = (m, r, rich) => {
  const kind = r.pick(['open', 'open', 'covered', 'load', 'flat']), side = r.pick([0xa8adb3, 0xa8adb3, 0x5a5d64, 0x4f7a4a]), cover = r.pick([0x3b4a5c, BLACK, 0x7a7f86]), p = m.at(0, 0, -0.45), h = kind === 'flat' ? 0.12 : 0.38;
  p.box(-0.72, 0.48, -1.2, 1.44, 0.07, 2.4, 0x7a6a58, boards);
  for (const [x, z, w, d] of [[-0.74, -1.22, 1.48, 0.04], [-0.74, 1.18, 1.48, 0.04], [-0.74, -1.2, 0.04, 2.4], [0.7, -1.2, 0.04, 2.4]] as const) p.box(x, 0.52, z, w, h, d, side);
  if (kind === 'covered') lathe(p, 0, 0, [[0, 1.24], [0.78, 1.12], [1.08, 0.9]], 4, cover, undefined, 0.98, 1.6, PI / 4);
  else if (kind === 'load') {
    lathe(p, 0.05, -0.1, [[0, 1.15], [0.5, 0.95], [0.72, 0.56]], rich ? 7 : 4, r.pick([0x6a7a3c, 0x7a5a40]), undefined, 0.9, 1.4);
    if (rich) p.box(-0.4, 0.9, 0.5, 0.7, 0.1, 0.5, 0x9a7a58);
  }
  rod(p, [-0.5, 0.5, 1.2], [0, 0.46, 2.1], 0.035, STEEL);
  rod(p, [0.5, 0.5, 1.2], [0, 0.46, 2.1], 0.035, STEEL);
  rod(p, [0, 0.46, 2.05], [0, 0.05, 2.05], 0.03, STEEL);
  const w = p.at(0, 0, -0.1, PI / 2);
  for (const s of [1, -1] as const) wheel(w, 0, s * 0.78, 0.27, s, rich);
  if (rich) {
    for (const s of [1, -1] as const) p.box(s * 0.86 - 0.1, 0.56, -0.44, 0.2, 0.03, 0.68, BLACK);
    for (const x of [-0.66, 0.5]) p.wall(x, 0.42, 1.24, 0.16, 0.08, 0xb5342c);
    p.at(0, 0, -1.24, PI).wall(-0.25, 0.4, 0.01, 0.5, 0.1, 0xefe7ce);
    disc(p.at(0, 0, 2.05, PI / 2), 0, 0.1, 0, 0.1, 0x1f2026, 6);
  }
};
export const caravan: Draw = (m, r, rich) => {
  const stripe = r.pick([0x3d5f86, 0x7a3b30, 0x8d9095]);
  m.box(-1.05, 0.45, -2.1, 2.1, 1.3, 4.1, 0xe4e0d4);
  m.face([[-1.05, 2.45, -1.7], [1.05, 2.45, -1.7], [1.05, 2.45, 1.5], [-1.05, 2.45, 1.5]], 0xefe7ce, undefined, 1.05);
  for (const [z, top, s] of [[2, 1.5, 1], [-2.1, -1.7, -1]] as const) m.face([[-s * 1.05, 2.45, top], [s * 1.05, 2.45, top], [s * 1.05, 1.75, z], [-s * 1.05, 1.75, z]], 0xe4e0d4, undefined, s > 0 ? 1 : 0.78);
  for (const s of [1, -1] as const) {
    const p = m.at(s * 1.05, 0, 0, -s * PI / 2);
    p.face([[-1.6 * s, 2.45, 0], [1.6 * s, 2.45, 0], [2.05 * s, 1.75, 0], [-2.05 * s, 1.75, 0]], 0xdcd8cb, undefined, 0.92);
    p.wall(-2, 1.05, 0.02, 4, 0.14, stripe);
    for (const x of [-1.5, 0.5]) p.wall(x, 1.45, 0.03, 1, 0.55, 0x3a4450);
    disc(p, 0, 0.32, 0.03, 0.32, 0x1f2026);
    if (rich) {
      disc(p, 0, 0.32, 0.04, 0.17, 0xa8adb3, 6);
      p.wall(-0.42, 0.55, 0.03, 0.75, 1.75, 0xd2cdbf);
      p.wall(0.22, 1.35, 0.045, 0.05, 0.16, dark);
    }
  }
  m.wall(-0.75, 1.72, 2.03, 1.5, 0.5, 0x3a4450);
  for (const x of [-0.45, 0.45]) rod(m, [x, 0.5, 2], [0, 0.48, 2.9], 0.045, STEEL);
};
// Under its tarpaulin, on a trailer.
export const boat: Draw = (m, r, rich) => {
  const cloth = r.pick([0x3f6fa0, 0x5d7a4f]), n: readonly (readonly [number, number, number])[] = [[-2.1, 0.75, 1.25], [0.2, 0.9, 1.5], [2.3, 0.05, 1.3]];
  for (let i = 1; i < n.length; i++) for (const s of [-1, 1]) {
    const [z, w, h] = n[i - 1], [v, u, k] = n[i];
    m.face([[0, h + 0.25, z], [0, k + 0.25, v], [s * u, k - 0.15, v], [s * w, h - 0.15, z]], cloth, undefined, s > 0 ? 1.05 : 0.82);
    m.face([[s * w, h - 0.15, z], [s * u, k - 0.15, v], [0, 0.62, v], [0, 0.55, z]], 0xe8e2d4, undefined, s > 0 ? 0.9 : 0.72);
  }
  for (const s of [1, -1] as const) wheel(m.at(0, 0, -0.5, PI / 2), 0, s * 0.8, 0.28, s, rich);
  m.box(-0.75, 0.42, -0.6, 1.5, 0.08, 0.2, STEEL);
  rod(m, [0, 0.5, -1.8], [0, 0.46, 2.6], 0.045, STEEL);
};
export const container: Draw = (m, r, rich) => {
  const colour = r.pick([0x2f5f9a, 0x2f5f9a, 0x7a8a3c]);
  m.box(-0.9, 0.1, -1.4, 1.8, 1.1, 2.8, colour);
  m.floor(-0.82, 1.21, -1.32, 1.64, 2.64, 0x4a4038);
  if (rich) for (const s of [1, -1]) for (let z = -1.2; z < 1.3; z += 0.48) m.box(s > 0 ? 0.9 : -0.97, 0.1, z, 0.07, 1.08, 0.08, colour);
};

// Leaning on nothing, on its stand. Its length goes along x.
// `alone`: nothing stands beside it, so one sees the spokes.
function cycle(m: Model, colour: number, rich: boolean, basket: boolean, alone = true) {
  for (const x of [-0.52, 0.52]) {
    const n = !rich ? 6 : alone ? 10 : 8, at = (i: number, r: number): Point => [x + r * Math.cos((2 * PI * i) / n), 0.34 + r * Math.sin((2 * PI * i) / n), 0];
    for (let i = 0; i < n; i++) m.face([at(i, 0.34), at(i + 1, 0.34), at(i + 1, 0.29), at(i, 0.29)], 0x1f2026);
    if (rich && alone) for (const a of [0.3, 1.35, 2.4]) m.wire([x - 0.29 * Math.cos(a), 0.34 - 0.29 * Math.sin(a), 0], [x + 0.29 * Math.cos(a), 0.34 + 0.29 * Math.sin(a), 0], 0x9aa0a6);
  }
  const r = rich ? 0.022 : 0.03, bar = (x: number, y: number, u: number, v: number) => {
    const run = Math.hypot(u - x, v - y), a = (-r * (v - y)) / run, b = (r * (u - x)) / run;
    m.face([[x + a, y + b, 0.012], [u + a, v + b, 0.012], [u - a, v - b, 0.012], [x - a, y - b, 0.012]], colour);
    if (rich) m.face([[x, y, -r], [u, v, -r], [u, v, r], [x, y, r]], colour, undefined, 0.85);
  };
  bar(-0.52, 0.34, -0.1, 0.32);
  bar(-0.1, 0.32, -0.24, 0.86);
  bar(-0.1, 0.32, 0.36, 0.7);
  bar(0.52, 0.34, 0.36, 0.98);
  if (!rich) {
    // From further off: a saddle, a handlebar, and what is on it, a face each.
    m.wall(-0.38, 0.88, 0.02, 0.28, 0.06, 0x26272c);
    m.floor(0.25, 1, -0.27, 0.08, 0.54, 0x3b3d42);
    if (basket) m.wall(0.42, 0.74, 0.03, 0.28, 0.22, 0x8c6b4e);
    return;
  }
  bar(-0.2, 0.7, 0.36, 0.78);
  bar(-0.52, 0.34, -0.22, 0.72);
  m.box(-0.38, 0.88, -0.08, 0.28, 0.06, 0.16, 0x26272c);
  m.box(0.27, 0.98, -0.27, 0.04, 0.04, 0.54, 0x3b3d42);
  if (basket) m.box(0.42, 0.74, -0.16, 0.28, 0.22, 0.32, 0x8c6b4e, net);
  m.box(-0.74, 0.7, -0.07, 0.42, 0.03, 0.14, 0x3b3d42);
}
const FRAMES = [0x2f5f8a, 0xa53b32, 0x31463f, 0x24262c, 0xd9d2c0, 0x5a7a9c] as const;
export const bicycle: Draw = (m, r, rich) => cycle(m, r.pick(FRAMES), rich, r.rng() < 0.4);
// Under a small roof, or in a rack: two to four of them. They stand side by side along x.
export const bikeRack: Draw = (m, r, rich) => {
  const roofed = r.rng() < 0.45, n = Math.min(r.pick([2, 3, 4]), roofed ? 3 : 4), paints = [0, 1, 2, 3].map(() => r.pick(FRAMES)), baskets = r.rng() < 0.5;
  for (let i = 0; i < n; i++) {
    const x = -0.85 + (i * 1.7) / 3, p = m.at(x, 0, 0.05 * (i % 2), PI / 2);
    if (rich || i < 2) cycle(p, paints[i], rich, baskets && i === 1, false);
    if (rich) m.at(x + 0.16, 0, -0.2, PI / 2).wall(0, 0, 0, 0.5, 0.5, STEEL, cage);
  }
  if (!roofed) return;
  for (const x of [-1.05, 1.02]) for (const z of [-0.85, 0.75]) m.box(x, 0, z, 0.06, z < 0 ? 1.6 : 1.85, 0.06, 0x5d4a3c);
  m.face([[-1.15, 1.66, -0.95], [1.15, 1.66, -0.95], [1.15, 1.95, 0.9], [-1.15, 1.95, 0.9]], 0x6f8494, boards, 1.02);
};
export const basket: Draw = (m, r, rich) => {
  const board = r.pick([white, 0x2c2e34]);
  m.box(-0.05, 0, -0.4, 0.1, 3, 0.1, 0x2c2e34);
  if (rich) m.box(-0.4, 0, -0.75, 0.8, 0.16, 0.7, 0x2c2e34);
  m.box(-0.55, 2.7, -0.18, 1.1, 0.75, 0.05, board);
  rod(m, [0, 2.85, -0.35], [0, 3, -0.18], 0.04, 0x2c2e34);
  if (rich) for (const [x, y, w, h] of [[-0.25, 2.82, 0.5, 0.04], [-0.25, 3.14, 0.5, 0.04], [-0.25, 2.82, 0.04, 0.36], [0.21, 2.82, 0.04, 0.36]]) m.wall(x, y, -0.12, w, h, board === white ? 0xc0392b : white);
  lathe(m, 0, 0.12, [[0.23, 2.8], [0.23, 2.76]], rich ? 8 : 5, 0xd8622c);
  if (rich) lathe(m, 0, 0.12, [[0.22, 2.76], [0.13, 2.4]], 8, 0xe8e2d4, net);
};
export const drives = { bin, letterBox, letterBank, trailer, caravan, boat, container, bicycle, bikeRack, basket } as const;
