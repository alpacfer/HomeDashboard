// Everything below the windows: the sides with an arch for every wheel, the ends,
// the bonnet and the boot, and with the driver's door open what is behind it.

import { Model, type Point } from '@/lib/street/render';
import { PI, dark, metal } from '../materials';
import { dirt, panel, plastic, shaded } from './panel';
import type { Shape } from './shape';

// How a body is drawn: near by with arches cut out for wheels that turn, or all in
// one with its wheels painted on, for what is parked or far away.
export type Detail = { near: boolean; open: boolean };

// The places along the car where its side bends, and the ends of `spans`.
function bends(shape: Shape, spans: number[]) {
  const all = [...shape.deck.map(([x]) => x), shape.from, shape.to, ...spans];
  return [...new Set(all)].filter((x) => x >= shape.tail && x <= shape.nose).sort((a, b) => a - b);
}

// Above the crease, from end to end.
function flanks(m: Model, shape: Shape, { open }: Detail) {
  const { deckAt, waist, side, colour, door, edge } = shape;
  const xs = bends(shape, open ? [...door] : []);
  for (const hand of [-1, 1])
    for (let i = 1; i < xs.length; i++) {
      const a = xs[i - 1], b = xs[i];
      if (open && hand < 0 && a >= door[0] && b <= door[1]) continue;
      const corner = (x: number, y: number): Point => [edge(x, y), y, hand * side(x, y)];
      panel(m, [corner(a, deckAt(a)), corner(b, deckAt(b)), corner(b, waist(b)), corner(a, waist(a))], colour);
    }
}

// What lies below the crease reaches a little above it, or the ground would show
// between two edges that are not quite the same line.
const LAP = 0.012;
// So where the crease bends by more than that, the metal below it bends as well.
function along(shape: Shape, a: number, b: number) {
  const { waist } = shape, line = [a];
  for (const x of bends(shape, []).filter((x) => x > a + 0.01 && x < b - 0.01)) {
    const from = line[line.length - 1], t = (x - from) / (b - from);
    if (Math.abs(waist(x) - waist(from) * (1 - t) - waist(b) * t) > LAP / 2) line.push(x);
  }
  return [...line, b];
}
// Below it, between the wheels and behind and before them.
function skirts(m: Model, shape: Shape, { near, open }: Detail) {
  const { widthAt, waist, colour, floor, tail, nose, arch, wheels: [rear, front], from, to, door, look, body, edge } = shape;
  const spans = (near ? [[tail, from], [from, rear - arch], [rear + arch, front - arch], [front + arch, to], [to, nose]] :
    [[tail, from], [from, to], [to, nose]]).filter(([a, b]) => b > a + 0.01);
  const sill = look.dirty ? dirt : body.clad ? plastic : shaded(colour, 0.62);
  for (const hand of [-1, 1]) {
    for (const [a, b] of spans) {
      const cuts = open && hand < 0 && a < door[0] && b > door[1] ? [[a, door[0]], [door[1], b]] : [[a, b]];
      for (const [x, u] of cuts.flatMap(([a, b]) => along(shape, a, b).slice(1).map((to, i, all): [number, number] => [i ? all[i - 1] : a, to]))) {
        const p = hand * widthAt(x), q = hand * widthAt(u), y = waist(x) + LAP, v = waist(u) + LAP;
        panel(m, [[edge(x, y), y, p], [edge(u, v), v, q], [edge(u, floor), floor, q], [edge(x, floor), floor, p]], colour, 0.95);
      }
    }
    const [a, b] = [rear + arch, front - arch], z = hand * (shape.half + 0.008);
    panel(m, [[a, floor + 0.11, z], [b, floor + 0.11, z], [b, floor - 0.02, z], [a, floor - 0.02, z]], sill);
  }
}

// The arch over each wheel. The metal around it reaches up to the crease.
function arches(m: Model, shape: Shape) {
  const { arch, top, floor, half, wheels, waist, widthAt, colour, body } = shape;
  const steps = body.square ? 3 : 6;
  const curve = (i: number, grow = 0): [number, number] => {
    if (body.square) return [(i === 0 ? -1 : i === 3 ? 1 : i === 1 ? -0.74 : 0.74) * (arch + grow), i % 3 ? top + grow : floor];
    const a = PI - (i * PI) / steps;
    return [(arch + grow) * Math.cos(a), floor + (top - floor + grow) * Math.sin(a)];
  };
  for (const axle of wheels)
    for (const hand of [-1, 1])
      for (let i = 0; i < steps; i++) {
        const [a, low] = curve(i), [b, high] = curve(i + 1), x = axle + a, u = axle + b;
        const p = hand * widthAt(x), q = hand * widthAt(u);
        panel(m, [[x, waist(x) + LAP, p], [u, waist(u) + LAP, q], [u, high, q], [x, low, p]], colour, 0.95);
        if (!body.clad) continue;
        const [c, over] = curve(i, 0.055), [d, above] = curve(i + 1, 0.055), z = hand * (half + 0.01);
        panel(m, [[axle + c, over, z], [axle + d, above, z], [u, high, z], [x, low, z]], plastic);
      }
}

// The bonnet and the boot, one plane for every bend in them.
function lids(m: Model, shape: Shape) {
  const { boot, bonnet, cabin, side, colour, look } = shape;
  for (const line of [look.load !== undefined || shape.make.style === 'pickup' ? [] : [...boot, cabin[0]], [cabin[cabin.length - 1], ...bonnet]])
    for (let i = 1; i < line.length; i++) {
      const [a, y] = line[i - 1], [b, v] = line[i], p = side(a, y), q = side(b, v);
      panel(m, [[a, y, -p], [b, v, -q], [b, v, q], [a, y, p]], colour);
    }
}

// The front and the back, which bend at the crease as the sides do. Through the arches of
// the wheels one sees them from inside, so they are no part of the closed body.
export function ends(m: Model, shape: Shape) {
  const { face, side, widthAt, waist, deck, floor, colour } = shape;
  for (const [forward, [x, y]] of [[false, deck[0]], [true, deck[deck.length - 1]]] as const) {
    const u = face(forward, floor), v = face(forward, waist(x)), p = side(x, y), q = widthAt(x);
    panel(m, [[x, y, -p], [x, y, p], [v, waist(x), q], [u, floor, q], [u, floor, -q], [v, waist(x), -q]], colour);
  }
}

// What shows of the inside while the driver's door is open.
function inside(m: Model, shape: Shape) {
  const { door: [from, to], half, floor, tuck, deckAt, widthAt } = shape, sill = floor + 0.12, inner = half - tuck - 0.05;
  m.box(from, floor, -widthAt(from), to - from, 0.12, 0.2, shape.colour);
  m.box(from, sill - 0.04, -inner, to - from, 0.04, inner * 2, dark);
  m.box(from + 0.02, 0.5, -inner + 0.08, 0.5, 0.12, 0.52, metal);
  m.box(from - 0.04, 0.5, -inner + 0.1, 0.13, deckAt(from) - 0.3, 0.48, metal);
  // The far side, seen from the inside, the dashboard and the wheel.
  m.wall(from, sill, inner, to - from, deckAt(from) - sill, plastic);
  m.box(to - 0.06, 0.66, -inner, 0.16, deckAt(to) - 0.72, inner * 2, plastic);
  m.wire([to - 0.16, deckAt(to) + 0.03, -inner + 0.2], [to - 0.1, 0.72, -inner + 0.2], dark);
  m.wire([to - 0.14, deckAt(to) - 0.08, -inner + 0.08], [to - 0.14, deckAt(to) - 0.08, -inner + 0.42], dark);
}

// The gap round each door, thinner than a pixel from across the street: a wire is
// always one, where a thin box came out as dashes.
function seams(m: Model, shape: Shape, open: boolean) {
  const { door: [from, to], floor, deckAt, side, half, colour, wheels: [rear], arch, make, body } = shape, seam = shaded(colour);
  const four = make.style !== 'coupe' && make.style !== 'pickup' && !body.doors;
  for (const hand of [-1, 1]) {
    const gap = (x: number) => {
      m.wire([x, floor + 0.12, hand * (half + 0.012)], [x, deckAt(x) - 0.01, hand * (side(x, deckAt(x)) + 0.012)], seam);
    };
    if (open && hand < 0) {
      if (four) gap(rear + arch + 0.02);
      continue;
    }
    gap(from);
    gap(to);
    if (four) gap(rear + arch + 0.02);
    if (make.style === 'electric') continue;
    for (const x of four ? [from + 0.07, from - 0.42] : [from + 0.07]) {
      const y = deckAt(x) - 0.1, z = hand * (side(x, y) + 0.018);
      m.wire([x, y, z], [x + 0.17, y, z], seam);
    }
  }
}

export function shell(m: Model, shape: Shape, detail: Detail) {
  flanks(m, shape, detail);
  skirts(m, shape, detail);
  lids(m, shape);
  if (!detail.near) return;
  arches(m, shape);
  seams(m, shape, detail.open);
  if (detail.open) inside(m, shape);
  // The dark behind the wheels.
  const { wheels: [rear, front], arch, waist, floor } = shape, from = rear - arch - 0.04, to = front + arch + 0.04;
  for (const z of [-0.54, 0.54]) m.wall(from, floor, z, to - from, Math.min(waist(from), waist(to)) - floor, dark);
}
