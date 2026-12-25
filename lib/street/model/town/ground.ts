// What a tile of the town stands on: the grass, the roads with a cycle track and a pavement
// on either side, the crossings, the side streets, the car parks and the drives. Where all
// of it is comes from lib/street/town/.
import { Model, solid, type Point, type Texture } from '@/lib/street/render';
import { without, type Corner } from '@/lib/street/plan/clip';
import { LEVEL } from '@/lib/street/plan/paving';
import { EDGE, GRID } from '@/lib/street/land';
import { armGap, armHalf, arms, ISLAND, onArm, pieces, STOP, ZEBRA, ZEBRA_WIDTH } from '@/lib/street/town/crossings';
import { along, LANE, NEXT, roads, TRACK, WALK } from '@/lib/street/town/roads';
import { BED, BRINK, rail } from '@/lib/street/town/rail';
import { SIDE, type Tile } from '@/lib/street/town/tiles';
import { asphalt, lawn, paving, white } from '../materials';

export const GRASS_GREEN = 0x7f954d, ROAD_GREY = 0x777078, TRACK_GREY = 0x6d686c, SLAB = 0xbdb7a5, STONE = 0xbdb7a8;
// Whether a place is on the tile that is being built.
export type Here = (x: number, z: number) => boolean;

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

// The strip of the railway, which has no grass over it: its edges, met at every bend.
const sides = rail.map(([x, z], i) => {
  const [a, b] = [rail[Math.max(0, i - 1)], rail[Math.min(rail.length - 1, i + 1)]], far = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { x, z, u: (b[0] - a[0]) / far, v: (b[1] - a[1]) / far };
});
const beside = (i: number, off: number): Spot => ({ x: sides[i].x - off * sides[i].v, z: sides[i].z + off * sides[i].u });
const strip = sides.slice(1).map((_, i): Corner[] =>
  [beside(i, -BRINK), beside(i + 1, -BRINK), beside(i + 1, BRINK), beside(i, BRINK)].map((p) => [p.x, 0, p.z]));

// Square by square of the net that the land is: nothing of it has to be folded but once.
export function grass(m: Model, i: number, j: number) {
  const x0 = i * SIDE, z0 = j * SIDE;
  for (let x = x0; x < Math.min(EDGE, x0 + SIDE); x += GRID) for (let z = z0; z < z0 + SIDE; z += GRID) {
    let parts: (readonly Corner[])[] = [[[x, 0, z], [x + GRID, 0, z], [x + GRID, 0, z + GRID], [x, 0, z + GRID]]];
    for (const hole of strip) parts = parts.flatMap((part) => without(part, hole));
    for (const part of parts) lay(m, part as Point[], GRASS_GREEN, lawn);
  }
}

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
        lay(m, quad(t0, t1, w1, w0, LEVEL.pavement), SLAB, paving);
        const kerb = (one: Spot, two: Spot, low: number, high: number) => side > 0 ? step(m, two, one, low, high, STONE) : step(m, one, two, low, high, STONE);
        kerb(k0, k1, LEVEL.road, LEVEL.track);
        kerb(t0, t1, LEVEL.track, LEVEL.pavement);
        kerb(w1, w0, -0.05, LEVEL.pavement);
      }
      if (gap[i] >= ISLAND && gap[k] >= ISLAND) {
        const [g0, g1] = [along(road, from, -gap[i]), along(road, to, -gap[k])], [h0, h1] = [along(road, from, gap[i]), along(road, to, gap[k])];
        lay(m, quad(g0, g1, h1, h0, LEVEL.island), 0x9a958c, paving);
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
    let drops = 0;
    for (const { kind, corners } of pieces[name]) {
      const [x, z] = [0, 2].map((k) => corners.reduce((sum, p) => sum + p[k], 0) / corners.length);
      // Bicycles cross the way into the car park on blue.
      if (!here(x, z)) continue;
      const [colour, texture] = kind === 'road' ? [ROAD_GREY, asphalt] as const : kind === 'track' ? [TRACK_GREY, asphalt] as const : kind === 'walk' ? [SLAB, paving] as const : [drops++ ? 0x928a84 : 0x4f86b8, asphalt] as const;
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

// The railway: a bed of stones with two tracks, and the slope up from it on either side.
const ballast = 0x7b6f66;
export function railway(m: Model, here: Here, sleepers: Texture) {
  const { land } = m.mesh, deep = m.at(0, 0, 0).level(0), LONG = 14;
  for (let i = 1; i < rail.length; i++) {
    const n = Math.max(1, Math.round(Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][1] - rail[i - 1][1]) / LONG));
    for (let k = 0; k < n; k++) {
      const place = (f: number, off: number) => {
        const [a, b] = [beside(i - 1, off), beside(i, off)];
        return { x: a.x + f * (b.x - a.x), z: a.z + f * (b.z - a.z) };
      };
      const [f, g] = [k / n, (k + 1) / n], middle = place((f + g) / 2, 0);
      if (!here(middle.x, middle.z)) continue;
      const height = (h: number) => rail[i - 1][2] + h * (rail[i][2] - rail[i - 1][2]) - 0.25;
      const flat = (from: number, to: number, up: number, colour: number, texture: Texture, fit = false) => {
        const [a, b, c, d] = [place(f, from), place(g, from), place(g, to), place(f, to)];
        deep.face([[a.x, height(f) + up, a.z], [b.x, height(g) + up, b.z], [c.x, height(g) + up, c.z], [d.x, height(f) + up, d.z]], colour, texture, 1, fit);
      };
      flat(-BED, BED, 0, ballast, solid);
      for (const off of [-4.7, 2.3]) flat(off, off + 2.4, 0.14, 0x9a8d80, sleepers);
      for (const side of [-1, 1]) {
        const [a, b, c, d] = [place(f, side * BED), place(g, side * BED), place(g, side * (BRINK + 0.4)), place(f, side * (BRINK + 0.4))];
        const top = (p: Spot) => (land?.(p.x, p.z) ?? 0) - 0.015;
        deep.face([[a.x, height(f), a.z], [b.x, height(g), b.z], [c.x, top(c), c.z], [d.x, top(d), d.z]], 0x6d7f42, lawn, side > 0 ? 0.9 : 0.8);
      }
      // What carries the wires.
      if (k % 3 === 0) {
        const p = place(f, BED - 0.4), y = height(f), w = place(f, -0.5);
        const mast = deep.at(p.x, y, p.z, Math.atan2(w.z - p.z, w.x - p.x));
        mast.box(-0.12, 0, -0.12, 0.24, 7, 0.24, 0x7d828a);
        mast.box(0, 6.1, -0.05, 7.6, 0.12, 0.1, 0x7d828a);
      }
    }
  }
}
export const sleeperTexture = (make: (size: number, sample: (x: number, y: number) => number) => Texture) =>
  make(2.4, (x, y) => (Math.abs(y - 26) < 4 || Math.abs(y - 102) < 4 ? 24 : x % 32 < 12 && y > 8 && y < 120 ? 15 : 9));
