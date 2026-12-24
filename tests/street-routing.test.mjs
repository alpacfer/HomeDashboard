import test from 'node:test';
import assert from 'node:assert/strict';
import { interpolate, route, search } from '../lib/street/routing.ts';
import { visitors } from '../lib/street/drives.ts';
import { parkingBay } from '../lib/street/plan/lot.ts';

test('a bend can hit an obstacle far outside its endpoint rectangle', () => {
  const a = [0, 0, 0, 4, 12], b = [4, 16, 0, 4, -12];
  assert.deepEqual(interpolate(a, b, 2), { x: 8, z: 12, u: 4, v: 0 });
  assert.equal(route([[a], [b]], [[8, 12, 1, 1, 0, 0, 0]], 42), null);
  assert.deepEqual(route([[a], [b]], [[8, 25, 1, 1, 0, 0, 0]], 42), [a, b]);
});

test('route search can abandon either lane or reject an obstructed destination', () => {
  const gates = [
    [[0, 0, 0, 4, 0]],
    [
      [3, 12, 3, 4, 0],
      [3, 12, -3, 4, 0],
    ],
    [[6, 24, 0, 4, 0]],
  ];
  const block = (z) => [12, z, 3, 2, 0, 0, 0];
  for (const z of [-3, 3]) assert.equal(route(gates, [block(z)], 14)[1][2], -z);
  assert.equal(route(gates, [block(3), block(-3)], 14), null);
});
test('drivers plan distinct lines through a driveway while retaining their reserved bay', () => {
  const car = (t, seed) => visitors(t, seed).find((p) => p.minute === 0 && p.destination === 'parking');
  const positions = new Set();
  for (let seed = 0; seed < 8; seed++) {
    positions.add(car(23.2, seed).z.toFixed(2));
    assert.equal(car(39, seed).x, parkingBay(4));
  }
  assert.ok(positions.size > 3);
});
test('a search pauses after every candidate curve and ends with the same route', () => {
  const gate = (t, x) => [-3, 0, 3].map((z) => [t, x, z, 4, 0]);
  const gates = [[[0, 0, 0, 4, 0]], gate(3, 12), gate(6, 24), [[9, 36, 0, 4, 0]]];
  const obstacles = [[12, 0, 3, 2, 0, 0, 0]];
  const work = search(gates, obstacles, 14);
  let pauses = 0, step = work.next();
  for (; !step.done; step = work.next()) pauses++;
  // The blocked middle of the first gate leads nowhere.
  assert.equal(pauses, 3 + 2 * 3 + 3);
  assert.deepEqual(step.value, route(gates, obstacles, 14));
});
