import test from 'node:test';
import assert from 'node:assert/strict';
import { gullOf } from '../lib/street/model.ts';
import { land } from '../lib/street/land.ts';

const level = { x: 20, z: 30, height: 40, angle: 0, slope: 0, bank: 0, beat: 0, after: 0, gaze: 0 };
// Every corner of a gull in the world, as the renderer turns them: each part about its own
// middle by its roll, and then by its angle.
function corners(flight, draw = gullOf()) {
  const actor = draw(flight);
  return actor.assemble(() => 0, true).map(({ mesh, x, y, z, angle, pitch, roll, pivot }) => {
    assert.equal(pivot, 0, 'or its wings would be pushed askew');
    const c = Math.cos(angle), s = Math.sin(angle), rc = Math.cos(roll), rs = Math.sin(roll), up = y + land(x, z);
    return mesh.flatMap(({ points }) => points.map(([px, py, pz]) => {
      const v = rc * pz - rs * py;
      return [x + px * c - v * s, up + rc * py + rs * pz + pitch * px, z + px * s + v * c];
    }));
  });
}
const extent = (points, axis) => [Math.min(...points.map((p) => p[axis])), Math.max(...points.map((p) => p[axis]))];

test('it is the size of a gull, much wider than it is long, and the same on both sides', () => {
  const points = corners(level).flat(), [back, front] = extent(points, 0), [low, high] = extent(points, 1), [left, right] = extent(points, 2);
  assert.ok(front - back > 0.6 && front - back < 1, 'long: ' + (front - back));
  assert.ok(right - left > 1.4 && right - left < 1.8, 'wide: ' + (right - left));
  assert.ok(Math.abs(left + right - 2 * level.z) < 1e-9);
  assert.ok(low > level.height - 0.3 && high < level.height + 0.3);
  // Few enough faces to cost nothing.
  assert.ok(gullOf()(level).assemble(() => 0, true).reduce((sum, { mesh }) => sum + mesh.length, 0) < 160);
});

test('the wings hold together at the joint, wherever they are in a stroke', () => {
  for (const beat of [-1, -0.4, 0, 0.6, 1]) for (const after of [-1, 0, 1]) for (const bank of [-0.8, 0, 0.5]) {
    const [, , ...wings] = corners({ ...level, beat, after, bank });
    for (const [arm, hand] of [[wings[0], wings[1]], [wings[2], wings[3]]]) {
      const gap = Math.min(...arm.flatMap((a) => hand.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))));
      assert.ok(gap < 0.03, 'a gap of ' + gap);
    }
  }
});

test('it beats its wings, leans into a bend and looks about', () => {
  const tips = (more) => {
    const points = corners({ ...level, ...more }), of = (part) => points[part].reduce((far, p) => (Math.abs(p[2] - level.z) > Math.abs(far[2] - level.z) ? p : far));
    return [of(3)[1], of(5)[1]];
  };
  const [up] = tips({ beat: 1, after: 1 }), [down] = tips({ beat: -1, after: -1 });
  assert.ok(up - down > 0.8, 'by ' + (up - down));
  const [left, right] = tips({ bank: 0.5 });
  assert.ok(right - left > 0.6);
  const beak = (gaze) => corners({ ...level, gaze })[1].reduce((far, p) => (p[0] > far[0] ? p : far));
  assert.ok(beak(0.6)[2] > beak(0)[2] + 0.08);
});

test('two pictures of one gull are two actors, so that one can wait for the other', () => {
  const draw = gullOf(), a = draw(level), b = draw({ ...level, x: 25 });
  assert.notEqual(a, b);
  assert.equal(b.assemble(() => 0, true)[0].x, 25);
  assert.equal(a.assemble(() => 0, true)[0].x, 20);
});
