import test from 'node:test';
import assert from 'node:assert/strict';
import { hedges, trees, beds, specimens } from '../lib/street/plan/greenery.ts';
import { plots, roadBounds, overlaps } from '../lib/street/plan.ts';
import { CUT, EAST } from '../lib/street/traffic.ts';

const box = (x, z, width, depth, angle = 0) => [x, z, width, depth, angle, 0, 0];
const clear = (b, list) => list.every((other) => !overlaps(b, other, 0));

test('no hedge grows into a road or a house', () => {
  hedges.forEach(({ line, width }, n) => line.slice(1).forEach(([u, v], i) => {
    const [x, z] = line[i];
    const b = box((x + u) / 2, (z + v) / 2, Math.hypot(u - x, v - z), width, Math.atan2(v - z, u - x));
    assert.ok(clear(b, roadBounds), `hedge ${n}, stretch ${i}, is in a road`);
    assert.ok(clear(b, plots), `hedge ${n}, stretch ${i}, is in a house`);
  }));
});

test('no trunk stands in a road or a house', () => {
  // The row along the steel wall grows in the bed between it and the road.
  const wall = trees.filter(([x]) => x > CUT.east && x < EAST - 1.8);
  assert.equal(wall.length, 13);
  for (const [x, z] of trees) {
    if (wall.some((t) => t[0] === x && t[1] === z)) continue;
    assert.ok(clear(box(x, z, 0.8, 0.8), roadBounds), `the tree at ${x}, ${z} is in a road`);
    assert.ok(clear(box(x, z, 0.8, 0.8), plots), `the tree at ${x}, ${z} is in a house`);
  }
});

test('nor does one of a kind that one knows', () => {
  for (const { kind, x, z, height } of specimens) {
    assert.ok(height > 1 && height < 12);
    assert.ok(clear(box(x, z, 0.5, 0.5), roadBounds) && clear(box(x, z, 0.5, 0.5), plots), `the ${kind} at ${x}, ${z}`);
  }
});

test('the two old trees by Kongelysvej have grown into one crown', () => {
  const [a, b] = trees;
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < (a[2] + b[2]) / 2);
});

test('there is room to walk between the beds in front of the shop and the crossing', () => {
  // People go straight on from the crossing, a good metre to either side.
  for (const [x, , width, depth, angle] of beds) {
    const reach = (Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * depth) / 2;
    assert.ok(Math.abs(x + 12.4) - reach > 0.6, `the bed at ${x} is in the way`);
  }
});
