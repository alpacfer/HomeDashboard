// The windows, doors and dormers of the houses in the town, and what stands at a front door.
import { Model, type Point, type Texture } from '@/lib/street/render';
import type { Pick } from '@/lib/street/town/guess';
import { glass, lamp, leaves, metal, PI, random, reflection, tile, turn, white } from '../../materials';
import { STONE } from './shell';

// Where a house has its windows, its door and its eaves, for ../../details/doors: on the wall
// that `m` stands at, `z` in front of it. `light`: somebody has a lamp on behind it. The `h`
// of the eaves is how high the ridge above them is.
export type Opening = { kind: 'pane' | 'door' | 'eaves'; m: Model; x: number; y: number; w: number; h: number; z: number; trim: number; light: boolean };
export type Look = {
  wall: number; stone: Texture; roof: number; trim: number; door: number;
  rng: () => number; pick: Pick; evening: () => number; note?: Opening[];
};

// What burns behind a window at night: mostly a warm lamp, now and then a cooler one or a
// screen. Nothing: it is dark. It has a chance of its own, or a house would have another
// roof at night.
const lamps = [lamp, lamp, lamp, 0x1ffe7b8, 0x1f8c468, 0x1ffd070, 0x19cb8dc];
export function evenings(night: boolean, seed: number) {
  const rng = random(seed ^ 0x5bd1e995);
  for (let i = 0; i < 4; i++) rng();
  // Some are out, and some have every lamp on.
  const share = rng() < 0.16 ? 0.06 : 0.3 + 0.45 * rng();
  return () => (night && rng() < share ? lamps[Math.floor(rng() * lamps.length)] : 0);
}

// A window on a wall that looks along +z: its frame, the glass and a bar down it.
export function pane(m: Model, x: number, y: number, w: number, h: number, look: Look, z = 0) {
  const lit = look.evening();
  look.note?.push({ kind: 'pane', m, x, y, w, h, z, trim: look.trim, light: !!lit });
  m.wall(x, y, z + 0.025, w, h, look.trim);
  m.wall(x + 0.09, y + 0.09, z + 0.05, w - 0.18, h - 0.18, lit || glass, reflection);
  if (w > 1.1) m.wall(x + w / 2 - 0.04, y, z + 0.07, 0.08, h, look.trim);
}
// The light behind the windows that are only painted on, of one storey of a house that is
// `w` by `d` round here: on both sides and at the back, and in front as well where the front
// has none that are more than paint.
export function glimmer(p: Model, w: number, d: number, y: number, { evening }: Look, front: boolean) {
  for (const [x, z, angle, wide] of [[w / 2, 0, -turn, d], [-w / 2, 0, turn, d], [0, -d / 2, PI, w], [0, d / 2, 0, front ? w : 0]] as const) for (let u = 1.2 - wide / 2; u + 1.3 < wide / 2; u += 3.4) {
    const light = evening();
    if (light) p.at(x, 0, z, angle).wall(u, y, 0.06, 1.2, 1.25, light, reflection);
  }
}
// A round one, or an oval: `w` and `h` are across.
export function porthole(m: Model, x: number, y: number, w: number, h: number, look: Look) {
  const ring = (r: number, z: number): Point[] => Array.from({ length: 8 }, (_, i) => [x - (w / 2 - r) * Math.sin(((i + 0.5) * PI) / 4), y + (h / 2 - r) * Math.cos(((i + 0.5) * PI) / 4), z]);
  m.face(ring(0, 0.03).reverse(), look.trim);
  m.face(ring(0.09, 0.055).reverse(), look.evening() || glass);
}

// A front door whose sill is `foot` above the level of the house, with the steps up to it from
// the ground, which lies `drop` below that, and over it a small roof, a porch on two posts, an
// arch or nothing. Where somebody goes in and out (`used`) there are as many steps as it takes:
// lib/street/town/homes.ts knows how high they are.
export function entrance(m: Model, x: number, foot: number, look: Look, drop: number, used: boolean, over?: 'porch' | 'arch') {
  const low = Math.max(0, drop), down = used ? low : 0, deep = low + 0.5;
  look.note?.push({ kind: 'door', m, x, y: foot, w: 1.24, h: 2.2, z: 0, trim: look.trim, light: false });
  m.wall(x - 0.62, foot, 0.03, 1.24, 2.2, look.trim);
  m.wall(x - 0.5, foot + 0.04, 0.055, 1, 2.05, look.door);
  if (look.rng() < 0.6) m.wall(x - 0.28, foot + 1.35, 0.075, 0.56, 0.5, look.evening() || glass);
  m.box(x - 0.9, -deep, 0, 1.8, deep + foot, 1.1, STONE);
  // Down again, a step at a time.
  for (let y = foot - 0.18, z = 1.1; y > 0.08 - down; y -= 0.3, z += 0.55) if (z < 2.4) m.box(x - 0.75, -deep, z, 1.5, deep + y, 0.55, STONE);
  const kind = over ?? (look.rng() < 0.5 ? 'hood' : ''), top = foot + 2.3;
  if (kind === 'hood') m.box(x - 0.95, top, 0, 1.9, 0.12, 0.95, look.roof);
  else if (kind === 'arch') m.face([[x + 0.72, top - 0.1, 0.035], [x + 0.62, top + 0.3, 0.035], [x + 0.3, top + 0.58, 0.035], [x - 0.3, top + 0.58, 0.035], [x - 0.62, top + 0.3, 0.035], [x - 0.72, top - 0.1, 0.035]].reverse() as Point[], look.trim);
  else if (kind === 'porch') {
    m.face([[x - 1.1, top, 1.1], [x, top + 0.7, 1.1], [x, top + 0.7, 0], [x - 1.1, top, 0]], look.roof, tile, 0.7);
    m.face([[x, top + 0.7, 1.1], [x + 1.1, top, 1.1], [x + 1.1, top, 0], [x, top + 0.7, 0]], look.roof, tile);
    m.face([[x, top + 0.65, 1.05], [x + 1, top + 0.02, 1.05], [x - 1, top + 0.02, 1.05]], look.trim);
    for (const u of [-1, 0.9]) m.box(x + u, 0, 0.95, 0.1, top, 0.1, look.trim);
  }
}

// So many boxes with a window each in the front half of a roof, `wide` across, and so far
// back from the eaves.
export function dormers(m: Model, n: number, wide: number, w: number, d: number, at: (z: number) => number, look: Look, back = 0.9) {
  const z = d - back, foot = at(back) - 0.1, clad = look.pick([metal, white, look.roof, 0x6f7f86]);
  for (let i = 0; i < n; i++) {
    const x = (w * (i + 1)) / (n + 1) - wide / 2;
    m.box(x, foot, z - 2, wide, 1.55, 2, clad);
    m.box(x - 0.12, foot + 1.55, z - 2.2, wide + 0.24, 0.12, 2.4, look.roof === clad ? metal : look.roof);
    if (wide < 3) pane(m, x + 0.15, foot + 0.35, wide - 0.3, 1.05, look, z);
    else for (let u = 0.15; u + 1.2 < wide; u += (wide - 0.3) / Math.floor(wide / 1.4)) pane(m, x + u, foot + 0.35, 1.2, 1.05, look, z);
  }
}
// A piece of the front wall that goes on up past the eaves, with a gable of its own.
export function wallDormer(m: Model, x: number, wide: number, h: number, d: number, slope: number, look: Look) {
  const up = h + 1.5, top = up + wide * 0.45, back = (y: number) => Math.max(0.5, d - (y - h) / slope);
  m.wall(x, h - 0.1, d + 0.04, wide, 1.6, look.wall, look.stone);
  m.face([[x + wide / 2, top, d + 0.04], [x + wide, up, d + 0.04], [x, up, d + 0.04]], look.wall, look.stone, 1.03);
  for (const [u, shade] of [[x, 0.66], [x + wide, 1]] as const) m.face([[u, up, back(up)], [u, up, d], [u, h, d]], look.wall, look.stone, shade);
  const over = d + 0.3;
  m.face([[x + wide / 2, top, back(top)], [x + wide / 2, top, over], [x - 0.25, up - 0.15, over], [x - 0.25, up - 0.15, back(up)]], look.roof, tile, 0.7);
  m.face([[x + wide / 2, top, over], [x + wide / 2, top, back(top)], [x + wide + 0.25, up - 0.15, back(up)], [x + wide + 0.25, up - 0.15, over]], look.roof, tile, 0.95);
  pane(m, x + wide / 2 - 0.75, h + 0.25, 1.5, 1.3, look, d + 0.05);
}

// What climbs up a wall.
export const climber = (m: Model, x: number, w: number, h: number, colour = 0x5a7436) => m.wall(x, 0, 0.1, w, h, colour, leaves, true);
