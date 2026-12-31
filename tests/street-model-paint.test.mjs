// What is painted on the two roads across Lyngbyvej, and the signs at the corners of Kongelysvej.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model } from '../lib/street/render.ts';
import { laneArrow, lanePaint } from '../lib/street/model/paint.ts';
import { signPosts } from '../lib/street/model/signs.ts';
import { chainage, roadHalf, CROSS, EAST, NORTH } from '../lib/street/traffic.ts';
import { LEVEL } from '../lib/street/plan/paving.ts';

test('all of it lies flat on the road across, between its kerbs', () => {
  const mesh = [];
  lanePaint(new Model(mesh));
  assert.ok(mesh.length > 200 && mesh.length < 1200, `${mesh.length} faces`);
  for (const { points } of mesh) for (const [x, y, z] of points) {
    assert.ok(Math.abs(y - LEVEL.deckLine) < 0.01);
    if (z < NORTH / 2 - 10 || x > 90 || x < -150) continue;
    const { along, off } = chainage(x, z);
    assert.ok(Math.abs(off) < roadHalf(along) + 0.05, `${x.toFixed(1)}, ${z.toFixed(1)} is ${off.toFixed(1)} m from the middle`);
  }
});

test('an arrow points the way it says, seen by whoever drives over it', () => {
  // Along +x: what is on the left of that has a smaller z.
  for (const [way, left, right] of [['ahead', false, false], ['left', true, false], ['aheadLeft', true, false], ['aheadRight', false, true]]) {
    const mesh = [];
    laneArrow(new Model(mesh), way);
    const all = mesh.flatMap(({ points }) => points), z = all.map((p) => p[2]);
    assert.equal(Math.min(...z) < -0.9, left, way);
    assert.equal(Math.max(...z) > 0.9, right, way);
    assert.equal(Math.max(...all.map((p) => p[0])) > 2, way !== 'left', way);
  }
});

test('between the two halves of Lyngbyvej those who turn left have a lane with an arrow in it, and no island is in the way', () => {
  const mesh = [];
  lanePaint(new Model(mesh));
  const middle = EAST / 2 / Math.cos(CROSS);
  const near = mesh.flatMap(({ points }) => points).map(([x, , z]) => chainage(x, z)).filter(({ along, off }) => Math.abs(along - middle) < 12 && Math.abs(off) > 0.6 && Math.abs(off) < 3.3);
  assert.ok(near.some(({ off }) => off > 0) && near.some(({ off }) => off < 0));
});

test('the corners of Kongelysvej have their signs, on the pavement', () => {
  const corner = signPosts.filter(({ x, z }) => Math.hypot(x + 9, z - NORTH) < 25);
  assert.equal(corner.length, 3);
  for (const { x, z } of corner) assert.ok(x < -7.2 && Math.abs(z - NORTH) > 6, `${x}, ${z}`);
});
