// What the tests of the street's models measure a mesh with.
import assert from 'node:assert/strict';
import { Model } from '../../lib/street/render.ts';

export const built = (draw) => {
  const mesh = [];
  draw(new Model(mesh));
  return mesh;
};
export const corners = (mesh) => mesh.flatMap((face) => face.points);
export const reach = (mesh, axis) => {
  const values = corners(mesh).map((p) => p[axis]);
  return [Math.min(...values), Math.max(...values)];
};
export const triangles = (mesh) => mesh.reduce((sum, face) => sum + Math.max(0, face.points.length - 2), 0);
export const close = (value, wanted, slack, what) =>
  assert.ok(Math.abs(value - wanted) <= slack, `${what}: ${value.toFixed(3)} and not ${wanted.toFixed(3)}`);

// How far a point is from a triangle.
function gap(p, [a, b, c]) {
  const to = (u, v) => u.map((k, i) => v[i] - k).slice(0, 3), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = to(a, b), ac = to(a, c), ap = to(a, p), d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac);
  const d20 = dot(ap, ab), d21 = dot(ap, ac), area = d00 * d11 - d01 * d01;
  const v = (d11 * d20 - d01 * d21) / area, w = (d00 * d21 - d01 * d20) / area;
  if (area > 1e-12 && v >= 0 && w >= 0 && v + w <= 1) return Math.hypot(...ap.map((k, i) => k - v * ab[i] - w * ac[i]));
  return Math.min(...[[a, b], [b, c], [c, a]].map(([s, e]) => {
    const line = to(s, e), from = to(s, p), t = Math.min(1, Math.max(0, dot(from, line) / (dot(line, line) || 1)));
    return Math.hypot(...from.map((k, i) => k - t * line[i]));
  }));
}
export const away = (p, mesh) => {
  let best = Infinity;
  for (const { points } of mesh)
    for (let i = 2; i < points.length; i++) best = Math.min(best, gap(p, [points[0], points[i - 1], points[i]]));
  return best;
};
