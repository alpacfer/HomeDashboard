import test from 'node:test';
import assert from 'node:assert/strict';
import { interpolate, route } from '../lib/street-routing.ts';
import { visitors } from '../lib/street-drives.ts';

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
    positions.add(car(24.5, seed).z.toFixed(2));
    assert.equal(car(39, seed).x, -29.45);
  }
  assert.ok(positions.size > 3);
});
