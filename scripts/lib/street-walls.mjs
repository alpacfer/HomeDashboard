// Whether a camera goes through anything, asked of the very faces that are drawn: those of the
// square, of the town as it is built, and of everybody who moves. The camera itself goes by a
// coarse map (lib/street/camera/clearance.ts), and this is what says whether that map will do.
import { land } from '../../lib/street/land.ts';

const CELL = 2;
// Nothing nearer than this is drawn (NEAR in lib/street/render/lens.ts): what comes closer is cut open.
export const CLOSE = 0.65;
// What is no higher than this above the land is the ground.
const GROUND = 0.3;
// Lawns and roads are large, walls are too: more cells than these are a sheet of ground.
const SPREAD = 4000;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Whether the way from p to q goes through a triangle.
export function pierces(p, q, a, b, c) {
  const d = sub(q, p), u = sub(b, a), v = sub(c, a), h = cross(d, v), det = dot(u, h);
  if (Math.abs(det) < 1e-12) return false;
  const s = sub(p, a), m = dot(s, h) / det;
  if (m < 0 || m > 1) return false;
  const k = cross(s, u), n = dot(d, k) / det;
  if (n < 0 || m + n > 1) return false;
  const t = dot(v, k) / det;
  return t >= 0 && t <= 1;
}
// How far a place is from a triangle, and where on it that is.
export function nearestOn(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), on = (v, w) => [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return on(d1 / (d1 - d3), 0);
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return on(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w];
  }
  const all = 1 / (va + vb + vc);
  return on(vb * all, vc * all);
}
const fans = (points) => points.slice(2).map((point, i) => [points[0], points[i + 1], point]);

export class Walls {
  cells = new Map();
  tiles = new Set();
  // `mesh` is the square, with what lies beyond it.
  constructor(mesh) {
    this.mesh = mesh;
    this.take(mesh);
  }
  take(mesh) {
    for (const { points } of mesh) {
      if (points.length < 3 || points.every(([x, y, z]) => y < land(x, z) + GROUND)) continue;
      const at = (k, f) => Math.floor(f(...points.map((p) => p[k])) / CELL), x0 = at(0, Math.min), x1 = at(0, Math.max), z0 = at(2, Math.min), z1 = at(2, Math.max);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > SPREAD) continue;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
        const key = i * 65536 + j, list = this.cells.get(key);
        if (list) list.push(points);
        else this.cells.set(key, [points]);
      }
    }
  }
  // The tiles of the town round a place.
  reach(x, z) {
    const { beyond } = this.mesh;
    if (!beyond || x > beyond.edge + beyond.over) return;
    const cell = (v) => Math.floor(v / beyond.side);
    for (let i = cell(x - beyond.over); i <= cell(x + beyond.over); i++) for (let j = cell(z - beyond.over); j <= cell(z + beyond.over); j++) {
      const key = i + ',' + j;
      if (this.tiles.has(key) || !beyond.holds(i, j)) continue;
      this.tiles.add(key);
      const build = beyond.build(i, j);
      for (;;) {
        const { value, done } = build.next();
        if (!done) continue;
        this.take(value);
        break;
      }
    }
  }
  near(p, q) {
    this.reach(p[0], p[2]);
    const list = new Set(), at = (k, f, by) => Math.floor((f(p[k], q[k]) + by) / CELL);
    for (let i = at(0, Math.min, -CLOSE); i <= at(0, Math.max, CLOSE); i++) for (let j = at(2, Math.min, -CLOSE); j <= at(2, Math.max, CLOSE); j++)
      for (const face of this.cells.get(i * 65536 + j) ?? []) list.add(face);
    return list;
  }
  // What happens on the way from one camera to the next: whether that goes through a face, and
  // whether anything in front of the second one is so near that it is cut open.
  meets(from, to) {
    const p = [from.x, from.height, from.z], q = [to.x, to.height, to.z], ahead = [-to.s * Math.cos(to.pitch), -Math.sin(to.pitch), -to.c * Math.cos(to.pitch)];
    let through = false, close = false;
    for (const points of this.near(p, q)) for (const [a, b, c] of fans(points)) {
      through ||= pierces(p, q, a, b, c);
      if (close) continue;
      const on = sub(nearestOn(q, a, b, c), q), far = Math.hypot(...on);
      // In the picture, and nearer than anything is drawn.
      close = far < CLOSE && dot(on, ahead) > 0.62 * far;
    }
    return { through, close };
  }
}

// Whoever moves is measured as the box round what is drawn of them.
const boxes = new WeakMap();
function boxOf(mesh) {
  let box = boxes.get(mesh);
  if (!box) {
    box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const { points } of mesh) for (const point of points) for (let k = 0; k < 3; k++) {
      box[2 * k] = Math.min(box[2 * k], point[k]);
      box[2 * k + 1] = Math.max(box[2 * k + 1], point[k]);
    }
    boxes.set(mesh, box);
  }
  return box;
}
// Whose body a camera is in, by name. `but` is whoever is not drawn, and what goes with them.
export function inside(actors, { x, z, height }, but) {
  for (const a of actors) {
    if (!a.mesh?.length || (but && (a.key === but || a.parentKey === but))) continue;
    const dx = x - a.x, dz = z - a.z;
    if (dx * dx + dz * dz > 400) continue;
    const c = Math.cos(a.angle), s = Math.sin(a.angle), u = dx * c + dz * s, v = dz * c - dx * s, w = height - land(a.x, a.z) - a.y;
    const [x0, x1, y0, y1, z0, z1] = boxOf(a.mesh);
    if (!(u > x0 && u < x1 && w > y0 && w < y1 && v > z0 && v < z1)) continue;
    // The box round a lamp and its arm is mostly air.
    if (a.kind === 'pole' && !a.mesh.some(({ points }) => fans(points).some((face) => Math.hypot(...sub(nearestOn([u, w, v], ...face), [u, w, v])) < 0.2))) continue;
    return a.key ?? a.kind ?? 'somebody';
  }
}
