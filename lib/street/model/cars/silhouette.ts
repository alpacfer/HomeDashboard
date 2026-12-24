// A vehicle from bridge height or from across the square: its outline, its glass and
// its lamps, on a budget of about fifty triangles. One rigid mesh with no
// suspension, wheels that do not turn and nothing that asks for the ground.

import { Model, solid, type Point } from '@/lib/street/render';
import { makes } from '@/lib/street/chassis';
import { PI, letters, metal, white } from '../materials';
import { lookOf } from './look';
import { LAMP, panel, plastic, screen } from './panel';
import type { Shape } from './shape';

function lamps(m: Model, end: number, half: number, y: number, tall: number, back: number) {
  for (const hand of [-1, 1]) {
    const a = hand * (half - 0.36), b = hand * (half - 0.03);
    m.face([[end + 0.01, y + tall, a], [end + 0.01, y + tall, b], [end + 0.01, y, b], [end + 0.01, y, a]], LAMP.on);
    m.face([[-end - 0.01, y + back + 0.02, a], [-end - 0.01, y + back + 0.02, b], [-end - 0.01, y, b], [-end - 0.01, y, a]], 0x1de3928);
  }
}
// Half a wheel below the edge of the metal is all there is to see.
function tyres(m: Model, axles: number[], half: number, r: number) {
  for (const hand of [-1, 1]) for (const x of axles) {
    const z = hand * (half + 0.012);
    m.face([[x - r, r * 0.9, z], [x - r * 0.55, r * 1.8, z], [x + r * 0.55, r * 1.8, z], [x + r, r * 0.9, z], [x, 0, z]], plastic);
  }
}

export function silhouette(m: Model, shape: Shape) {
  const { make, look, colour, cover, half, floor, cabin, roof, eaves, sideways, pillar, body, wheels, radius, end, boot, bonnet } = shape;
  const { style, extra } = make, van = style === 'van', pickup = style === 'pickup', first = cabin[0], last = cabin[cabin.length - 1];
  const tail = shape.back + (look.spare ? 0 : 0.03), nose = end - 0.03;
  // The first corner of the boot is enough, and so is the last one of the bonnet.
  const deck = [...boot.slice(0, 1), first, last, ...bonnet];
  const line: [number, number][] = [[tail, deck[0][1]], ...deck.slice(1, -1), [nose, deck[deck.length - 1][1]]];
  for (const hand of [-1, 1]) {
    m.face([[tail, floor, hand * half], ...line.map(([x, y]): Point => [x, y, hand * half]), [nose, floor, hand * half]], colour, solid, 0.85 + hand * 0.05);
    m.face(sideways.map(([x, y]): Point => [x, y, hand * pillar(x, y)]), van ? colour : look.glass, solid, 0.9 + hand * 0.05);
    if (van) m.face([[0.3, 1.2, hand * half], [1.55, 1.2, hand * half], [1, 1.8, hand * half], [0.3, 1.8, hand * half]], look.glass);
  }
  const across = (a: readonly number[], b: readonly number[], p: number, q: number, paint: number) =>
    panel(m, [[a[0], a[1], -p], [b[0], b[1], -q], [b[0], b[1], q], [a[0], a[1], p]], paint);
  const high = (i: number) => pillar(...eaves[i]);
  // Roof, glass at both ends of it, then the lids and the ends.
  for (let i = 1; i < roof.length; i++) across(roof[i - 1], roof[i], high(i - 1), high(i), cover);
  across(last, roof[roof.length - 1], half - shape.tuck, high(roof.length - 1), screen);
  across(first, roof[0], half - shape.tuck, high(0), van ? colour : look.glass);
  const back = [line[0], first], ahead = [last, ...bonnet.slice(0, -1), line[line.length - 1]];
  for (const lid of [boot.length ? back : [], ahead])
    for (let i = 1; i < lid.length; i++) across(lid[i - 1], lid[i], half, half, pickup && lid === back ? plastic : colour);
  across(line[0], [tail, floor], half, half, colour);
  across(line[line.length - 1], [nose, floor], half, half, colour);
  lamps(m, end - 0.02, half, Math.min(0.62, body.front[0]), 0.16, 0.16);
  tyres(m, wheels, half, radius);
  // What is on the roof, open at the ends.
  const bar = (x: number, y: number, wide: number, tall: number, paint: number) => {
    m.floor(x, y + tall, -wide / 2, 0.2, wide, paint);
    for (const u of [x, x + 0.2]) m.face([[u, y + tall, -wide / 2], [u, y + tall, wide / 2], [u, y, wide / 2], [u, y, -wide / 2]], paint);
  };
  const above = shape.roofAt(-0.1);
  if (style === 'police') bar(-0.25, above, 1.06, 0.14, 0x13796ff);
  if (extra === 'taxi') bar(-0.15, above, 0.64, 0.2, 0x1ffe9a8);
  if (extra === 'learner') bar(-0.15, above, 1, 0.24, white);
  if (extra === 'box') m.box(-1.4, shape.roofAt(-0.6) + 0.05, -0.28, 1.7, 0.3, 0.6, 0x3b3e46);
  if (extra === 'ladder') m.floor(-2.2, shape.roofAt(-1) + 0.12, 0.05, 3, 0.45, 0xc9a24a);
  if (extra === 'bikes') m.at(-end - 0.2, 0, 0, PI / 2).wall(-0.7, 0.6, 0, 1.4, 0.7, metal);
}

export function lorrySilhouette(m: Model, paint: number) {
  const { colour, length, width, height, radius, front, rear } = makes[paint], half = width / 2 - 0.012, end = length / 2, { firm } = lookOf(paint);
  m.box(-end, 0.62, -half, end + 1.16, height - 0.62, half * 2, 0xe9e3ce);
  for (const hand of [-1, 1]) {
    const z = hand * (half - 0.03);
    m.face([[1.2, 0.42, z], [end - 0.03, 0.42, z], [end - 0.06, 1.06, z], [2.86, 1.24, z], [2.42, 2.22, z], [1.2, 2.22, z]], colour, solid, 0.85 + hand * 0.05);
    m.face([[1.6, 1.3, z * 1.01], [2.68, 1.3, z * 1.01], [2.34, 2.08, z * 1.01], [1.6, 2.08, z * 1.01]], lookOf(paint).glass);
    if (firm) m.at((1.16 - end) / 2, 0, hand * (half + 0.012), hand > 0 ? 0 : PI).wall(-1.7, 1.5, 0, 3.4, 0.76, firm[1], letters(firm[0]), true);
  }
  const line = [[1.2, 2.24], [2.42, 2.22], [2.86, 1.24], [end - 0.06, 1.06], [end - 0.03, 0.42]];
  for (let i = 1; i < line.length; i++) {
    const [a, y] = line[i - 1], [b, v] = line[i], p = half - 0.03;
    panel(m, [[a, y, -p], [b, v, -p], [b, v, p], [a, y, p]], i === 2 ? screen : colour);
  }
  lamps(m, end - 0.02, half, 0.6, 0.18, 0.16);
  tyres(m, [-rear, front], half, radius);
}
