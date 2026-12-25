// What is worked out once from the mesh of an actor, so that a frame can place
// it with as little work as possible. Its outline the first time it could be in
// view, and its faces the first time it is not behind something.
import { solid, worn, type Mesh, type Vertex } from './mesh';
import { inkOf, OWN } from './raster';
import { shut } from './shut';

// Corners this close are one. `box()` turns its sides round in place, which
// leaves them an atom apart where they meet.
const TOUCH = 1e-9, FLAT = 1e-12;
// The most corners in a group: the slots a raster has for them.
const MOST = 16;

export type Pack = {
  // Of a sphere around the origin of the mesh. Rigid parts turn about it.
  radius: number;
  // The eight corners of the bounding box: x, y, z.
  box: Float64Array;
  faces?: Faces;
};
// Neighbouring faces that share corners make a group: a box, a limb, a stretch
// of a tyre. Most of them are smaller than a pixel from across the street, and
// then one point says so instead of eight corners and five faces.
export type Faces = {
  groups: number;
  // The middle of each group, x, y, z, and a sphere around it.
  middles: Float64Array;
  radii: Float64Array;
  // Its first corner and its first face, with the ends of the last after them.
  firstCorner: Uint16Array;
  firstFace: Uint16Array;
  // x, y, z of every corner, each once in a group.
  places: Float64Array;
  // The slots of the corners of each face, from starts[face] to starts[face + 1].
  corners: Uint8Array;
  starts: Uint16Array;
  // Its colour, and its shade if that is all there is to it: no texture.
  inks: Uint16Array;
  levels: Uint8Array;
  plain: Uint8Array;
  // Whether it is flat, so that it can be filled whole and not by triangles.
  flat: Uint8Array;
  // Which way round it goes when it looks outward, and for its group how high a camera has
  // to be for the faces that look away to be hidden by the rest: see ./shut.
  outs: Int8Array;
  floors: Float64Array;
};

const packs = new WeakMap<Mesh, Pack>();
export function packOf(mesh: Mesh) {
  let pack = packs.get(mesh);
  if (!pack) packs.set(mesh, (pack = outline(mesh)));
  return pack;
}

function outline(mesh: Mesh): Pack {
  let squared = 0;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let index = 0; index < mesh.length; index++) {
    const { points } = mesh[index];
    for (let i = 0; i < points.length; i++) {
      const p = points[i], x = p[0], y = p[1], z = p[2];
      squared = Math.max(squared, x * x + y * y + z * z);
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      z1 = Math.max(z1, z);
    }
  }
  const box = new Float64Array(24);
  for (let i = 0; i < 8; i++) {
    box[i * 3] = i & 1 ? x1 : x0;
    box[i * 3 + 1] = i & 2 ? y1 : y0;
    box[i * 3 + 2] = i & 4 ? z1 : z0;
  }
  return { radius: Math.sqrt(squared) + 1e-6, box };
}

// Whether all corners are in one plane, and go round it without a dent.
function level(points: Vertex[]) {
  const [a, b, c] = points, n = points.length;
  const x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
  const y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  const z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const size = Math.hypot(x, y, z);
  for (let i = 0; i < n; i++) {
    const p = points[i], q = points[(i + 1) % n], r = points[(i + 2) % n];
    if (Math.abs(x * (p[0] - a[0]) + y * (p[1] - a[1]) + z * (p[2] - a[2])) > FLAT * size) return false;
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - q[0], vy = r[1] - q[1], vz = r[2] - q[2];
    if (x * (uy * vz - uz * vy) + y * (uz * vx - ux * vz) + z * (ux * vy - uy * vx) <= 0) return false;
  }
  return true;
}

export function facesOf(mesh: Mesh): Faces {
  const count = mesh.length;
  let total = 0;
  for (let index = 0; index < count; index++) total += mesh[index].points.length;
  const places = new Float64Array(total * 3), corners = new Uint8Array(total), starts = new Uint16Array(count + 1);
  const firstCorner = new Uint16Array(count + 1), firstFace = new Uint16Array(count + 1);
  const inks = new Uint16Array(count), levels = new Uint8Array(count), plain = new Uint8Array(count), flat = new Uint8Array(count);
  // Corners so far, those of the groups before, and corners of faces so far.
  let n = 0, base = 0, used = 0, groups = 0, wires = false;
  const find = (p: ArrayLike<number>, from: number) => {
    for (let i = n - 1; i >= from; i--)
      if (Math.abs(places[i * 3] - p[0]) < TOUCH && Math.abs(places[i * 3 + 1] - p[1]) < TOUCH &&
          Math.abs(places[i * 3 + 2] - p[2]) < TOUCH) return i;
    return -1;
  };
  for (let index = 0; index < count; index++) {
    const { points, colour, shade, texture } = mesh[index], wire = points.length === 2;
    // A wire is drawn however thin, so it cannot be in a group with a face.
    let joins = index > 0 && wire === wires && n - base + points.length <= MOST;
    if (joins && !wire) {
      joins = false;
      for (let i = 0; i < points.length && !joins; i++) joins = find(points[i], base) >= 0;
    }
    if (!joins) {
      base = n;
      wires = wire;
      firstCorner[groups] = n;
      firstFace[groups++] = index;
    }
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      let at = find(p, base);
      if (at < 0) {
        at = n++;
        places[at * 3] = p[0];
        places[at * 3 + 1] = p[1];
        places[at * 3 + 2] = p[2];
      }
      corners[used++] = OWN + at - base;
    }
    starts[index + 1] = used;
    inks[index] = inkOf(worn(mesh, colour));
    levels[index] = Math.min(31, 16 * shade + 0.5);
    flat[index] = !wire && level(points) ? 1 : 0;
    plain[index] = texture.pixels === solid.pixels && !texture.coarse ? 1 : 0;
  }
  firstCorner[groups] = n;
  firstFace[groups] = count;
  const middles = new Float64Array(groups * 3), radii = new Float64Array(groups), outs = new Int8Array(count), floors = new Float64Array(groups);
  for (let group = 0; group < groups; group++) {
    const from = firstCorner[group] * 3, to = firstCorner[group + 1] * 3;
    for (let axis = 0; axis < 3; axis++) {
      let low = Infinity, high = -Infinity;
      for (let i = from + axis; i < to; i += 3) {
        low = Math.min(low, places[i]);
        high = Math.max(high, places[i]);
      }
      middles[group * 3 + axis] = (low + high) / 2;
    }
    let far = 0;
    for (let i = from; i < to; i += 3)
      far = Math.max(far, Math.hypot(places[i] - middles[group * 3], places[i + 1] - middles[group * 3 + 1], places[i + 2] - middles[group * 3 + 2]));
    radii[group] = mesh[firstFace[group]].points.length === 2 ? Infinity : far + 1e-6;
    floors[group] = shut(mesh, firstFace[group], firstFace[group + 1], places, corners, starts, from / 3, to / 3, OWN, outs);
  }
  return {
    groups, middles, radii, firstCorner: firstCorner.slice(0, groups + 1), firstFace: firstFace.slice(0, groups + 1),
    places: places.slice(0, n * 3), corners, starts, inks, levels, plain, flat, outs, floors,
  };
}
