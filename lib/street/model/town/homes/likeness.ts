// A house put together after its portrait: see lib/street/town/portraits.ts for the words.
//
// The map has the smallest rectangle round everything that is built together. A house is no
// deeper under its roof than the people of the time could span, some ten metres: what is
// left of the rectangle is a lower wing beside it or a flat one behind.
import { Model, solid, type Point } from '@/lib/street/render';
import type { House } from '@/lib/street/town/tiles';
import type { Portrait } from '@/lib/street/town/portraits';
import { brick, dark, glass, metal, reflection, turn, white, windows } from '../../materials';
import { climber, dormers, entrance, glimmer, pane, porthole, wallDormer, type Look } from './openings';
import { boards, CHALK, INK, mansard, onRoof, pitched, PLINTH, shell, slab, STONE } from './shell';

const EAVES: Record<string, number> = { 1: 2.6, 1.5: 2.9, 2: 5.5, 3: 8.4 };
const doors = [white, 0x8c6b4e, 0x4a4c53, 0xb9b4a8];
export function garageDoor(m: Model, x: number, w: number, colour: number) {
  m.wall(x, 0.02, 0.03, w, 2.05, colour, boards);
}

// The windows of one storey: as many bays as there is room for, alike and at even steps, with
// the door in one of them.
function storey(front: Model, w: number, y: number, look: Look, size: { wide: number; high: number; bays: number }, skip = -1) {
  const step = (w - 0.8) / size.bays;
  for (let i = 0; i < size.bays; i++) if (i !== skip) pane(front, 0.4 + (i + 0.5) * step - size.wide / 2, y, size.wide, size.high, look);
}

function wing(base: Model, x: number, z: number, w: number, d: number, look: Look, garage: boolean) {
  const p = base.at(x, 0, z), h = 2.55;
  shell(p, w, d, h, look.wall, [look.stone, windows, look.stone, windows], -0.5);
  slab(p, w, d, h, look.pick([metal, INK, 0x77736e]), 0.12, 0.2);
  const front = p.at(0, 0, d);
  if (garage && w > 2.4) garageDoor(front, w / 2 - Math.min(2.5, w - 0.5) / 2, Math.min(2.5, w - 0.5), look.pick(doors));
  else pane(front, w / 2 - Math.min(1.8, w - 0.6) / 2, 0.85, Math.min(1.8, w - 0.6), 1.3, look);
}

export function likeness(p: Model, o: House, look: Look, { shape, storeys, has }: Portrait) {
  const { rng, pick } = look, { w, d } = o, across = shape === 'gable' || shape === 'halfgable', flat = shape === 'flat', limit = storeys >= 2 ? 10.6 : 9.6;
  // What is under the roof, and what is beside and behind it.
  let bw = w, bd = d;
  if (across && w > limit + 1.8) bw = limit;
  else if (!flat && !across && d > limit + 1.6) bd = limit;
  if ((has.wing || has.garage) && bw === w && w > 9.5) bw = w - 3.3;
  if (across && d > 15) bd = 14;
  const rest = w - bw, mirrored = rng() < 0.5, x0 = mirrored ? rest : 0, all = p.at(-w / 2, 0, -d / 2), base = all.at(x0, 0, d - bd);
  if (rest > 1) wing(all, mirrored ? 0 : bw, d - Math.min(bd - 1.2, 7.5) - 1.2, rest, Math.min(bd - 1.2, 7.5), look, !!has.garage);
  if (d - bd > 1.2) {
    const back = all.at(x0 + (mirrored ? bw * 0.35 : 0), 0, 0);
    shell(back, bw * 0.65, d - bd, 2.6, look.wall, [solid, windows, windows, windows], -0.5);
    slab(back, bw * 0.65, d - bd, 2.6, metal, 0.1, 0.2);
  }

  const foot = has.cellar ? 0.85 : has.steps ? 0.5 : 0.14, h = foot + (EAVES[storeys] ?? 2.9) + (flat ? 0.2 : 0);
  shell(base, bw, bd, h, look.wall, [look.stone, has.blank ? look.stone : windows, windows, windows]);
  if (has.cellar) shell(base.at(-0.05, 0, -0.05), bw + 0.1, bd + 0.1, foot - 0.12, PLINTH, [solid, solid, solid, solid]);
  for (let s = 0; s < Math.max(1, Math.floor(storeys)); s++) glimmer(base.at(bw / 2, 0, bd / 2), bw, bd, foot + 0.8 + 2.8 * s, look, false);
  const front = base.at(0, 0, bd);

  // The roof, and which way what is on it looks.
  const top = has.whitetop ? CHALK : has.bluetop ? 0x5b7f9e : has.timbertop ? 0x5a4a3e : look.wall, topStone = has.timbertop || has.bluetop ? boards : has.whitetop ? solid : look.stone;
  const span = across ? bw : bd, rise = span * (shape === 'hip' ? (storeys >= 2 ? 0.27 : 0.38) : storeys === 1 ? 0.3 : storeys >= 2 ? 0.4 : 0.5), hip = shape === 'hip' ? 1 : shape === 'halfgable' || shape === 'halflong' ? 0.34 : 0;
  const long = across ? bd : bw, slopes: Model[] = across ? [base.at(bw, 0, 0, turn), base.at(0, 0, bd, -turn)] : [base];
  let at = (z: number) => h + z;
  if (flat) slab(base, bw, bd, h, look.roof);
  else if (shape === 'mansard') at = mansard(base, bw, bd, h, look.roof);
  else {
    at = pitched(slopes[0], long, span, h, rise, hip, look.roof, top, topStone);
    slopes[0].box(long * pick([0.3, 0.45, 0.62]), h + rise - 1, span / 2 - 0.35, 0.8, 1.9, 0.7, pick([0x9a5442, 0x9a5442, look.wall, 0x55565e]), brick);
  }
  const wide = has.widedormer ? 1 : 0, n = has.dormer ?? wide;
  if (n) for (const slope of slopes) dormers(slope, n, wide ? Math.min(4.4, long * 0.5) : shape === 'mansard' ? 1.2 : 1.7, long, span, at, look, shape === 'mansard' ? 0.1 : 0.9);
  if (has.gabledormer && !across) wallDormer(base, bw * 0.5 - 1.7, 3.4, h, bd, rise / (bd / 2), look);
  if (has.sky) for (const slope of slopes) for (let i = 0; i < Math.ceil(has.sky / slopes.length); i++) {
    const count = Math.ceil(has.sky / slopes.length), x = (long * (i + 0.7)) / (count + 0.4) - 0.4, up = n ? 0.62 : 0.4;
    onRoof(slope, x, 0.8, span * 0.5 * up, span * 0.5 * up + 1, span, at, look.evening() || 0x39404e, reflection);
  }
  if (has.panels) onRoof(slopes[0], long * 0.22, long * 0.5, span * 0.1, span * 0.36, span, at, 0x232a3d, windows);

  // The front: the door, and the windows of every storey.
  const bays = Math.max(2, Math.round(bw / (has.french ? 2.6 : 3))), size = { bays, wide: Math.min(has.french ? 1.15 : pick([1.25, 1.55, 1.9]), (bw - 0.8) / bays - 0.35), high: has.french ? 2 : 1.35 };
  const where = has.left ? 0 : has.right ? bays - 1 : has.mid ? bays >> 1 : pick([0, bays >> 1, bays - 1]);
  // Many that turn their gable to the street have the door at the side.
  const door = has.shops ? -1 : across && !has.steps && !has.arch && !has.porch && !has.left && !has.right && rng() < 0.35 ? -2 : where, levels = Math.max(1, Math.floor(storeys));
  const doorAt = 0.4 + ((door + 0.5) * (bw - 0.8)) / bays;
  if (door >= 0) entrance(front, doorAt, foot, look, has.porch ? 'porch' : has.arch ? 'arch' : undefined);
  if (has.shops) {
    front.wall(0.2, 0.35, 0.03, bw - 0.4, 2.3, look.evening() || glass, reflection);
    for (let x = 0.2; x < bw - 1; x += 3.4) front.wall(x, 0, 0.06, 0.4, 3, look.trim);
    front.box(0.1, 2.75, 0, bw - 0.2, 0.55, 0.25, pick([0x7a3b30, 0x31463f, 0x2f3542]));
  } else if (!has.blank) storey(front, bw, foot + (has.french ? 0.1 : 0.85), look, size, door);
  for (let s = 1; s < levels; s++) if (!has.blank) storey(front, bw, foot + s * 2.8 + 0.85, look, { ...size, high: 1.35 });
  if (has.cellar) for (let i = 0; i < bays; i++) if (i !== door) front.wall(0.4 + ((i + 0.5) * (bw - 0.8)) / bays - 0.4, 0.16, 0.08, 0.8, 0.42, dark);

  // In the gable that looks at the street.
  if (across && storeys !== 1) {
    const y = h + 0.35;
    if (has.round || has.oval) {
      porthole(front, bw / 2, y + 0.75, has.oval ? 0.8 : 1.2, has.oval ? 1.25 : 1.2, look);
      for (const u of bw > 8 && has.oval ? [-2.1, 1.1] : []) pane(front, bw / 2 + u, y - 0.1, 1, 1.15, look);
    } else if (bw > 8.4 && !has.blank) for (const u of [-1.55, 0.35]) pane(front, bw / 2 + u, y, 1.2, 1.25, look);
    else pane(front, bw / 2 - 0.75, y, 1.5, 1.25, look);
  }

  // What is built on in front.
  if (has.bay) {
    const wide = Math.min(2.8, bw * 0.36), x = where ? 0.5 : bw - wide - 0.5;
    front.box(x, -0.4, 0, wide, 0.4 + foot + 2.35, 0.95, look.wall, look.stone);
    pane(front, x + 0.2, foot + 0.75, wide - 0.4, 1.4, look, 0.96);
  }
  if (has.gallery || has.balcony) for (let s = 1; s < levels; s++) for (const [x, wide] of has.gallery ? [[0, bw]] : [[0.4, 2.8], [bw - 3.2, 2.8]])
    front.box(x, foot + s * 2.8 - 0.1, 0, wide, 1.05, 1.15, pick([CHALK, 0xa5a29a]));
  if (has.quoins) for (const x of [0, bw - 0.4]) front.wall(x, foot, 0.04, 0.4, h - foot, CHALK, brick);
  if (has.climbers) climber(front, where ? 0.2 : bw - 2.6, 2.4, 2.9);
  if (has.stairs) {
    // Up the side of the house to a door under the roof.
    const s = base.at(bw, 0, bd * 0.75, turn);
    s.face([[-5, 2.9, -1], [-5, 2.9, -0.1], [0, 0, -0.1], [0, 0, -1]] as Point[], STONE, boards);
    s.box(-6.2, 2.75, -1, 1.2, 0.15, 0.9, STONE);
  }
}

// What the map calls houses and are not: a row of garages, a roof on posts, a hut among the
// allotments, and the roof over the pumps.
export function outbuilding(p: Model, { w, d }: House, look: Look, { shape }: Portrait) {
  const base = p.at(-w / 2, 0, -d / 2), { pick } = look;
  if (shape === 'garages') {
    shell(base, w, d, 2.55, look.wall, [look.stone, look.stone, look.stone, look.stone], -0.5);
    slab(base, w, d, 2.55, metal);
    const n = Math.max(1, Math.floor(w / 3)), step = w / n;
    for (let i = 0; i < n; i++) garageDoor(base.at(0, 0, d), (i + 0.5) * step - 1.2, 2.4, pick(doors));
  } else if (shape === 'carport') {
    for (const x of [0, w - 0.14]) for (const z of [0.4, d - 0.5]) base.box(x, -0.3, z, 0.14, 2.6, 0.14, white);
    slab(base, w, d, 2.3, metal, 0.1, 0.22);
    base.wall(0, 0, 0.1, w, 2.3, 0x5d4a3c, boards);
  } else if (shape === 'hut') {
    const bw = Math.min(w, 7.4), bd = Math.min(d, 5.4), hut = p.at(-bw / 2, 0, -bd / 2);
    shell(hut, bw, bd, 2.15, look.wall, [look.stone, solid, solid, solid], -0.4);
    pitched(hut, bw, bd, 2.15, bd * 0.22, 0, look.roof, look.wall, look.stone, 0.25);
    const front = hut.at(0, 0, bd);
    pane(front, bw * 0.12, 0.8, 1.3, 0.95, look);
    pane(front, bw * 0.66, 0.8, 1.1, 0.95, look);
    front.wall(bw * 0.44, 0.05, 0.04, 0.9, 1.95, look.door);
  } else if (shape === 'fuel') {
    // The shop at the back, and in front the roof on two posts with a red line round it.
    shell(base, w, 5, 3, CHALK, [solid, solid, solid, solid]);
    slab(base, w, 5, 3, INK);
    base.wall(1, 0.4, 5.04, w - 2, 2.2, look.evening() || glass, reflection);
    for (const x of [w * 0.25, w * 0.75]) base.box(x - 0.2, 0, d - 4, 0.4, 4.4, 0.4, white);
    base.box(0, 4.4, 6.4, w, 0.75, d - 6.4, 0x232c46);
    base.at(0, 0, d).wall(0, 4.5, 0.03, w, 0.16, 0xc0273a);
  }
}
