// The block: everything that stands still. What is worked out once from its
// mesh, and the drawing of it once per shot.
import { PAVEMENT, ROAD } from '@/lib/street/weather';
import { flat } from '@/lib/street/land';
import { area, boxOf, half, heightOn, inner, turning } from '@/lib/street/plan/clip';
import { ALL, dotsOn } from './fades';
import { NEAR, type Lens } from './lens';
import type { Ground, Mesh } from './mesh';
import { inkOf, slots, type Raster } from './raster';

// How high somebody stands at a place, above the land: on the road, the pavement or an
// island, whatever is highest there. Paint, an overlay, lies on what counts, and the
// motorway has its own level below both bridges.
//
// Sorted into squares of the ground the first time anybody asks for one of them. Most
// are on one level all over, and that is all there is to know about those.
const SIDE = 2, ACROSS = 280, HALF = (ACROSS * SIDE) / 2;
const LOWEST = 0.015, HIGHEST = 0.25;
type Floor = { corners: number[][]; most: number; flat: boolean };
const surfaces = new WeakMap<Mesh, Ground>();
export function roadSurface(mesh: Mesh): Ground {
  let ground = surfaces.get(mesh);
  if (!ground) surfaces.set(mesh, (ground = groundOf(mesh)));
  return ground;
}
function groundOf(mesh: Mesh): Ground {
  const land = mesh.land ?? flat, { beyond } = mesh, blocks = new Map<number, Floor[]>(), BLOCK = 8;
  for (const { surface, points, texture } of mesh) {
    if ((surface !== ROAD && surface !== PAVEMENT) || texture.overlay || points.length < 3) continue;
    const corners = points.map((p) => [p[0], p[1] - land(p[0], p[2]), p[2]]);
    if (!corners.every((p) => p[1] >= LOWEST && p[1] <= HIGHEST)) continue;
    if (turning(corners) < 0) corners.reverse();
    const most = Math.max(...corners.map((p) => p[1])), level = corners.every((p) => most - p[1] < 1e-6);
    const floor = { corners, most, flat: level }, box = boxOf(corners).map((v) => Math.floor((Math.max(-HALF, Math.min(HALF, v)) + HALF) / SIDE / BLOCK));
    for (let i = box[0]; i <= box[2]; i++) for (let j = box[1]; j <= box[3]; j++) {
      const list = blocks.get(j * 64 + i);
      if (list) list.push(floor);
      else blocks.set(j * 64 + i, [floor]);
    }
  }
  // Those that reach into a square, the highest first, or how high it is all over.
  const squares: (readonly Floor[] | number | undefined)[] = new Array(ACROSS * ACROSS).fill(undefined);
  const sort = (i: number, j: number) => {
    const x = i * SIDE - HALF, z = j * SIDE - HALF;
    const square = [[x, 0, z], [x + SIDE, 0, z], [x + SIDE, 0, z + SIDE], [x, 0, z + SIDE]];
    const here: Floor[] = [];
    for (const floor of blocks.get(Math.floor(j / BLOCK) * 64 + Math.floor(i / BLOCK)) ?? []) {
      let part = square;
      for (let k = 0; k < floor.corners.length && part.length; k++)
        part = half(part, floor.corners[k], floor.corners[(k + 1) % floor.corners.length], 1);
      if (part.length > 2 && area(part) > 1e-6) here.push(floor);
    }
    here.sort((a, b) => b.most - a.most);
    const [top] = here, whole = !top || (top.flat && square.every((p) => holds(top.corners, p[0], p[2])));
    return (squares[j * ACROSS + i] = whole ? (top?.most ?? 0) : here);
  };
  return (x, z) => {
    if (beyond && x < beyond.edge) return beyond.floor(x, z);
    const i = Math.floor((x + HALF) / SIDE), j = Math.floor((z + HALF) / SIDE);
    if (i < 0 || j < 0 || i >= ACROSS || j >= ACROSS) return 0;
    const here = squares[j * ACROSS + i] ?? sort(i, j);
    if (typeof here === 'number') return here;
    let highest = 0;
    for (let k = 0; k < here.length && here[k].most > highest; k++) {
      const { corners, most, flat } = here[k];
      if (holds(corners, x, z)) highest = Math.max(highest, flat ? most : heightOn(corners, x, z));
    }
    return highest;
  };
}
function holds(corners: number[][], x: number, z: number) {
  for (let i = corners.length - 1, j = 0; j < corners.length; i = j++) if (inner(corners[i], corners[j], x, z) < 0) return false;
  return true;
}

// Neighbouring faces usually belong to the same building or prop. Bound
// consecutive runs so entirely invisible groups can skip vertex transforms
// without reordering coplanar details or changing the collision mesh.
export const GROUP = 16;
export type Bound = { x: number; y: number; z: number; radius: number };
export function blockBounds(mesh: Mesh) {
  const bounds: Bound[] = [];
  for (let start = 0; start < mesh.length; start += GROUP) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity;
    let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = start; i < Math.min(start + GROUP, mesh.length); i++) {
      for (const p of mesh[i].points) {
        x0 = Math.min(x0, p[0]);
        y0 = Math.min(y0, p[1]);
        z0 = Math.min(z0, p[2]);
        x1 = Math.max(x1, p[0]);
        y1 = Math.max(y1, p[1]);
        z1 = Math.max(z1, p[2]);
      }
    }
    bounds.push({
      x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2,
      radius: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 1e-6,
    });
  }
  return bounds;
}

// The farthest thing in every 8 x 8 pixels of the block. An actor whose
// nearest point is behind all of its tiles cannot show.
export class Tiles {
  readonly across: number;
  readonly farthest: Float32Array;

  constructor(private readonly lens: Lens) {
    this.across = Math.ceil(lens.width / 8);
    this.farthest = new Float32Array(this.across * Math.ceil(lens.height / 8));
  }

  // All of it, or some rows at a time from the top down. Until the last row is
  // in, the tiles say nothing.
  read(depth: Float32Array, from = 0, to = this.lens.height) {
    const { farthest, across } = this, { width } = this.lens;
    if (from === 0) farthest.fill(Infinity);
    for (let row = from; row < to; row++)
      for (let col = 0, i = row * width, first = (row >> 3) * across; col < width; col++, i++) {
        const tile = first + (col >> 3);
        if (depth[i] < farthest[tile]) farthest[tile] = depth[i];
      }
  }
}

// Straight into a raster, of which the view keeps a copy for the rest of the shot.
// All of it, or some faces at a time in the order of the mesh, starting from 0,
// which clears the raster, and in whole GROUPs. Nothing that is all farther ahead than `far`.
export function drawBlock(raster: Raster, mesh: Mesh, bounds: Bound[], from = 0, to = mesh.length, far = Infinity) {
  const { width: WIDTH, height: HEIGHT, focal: FOCAL, camera, cp, sp, halfX, halfY, planeX, planeY } = raster.lens;
  const { x, z, height, c, s } = camera, corner = slots;
  if (from === 0) {
    raster.depth.fill(0);
    raster.materials.fill(0);
  }
  let inside = false;
  for (let index = from; index < to; index++) {
    if (index % GROUP === 0) {
      const group = bounds[index / GROUP];
      const dx = group.x - x, dy = group.y - height, dz = group.z - z;
      const forward = -s * dx - c * dz, d = cp * forward - sp * dy;
      const marginX = d * halfX - Math.abs(c * dx - s * dz);
      const marginY = d * halfY - Math.abs(sp * forward + cp * dy);
      if (d + group.radius < NEAR || d - group.radius > far || marginX < -group.radius * planeX || marginY < -group.radius * planeY) {
        index += GROUP - 1;
        continue;
      }
      // Only groups straddling a plane need per-vertex rejection.
      inside = d - group.radius > NEAR && marginX > group.radius * planeX && marginY > group.radius * planeY;
    }
    const face = mesh[index], { fade } = face;
    if (fade || raster.dots !== ALL) raster.dots = fade ? dotsOn(fade, camera) : ALL;
    if (!raster.dots) continue;
    if (face.outward) {
      const a = face.points[0], b = face.points[1];
      if (height >= face.points[2][1] &&
          (b[0] - a[0]) * (z - a[2]) < (b[2] - a[2]) * (x - a[0])) continue;
    }
    let mask = inside ? 0 : 31,
      near = false;
    const count = face.points.length;
    for (let i = 0; i < count; i++) {
      const p = face.points[i];
      const dx = p[0] - x,
        dy = p[1] - height,
        dz = p[2] - z;
      const forward = -s * dx - c * dz;
      const u = (corner.x[i] = c * dx - s * dz),
        v = (corner.y[i] = -(sp * forward + cp * dy)),
        d = (corner.w[i] = cp * forward - sp * dy);
      corner.u[i] = p[3];
      corner.v[i] = p[4];
      if (d < NEAR) near = true;
      // Once no plane excludes the whole face, only near clipping matters.
      if (!mask) continue;
      const w = (d * WIDTH) / (2 * FOCAL),
        h = (d * HEIGHT) / (2 * FOCAL);
      mask &= (u < -w ? 1 : 0) | (u > w ? 2 : 0) | (v < -h ? 4 : 0) | (v > h ? 8 : 0) | (d < NEAR ? 16 : 0);
    }
    if (mask || (count === 2 && near)) continue;
    raster.project(face, count, near, raster.shades.of(inkOf(face.colour)), face.surface);
  }
}
