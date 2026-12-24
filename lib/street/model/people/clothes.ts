// What people have on: tops, what hangs below them, legs, and bags on the back.
// Drawn upright and in the size of the build; ./figure leans it.

import { texture, type Model } from '@/lib/street/render';
import { white } from '../materials';
import { hoodDown, collar } from './head';
import { BOTTOM, GEAR, POCKET, SHIN, SHOE, SCARF, TOP, TRIM, block, front, tube } from './shape';
import { LAP, SEAT, hips, type Build, type Legs } from './stance';

// Large enough to be a pattern across the street, and not specks that come and go.
const plaid = texture(0.62, (x, y) => (x % 64 < 14 ? (y % 64 < 14 ? 9 : 12) : y % 64 < 14 ? 12 : 17));
const quilt = texture(0.72, (_, y) => (y % 32 < 5 ? 13 : 17));
// Stripes of a jersey, up and down, and of a sailor's shirt, across.
const jersey = texture(0.6, (x) => (x % 32 < 16 ? 9 : 18));
const sailor = texture(0.5, (_, y) => (y % 32 < 13 ? 9 : 18));

export type Top = 'plain' | 'jacket' | 'yoke' | 'hoodie' | 'puffer' | 'blazer' | 'sweater' | 'plaid' | 'jersey' | 'sailor' | 'parka' | 'vest' |
  'coat' | 'dress' | 'snowsuit';
// `pant` is any trousers, `skirt` and `gown` hang to the knee and to the ankle.
export type Bottom = 'slim' | 'pant' | 'wide' | 'shorts' | 'skirt' | 'gown';
export type Sleeve = 'long' | 'thick' | 'short';
export type Gear = 'backpack' | 'satchel' | 'messenger' | 'tote' | 'crossbody';

const thick = (top: Top) => top === 'puffer' || top === 'snowsuit';
// How much wider than whoever wears it.
export const bulk = (top: Top) => (thick(top) ? 0.035 : top === 'parka' || top === 'coat' ? 0.015 : 0);

export function trunk(m: Model, b: Build, top: Top) {
  const { hip, chest, limb } = b, more = bulk(top), wide = b.half + more, deep = b.deep + more, high = chest - hip;
  const waist = top === 'dress' ? 0.8 : 1, low = hip - (top === 'blazer' ? 0.12 : top === 'sweater' || top === 'hoodie' ? 0.03 : 0.06) * limb;
  const cloth = thick(top) ? quilt : top === 'plaid' ? plaid : top === 'jersey' ? jersey : top === 'sailor' ? sailor : undefined;
  if (top === 'yoke') {
    const y = chest - high * 0.42;
    block(m, [0, y, deep, wide], [0, low, deep, wide], TOP, { lids: 0 });
    block(m, [0, chest, deep, wide], [0, y, deep, wide], TRIM);
  } else block(m, [0, chest, deep * 0.96, wide], [0, low, deep * waist, wide * waist], TOP, { texture: cloth });
  const ring = (y: number, h: number, colour: number) => block(m, [0, y + h, deep + 0.01, wide + 0.01], [0, y, deep + 0.01, wide + 0.01], colour, { lids: 0 });
  switch (top) {
    case 'jacket':
    case 'coat':
      collar(m.at(0.02, chest, 0), TRIM);
    // falls through
    case 'plaid':
      return front(m, deep + 0.006, low + 0.02, -0.024, chest - low - 0.03, 0.048, TRIM);
    case 'puffer':
    case 'snowsuit': return collar(m.at(0.02, chest + 0.02, 0), TOP);
    case 'hoodie':
      hoodDown(m.at(0.02, chest, 0), false);
      return front(m, deep + 0.006, low + 0.05, -wide * 0.6, high * 0.27, wide * 1.2, TRIM);
    case 'parka':
      hoodDown(m.at(0.02, chest, 0), true);
      return front(m, deep + 0.006, low + 0.02, -0.03, chest - low - 0.03, 0.06, TRIM);
    // The shirt shows, with a tie on it.
    case 'blazer':
      m.face([[deep + 0.005, chest, -0.1], [deep + 0.005, chest, 0.1], [deep + 0.005, chest - high * 0.6, 0]], white);
      return front(m, deep + 0.009, chest - high * 0.45, -0.022, high * 0.45, 0.044, TRIM);
    case 'sweater': return ring(chest - high * 0.5, high * 0.22, TRIM);
    // Two bands that throw the light back.
    case 'vest':
      ring(hip + high * 0.08, 0.07, white);
      return ring(hip + high * 0.45, 0.07, white);
    case 'dress': return ring(hip, 0.06, TRIM);
  }
}

// How far below the hips something hangs, as a part of how high they are.
export type Hem = 'coat' | 'parka' | 'dress' | 'skirt' | 'gown';
export const HEMS = { coat: 0.46, parka: 0.24, dress: 0.52, skirt: 0.5, gown: 0.86 };
// Where a foot, its knee and the height of that are in a stride.
function gait(b: Build, pose: Legs, s: number) {
  const phase = typeof pose === 'number' ? (pose * Math.PI) / 4 : 0;
  const foot = typeof pose === 'number' ? s * Math.sin(phase) * b.stride : pose === 'brace' ? s * 0.15 : s * 0.025;
  const lift = typeof pose === 'number' ? Math.max(0, s * Math.cos(phase)) * 0.15 * b.hip : 0;
  return { foot, lift, knee: foot * 0.47 + lift * 1.3 + 0.02, height: (hips(b, pose) + 0.12 + lift) / 2 };
}
// A skirt goes as far out as the knees under it do, and a coat lets them through.
export function tails(m: Model, b: Build, hem: Hem, legs: Legs) {
  const over = hem === 'coat' || hem === 'parka', colour = over || hem === 'dress' ? TOP : BOTTOM;
  const deep = b.deep + (over ? 0.017 : 0.004), wide = b.half + (over ? 0.017 : -0.004);
  if (legs === 'sit') {
    const thigh = LAP * b.limb, knee = lap(b);
    m.box(-deep, SEAT, -wide, knee * (hem === 'parka' ? 0.6 : 1) + deep + 0.03, 2 * thigh + 0.02, 2 * wide, colour);
    if (hem === 'gown') block(m, [knee, SEAT + 2 * thigh + 0.01, 0.1, wide], [knee, 0.12, 0.11, wide], colour);
    return;
  }
  const top = hips(b, legs), low = top - b.hip * HEMS[hem], flare = hem === 'gown' ? 0.05 : over ? 0.02 : 0.055, waist = hem === 'dress' ? 0.82 : 1;
  let ahead = deep + flare * 0.7, behind = ahead;
  for (const s of [-1, 1]) {
    const { foot, knee, height } = gait(b, legs, s), r = 0.07 * b.limb;
    if (hem === 'gown') ahead = Math.max(ahead, foot * 0.86 + r + 0.04);
    else if (!over) ahead = Math.max(ahead, deep + ((knee + r - deep) * (top - low)) / (top - height));
    behind = Math.max(behind, -foot * HEMS[hem] * (over ? 0.7 : 1) + r);
  }
  block(m, [0, top + 0.03, deep * waist, wide * waist], [(ahead - behind) / 2, low, (ahead + behind) / 2, wide + flare], colour, { lids: 0 });
}
const lap = (b: Build) => 0.12 + b.hip * 0.38;

const THIGH = { slim: 0.076, pant: 0.09, wide: LAP, shorts: LAP, skirt: 0, gown: 0 };
const CALF = { slim: 0.06, pant: 0.078, wide: 0.1, shorts: 0.056, skirt: 0.056, gown: 0.056 };
export function legs(m: Model, b: Build, cut: Bottom, pose: Legs) {
  const { limb } = b, big = (b.head + limb) / 2, thigh = THIGH[cut] * limb, calf = CALF[cut] * limb, up = hips(b, pose);
  for (const s of [-1, 1]) {
    const z = s * (b.half * 0.34 + 0.034), tone = s < 0 ? 0.86 : 0.96;
    const upper = (x: number, y: number, u: number, v: number) => {
      if (thigh) tube(m, [x, y, thigh, thigh, z], [u, v, thigh * 0.95, thigh * 0.95, z], BOTTOM, { tone, lids: cut === 'shorts' ? 2 : 0 });
    };
    const lower = (x: number, y: number, u: number, v: number, lids: 0 | 1 = 0) => tube(m, [x, y, calf, calf, z], [u, v, calf * 0.95, calf * 0.95, z], SHIN, { tone, lids });
    const foot = (x: number, y: number) => m.box(x - 0.1 * big, y, z - 0.083 * big, 0.28 * big, 0.115 * big, 0.166 * big, SHOE);
    if (pose === 'sit') {
      const knee = lap(b), y = Math.max(0, SEAT - b.hip * 0.5);
      upper(-0.05, up, knee, up);
      lower(knee, up + (thigh || calf) * 0.9, knee - 0.03, y + 0.08, 1);
      foot(knee - 0.03, y);
      continue;
    }
    if (pose === 'kneel') {
      upper(-0.1, up, 0.13, 0.1);
      lower(0.14, 0.08, -0.3, 0.08);
      m.box(-0.42, 0, z - 0.083, 0.14, 0.2, 0.166, SHOE);
      continue;
    }
    const { foot: stride, lift, knee, height: ky } = gait(b, pose, s);
    // Shorts end above the knee.
    const end = cut === 'shorts' ? 0.75 : 1;
    upper(-0.015, up, -0.015 + (knee + 0.015) * end, up + (ky - 0.03 - up) * end);
    // Under a gown there are only ankles.
    if (cut === 'gown') lower(stride * 0.8, 0.27 + lift, stride, 0.08 + lift);
    else lower(knee * end, ky + 0.03 + (up - ky) * (1 - end), stride, 0.08 + lift);
    foot(stride, lift);
  }
}

// On the back or at the side. The straps show in front.
export function gear(m: Model, b: Build, kind: Gear, more: number) {
  const { chest, hip, half } = b, deep = b.deep + more, k = b.limb, ahead = deep + 0.013;
  const strap = (z: number, long: number) => front(m, ahead, chest - long, z - 0.024, long, 0.048, GEAR);
  // Across the chest, from one shoulder to the other side of the hips.
  const across = (x: number) => m.face([[x, chest, -half * 0.75], [x, chest, -half * 0.75 + 0.05], [x, hip + 0.05, half * 0.9], [x, hip + 0.05, half * 0.9 - 0.05]], GEAR);
  switch (kind) {
    case 'backpack':
      m.box(-deep - 0.17 * k, chest - 0.51 * k, -0.165 * k, 0.17 * k, 0.48 * k, 0.33 * k, GEAR);
      m.box(-deep - 0.225 * k, chest - 0.47 * k, -0.125 * k, 0.06 * k, 0.22 * k, 0.25 * k, POCKET);
      for (const s of [-1, 1]) strap(s * half * 0.6, 0.36 * k);
      return;
    // As wide as the child under it.
    case 'satchel':
      m.box(-deep - 0.19, chest - 0.37, -0.17, 0.19, 0.38, 0.34, GEAR);
      m.box(-deep - 0.205, chest - 0.16, -0.18, 0.2, 0.18, 0.36, POCKET);
      for (const s of [-1, 1]) strap(s * half * 0.6, 0.24);
      return;
    case 'messenger':
      m.box(-deep - 0.13, hip - 0.1, -0.09, 0.15, 0.27, 0.36, GEAR);
      front(m, -deep - 0.136, hip - 0.02, -0.02, 0.19, 0.22, POCKET);
      across(ahead);
      return across(-ahead);
    case 'tote':
      m.box(-0.2, hip - 0.12, half + more + 0.13, 0.36, 0.32, 0.07, GEAR);
      for (const s of [-1, 1]) m.wall(s * 0.09 - 0.04, hip + 0.2, half + more + 0.165, 0.035, chest - hip - 0.22, POCKET);
      return;
    case 'crossbody':
      m.box(deep, hip + 0.09, -0.13, 0.085, 0.15, 0.25, GEAR);
      across(ahead);
      return across(-ahead);
  }
}
export function scarf(m: Model, b: Build, more: number) {
  collar(m.at(0.02, b.chest + 0.02, 0), SCARF);
  m.box(b.deep + more, b.chest - 0.34 * b.limb, 0.03, 0.03, 0.34 * b.limb, 0.09, SCARF);
}
