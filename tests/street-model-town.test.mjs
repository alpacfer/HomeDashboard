import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE, land } from '../lib/street/land.ts';
import { town } from '../lib/street/model/town.ts';
import { neighbourhood } from '../lib/street/model.ts';

function build(beyond, i, j) {
  const steps = beyond.build(i, j);
  let step = steps.next(), n = 1;
  while (!step.done) { step = steps.next(); n++; }
  return { mesh: step.value, n };
}
const day = town(false), tiles = [];
for (let i = -12; i < 2; i++) for (let j = -12; j < 6; j++) if (day.holds(i, j)) tiles.push([i, j]);

test('the tiles cover the ground from the edge of the square to the edge of the net', () => {
  assert.ok(day.holds(-2, 0) && day.holds(-7, -6) && day.holds(-8, 2));
  assert.ok(!day.holds(-1, 0) && !day.holds(-9, 0) && !day.holds(-3, 3) && !day.holds(-3, -9));
  assert.equal(tiles.length, 7 * 11);
});

test('no tile is dear, and all of its faces can be drawn', () => {
  let faces = 0;
  for (const [i, j] of tiles) {
    const { mesh, n } = build(day, i, j);
    faces += mesh.length;
    assert.ok(mesh.length < 4000, `${i}, ${j}: ${mesh.length} faces`);
    // About as many for each step, so that none holds up a frame.
    assert.ok(mesh.length < 600 || n > 6);
    for (const { points } of mesh) {
      assert.ok(points.length > 1 && points.length <= 8);
      for (const [x, y, z] of points) {
        assert.ok(Number.isFinite(x + y + z));
        assert.ok(x > i * 128 - 75 && x < i * 128 + 203 && z > j * 128 - 75 && z < j * 128 + 203, `${i}, ${j}: something at ${x}, ${z}`);
      }
    }
  }
  assert.ok(faces < 75_000, String(faces));
});

test('what is flat on the ground lies on it, over every fold', () => {
  for (const [i, j] of [[-2, -1], [-4, -2], [-6, -6], [-7, -5]]) for (const { points, surface, texture } of build(day, i, j).mesh) {
    const high = points.map((p) => p[1] - land(p[0], p[2]));
    if (!surface || Math.max(...high) > 0.3 || Math.max(...high) - Math.min(...high) > 0.001) continue;
    const middle = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
    const off = Math.abs(middle[1] - land(middle[0], middle[2]) - high[0]);
    assert.ok(off < 0.006, `${off.toFixed(3)} at ${middle.map((v) => v.toFixed(1))}, ${texture.size}`);
  }
});

test('building a tile again gives the same, and the night has its lamps', () => {
  const [a, b] = [build(day, -6, -6).mesh, build(day, -6, -6).mesh], night = build(town(true), -7, -5).mesh;
  assert.deepEqual(a.map((f) => f.points), b.map((f) => f.points));
  assert.ok(night.lights.length > 3);
  assert.equal(a.lights, undefined);
});

test('at night every house has the shape it has by day, with lamps in some of its windows', () => {
  const dark = town(true), shape = ({ points }) => points.map((p) => p.map((v) => v.toFixed(3))).join(' ');
  let lit = 0;
  for (const [i, j] of [[-4, -2], [-5, -4], [-7, -6]]) {
    const by = new Set(build(day, i, j).mesh.map(shape)), night = build(dark, i, j).mesh, seen = new Set(night.map(shape));
    for (const face of by) assert.ok(seen.has(face), `${i}, ${j}: gone at night: ${face}`);
    // What is only there at night shines.
    for (const face of night) if (!by.has(shape(face))) assert.ok(face.colour > 0xffffff, shape(face));
    lit += night.filter((f) => f.colour > 0xffffff).length;
  }
  assert.ok(lit > 60, String(lit));
});

test('the square ends where the town begins, but for Kongelysvej', () => {
  const home = neighbourhood(false);
  assert.ok(home.beyond.edge === EDGE);
  // By how far something over there reaches back over the line.
  for (const { points } of home) for (const [x, , z] of points) assert.ok(x > EDGE - 12 || z < -100, `${x}, ${z}`);
});
