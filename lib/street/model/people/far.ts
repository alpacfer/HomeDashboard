// People from across the street, ten pixels tall. They keep the height, the outline
// and the colours of the near ones, and none of the rest: see figure.ts, which
// takes as many of these pieces as somebody has faces for, the first ones first.

import type { Model, Point } from '@/lib/street/render';
import { white } from '../materials';
import type { Gear, Hem } from './clothes';
import type { Hair, Hat } from './head';
import { BAND, BOTTOM, GEAR, HAIR, HAT, PANEL, SHIN, SKIN, SLEEVE, TOP, UMBRELLA, block } from './shape';
import { SEAT, hips, type Build, type Legs } from './stance';

// Two rectangles through each other, one to see from the side and one from ahead.
export function blade(m: Model, [x, y, z]: Point, [u, v, w]: Point, r: number, colour: number) {
  const length = Math.hypot(u - x, v - y) || 1, a = (-(v - y) / length) * r, b = ((u - x) / length) * r;
  m.face([[x - a, y - b, z], [x + a, y + b, z], [u + a, v + b, w], [u - a, v - b, w]], colour, undefined, 0.9);
  m.face([[x, y, z - r], [x, y, z + r], [u, v, w + r], [u, v, w - r]], colour, undefined, 0.94);
}

export function farTrunk(m: Model, b: Build, more: number) {
  const wide = b.half + more + 0.07 * b.limb, deep = b.deep + more;
  block(m, [0, b.chest, deep, wide], [0, b.hip - 0.06, deep, wide], TOP);
}
// A chest of two colours: where the second one is.
export function farBand(m: Model, b: Build, more: number, from: number, to: number, colour: number) {
  const wide = b.half + more + 0.07 * b.limb + 0.01, deep = b.deep + more + 0.01, high = b.chest - b.hip;
  block(m, [0, b.hip + high * to, deep, wide], [0, b.hip + high * from, deep, wide], colour, { lids: 0 });
}
export const farSkull = (m: Model) => block(m, [0, 0.325, 0.14, 0.14], [0, -0.02, 0.14, 0.14], SKIN, { lids: 0 });
// One block for all that is on the head, as high as the near one.
export function farHair(m: Model, kind: Hair, hat: Hat | undefined) {
  if (hat && hat !== 'headphones') {
    if (hat === 'sunhat') m.floor(-0.31, 0.25, -0.3, 0.61, 0.6, HAT);
    const top = { cap: 0.385, backwards: 0.385, flatcap: 0.365, beanie: 0.44, pompom: 0.54, beret: 0.38, hood: 0.39, headscarf: 0.365, sunhat: 0.41, helmet: 0.42 }[hat];
    const round = hat === 'hood' || hat === 'headscarf' ? 0.19 : 0.17;
    return block(m, [-0.03, top, 0.13, 0.13], [-0.03, hat === 'sunhat' ? 0.25 : 0.2, round, round], hat === 'hood' ? TOP : hat === 'sunhat' ? BAND : HAT);
  }
  if (kind === 'none' || kind === 'ring') m.floor(-0.14, 0.325, -0.14, 0.28, 0.28, SKIN);
  if (kind === 'ring') return block(m, [-0.06, 0.22, 0.1, 0.153], [-0.06, 0.07, 0.1, 0.153], HAIR, { lids: 0 });
  if (kind === 'none') return;
  const high = { cropped: 0.35, short: 0.363, quiff: 0.43, mop: 0.375, bob: 0.37, long: 0.37, ponytail: 0.363, pigtails: 0.363, bun: 0.363, topknot: 0.44, curly: 0.42, afro: 0.5 }[kind];
  const wide = kind === 'afro' ? 0.235 : kind === 'curly' ? 0.19 : 0.165;
  block(m, [-0.02, high, wide * 0.93, wide * 0.93], [-0.02, 0.23, wide, wide], HAIR);
}
// What hangs down behind, when there is a face or two left for it.
export function farLocks(m: Model, kind: Hair, hat: Hat | undefined) {
  if (hat === 'headscarf') return m.box(-0.19, -0.17, -0.2, 0.2, 0.4, 0.4, HAT);
  if (hat === 'hood') return m.box(-0.24, -0.07, -0.19, 0.22, 0.3, 0.38, TOP);
  const low = { bob: 0.01, long: -0.2, curly: 0.02, afro: 0.07 }[kind as string];
  if (low !== undefined) m.box(-0.2, low, -0.176, 0.19, 0.26 - low, 0.352, HAIR);
}
export function farLegs(m: Model, b: Build, pose: Legs, bare: boolean) {
  const r = 0.085 * b.limb, up = hips(b, pose), colour = bare ? SHIN : BOTTOM;
  for (const s of [-1, 1]) {
    const z = s * (b.half * 0.34 + 0.034);
    if (pose === 'sit') {
      const knee = 0.12 + b.hip * 0.38;
      blade(m, [0, up, z], [knee, up, z], r, BOTTOM);
      blade(m, [knee, up, z], [knee, Math.max(0, SEAT - b.hip * 0.5), z], r, SHIN);
    } else if (pose === 'kneel') {
      blade(m, [-0.1, up, z], [0.13, 0.05, z], r, BOTTOM);
      blade(m, [0.13, 0.08, z], [-0.4, 0.08, z], r, SHIN);
    } else {
      const phase = typeof pose === 'number' ? (pose * Math.PI) / 4 : 0;
      const lift = typeof pose === 'number' ? Math.max(0, s * Math.cos(phase)) * 0.1 * b.hip : 0;
      const stride = typeof pose === 'number' ? s * Math.sin(phase) * b.stride : pose === 'brace' ? s * 0.15 : 0;
      blade(m, [0, up, z], [stride, lift + 0.045, z], r, colour);
    }
  }
}
export function farTails(m: Model, b: Build, hem: Hem, depth: number, up: number) {
  const over = hem === 'coat' || hem === 'parka', colour = over || hem === 'dress' ? TOP : BOTTOM, wide = b.half + 0.04;
  block(m, [0, up, b.deep, wide], [0, up - b.hip * depth, b.deep + 0.07, wide + 0.02], colour, { lids: 0 });
}
export function farGear(m: Model, b: Build, kind: Gear, more: number) {
  const back = -b.deep - more;
  if (kind === 'crossbody') return m.wall(-0.1, b.hip + 0.05, b.half + 0.09, 0.2, 0.2, GEAR);
  if (kind === 'tote') return block(m, [-0.02, b.hip + 0.2, 0.18, 0.04, b.half + more + 0.16], [-0.02, b.hip - 0.12, 0.18, 0.04, b.half + more + 0.16], GEAR, { lids: 0 });
  const [low, h, d] = kind === 'messenger' ? [b.hip - 0.1, 0.27, 0.18] : [b.chest - 0.5 * b.limb, 0.47 * b.limb, 0.165];
  block(m, [back - 0.1, low + h, 0.1, d], [back - 0.1, low, 0.1, d], GEAR, { lids: 0 });
}
// An arm that is not just hanging.
export const farArm = (m: Model, [x, y]: Point, [u, v, z]: Point, r: number) =>
  blade(m, [x, y, z], [x + (u - x) * 1.12, y + (v - y) * 1.12, z], r, SLEEVE);
export function farUmbrella(m: Model, [, , z]: Point, low: number, r: number) {
  const x = 0.05, w = z * 0.35, rim = (i: number): Point => [x + r * Math.cos((i * Math.PI) / 2 + 0.78), low, w + r * Math.sin((i * Math.PI) / 2 + 0.78)];
  for (let i = 0; i < 4; i++) m.face([[x, low + 0.29, w], rim(i), rim(i + 1)], i & 1 ? PANEL : UMBRELLA, undefined, i === 1 ? 1 : 0.86);
}
export const farBox = (m: Model, [x, y]: Point) => block(m, [x + 0.18, y + 0.15, 0.31, 0.31], [x + 0.18, y + 0.05, 0.31, 0.31], white);
export function farLoad(m: Model, [x, y, z]: Point, colour: number) {
  block(m, [x, y - 0.12, 0.18, 0.1, z], [x, Math.max(0.05, y - 0.5), 0.18, 0.1, z], colour, { lids: 0 });
}
