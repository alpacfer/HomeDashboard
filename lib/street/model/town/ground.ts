// What a tile of the town stands on: the grass, the roads with a cycle track and a pavement
// on either side, the crossings, the side streets, the car parks and the drives. Where all
// of it is comes from lib/street/town/. The railway is in ./railway.
import { Model, solid, type Point, type Texture } from '@/lib/street/render';
import { without, type Corner } from '@/lib/street/plan/clip';
import { LEVEL } from '@/lib/street/plan/paving';
import { EDGE, GRID } from '@/lib/street/land';
import { armGap, armHalf, arms, ISLAND, onArm, pieces, STOP, ZEBRA, ZEBRA_WIDTH } from '@/lib/street/town/crossings';
import { homes } from '@/lib/street/town/homes';
import { along, LANE, NEXT, roads, TRACK, WALK } from '@/lib/street/town/roads';
import { SIDE, type Tile } from '@/lib/street/town/tiles';
import { asphalt, lawn, paving, setts, slabs, white } from '../materials';
import { dug, type Here } from './railway';

export const GRASS_GREEN = 0x7f954d, ROAD_GREY = 0x777078, TRACK_GREY = 0x6d686c, SLAB = 0xb9b5aa, YELLOW = 0xe0b53a, STONE = 0xbdb7a8;
export type { Here };

// A flat piece whose texture goes on from one piece into the next.
export function lay(m: Model, corners: readonly Point[], colour: number, texture: Texture) {
  const { mesh } = m, from = mesh.length;
  m.face([...corners], colour, texture);
  for (let i = from; i < mesh.length; i++) {
    mesh[i].surface = texture.surface ?? 0;
    for (const p of mesh[i].points) {
      p[3] = (p[0] * 128) / texture.size;
      p[4] = (p[2] * 128) / texture.size;
    }
  }
}
// What stands up between two heights, from a to b as seen from the lower side.
type Spot = { x: number; z: number };
export function step(m: Model, a: Spot, b: Spot, low: number, high: number, colour: number, texture = solid) {
  const far = Math.hypot(b.x - a.x, b.z - a.z), { mesh } = m, from = mesh.length;
  if (far < 0.01) return;
  m.face([[a.x, high, a.z], [b.x, high, b.z], [b.x, low, b.z], [a.x, low, a.z]], colour, texture, 0.83 + (0.2 * (b.x - a.x) - 0.17 * (b.z - a.z)) / far);
  for (let i = from; i < mesh.length; i++) mesh[i].outward = true;
}
const quad = (a: Spot, b: Spot, c: Spot, d: Spot, y: number): Point[] => [[a.x, y, a.z], [b.x, y, b.z], [c.x, y, c.z], [d.x, y, d.z]];

// Square by square of the net that the land is: nothing of it has to be folded but once.
export function grass(m: Model, i: number, j: number, holes: typeof dug = () => []) {
  const x0 = i * SIDE, z0 = j * SIDE;
  for (let x = x0; x < Math.min(EDGE, x0 + SIDE); x += GRID) for (let z = z0; z < z0 + SIDE; z += GRID) {
    let parts: (readonly Corner[])[] = [[[x, 0, z], [x + GRID, 0, z], [x + GRID, 0, z + GRID], [x, 0, z + GRID]]];
    for (const hole of [...dug(x, z, GRID), ...holes(x, z, GRID)]) parts = parts.flatMap((part) => without(part, hole));
    for (const part of parts) lay(m, part as Point[], GRASS_GREEN, lawn);
  }
}

// From the drive to the front door of those who live here.
const PATH = 1.1;
export function gardenPaths(m: Model, here: Here) {
  for (const { house, walk } of homes) if (here(house.x, house.z)) for (let i = 2; i < walk.length; i++) {
    const a = walk[i - 1], b = walk[i], long = Math.hypot(b.x - a.x, b.z - a.z), p = m.at(a.x, 0, a.z, Math.atan2(b.z - a.z, b.x - a.x));
    // Each goes on under the next, so that there is no gap at the corner.
    p.floor(-PATH / 2, 0.02 + 0.002 * i, -PATH / 2, long + PATH, PATH, 0xb1a996, paving);
  }
}

// Where the edge of the road is painted yellow: nobody may stop there.
const noStopping = [['avenue', 1, 436, 476], ['avenue', 1, 780, 850], ['avenue', -1, 228, 262], ['allé', 1, 20, 60]] as const;
// Every so many metres of a road is a piece.
const PIECE = 4;
export function mainRoads(m: Model, here: Here) {
  for (const road of Object.values(roads)) {
    const { count, half, gap, length } = road, each = length / (count - 1), first = road.trim[0], last = length - road.trim[1];
    for (let i = 0; i < count - 1; i += PIECE) {
      const from = Math.max(first, i * each), to = Math.min(last, Math.min(count - 1, i + PIECE) * each);
      if (to - from < 0.05) continue;
      const middle = along(road, (from + to) / 2, 0);
      if (!here(middle.x, middle.z)) continue;
      const k = Math.min(count - 1, i + PIECE), a = half[i], b = half[k];
      // Nothing is painted through a zebra.
      const open = (!first || from > first + 7) && (last === length || to < last - 7);
      const at = (out: number) => [along(road, from, out), along(road, to, out)] as const;
      const [p, q] = [along(road, from, -a), along(road, to, -b)], [r, s] = [along(road, from, a), along(road, to, b)];
      lay(m, quad(p, q, s, r, LEVEL.road), ROAD_GREY, asphalt);
      for (const side of [-1, 1]) {
        const edge = (out: number) => [along(road, from, side * (a + out)), along(road, to, side * (b + out))] as const;
        const [k0, k1] = edge(0), [t0, t1] = edge(TRACK), [w0, w1] = edge(TRACK + WALK);
        lay(m, quad(k0, k1, t1, t0, LEVEL.track), TRACK_GREY, asphalt);
        // Two rows of slabs between small stones, as they run along with the road.
        const start = m.mesh.length, on = ((from / slabs.size) % 1) * 128;
        m.face(quad(t0, t1, w1, w0, LEVEL.pavement), SLAB, slabs);
        for (let n = start; n < m.mesh.length; n++) for (const p of m.mesh[n].points) p[3] += on;
        const kerb = (one: Spot, two: Spot, low: number, high: number, paint = STONE) => side > 0 ? step(m, two, one, low, high, paint) : step(m, one, two, low, high, paint);
        kerb(k0, k1, LEVEL.road, LEVEL.track, noStopping.some(([name, way, a0, b0]) => name === road.name && way === side && from >= a0 && to <= b0) ? YELLOW : STONE);
        kerb(t0, t1, LEVEL.track, LEVEL.pavement);
        kerb(w1, w0, -0.05, LEVEL.pavement);
      }
      if (gap[i] >= ISLAND && gap[k] >= ISLAND) {
        const [g0, g1] = [along(road, from, -gap[i]), along(road, to, -gap[k])], [h0, h1] = [along(road, from, gap[i]), along(road, to, gap[k])];
        lay(m, quad(g0, g1, h1, h0, LEVEL.island), 0x9b9a98, setts);
        step(m, g1, g0, LEVEL.road, LEVEL.island, 0xe4ddc8);
        step(m, h0, h1, LEVEL.road, LEVEL.island, 0xe4ddc8);
      } else if (i % (3 * PIECE) === 0 && open) paint(m, at(-0.07), at(0.07), 0.5);
      // Two lanes each way.
      if (a > 7 && b > 7 && i % (2 * PIECE) === 0 && open) for (const side of [-1, 1]) paint(m, at(side * (LANE + NEXT / 2) - 0.07), at(side * (LANE + NEXT / 2) + 0.07), 0.5);
    }
  }
}
type Ends = readonly [Spot, Spot];
const between = ([a, b]: Ends, f: number): Spot => ({ x: a.x + f * (b.x - a.x), z: a.z + f * (b.z - a.z) });
// So much of the length of a piece, from its start.
const paint = (m: Model, a: Ends, b: Ends, part: number, y: number = LEVEL.line) => m.face(quad(a[0], between(a, part), between(b, part), b[0], y), white);

export function crossingGround(m: Model, here: Here) {
  for (const name of ['station', 'lidl'] as const) {
    for (const { kind, corners } of pieces[name]) {
      const [x, z] = [0, 2].map((k) => corners.reduce((sum, p) => sum + p[k], 0) / corners.length);
      if (!here(x, z)) continue;
      const [colour, texture] = kind === 'road' ? [ROAD_GREY, asphalt] as const : kind === 'track' ? [TRACK_GREY, asphalt] as const : kind === 'walk' ? [SLAB, paving] as const : [0x86807f, asphalt] as const;
      lay(m, corners as Point[], colour, texture);
      // The kerb is on the side of the crossing: from the first corner to the last.
      const [a, b] = [corners[0], corners[corners.length - 1]].map(([u, , v]) => ({ x: u, z: v }));
      if (kind === 'track') step(m, a, b, LEVEL.road, LEVEL.track, STONE);
      if (kind === 'walk') step(m, a, b, LEVEL.track, LEVEL.pavement, STONE);
    }
    for (const arm of arms[name]) {
      const middle = onArm(arm, 0, 0);
      if (!here(middle.x, middle.z)) continue;
      const edge = armHalf(arm, ZEBRA), gap = armGap(arm, ZEBRA), near = ZEBRA - ZEBRA_WIDTH / 2, far = near + ZEBRA_WIDTH;
      // Low where one walks over it.
      if (gap >= ISLAND) lay(m, quad(onArm(arm, near, -gap), onArm(arm, far, -gap), onArm(arm, far, gap), onArm(arm, near, gap), LEVEL.island + 0.004), 0xc9c4b4, paving);
      for (let off = -edge + 0.35; off < edge - 0.4; off += 1)
        if (Math.abs(off + 0.25) > gap + 0.3) m.face(quad(onArm(arm, near, off), onArm(arm, far, off), onArm(arm, far, off + 0.5), onArm(arm, near, off + 0.5), LEVEL.paint), white);
      // Who comes to the crossing is on the left of who leaves it, and stops at a line. The
      // cycles go over on blue.
      m.face(quad(onArm(arm, STOP, -edge), onArm(arm, STOP + 0.4, -edge), onArm(arm, STOP + 0.4, -gap), onArm(arm, STOP, -gap), LEVEL.paint), white);
    }
  }
}

// The side streets, with a narrow pavement, and the lanes between the houses without.
export function sideStreets(m: Model, tile: Tile) {
  for (const o of tile.lanes) {
    const p = m.at(o.x, 0, o.z, o.angle), street = o.kind === 'street', y = street ? LEVEL.road : 0.016;
    const across = (from: number, to: number, height: number, colour: number, texture: Texture) =>
      lay(m, [[0, from], [o.length, from], [o.length, to], [0, to]].map(([u, v]): Point => [p.x + p.c * u - p.s * v, height, p.z + p.s * u + p.c * v]), colour, texture);
    across(-o.half, o.half, y, street ? ROAD_GREY : 0x8d8785, asphalt);
    if (street) for (const side of [-1, 1]) across(side * o.half, side * (o.half + 1.5), LEVEL.drop, SLAB, paving);
  }
  for (const o of tile.lots) {
    const p = m.at(o.x, 0, o.z, o.angle), [w, d] = [o.w / 2, o.d / 2], y = 0.018;
    lay(m, [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]): Point => [p.x + p.c * u - p.s * v, y, p.z + p.s * u + p.c * v]), 0x8a8686, asphalt);
    for (let u = -w + 2.5; u < w - 1; u += 2.5) p.floor(u, 0.022, -d + 0.2, 0.1, Math.min(4.6, o.d * 0.4), white);
  }
  for (const [n, o] of tile.drives.entries()) {
    const p = m.at(o.x, 0, o.z, o.angle), [colour, texture] = ([[0xb7ab98, paving], [0x86807f, asphalt], [0xa99a80, asphalt], [0xa39c93, paving]] as const)[Math.floor(o.length * 4 + n) % 4];
    p.floor(0, 0.024, -1.4, o.length, 2.8, colour, texture);
  }
}
