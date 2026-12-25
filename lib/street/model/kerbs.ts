// The roads and the cycle tracks, and the kerbs between them and what is raised. Where
// they are and how high is lib/street/plan/paving.ts.
//
// pave() lays them. When everything else is there, setKerbs() cuts them out of whatever
// was put down over them, and sets a row of stones wherever the ground on one side of an
// edge is higher than on the other. So a new pavement only has to reach a little way
// under the kerb: it ends there, with a stone at its edge, all by itself.

import { flat } from '@/lib/street/land';
import { boxOf, apart, heightOn, outside, turning, within, without, type Box, type Corner, type Shape } from '@/lib/street/plan/clip';
import { LEVEL, paved, type Area } from '@/lib/street/plan/paving';
import { Model, solid, type Face, type Mesh, type Texture, type Vertex } from '@/lib/street/render';
import { GRASS, PAVEMENT, ROAD } from '@/lib/street/weather';
import { asphalt, paving } from './materials';

const STONE = 0xbdb7a8, WHITE = 0xe4ddc8;
// Snow lies on a kerb as on the rest, but nobody stands on it: that is the pavement.
const kerbstone: Texture = { ...solid, surface: PAVEMENT, overlay: true };
const WIDTH = 0.15;
// A step of less than this is no kerb, and neither is a gap of so many metres.
const STEP = 0.02, GAP = 0.04;

const looks: Record<Area['kind'], [colour: number, texture: Texture]> = {
  island: [0xbfb9a6, paving], road: [0x777078, asphalt], street: [0x777078, asphalt], track: [0x665f61, asphalt], deckTrack: [0x56545c, asphalt],
  crossover: [0x928a84, asphalt], setts: [0x8f8a83, paving],
};

export function pave(m: Model) {
  const { mesh } = m;
  for (const { kind, corners } of paved) {
    const [colour, texture] = looks[kind], from = mesh.length;
    m.face(corners.map(([x, y, z]) => [x, y, z]), colour, texture);
    for (let i = from; i < mesh.length; i++) {
      // Those that slope are ground all the same.
      mesh[i].surface = texture.surface!;
      // The texture goes on from one area into the next.
      for (const p of mesh[i].points) {
        p[3] = (p[0] * 128) / texture.size;
        p[4] = (p[2] * 128) / texture.size;
      }
    }
  }
}

type Floor = { corners: Corner[]; box: Box };
const areas = paved.map((area) => ({ ...area, box: boxOf(area.corners) }));
// A face can have no more corners than this in the renderer.
const CORNERS = 8;

// What lies flat on the ground and is higher than the paint on a road.
function lies({ surface, texture, points }: Face, height: (p: Vertex) => number) {
  if ((surface !== ROAD && surface !== PAVEMENT && surface !== GRASS) || texture.overlay || points.length < 3) return false;
  const h = height(points[0]);
  return h > LEVEL.over + 1e-6 && h < 0.31 && points.every((p) => Math.abs(height(p) - h) < 1e-6);
}

// `laid` is how many faces of the mesh came from pave().
export function setKerbs(mesh: Mesh, laid: number) {
  const land = mesh.land ?? flat, height = (p: Vertex) => p[1] - land(p[0], p[2]);
  const raised: Floor[] = [], faces = [...mesh];
  mesh.length = laid;
  for (let i = laid; i < faces.length; i++) {
    const face = faces[i];
    if (!lies(face, height)) {
      mesh.push(face);
      continue;
    }
    const box = boxOf(face.points);
    let pieces: (readonly Vertex[])[] = [face.points];
    for (const area of areas) if (!apart(area.box, box)) pieces = pieces.flatMap((piece) => without(piece, area.corners));
    const corners = face.points.map((p) => [p[0], height(p), p[2]]);
    raised.push({ corners: turning(corners) > 0 ? corners : corners.reverse(), box });
    for (const points of pieces) {
      if (points === face.points) mesh.push(face);
      else for (let from = 1; from < points.length - 1; from += CORNERS - 2)
        mesh.push({ ...face, points: [points[0], ...points.slice(from, from + CORNERS - 1)].map((p): Vertex => [...p]) });
    }
  }
  raised.sort((a, b) => b.corners[0][1] - a.corners[0][1]);
  const m = new Model(mesh);
  for (const area of areas) edges(m, area, raised);
}

// Along the edges of one area: whose ground is on the other side, and how high is it?
function edges(m: Model, area: (typeof areas)[number], raised: readonly Floor[]) {
  const { corners, rank, box } = area, reach: Box = [box[0] - GAP, box[1] - GAP, box[2] + GAP, box[3] + GAP];
  const beside = areas.filter((o) => o !== area && !apart(o.box, reach));
  // An island, a road, a track, a side street, and then the highest that is there.
  const others: Floor[] = [1, 2, 3].flatMap((r) => (r > rank ? beside.filter((o) => o.rank === r) : []));
  for (const floor of raised) if (!apart(floor.box, reach)) others.push(floor);
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[(i + 1) % corners.length], length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (length < GAP) continue;
    // A centimetre outside.
    const u = (b[2] - a[2]) / length, v = (a[0] - b[0]) / length;
    const p = [a[0] + u / 100, 0, a[2] + v / 100], q = [b[0] + u / 100, 0, b[2] + v / 100];
    let free: readonly [number, number][] = [[0, 1]];
    for (const o of beside) if (o.rank <= rank && free.length) free = outside(free, within(o.corners, p, q));
    for (const other of others) {
      if (!free.length) break;
      const part = within(other.corners, p, q);
      if (!part) continue;
      for (const [from, to] of free) {
        const start = Math.max(from, part[0]), end = Math.min(to, part[1]);
        if ((end - start) * length > GAP) 
          stones(m, [start, end].map((t) => [a[0] + t * (b[0] - a[0]), 0, a[2] + t * (b[2] - a[2])]), [u, v], corners, other.corners, rank ? STONE : WHITE);
      }
      free = outside(free, part);
    }
  }
}
// One row of stones from one place to another, along the edge of `near`: what can be seen
// of it from the lower side, and its top on the higher one. `out` leads away from `near`.
function stones(m: Model, ends: Corner[], out: readonly [number, number], near: Shape, far: Shape, colour: number) {
  const inside = ends.map(([x, , z]) => heightOn(near, x, z)), beyond = ends.map(([x, , z]) => heightOn(far, x, z));
  const step = Math.max(beyond[0] - inside[0], beyond[1] - inside[1]), fall = Math.max(inside[0] - beyond[0], inside[1] - beyond[1]);
  if (Math.max(step, fall) < STEP) return;
  const up = step > fall, side = up ? 1 : -1, top = up ? beyond : inside, foot = up ? inside : beyond;
  // Seen from the lower side the first end is on the left.
  const [i, j] = up ? [0, 1] : [1, 0], [[ax, , az], [bx, , bz]] = [ends[i], ends[j]], { mesh } = m, from = mesh.length;
  m.face([[ax, top[i], az], [bx, top[j], bz], [bx, foot[j], bz], [ax, foot[i], az]], colour, solid, 0.8 - side * (0.17 * out[0] + 0.2 * out[1]));
  for (let k = from; k < mesh.length; k++) mesh[k].outward = true;
  const u = side * WIDTH * out[0], v = side * WIDTH * out[1], on = mesh.length;
  m.face([[ax, top[i] + 0.003, az], [bx, top[j] + 0.003, bz], [bx + u, top[j] + 0.003, bz + v], [ax + u, top[i] + 0.003, az + v]], colour, kerbstone, 1.08);
  for (let k = on; k < mesh.length; k++) mesh[k].surface = PAVEMENT;
}
