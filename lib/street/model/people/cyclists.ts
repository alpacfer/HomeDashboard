// The people on bicycles: who they are, and how they sit on one. Each is made of
// pieces that they share, like those on foot. The frame is of the colours of an
// umbrella, which nobody holds up on a bicycle: see ../bicycles.ts.

import { pedal } from '@/lib/street/chassis';
import type { Mesh, Model } from '@/lib/street/render';
import { SEAT } from '@/lib/street/who';
import { green, metal } from '../materials';
import type { Figure } from './figure';
import { hair, headwear, hoodDown, skull } from './head';
import { person, under, type Cloth } from './looks';
import { BOTTOM, GEAR, HAND, PANEL, POCKET, SCARF, SHIN, SHOE, SKIN, SLEEVE, TOP, TRIM, block, moved, piece, tube } from './shape';

// Whoever is `behind` sits on the back of it, or it carries a crate.
export type Cyclist = Figure & { behind?: 'child' | 'crate' };
const on = (frame: Cloth, second: Cloth, one: Figure, behind?: Cyclist['behind']): Cyclist => ({ ...under(one, frame, second), behind });

// The first brings the pizzas.
export const cyclists: Cyclist[] = [
  on('red', 'white', person('medium', 2, ['short', 'dark'], ['jacket', 'red', 'cream'], ['pant', 'navy'], 'white', { hat: ['helmet', 'white', 'red'] })),
  on('teal', 'sand', person('slim', 5, ['long', 'black'], ['coat', 'mustard', 'brown'], ['slim', 'black'], 'brown'), 'crate'),
  on('cream', 'cream', person('broad', 0, ['short', 'blond'], ['puffer', 'teal'], ['pant', 'faded'], 'white', { hat: ['helmet', 'black', 'black'], gear: ['backpack', 'orange', 'brown'] })),
  on('green', 'black', person('slim', 4, ['bun', 'black'], ['coat', 'navy', 'navy'], ['gown', 'plum'], 'black', { hat: ['headscarf', 'pink'] })),
  on('black', 'black', person('medium', 1, ['ponytail', 'ginger'], ['yoke', 'violet', 'cream'], ['skirt', 'black', 'wine'], 'chocolate')),
  on('orange', 'navy', person('broad', 7, ['cropped', 'black'], ['parka', 'olive', 'orange'], ['pant', 'denim'], 'camel', { hat: ['helmet', 'lime', 'black'], gear: ['backpack', 'charcoal', 'grey'] })),
  on('silver', 'silver', person('tall', 0, ['short', 'brown'], ['blazer', 'charcoal', 'red'], ['pant', 'charcoal'], 'brown', { hat: ['helmet', 'black', 'silver'], face: ['glasses'], gear: ['messenger', 'brown'] })),
  on('mint', 'red', person('medium', 1, ['bob', 'brown'], ['coat', 'sky', 'white'], ['slim', 'navy'], 'white', { hat: ['beanie', 'cream', 'cream'], gear: ['messenger', 'yellow'], scarf: 'coral' }), 'child'),
  on('red', 'black', person('slim', 3, ['cropped', 'black'], ['jersey', 'lime'], ['shorts', 'black', 'bare'], 'white', { hat: ['helmet', 'red', 'white'], face: ['shades'] })),
  on('navy', 'navy', person('medium', 6, ['afro', 'black'], ['plain', 'white'], ['shorts', 'mustard', 'bare'], 'coral')),
  on('forest', 'brown', person('round', 0, ['ring', 'white'], ['jacket', 'sand', 'brown'], ['pant', 'chocolate'], 'black', { hat: ['flatcap', 'grey'], face: ['moustache'] }), 'crate'),
  on('black', 'white', person('slim', 2, ['topknot', 'black'], ['hoodie', 'pink', 'magenta'], ['wide', 'black'], 'white', { hat: ['headphones', 'white'] })),
  on('yellow', 'yellow', person('medium', 3, ['short', 'black'], ['parka', 'yellow', 'yellow'], ['pant', 'navy', 'green'], 'green', { hat: ['hood', 'yellow'] })),
  on('teal', 'teal', person('slim', 1, ['topknot', 'dark'], ['sweater', 'cream', 'navy'], ['pant', 'denim'], 'brown', { face: ['beard'], gear: ['backpack', 'mustard', 'brown'] })),
  on('white', 'coral', person('small', 1, ['long', 'chestnut'], ['dress', 'coral', 'white', 'white'], ['skirt', 'coral', 'bare'], 'camel', { hat: ['helmet', 'mint', 'white'] })),
  on('denim', 'black', person('broad', 5, ['short', 'black'], ['puffer', 'red'], ['pant', 'black'], 'red', { hat: ['beanie', 'charcoal', 'red'], face: ['beard'] })),
  on('charcoal', 'yellow', person('broad', 1, ['quiff', 'straw'], ['jacket', 'forest', 'lime'], ['pant', 'sand'], 'brown', { hat: ['helmet', 'white', 'white'], gear: ['messenger', 'red'] }), 'child'),
  on('wine', 'wine', person('small', 2, ['bob', 'black'], ['coat', 'camel', 'chocolate'], ['slim', 'charcoal'], 'black', { scarf: 'wine' })),
  on('sky', 'wine', person('slim', 0, ['long', 'dark'], ['yoke', 'denim', 'faded'], ['skirt', 'black', 'black'], 'chocolate'), 'crate'),
  on('grey', 'grey', person('oldLarge', 0, ['short', 'white'], ['jacket', 'blue', 'navy'], ['pant', 'grey'], 'white', { hat: ['helmet', 'yellow', 'yellow'], face: ['glasses'] })),
  on('magenta', 'black', person('small', 1, ['mop', 'rose'], ['hoodie', 'black', 'violet'], ['slim', 'violet'], 'black', { gear: ['backpack', 'pink', 'black'] })),
  on('orange', 'orange', person('round', 1, ['short', 'ginger'], ['plaid', 'red', 'black'], ['pant', 'navy'], 'camel', { hat: ['backwards', 'navy', 'navy'], face: ['beard'] })),
  on('white', 'mint', person('medium', 4, ['curly', 'dark'], ['jacket', 'mint', 'white'], ['wide', 'white'], 'white', { hat: ['helmet', 'coral', 'coral'], gear: ['backpack', 'forest', 'mint'] })),
  on('olive', 'olive', person('tall', 7, ['short', 'black'], ['puffer', 'orange'], ['pant', 'grey'], 'white', { hat: ['beanie', 'cream', 'cream'] })),
];

// The top of the saddle, where the shoulders are above it, and the chin above those: high enough
// that one sees a neck, which leans the way they do.
export const HIP = { x: -0.16, y: 1 }, NECK = { x: 0.09, y: 1.41 }, CHIN = { x: 0.2, y: 1.565 };
// A head is drawn around the chin, and then put on the neck.
export const onNeck = (m: Model) => moved(m, (p) => {
  p[0] = CHIN.x + p[0] * 0.9;
  p[1] = CHIN.y + p[1] * 0.9;
  p[2] *= 0.9;
});
function body(m: Model, { hat, top, gear, scarf }: Figure, wide: number) {
  const thick = top === 'puffer' ? 0.03 : 0, r = 0.14 + thick, w = wide + thick;
  tube(m, [NECK.x, NECK.y, r, w], [HIP.x, HIP.y, r, w * 0.92], TOP, { lids: 1 });
  m.box(-0.29, 0.93, -0.155, 0.26, 0.13, 0.31, BOTTOM);
  // Along the back, `s` of the way down it and `d` off it.
  const at = (s: number, d: number) => [NECK.x + (HIP.x - NECK.x) * s - 0.854 * d, NECK.y + (HIP.y - NECK.y) * s + 0.52 * d] as const;
  const [ax, ay] = at(0.02, 0), [bx, by] = at(top === 'yoke' ? 0.4 : 0.6, 0), [cx, cy] = at(0.4, 0);
  if (top === 'yoke') tube(m, [ax, ay, r + 0.01, w + 0.01], [bx, by, r + 0.01, w + 0.01], TRIM, { lids: 1 });
  if (top === 'sweater') tube(m, [cx, cy, r + 0.01, w + 0.01], [bx, by, r + 0.01, w + 0.01], TRIM);
  if (top === 'coat' || top === 'parka' || top === 'dress') block(m, [-0.2, 1.06, 0.14, w], [-0.3, 0.72, 0.09, w + 0.03], TOP, { lids: 0 });
  tube(m, [0.08, 1.4, 0.068, 0.078], [CHIN.x - 0.035, CHIN.y + 0.02, 0.068, 0.078], hat === 'hood' ? TOP : SKIN);
  // What is round it, which leaves some of it to be seen.
  if (scarf || top === 'jacket' || top === 'coat') tube(m, [0.12, 1.485, 0.095, 0.105], [0.08, 1.4, 0.105, 0.115], scarf ? SCARF : TRIM, { lids: 1 });
  if (top === 'hoodie' || top === 'parka') hoodDown(m.at(0.09, 1.43, 0), top === 'parka');
  if (scarf) m.box(-0.22, 1.33, 0.02, 0.2, 0.13, 0.08, SCARF);
  if (gear === 'backpack') {
    const [x, y] = at(0.08, r + 0.09), [u, v] = at(0.86, r + 0.09), [p, q] = at(0.45, r + 0.2), [g, h] = at(0.8, r + 0.2);
    tube(m, [x, y, 0.09, 0.15], [u, v, 0.09, 0.15], GEAR, { lids: 2 });
    tube(m, [p, q, 0.03, 0.11], [g, h, 0.03, 0.11], POCKET, { lids: 2 });
  } else if (gear) m.box(-0.38, 0.98, -0.2, 0.18, 0.24, 0.36, GEAR);
}
// Vegetables, or a child in the colour of the bag that nobody can wear in front of it, or
// only the seat that it has left.
function behind(m: Model, kind: Cyclist['behind'] | 'seat') {
  if (kind === 'crate') {
    m.box(-0.82, 0.76, -0.19, 0.42, 0.24, 0.38, PANEL);
    return m.box(-0.78, 0.99, -0.15, 0.34, 0.07, 0.3, green);
  }
  m.box(-0.84, 0.78, -0.16, 0.1, 0.5, 0.32, metal);
  if (kind === 'seat') return m.box(-0.74, 0.8, -0.15, 0.3, 0.06, 0.3, GEAR);
  block(m, [-0.62, 1.24, 0.1, 0.14], [-0.62, 0.86, 0.12, 0.16], GEAR);
  for (const s of [-1, 1]) tube(m, [-0.56, 0.9, 0.05, 0.05, s * 0.14], [-0.42, 0.62, 0.05, 0.05, s * 0.16], GEAR);
  block(m, [-0.61, 1.3, 0.05, 0.055], [-0.61, 1.22, 0.05, 0.055], SKIN, { lids: 0 });
  m.box(-0.72, 1.28, -0.11, 0.22, 0.24, 0.22, SKIN);
  m.box(-0.75, 1.42, -0.135, 0.27, 0.14, 0.27, PANEL);
}
// The knees follow the pedals, which are half a turn apart.
export function kneeOf(step: number, side: number) {
  const { x, y } = pedal(step, side), dx = x + 0.16, dy = y - 0.996;
  const bend = Math.sqrt(Math.max(0, 0.45 ** 2 / (dx * dx + dy * dy) - 0.25));
  return { knee: [-0.16 + dx / 2 - dy * bend, 0.996 + dy / 2 + dx * bend] as const, foot: [x, y] as const };
}
const CALF = { slim: 0.055, pant: 0.066, wide: 0.08, shorts: 0.05, skirt: 0.05, gown: 0.08 };
// `down` is the side of which the foot is on the ground, if one is.
function pedalling(m: Model, step: number, bottom: Figure['bottom'], down = 0) {
  for (const side of [-1, 1]) {
    const z = 0.131 * side, { knee: [kneeX, kneeY], foot: [x, y] } = kneeOf(step, side), tone = side < 0 ? 0.86 : 0.96, calf = CALF[bottom];
    tube(m, [0, 0.32, 0.019, 0.019, z], [x, y, 0.019, 0.019, z], metal);
    if (side === down) {
      // Off the saddle a little on that side, and the leg out beside the pedal.
      tube(m, [-0.15, 0.97, 0.08, 0.08, 0.115 * side], [-0.01, 0.54, 0.074, 0.074, 0.235 * side], BOTTOM, { tone, lids: 1 });
      tube(m, [-0.01, 0.55, calf, calf, 0.235 * side], [-0.05, 0.12, calf * 0.92, calf * 0.92, 0.33 * side], bottom === 'gown' ? BOTTOM : SHIN, { tone, lids: 1 });
      m.box(-0.12, 0.03, 0.335 * side - 0.05, 0.24, 0.09, 0.1, SHOE);
      continue;
    }
    tube(m, [-0.16, 0.996, 0.08, 0.08, z], [kneeX, kneeY, 0.074, 0.074, z], BOTTOM, { tone, lids: 1 });
    tube(m, [kneeX, kneeY, calf, calf, z], [x, y + 0.037, calf * 0.92, calf * 0.92, z], bottom === 'gown' ? BOTTOM : SHIN, { tone, lids: 1 });
    m.box(x - 0.081, y - 0.045, z - 0.05, 0.2, 0.09, 0.1, SHOE);
  }
}
// `out` is the side of the arm that is held out, if one is.
function holding(m: Model, sleeve: Figure['sleeve'], wide: number, out = 0) {
  const r = sleeve === 'thick' ? 0.075 : 0.06, q = sleeve === 'short' ? 0.043 : r * 0.84;
  for (const side of [-1, 1]) {
    const tone = side < 0 ? 0.86 : 0.94, z = side * (wide + 0.01);
    if (side === out) {
      // Straight to the side: that is where they are going.
      m.box(0.071 - r, 1.4 - r, Math.min(z, side * 0.46), 2 * r, 2 * r, 0.46 - Math.abs(z), SLEEVE);
      m.box(0.071 - q, 1.41 - q, Math.min(side * 0.44, side * 0.7), 2 * q, 2 * q, 0.26, sleeve === 'short' ? SKIN : SLEEVE);
      m.box(0.035, 1.375, Math.min(side * 0.7, side * 0.83), 0.075, 0.07, 0.13, HAND);
      continue;
    }
    tube(m, [0.071, 1.407, r, r, z], [0.149, 1.169, r, r, side * 0.2], SLEEVE, { tone, lids: 1 });
    tube(m, [0.143, 1.18, q, q, side * 0.2], [0.369, 1.067, q, q, side * 0.211], sleeve === 'short' ? SKIN : SLEEVE, { tone });
    m.box(0.314, 1.021, side * 0.211 - 0.045, 0.108, 0.093, 0.09, HAND);
  }
}

// Whoever rides, without the bicycle: at one of the 16 positions of the pedals, or in one
// of the other poses of `SEAT` in lib/street/who.ts.
export function cyclist(one: Cyclist, seat: number): Mesh {
  const down = seat === SEAT.left ? -1 : seat === SEAT.right ? 1 : 0, out = seat >= SEAT.armRight ? 1 : seat >= SEAT.armLeft ? -1 : 0;
  // The other foot waits on its pedal, up in front, to push off. Whoever holds out an arm
  // has both feet level.
  const step = down ? (down > 0 ? 6 : 14) : out ? 8 * (seat & 1) : seat;
  const { hat, features, top, bottom, sleeve } = one, covered = !!hat && hat !== 'headphones', own = one.behind === 'child' ? undefined : one.gear;
  const wide = { small: 0.165, slim: 0.165, medium: 0.18, tall: 0.18 }[one.build as string] ?? 0.21;
  const head = (name: string, draw: (m: Model) => void) =>
    piece('riding ' + name, (m) => {
      draw(m);
      onNeck(m);
    });
  return [
    ...piece('body ' + top + own + !!one.scarf + (hat === 'hood') + wide, (m) => body(m, { ...one, gear: own }, wide)),
    ...piece('pedal ' + step + bottom + down, (m) => pedalling(m, step, bottom, down)),
    ...piece('bars ' + sleeve + wide + out, (m) => holding(m, sleeve, wide, out)),
    ...head('skull ' + features, (m) => skull(m, features)),
    ...(hat === 'hood' || hat === 'headscarf' ? [] : head('hair ' + one.hair + covered, (m) => hair(m, one.hair, covered))),
    ...(hat ? head('hat ' + hat, (m) => headwear(m, hat, 0.17)) : []),
    ...(one.behind ? piece('behind ' + one.behind, (m) => behind(m, one.behind)) : []),
  ];
}
// What stays on the bicycle when nobody sits on it.
export const luggage = ({ behind: kind }: Cyclist): Mesh => {
  const left = kind === 'child' ? 'seat' : kind;
  return left ? piece('behind ' + left, (m) => behind(m, left)) : [];
};
