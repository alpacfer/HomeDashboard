// The gym, the dead end of Kongelysvej and the gardens round the square, as they were measured.
import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbourhood } from '../lib/street/model.ts';
import { Model } from '../lib/street/render.ts';
import { deadEnd } from '../lib/street/model/deadend.ts';
import { gym, gymLeaf } from '../lib/street/model/gym.ts';
import { hipped } from '../lib/street/model/kongelysvej.ts';
import { PIPES, crossed, openings } from '../lib/street/model/motorway.ts';
import { before, climb, door, front, hall, rack, rackAt, steps, terrace, wing } from '../lib/street/plan/gym.ts';
import { blocks, circle, onBlock, onYard, taken } from '../lib/street/plan/kongelysvej.ts';
import { crowns, lines } from '../lib/street/plan/gardens.ts';
import { overlaps, roadBounds } from '../lib/street/plan.ts';
import { CIRCLE, CUT } from '../lib/street/traffic.ts';

test('the door of the gym is at the top of its steps, and one goes up to it from the pavement', () => {
  assert.ok(door.t > steps.from && door.t < steps.to && steps.from >= terrace.from && steps.to < terrace.to);
  const high = climb(...Object.values(front(door.t, 0.8)).slice(0, 2)), low = climb(...Object.values(front(door.t, before + 1)).slice(0, 2));
  assert.ok(high > low, `${high} and ${low}`);
  assert.equal(gymLeaf.length, 2);
  for (const mesh of gymLeaf) assert.ok(mesh.length > 0 && mesh.length < 40);
  const mesh = [];
  gym(new Model(mesh), false);
  assert.ok(mesh.length > 200 && mesh.length < 2500, `${mesh.length} faces`);
});

test('there is a stand for twelve bicycles beside the steps, clear of the building and of the way in', () => {
  assert.equal(rack.count, 12);
  const all = Array.from({ length: rack.count }, (_, i) => rackAt(i)), inside = ({ x, z }, o) => {
    const c = Math.cos(o.angle), s = Math.sin(o.angle), u = (x - o.x) * c + (z - o.z) * s, v = (z - o.z) * c - (x - o.x) * s;
    return Math.abs(u) < o.w / 2 && Math.abs(v) < o.d / 2;
  };
  for (const [i, one] of all.entries()) {
    assert.ok(!inside(one, hall) && !inside(one, wing), `${i} is in the building`);
    if (i) assert.ok(Math.hypot(one.x - all[i - 1].x, one.z - all[i - 1].z) > 0.7);
    const at = front(door.t, before);
    assert.ok(Math.hypot(one.x - at.x, one.z - at.z) > 2);
  }
});

test('Kongelysvej ends in a circle between its houses, with nothing built in it', () => {
  assert.ok(Math.hypot(circle.x - blocks[0].x, circle.z - blocks[0].z) < 200 && circle.from >= CIRCLE.radius);
  for (let a = 0; a < 6.28; a += 0.1) assert.ok(!onBlock(circle.x + CIRCLE.radius * Math.cos(a), circle.z + CIRCLE.radius * Math.sin(a)), `at ${a}`);
  assert.ok(taken(circle.x, circle.z) && !taken(-100, 60) && !onYard(circle.x, circle.z));
  let steps = 0;
  const mesh = [], build = deadEnd(new Model(mesh), () => true, false);
  while (!build.next().done) steps++;
  assert.ok(steps > 5 && mesh.length > 500, `${steps} steps, ${mesh.length} faces`);
  const roof = [];
  hipped(new Model(roof), 10, 8, 5, 3, 0x884433);
  assert.ok(roof.length >= 4 && Math.max(...roof.flatMap(({ points }) => points.map((p) => p[1]))) >= 7.9);
});

test('no measured hedge or tree is on a road', () => {
  assert.ok(lines.length > 60 && crowns.length > 30);
  for (const [x, z, u, v] of lines) {
    const hedge = [(x + u) / 2, (z + v) / 2, Math.hypot(u - x, v - z), 0.6, Math.atan2(v - z, u - x), 0, 0];
    for (const road of roadBounds) assert.ok(!overlaps(hedge, road, -0.6), `the hedge from ${x}, ${z}`);
  }
  for (const [x, z] of crowns) for (const road of roadBounds) assert.ok(!overlaps([x, z, 0.4, 0.4, 0, 0, 0], road, 0), `the tree at ${x}, ${z}`);
});

test('the two pipes go over the motorway from one wall to the other, north of the bridge at the square', () => {
  const { x, z, angle, apart } = PIPES, end = z + (CUT.east - CUT.west) * Math.tan(angle), [north] = crossed(-1, false);
  assert.ok(x < CUT.west && end + apart < north, `${end} and ${north}`);
  for (const side of [1, -1]) assert.equal(openings(side).length, 3);
  const assets = [];
  assert.ok(neighbourhood(false, assets).length < 40000 && assets.length > 300);
});
