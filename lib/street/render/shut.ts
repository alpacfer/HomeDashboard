// Which faces of a mesh can never be seen from behind, so that half of a car need not be
// drawn. A part that closes up all round without a dent, a box or a limb, hides its own
// far side: whatever looks away from the camera is behind something that looks towards it.
// Many have no underside. Into those one can look from below, and from nowhere else.
//
// `shut` finds the small ones. A body like that of a car is made of many parts that do not
// quite meet, and is said to be one where it is built: `hull`.
import { cutAway, type Mesh, type Skin } from './mesh';

// The corner numbers of a group fit in so many.
const CORNERS = 32, EVEN = 1e-7;
// So many metres out of its plane.
const BENT = 0.02;
const edges = new Uint8Array(CORNERS * CORNERS);

// For the faces from `first` to `last` of a mesh, whose corners are numbers in `places`,
// `starts` saying where those of each face begin. Puts into `outs` which way round each goes
// that looks outward, 1 or -1, and gives the height that a camera has to be above for that
// to be of use: -Infinity if all of it is closed, and Infinity if it is not.
export function shut(
  mesh: Mesh, first: number, last: number, places: Float64Array, corners: Uint8Array, starts: Uint16Array, from: number, to: number, base: number, outs: Int8Array,
) {
  if (last - first < 4 || to - from > CORNERS) return open(mesh, outs, first, last);
  edges.fill(0);
  let floor = Infinity;
  for (let i = from; i < to; i++) floor = Math.min(floor, places[i * 3 + 1]);
  for (let index = first; index < last; index++) {
    const start = starts[index], sides = starts[index + 1] - start;
    if (sides < 3 || cutAway(mesh[index].texture)) return open(mesh, outs, first, last);
    // Every corner of the part is on one side of every face.
    const a = (from + corners[start] - base) * 3, b = (from + corners[start + 1] - base) * 3, c = (from + corners[start + 2] - base) * 3;
    const ux = places[b] - places[a], uy = places[b + 1] - places[a + 1], uz = places[b + 2] - places[a + 2];
    const vx = places[c] - places[a], vy = places[c + 1] - places[a + 1], vz = places[c + 2] - places[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, size = Math.hypot(nx, ny, nz);
    let before = false, behind = false;
    for (let i = from * 3; i < to * 3; i += 3) {
      const off = nx * (places[i] - places[a]) + ny * (places[i + 1] - places[a + 1]) + nz * (places[i + 2] - places[a + 2]);
      if (off > EVEN * size) before = true;
      if (off < -EVEN * size) behind = true;
    }
    if (before === behind) return open(mesh, outs, first, last);
    outs[index] = behind ? 1 : -1;
    for (let i = 0; i < sides; i++) {
      const p = corners[start + i] - base, q = corners[start + (i + 1) % sides] - base;
      edges[Math.min(p, q) * CORNERS + Math.max(p, q)]++;
    }
  }
  // Two faces meet in every edge, but round the underside.
  let whole = true;
  for (let p = 0; p < to - from; p++) for (let q = p + 1; q < to - from; q++) {
    const meet = edges[p * CORNERS + q];
    if (!meet || meet === 2) continue;
    whole = false;
    if (meet > 2 || places[(from + p) * 3 + 1] > floor + EVEN || places[(from + q) * 3 + 1] > floor + EVEN) return open(mesh, outs, first, last);
  }
  return whole ? -Infinity : floor;
}

// Not closed by itself. What is part of a hull still has a side that nobody sees.
function open(mesh: Mesh, outs: Int8Array, first: number, last: number) {
  let floor = -Infinity;
  for (let index = first; index < last; index++) {
    const { skin } = mesh[index];
    outs[index] = skin ? skin.out : 0;
    if (skin) floor = Math.max(floor, skin.floor);
  }
  return floor > -Infinity ? floor : Infinity;
}

// Says of all that `build` puts into a mesh that it is one closed body, and that nobody who
// is higher than `floor` can look into it. Outward is away from its middle.
export function hull(mesh: Mesh, floor: number, build: () => void) {
  const from = mesh.length, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  build();
  for (let i = from; i < mesh.length; i++) for (const p of mesh[i].points) for (let k = 0; k < 3; k++) {
    low[k] = Math.min(low[k], p[k]);
    high[k] = Math.max(high[k], p[k]);
  }
  const skins: Record<1 | -1, Skin> = { 1: { out: 1, floor }, [-1]: { out: -1, floor } };
  for (let i = from; i < mesh.length; i++) {
    const { points: [a, b, c, d], texture } = mesh[i];
    if (!c || cutAway(texture)) continue;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    // One that is bent looks two ways.
    if (d && Math.abs(nx * (d[0] - a[0]) + ny * (d[1] - a[1]) + nz * (d[2] - a[2])) > BENT * Math.hypot(nx, ny, nz)) continue;
    const away = nx * (a[0] - (low[0] + high[0]) / 2) + ny * (a[1] - (low[1] + high[1]) / 2) + nz * (a[2] - (low[2] + high[2]) / 2);
    if (away) mesh[i].skin = skins[away > 0 ? 1 : -1];
  }
}
