// What a truck has behind its cab when it carries goods or patients: a box in three
// sizes. That of the ambulance is built round a stretcher, with rounded edges, doors
// and lights of its own.

import { Model, solid, type Point } from '@/lib/street/render';
import { PI, dark, glass, letters, metal, reflection, ribbed, white } from '../materials';
import { words } from '../cars/livery';
import { panel, plastic, shaded, steel } from '../cars/panel';
import { wheel } from '../cars/wheels';
import { patchOf, widthAt } from './cab';
import type { Truck } from './plans';

const cream = 0xe9e3ce, alu = 0xb0a99b;

// What pushes the wind over a box that is higher than the cab.
function fairing(m: Model, x: number, y: number, high: number, long: number, half: number, colour: number) {
  panel(m, [[x, high, -half * 0.86], [x, high, half * 0.86], [x + long, y, half], [x + long, y, -half]], colour);
  for (const hand of [-1, 1]) panel(m, [[x, y, hand * half], [x, high, hand * half * 0.86], [x + long, y, hand * half]], shaded(colour, 0.85));
}

export function lorry(m: Model, { make, look, plan }: Truck, near: boolean) {
  const { length, width, height, colour } = make, end = length / 2, half = width / 2 - 0.012, wall = 1.16, low = 0.82;
  m.box(-end + 0.06, 0.52, -0.42, end + 1.6, 0.3, 0.84, dark);
  // The box, with a rim of aluminium.
  m.box(-end, low, -half, end + wall, height - low, width - 0.024, cream);
  for (const y of [low, height - 0.1]) for (const hand of [-1, 1])
    m.at(-end, 0, hand * (half + 0.006), hand > 0 ? 0 : PI).wall(hand > 0 ? 0 : -(end + wall), y, 0, end + wall, 0.1, alu);
  if (near) fairing(m, 1.32, plan.cab.line[1][1], 2.68, 0.76, 0.72, colour);
  for (const hand of [-1, 1]) {
    const z = hand * (half - 0.02);
    m.face([[-1, 0.5, z], [0.9, 0.5, z], [0.9, low, z], [-1, low, z]], plastic);
    if (!look.firm) continue;
    // The ribs of its sides stop short of the words.
    const [name, band] = look.firm, middle = (wall - end) / 2, long = Math.min(3.6, name.length * 0.48);
    if (near) for (let x = 0.3 - end; x < wall; x += 0.5) if (Math.abs(x - middle) > Math.max(1.9, long / 2) + 0.05)
      m.wire([x, low + 0.12, hand * (half + 0.004)], [x, height - 0.12, hand * (half + 0.004)], 0xc9c3b0);
    const p = m.at(middle, 0, hand * (half + 0.012), hand > 0 ? 0 : PI);
    p.wall(-1.9, 1.16, 0, 3.8, 0.2, band);
    p.wall(-long / 2, 1.6, 0, long, 0.72, shaded(band, 0.85), letters(name), true);
  }
  // The shutter at the back.
  patchOf(m, -end - 0.01, low + 0.14, height - 0.2, 0.14 - half, half - 0.14, 0xc9c3b0, 0.86);
  for (let y = low + 0.5; near && y < height - 0.3; y += 0.4) m.wire([-end - 0.02, y, 0.14 - half], [-end - 0.02, y, half - 0.14], metal);
}

export function freight(m: Model, { make, look, plan }: Truck, near: boolean) {
  const { length, height, radius, colour } = make, end = length / 2 - 0.02, half = make.width / 2 - 0.012, wall = 2, low = 0.98;
  m.box(-end + 0.1, 0.52, -0.46, end + 1.9, 0.42, 0.92, dark);
  m.box(-end, low, -half, end + wall, height - low, half * 2, cream, ribbed);
  fairing(m, 2.2, plan.cab.line[1][1] - 0.03, height - 0.06, 1.3, 1.04, colour);
  const [name, band] = look.firm ?? ['', cream];
  words(m, name, (wall - end) / 2, 1.86, 4, 0.86, half + 0.014, band);
  for (const hand of [-1, 1]) {
    const p = m.at((wall - end) / 2, 0, hand * (half + 0.01), hand > 0 ? 0 : PI);
    p.wall(-3.1, 1.24, 0, 6.2, 0.18, colour);
    if (near) p.wall(-3.1, 1.46, 0, 6.2, 0.05, colour);
    // The rail along the open side, and the tank.
    m.face([[-0.6, 0.86, hand * 1.1], [2, 0.86, hand * 1.1], [2, 0.46, hand * 1.1], [-0.6, 0.46, hand * 1.1]], hand > 0 ? steel : plastic, solid, 0.9);
    // A third axle, lifted while there is little in the box, so that it does not turn.
    wheel(m, -1.35, hand * (make.track + 0.06), radius * 0.96, near ? 0.07 : 0);
  }
  patchOf(m, -end - 0.01, low + 0.1, height - 0.1, 0.08 - half, half - 0.08, 0xd6cfb8, 0.88);
  m.wire([-end - 0.02, low + 0.1, 0], [-end - 0.02, height - 0.1, 0], metal);
  if (near) for (const z of [-0.62, -0.3, 0.3, 0.62]) m.wire([-end - 0.03, low + 0.06, z], [-end - 0.03, height - 0.06, z], shaded(alu, 0.8));
}

const green = 0x087151, red = 0xb32b27;
export function ambulance(m: Model, { make, plan }: Truck, near: boolean) {
  const { height, rear, radius, colour } = make, tail = -3.08, wall = 0.98, half = make.width / 2 - 0.012, low = 0.5;
  // The edges of its roof are cut off, all along.
  const edge = height - 0.22, roof = height - 0.03, inner = half - 0.16, arch = radius + 0.08, top = radius * 2 + 0.08;
  m.face([[tail, roof, -inner], [wall, roof, -inner], [wall, roof, inner], [tail, roof, inner]], white);
  for (const hand of [-1, 1]) {
    const z = hand * half;
    panel(m, [[tail, roof, hand * inner], [wall, roof, hand * inner], [wall, edge, z], [tail, edge, z]], colour);
    // Its side, open round the wheel when that turns by itself.
    const spans = near ? [[tail, -rear - arch], [-rear + arch, wall]] : [[tail, wall]], sill = near ? top : low;
    panel(m, [[tail, edge, z], [wall, edge, z], [wall, sill, z], [tail, sill, z]], colour, 0.97);
    if (near) for (const [a, b] of spans) panel(m, [[a, top, z], [b, top, z], [b, low, z], [a, low, z]], colour, 0.97);
    const p = m.at((tail + wall) / 2, 0, hand * (half + 0.012), hand > 0 ? 0 : PI);
    // Squares by turns in two rows, the words over them, and the star.
    const count = near ? 9 : 5, wide = 4 / count;
    for (let i = 0; i < count; i++) p.wall(i * wide - 2, i % 2 ? 1.24 : 1, 0, wide, 0.24, green);
    p.wall(-1.94, 1.82, 0, 2.9, 0.5, green, letters('AMBULANCE'), true);
    if (near) for (let i = 0; i < 3; i++) {
      const a = (i * PI) / 3, c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number): Point => [1.5 + u * c - v * s, 2.06 + u * s + v * c, 0.004 * i];
      p.face([at(-0.28, 0.07), at(0.28, 0.07), at(0.28, -0.07), at(-0.28, -0.07)], 0x2674bc);
    }
    // The band goes on over the door of the cab.
    const across = (x: number, y: number): Point => [x, y, hand * (widthAt(plan.cab, y) + 0.014)];
    m.face([across(wall + 0.06, 1.2), across(2.84, 1.12), across(2.84, 0.99), across(wall + 0.06, 0.99)], green);
  }
  for (const x of [tail, wall])
    panel(m, [[x, edge, -half], [x, roof, -inner], [x, roof, inner], [x, edge, half], [x, low, half], [x, low, -half]], colour, 0.94);
  // Two doors at the back, with a window in each and the stripes that say keep away.
  for (const hand of [-1, 1]) {
    patchOf(m, tail - 0.012, 1.66, 2.3, hand * 0.1, hand * 0.84, glass);
    for (let i = 0; i < (near ? 3 : 1); i++) {
      const y = 0.98 + i * 0.22, x = tail - 0.012;
      m.face([[x, y, hand * 0.03], [x, y + 0.26, hand * 0.96], [x, y + 0.38, hand * 0.96], [x, y + 0.12, hand * 0.03]], red);
    }
  }
  m.wire([tail - 0.02, low + 0.1, 0], [tail - 0.02, edge, 0], shaded(colour));
  m.box(tail - 0.04, 0.42, -half + 0.1, 0.16, 0.12, 2 * half - 0.2, metal);
  if (!near) return;
  // Air for the patient, a window at the side where one can sit, and the way in.
  m.box(-1.9, roof - 0.01, -0.45, 0.9, 0.06, 0.9, 0xd2cdc0);
  m.at(0, 0, half + 0.012).wall(0.02, 1.62, 0, 0.62, 0.62, glass, reflection);
  for (const x of [-0.06, 0.74]) m.wire([x, low + 0.06, half + 0.02], [x, edge - 0.02, half + 0.02], shaded(colour));
  m.wall(-3, low, -0.6, 3.9, 0.4, dark);
  m.wall(-3, low, 0.6, 3.9, 0.4, dark);
}
