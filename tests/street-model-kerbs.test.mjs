import assert from 'node:assert/strict';
import test from 'node:test';
import { land } from '../lib/street/land.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { LEVEL } from '../lib/street/plan/paving.ts';
import { roadSurface } from '../lib/street/render.ts';
import { EAST, islands, junctions } from '../lib/street/traffic.ts';

const block = neighbourhood(false, []), ground = roadSurface(block);
const near = (a, b, by = 0.012) => Math.abs(a - b) <= by;

test('the ground steps up from the road to the track, and from there to the pavement', () => {
  for (const [x, side] of [[0, 1], [EAST, -1]]) for (const z of [-150, -50]) {
    const across = (d) => ground(x - side * d, z);
    assert.ok(near(across(3), LEVEL.road), `the lane at ${across(3)}`);
    assert.ok(near(across(6.2), LEVEL.track), `the track at ${across(6.2)}`);
    assert.ok(near(across(8.2), LEVEL.pavement), `the pavement at ${across(8.2)}`);
  }
});

test('an island is a step up from the road on every side of it', () => {
  for (const { x, z, angle, length, width } of islands) {
    const c = Math.cos(angle), s = Math.sin(angle), at = (u, v) => ground(x + u * c - v * s, z + u * s + v * c);
    assert.ok(near(at(0, 0), LEVEL.island));
    for (const k of [-1, 1]) {
      assert.ok(near(at(k * (length / 2 + 0.4), 0), LEVEL.road, 0.02), `off its end at ${x}, ${z}`);
      assert.ok(near(at(0, k * (width / 2 + 0.4)), LEVEL.road, 0.02), `beside it at ${x}, ${z}`);
    }
  }
});

test('there is a stone at every step, that faces the road and is as high as the step', () => {
  // Standing on the road in front of the pavement, just before a face that goes up from it.
  const upright = block.filter(({ points, outward }) => outward && points.length === 4 &&
    points.every(([x, y, z]) => y - land(x, z) > -0.001 && y - land(x, z) < 0.2) &&
    Math.max(...points.map(([x, y, z]) => y - land(x, z))) > Math.min(...points.map(([x, y, z]) => y - land(x, z))) + 0.015);
  assert.ok(upright.length > 200);
  let stones = 0;
  for (const { points: [a, b] } of upright) {
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (length < 0.5) continue;
    const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2, u = -(b[2] - a[2]) / length, v = (b[0] - a[0]) / length;
    const low = ground(x + 0.2 * u, z + 0.2 * v), high = ground(x - 0.2 * u, z - 0.2 * v);
    if (near(Math.abs(high - low), a[1] - land(a[0], a[2]) - Math.min(low, high), 0.03)) stones++;
  }
  assert.ok(stones > 100, `${stones} stones between a low place and a high one`);
});

test('nothing sticks up out of a junction, where everybody drives', () => {
  for (const { x, z } of junctions)
    for (let u = -4; u <= 4; u += 0.5) for (let v = -4; v <= 4; v += 0.5) assert.ok(ground(x + u, z + v) < 0.045, `${u}, ${v} from ${x}, ${z}`);
});

test('no wall of the cut comes up through the road of a bridge', () => {
  let crossed = 0;
  for (const { points } of block) {
    const highs = points.map(([x, y, z]) => y - land(x, z)), top = Math.max(...highs);
    if (points.length !== 4 || Math.min(...highs) > -1 || top < -0.1 || top > 0.3) continue;
    const [a, b] = points.filter((_, i) => highs[i] > top - 0.01), long = b ? Math.hypot(b[0] - a[0], b[2] - a[2]) : 0;
    for (let d = 0.1; d < long; d += 0.2) {
      const x = a[0] + (d / long) * (b[0] - a[0]), z = a[2] + (d / long) * (b[2] - a[2]), sides = [ground(x - 0.3, z), ground(x + 0.3, z)];
      if (sides.some((h) => h < LEVEL.road - 0.001 || h > 0.045)) continue;
      crossed++;
      assert.ok(top < LEVEL.road, `a wall ${top} m high in the road at ${x}, ${z}`);
    }
  }
  assert.ok(crossed > 100, crossed + ' places looked at');
});

test('a face of the block never has more corners than the renderer takes', () => {
  assert.ok(block.every(({ points }) => points.length <= 8));
});

test('the block is the same with its kerbs by night', () => {
  const night = neighbourhood(true, []);
  assert.ok(Math.abs(night.length - block.length) < block.length * 0.2);
  const dark = roadSurface(night);
  for (let x = -20; x < 60; x += 3.7) for (let z = -100; z < 60; z += 4.3) assert.equal(dark(x, z), ground(x, z));
});
