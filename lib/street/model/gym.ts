// The gym on the corner of Kongelysvej (lib/street/plan/gym.ts). A long low house of grey slabs
// and a wing with a gable, on a slope: what is the first floor in the west is the ground floor in
// Lyngbyvej, where one goes in, over a terrace of planks with broad steps up to it. Every door,
// window and sign is where it is in the pictures of the street of May and June 2026.
import { Model, solid, texture, type Point } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { FLOOR, bays, door, front, hall, northBay, rack, staying, steps, terrace, westBay, wing, yard } from '@/lib/street/plan/gym';
import { roadPose } from '@/lib/street/traffic';
import { PI, turn, white, metal, dark, glass, lamp, tile, lawn, paving, asphalt, reflection, letters } from './materials';
import { type Actor, obstacle } from './actor';
import { aside } from './details/aside';
import { model } from './shapes';
import { parkedCar } from './vehicles';

const stone = 0xaeb6c0, slate = 0x474c53, plinth = 0x5f6a78, steel = 0x59626b, teal = 0x2f9db3, frame = 0xeceeec;
// Slabs of slate in courses, each half a slab further on than the one below, and no two alike.
const slabs = texture(4.8, (x, y) => {
  const course = Math.floor(y / 16), u = (x + course * 23) % 128, n = Math.floor(u / 42.7);
  return y % 16 === 0 || Math.floor(u % 42.7) === 0 ? 11 : 14.8 + ((course * 5 + n * 3) % 4) * 0.3;
});
slabs.coarse = texture(4.8, (_, y) => (y % 32 < 2 ? 14 : 15.6)).pixels;

// A window of two parts in a white frame.
function pane(p: Model, x: number, y: number, w: number, h: number, lit: boolean) {
  p.wall(x, y, 0.03, w, h, frame);
  const each = (w - 0.24) / 2;
  for (const u of [0.08, 0.16 + each]) p.wall(x + u, y + 0.08, 0.05, each, h - 0.16, lit ? lamp : glass, reflection);
  aside(p, w, 0.08, (q) => q.box(x - 0.04, y - 0.07, 0, w + 0.08, 0.07, 0.1, 0x8f959b));
}
// The round lamps between the windows.
const round = (p: Model, x: number, y: number, night: boolean) =>
  aside(p, 0.26, 0.26, (q) => {
    q.box(x - 0.13, y - 0.13, 0, 0.26, 0.26, 0.12, 0x7d8388);
    q.wall(x - 0.08, y - 0.08, 0.13, 0.16, 0.16, night ? lamp : 0xdfe3e4);
  });
function whiteDoor(p: Model, x: number, y: number, w: number, h = 2.1) {
  p.wall(x, y, 0.03, w, h, frame);
  for (let i = 0, n = w > 1.3 ? 2 : 1, each = (w - 0.08) / n; i < n; i++) p.wall(x + 0.08 + i * each, y + 0.04, 0.045, each - 0.08, h - 0.12, 0xdadedd);
}
// The ball and the name.
function name(p: Model, x: number, y: number, h: number, night: boolean) {
  const r = h * 0.56;
  p.face(Array.from({ length: 8 }, (_, k): Point => [x + r * Math.cos((k * PI) / 4), y + h / 2 + r * Math.sin((k * PI) / 4), 0.16]).reverse(), night ? 0x12f9db3 : teal, solid, 1, true);
  p.wall(x + r * 1.3, y, 0.18, h * 4.6, h, night ? 0x1f8faf6 : 0xf8faf6, letters('PUREGYM'), true);
}
// A stair of steel along a wall, from a landing in front of a door down to the ground on its
// right: `foot` is how far down that is.
function flight(p: Model, x: number, wide: number, foot: number) {
  const deep = 1.15, count = Math.round(-foot / 0.19), run = 0.27;
  p.box(x, -0.1, 0.02, wide, 0.08, deep, steel);
  for (let i = 1; i < count; i++) p.box(x + wide + (i - 1) * run, (i * foot) / count - 0.05, 0.06, run + 0.03, 0.05, deep - 0.08, steel);
  const end = x + wide + (count - 1) * run;
  for (const y of [0.5, 1]) {
    p.wire([x, y, deep], [x + wide, y, deep], metal);
    p.wire([x + wide, y, deep], [end, foot + y, deep], metal);
    p.wire([x, y, 0.05], [x, y, deep], metal);
  }
  for (const u of [x + 0.04, x + wide - 0.06]) p.box(u, foot, deep - 0.08, 0.07, -foot + 1, 0.07, steel);
  p.wire([end, foot, deep], [end, foot + 1, deep], metal);
  p.face([[x + wide, -0.05, deep], [x + wide, -0.25, deep], [end, foot, deep], [end, foot + 0.2, deep]], steel, solid, 0.8);
}

function long(m: Model, night: boolean, assets?: Actor[]) {
  const { x, z, angle, w, d, eaves, ridge, rise } = hall, p = m.at(x, 0, z, angle).level(FLOOR), low = -3.2;
  const lit = (i: number) => night && (i * 7) % 5 < 3;
  p.box(0, low, -d, w, eaves - low, d, stone, slabs);
  // Along Kongelysvej: two windows, the door on the first floor, and four more up to the wing.
  const foot = (u: number) => land(x + u * Math.cos(angle), z + u * Math.sin(angle)) - FLOOR;
  for (let i = 0; i < 7; i++) {
    const u = 4.1 + i * 3.47, bottom = Math.max(-2, foot(u) + 0.2);
    round(p, u + 1.75, 1.75, night);
    if (i === 2) {
      whiteDoor(p, u - 0.85, 0, 1.7, 2.2);
      pane(p, u - 0.8, -2.05, 1.5, 1.5, lit(3));
      continue;
    }
    pane(p, u - 0.85, 0.85, 1.7, 1.35, lit(i));
    if (bottom < -0.95) pane(p, u - 0.85, bottom, 1.7, -0.62 - bottom, lit(i + 4));
  }
  p.box(2.5, foot(2.5), 0, 0.1, eaves - foot(2.5), 0.1, 0x777f86);
  flight(p, 9.6, 2.3, foot(16));
  // The base, which shows more of itself the lower the street lies.
  p.face([[w, foot(w) + 0.12, 0.05], [0, foot(0) + 0.42, 0.05], [0, low, 0.05], [w, low, 0.05]].reverse() as Point[], plinth);
  // The blade sign on the corner.
  p.box(0.35, 1.5, 0.12, 0.12, 1.05, 1.2, 0x1c2429);
  for (const s of [-1, 1]) p.at(s < 0 ? 0.34 : 0.48, 1.5, s < 0 ? 0.12 : 1.32, s < 0 ? turn : -turn).wall(0.36, 0.25, 0.01, 0.5, 0.6, night ? 0x1f0f6f4 : 0xf0f6f4, letters('P'), true);
  // The end to the yard goes up to the ridge.
  const end = p.at(0, 0, -d, turn), top = eaves + rise;
  p.face([[0, eaves, -d], [0, top, -ridge], [0, eaves, 0]], stone, slabs, 0.72);
  end.wall(0, low, 0.03, d, foot(0) - low + 0.35, plinth);
  for (const u of [1.7, 5, 8.4, 12, 15.4, 19.1]) pane(end, d - u - 0.75, 0.85, 1.5, 1.35, lit(Math.round(u)));
  end.wall(d - 10.7, 3.1, 0.03, 0.7, 1.9, frame);
  end.wall(d - 10.62, 3.18, 0.05, 0.54, 1.74, glass, reflection);
  for (const [u, wide] of [[2.45, 1], [4.1, 1.05], [8.1, 1.1]] as const) whiteDoor(end, d - u - wide / 2, foot(0) - 0.1, wide);
  for (const u of [18.2, 19.7]) pane(end, d - u - 0.6, foot(0) + 0.5, 1.2, 1.2, lit(2));
  for (const u of [3.3, 6.7, 13.7]) round(end, d - u, 1.75, night);
  // The roof: up from Kongelysvej to a step over the middle, and down again behind that.
  const o = 0.35, step = 0.5, drop = (o * rise) / ridge;
  p.face([[-o, top, -ridge], [w, top, -ridge], [w, eaves - drop, o], [-o, eaves - drop, o]], slate, tile, 1.05);
  p.wall(-o, eaves - 0.16, 0.36, w + o, 0.18, 0x3b4046);
  p.at(w, 0, -ridge, PI).wall(0, top - step, 0, w + o, step, 0x6c737a);
  p.face([[-o, eaves, -d - o], [w, eaves, -d - o], [w, top - step, -ridge], [-o, top - step, -ridge]], slate, tile, 0.8);
  const at = (v: number) => (v < ridge ? eaves + (v * rise) / ridge : top - step - ((v - ridge) * (rise - step)) / (d - ridge));
  for (const [u, v] of [[10, 1.7], [16.8, 1.7], [23.4, 1.7], [10.5, 13], [24, 13]]) {
    const a = at(v + 1.2) + 0.3, b = at(v - 1.2) + 0.3;
    p.face([[u - 1.5, a, -v - 1.2], [u + 1.5, a, -v - 1.2], [u + 1.5, b, -v + 1.2], [u - 1.5, b, -v + 1.2]], night ? 0x1e6dfb4 : 0xe6ebee, reflection, 1.1);
    p.wall(u - 1.5, b - 0.3, -v + 1.2, 3, 0.3, 0xd3d8da);
    p.box(u - 0.04, Math.min(a, b), -v - 1.2, 0.08, Math.abs(a - b) + 0.03, 2.4, metal);
  }
  // The chimney with the masts of a telephone company, and the pipes along the back.
  p.box(16.2, at(8.3) - 0.3, -8.8, 1, 2, 1, 0x7d4a3c);
  p.wire([16.7, at(8.3) + 1.6, -8.3], [16.7, at(8.3) + 4.4, -8.3], metal);
  for (const [dx, dz] of [[-0.35, 0], [0.35, 0.1], [0, -0.35]]) p.box(16.63 + dx, at(8.3) + 2.6, -8.35 + dz, 0.14, 1.5, 0.12, 0xe3e6e6);
  const pipe = 0xc3c9cd;
  p.box(9, eaves + 0.2, -d + 0.35, 17.2, 0.7, 0.7, pipe);
  p.box(9, eaves + 0.2, -d + 1.2, 9, 0.55, 0.55, 0xb0b7bc);
  for (const [u, wide] of [[16, 1.8], [20.6, 3.6]]) p.box(u, eaves + 0.15, -d - 0.5, wide, 1.5, 1.5, 0xa9b0b5);
  const back = p.at(w, 0, -d, PI);
  for (let i = 0; i < 6; i++) pane(back, 2 + i * 4.2, 0.85, 1.7, 1.35, lit(i + 1));
  obstacle(assets, p.at(w / 2, 0, -d / 2), w, d);
}

function gable(m: Model, night: boolean, assets?: Actor[]) {
  const { x, z, angle, w, d, eaves, rise } = wing, p = m.at(x, 0, z, angle).level(FLOOR), low = -2.2, top = eaves + rise;
  p.box(0, low, -d, w, eaves - low, d, stone, slabs);
  p.wall(-0.02, low, 0.03, w + 0.04, land(x + 3, z) - FLOOR - low + 0.2, plinth);
  for (const [v, s] of [[0, 1], [-d, 0.7]] as const) {
    const g: Point[] = [[w / 2, top, v], [w, eaves, v], [0, eaves, v]];
    p.face(v ? g.reverse() : g, stone, slabs, s);
  }
  const e = 0.3, lower = eaves - (e * rise) / (w / 2);
  p.face([[w / 2, top, -d - e], [w / 2, top, e], [-e, lower, e], [-e, lower, -d - e]].reverse() as Point[], slate, tile, 0.75);
  p.face([[w / 2, top, -d - e], [w / 2, top, e], [w + e, lower, e], [w + e, lower, -d - e]], slate, tile, 0.95);
  for (const v of [-6, -16.5]) p.box(w / 2 - 0.2, top - 0.1, v, 0.4, 0.7, 0.4, dark);
  // The gable: the name, a window, and a door that is only for coming out.
  name(p, 2, 3.65, 0.85, night);
  pane(p, 1.3, 0.85, 1.7, 1.35, night);
  whiteDoor(p, 5, 0, 1);
  for (const u of [0.55, 4.2, 6.7]) round(p, u, 1.75, night);
  for (const u of [1.4, 3.6]) p.wall(u, -0.95, 0.04, 1.2, 0.45, glass, reflection);
  const down = land(x + 8, z + 0.6) - FLOOR;
  flight(p, 4.7, 1.5, down);
  // Upstairs over the roof of the other part.
  pane(p.at(0, 0, -d, turn), d - 3.4, eaves - 1.5, 1.6, 1.1, night);

  // Lyngbyvej: six windows upstairs, and below them glass, the door, and four more.
  const q = p.at(w, 0, 0, -turn);
  for (let i = 0; i < 6; i++) pane(q, 1.2 + i * 3.34, eaves - 2, 1.8, 1.35, night && i % 4 !== 1);
  q.box(0.4, low, 0, 0.1, eaves - low, 0.1, 0x777f86);
  q.wall(1.05, 0.1, 0.03, 1.8, 2.45, frame);
  q.wall(1.12, 0.17, 0.05, 1.66, 2.31, night ? lamp : glass, reflection);
  for (let i = 2; i < 6; i++) {
    const u = 1.2 + i * 3.34;
    q.wall(u, 0.05, 0.03, 1.8, 0.75, 0xe3e6e5);
    pane(q, u, 0.8, 1.8, 1.4, night);
    // What is stuck on the panes: stripes on the first and the last, a round one between.
    if (i === 3) continue;
    aside(q, 0.8, 0.8, (s) => {
      if (i === 4) s.face(Array.from({ length: 8 }, (_, k): Point => [u + 0.9 + 0.42 * Math.cos((k * PI) / 4), 1.35 + 0.42 * Math.sin((k * PI) / 4), 0.07]).reverse(), teal);
      else for (const [n, c] of [teal, 0xe8c54a, teal].entries()) s.face([[u + 0.5 + n * 0.28, 0.95, 0.07], [u + 0.66 + n * 0.28, 0.95, 0.07], [u + 1.06 + n * 0.28, 2.05, 0.07], [u + 0.9 + n * 0.28, 2.05, 0.07]].reverse() as Point[], c);
    });
  }
  for (const u of [3.55, 7.2, 10.7, 14, 17.4]) round(q, u, 1.75, night);
  // The door: its frame here, its two leaves are people's to open (`gymLeaf`).
  const left = door.t - door.w / 2;
  q.wall(left - 0.1, 0, 0.03, door.w + 0.2, door.h + 0.35, frame);
  q.wall(left, 0.04, 0.045, door.w, door.h, night ? 0x1d9b26a : 0x3a4550);
  q.wall(left, door.h + 0.08, 0.05, door.w, 0.22, night ? lamp : glass, reflection);
  if (!assets) for (const s of [0, 1]) leaf(q.at(left + (s * door.w) / 2, 0, 0), door.w / 2);
  q.wall(door.t + 1.15, 1.35, 0.04, 0.6, 0.34, frame, letters('317'), true);
  name(q, 8.1, 2.95, 0.85, night);
  // A row of small lamps on arms over the name.
  for (let i = 0; i < 12; i++) aside(q, 0.2, 0.2, (s) => {
    const u = 3.6 + i * 1.45;
    s.wire([u, 3.65, 0], [u, 3.72, 0.4], frame);
    s.box(u - 0.07, 3.55, 0.34, 0.14, 0.16, 0.14, night ? lamp : frame);
  });
  stoop(q);
  obstacle(assets, p.at(w / 2, 0, -d / 2), w, d);
  // The terrace on either side of the steps.
  const mid = terrace.deep / 2;
  for (const [a, b] of [[terrace.from, steps.from], [steps.to, terrace.to]]) obstacle(assets, q.at((a + b) / 2, 0, mid), b - a, terrace.deep);
}

// The terrace with its planks, the steps cut into it, their rails, and the drums of steel below
// it where the ground is lowest.
function stoop(q: Model) {
  const { deep, from, to } = terrace, low = -1.75, grey = 0xaab0b4;
  for (const [a, b] of [[from, steps.from], [steps.to, to]]) {
    q.box(a, low, 0, b - a, -low - 0.08, deep, grey, slabs);
    q.box(a, -0.08, 0, b - a, 0.09, deep + 0.05, 0x7a7168);
  }
  q.box(steps.from, low, 0, steps.to - steps.from, -low, steps.out, 0x7a7168);
  const foot = land(front(door.t, 3).x, front(door.t, 3).z) - FLOOR;
  for (let i = 0; i < steps.count; i++) {
    const y = (foot * (i + 0.6)) / steps.count;
    q.box(steps.from + 0.05, y - 0.09, steps.out + i * steps.tread, steps.to - steps.from - 0.1, 0.07, steps.tread + 0.05, 0x4a4f55);
    q.wall(steps.from + 0.05, y - 0.26, steps.out + i * steps.tread + 0.02, steps.to - steps.from - 0.1, 0.17, 0x2c3036);
  }
  const end = steps.out + steps.count * steps.tread;
  for (const x of [steps.from, steps.to]) {
    for (const y of [0.5, 1]) q.wire([x, y, steps.out], [x, foot + y, end], metal);
    for (const [y, v] of [[0, steps.out], [foot / 2, (steps.out + end) / 2], [foot, end]]) q.wire([x, y, v], [x, y + 1, v], metal);
    const away = x < door.t ? -1.4 : 1.4;
    for (const y of [0.5, 1]) q.wire([x, y, steps.out], [x + away, y, steps.out], metal);
  }
  for (let i = 0; i < 6; i++) q.box(0.15 + i * 0.52, foot + 0.35, deep - 0.05, 0.46, 0.46, 0.12, i % 2 ? 0xc9cfd2 : 0xb7bec2, reflection);
}

// One leaf of the door, hung on its left.
function leaf(m: Model, w: number) {
  m.box(0.01, 0.04, 0.03, w - 0.02, door.h - 0.04, 0.05, frame);
  m.wall(0.13, 0.32, 0.085, w - 0.26, door.h - 0.55, 0x566b7c, reflection);
}
// Each from its hinge: the one that is there first as one looks at the front, and the other.
export const gymLeaf = [model((m) => leaf(m, door.w / 2)), model((m) => leaf(m.at(-door.w / 2, 0, 0), door.w / 2))];

// What stands on the paved place in front, and the stands for the bicycles.
function place(m: Model, assets?: Actor[]) {
  const slab = 0xc2b69f;
  m.face(([[-18.6, -103], [-18.6, -124.6], [-9.4, -119.6], [-9.4, -102.6]] as const).map(([x, z]): Point => [x, 0.1, z]).reverse(), slab, paving);
  const a = front(rack.from - 0.4, rack.out - 0.75), row = m.at(a.x, 0.1, a.z, a.angle), long = rack.count * rack.every;
  for (const y of [0.3, 0.62]) row.wire([0, y, 0], [long, y, 0], metal);
  for (let i = 0; i <= rack.count; i++) row.wire([i * rack.every, 0, 0], [i * rack.every, 0.62, 0], metal);
  // And from the walls to the pavement of Kongelysvej.
  for (const [a, b] of [[-53.4, -44], [-44, -30], [-30, -18.4], [-18.4, -9.6]]) {
    const wall = (x: number): Point => [x, 0.09, hall.z + (x - hall.x) * Math.tan(hall.angle) - 0.1], kerb = (x: number): Point => [x, 0.09, roadPose(x, -5.6, true).z];
    m.face([wall(a), wall(b), kerb(b), kerb(a)], 0xb9ae9c, paving);
  }
  // The flag, on the low kerb that keeps cars off, and the board with the offer of the month.
  m.box(-11.1, 0, -119.6, 0.22, 0.2, 8, 0xcbc6ba);
  const pole = m.at(-11, 0, -113.2);
  pole.box(-0.05, 0, -0.05, 0.1, 9.4, 0.1, 0xf0f1ee);
  for (let i = 0; i < 3; i++) {
    const wave = [0, 0.22, -0.05, 0.2];
    pole.face([[0.05 + i * 0.6, 9.2 - i * 0.12, wave[i]], [0.65 + i * 0.6, 9.08 - i * 0.12, wave[i + 1]], [0.65 + i * 0.6, 7.7 - i * 0.2, wave[i + 1]], [0.05 + i * 0.6, 7.9 - i * 0.2, wave[i]]], 0xbfe3e4, solid, 1 - i * 0.05, true);
  }
  obstacle(assets, pole, 0.2, 0.2);
  const board = m.at(-12.2, 0.1, -105.4, -turn + 0.25);
  board.box(-0.62, 0, -0.3, 1.24, 0.14, 0.6, 0x33373c);
  board.box(-0.56, 0.14, -0.05, 1.12, 1.6, 0.1, 0x33373c);
  for (const s of [0, PI]) {
    const b = board.at(0, 0, 0, s);
    b.wall(-0.5, 0.2, 0.06, 1, 1.48, 0xe2703a);
    b.wall(-0.42, 1.05, 0.07, 0.84, 0.36, white, letters('50%'), true);
  }
  obstacle(assets, board, 1.3, 0.6);
  const bin = front(steps.to + 0.55, terrace.deep + 0.4), b = m.at(bin.x, 0.1, bin.z, bin.angle);
  b.box(-0.3, 0, -0.3, 0.6, 1, 0.6, 0x3c4046);
  b.box(-0.33, 1, -0.33, 0.66, 0.08, 0.66, 0x575c63);
  obstacle(assets, b, 0.66, 0.66);
}

// Round the back: asphalt from hedge to fence, the bays, and who always stands there.
function court(m: Model, assets?: Actor[]) {
  const flat = (points: readonly (readonly [number, number])[], y: number, colour: number, what = asphalt) => m.face(points.map(([x, z]): Point => [x, y, z]), colour, what);
  const at = (...n: number[]) => n.map((i) => yard[i]);
  const grey = 0x8b8782;
  // In pieces that have no corner to the inside.
  flat(at(0, 12, 11, 10, 2, 1), 0.05, grey);
  flat(at(10, 9, 8, 7, 2), 0.05, grey);
  flat(at(2, 7, 6, 3), 0.05, grey);
  flat(at(3, 6, 5, 4), 0.05, grey);
  // The lines between the bays.
  const lines = (spot: typeof westBay, count: number) => {
    for (let i = 0; i <= count; i++) {
      const [x, z, angle] = spot(i), [u, w] = spot(i - 1), p = m.at((x + u) / 2, 0, (z + w) / 2, angle);
      p.floor(-bays.long / 2, 0.062, -0.05, bays.long, 0.1, white);
    }
  };
  lines(westBay, bays.west);
  lines(northBay, bays.north);
  for (const [i, [x, z, angle]] of staying.entries()) parkedCar(assets, m.at(x, 0.05, z, angle), (i * 5 + 1) % 12);
  // The hedge of the neighbours, their shed, the fence in the north, and the bed at the way in.
  const strip = (a: readonly [number, number], b: readonly [number, number], h: number, w: number, colour: number, what = solid) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), p = m.at(a[0], 0, a[1], Math.atan2(b[1] - a[1], b[0] - a[0]));
    for (let u = 0, n = Math.ceil(long / 6); n--; u += long / Math.ceil(long / 6)) p.box(u, 0, -w / 2, long / Math.ceil(long / 6) + 0.02, h, w, colour, what);
    obstacle(assets, p.at(long / 2, 0, 0), long, w);
  };
  strip([-69, -109.4], [-64.2, -120.2], 1.8, 1.5, 0x53703a, lawn);
  strip([-63.6, -121.6], [-59.8, -130.9], 2.5, 2.2, 0x2e3136);
  strip([-53, -142.6], [-28, -131.7], 1.7, 0.12, 0x4b3f37);
  strip([-68.4, -108.5], [-60.6, -105.3], 0.35, 0.35, 0xbdb8ad);
  strip([-26.8, -130.9], [-15.2, -125.9], 1.3, 0.3, 0x9c5040);
  for (const [x, z] of [[-14, -125.4], [-12.8, -124.8], [-11.7, -124.2]]) {
    m.box(x - 0.12, 0, z - 0.12, 0.24, 1.15, 0.24, 0x6a5547);
    obstacle(assets, m.at(x, 0, z), 0.24, 0.24);
  }
  const box = m.at(-54.4, 0.05, -136, 0.4);
  box.box(-1, 0.1, -0.9, 2, 1.35, 1.8, 0x2f66b0);
  obstacle(assets, box, 2, 1.8);
  const pole = m.at(-59.6, 0, -106.2);
  pole.box(-0.05, 0, -0.05, 0.1, 8.6, 0.1, 0xe9ebe8);
  obstacle(assets, pole, 0.2, 0.2);
}

export function gym(m: Model, night: boolean, assets?: Actor[]) {
  court(m, assets);
  place(m, assets);
  long(m, night, assets);
  gable(m, night, assets);
}
