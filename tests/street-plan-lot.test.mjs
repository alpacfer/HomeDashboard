import test from 'node:test';
import assert from 'node:assert/strict';
import { bayZ, driveway, lanes, lot, parked, parkingBay } from '../lib/street/plan/lot.ts';
import { overlaps, plots } from '../lib/street/plan.ts';
import { yards } from '../lib/street/physics/cars/yards.ts';
import { NORTH, roadPose } from '../lib/street/traffic.ts';

const car = ([x, z, angle]) => [x, z, 4.2, 1.8, angle, 0, 0];

test('the bays fit between the hedge and the grass, a car width and a door apart', () => {
  assert.ok(Math.abs(parkingBay(0) - lot.bay / 2 - lot.west - 0.4) < 1e-9);
  assert.ok(parkingBay(lot.bays - 1) + lot.bay / 2 < lot.east);
  assert.ok(lot.bay > 2.3 && lot.bay < 2.8);
});

test('whoever is parked touches neither a house nor another car', () => {
  parked.forEach((a, i) => {
    assert.ok(plots.every((p) => !overlaps(car(a), p, 0)), `car ${i} is in a house`);
    parked.slice(i + 1).forEach((b) => assert.ok(!overlaps(car(a), car(b), 0.3)));
  });
});

test('two bays of the long row are free for whoever comes', () => {
  const row = parked.filter(([, z]) => z === bayZ).map(([x]) => x);
  const free = Array.from({ length: lot.bays }, (_, i) => parkingBay(i)).filter((x) => !row.includes(x));
  assert.ok(free.includes(parkingBay(4)) && free.includes(parkingBay(8)));
});

test('the only gap in the kerb is the driveway in Kongelysvej', () => {
  assert.ok(driveway.kerb > NORTH && driveway.kerb < lot.north);
  const street = roadPose(-30, 0, true).z;
  assert.ok(lanes.in < street && lanes.out > street && lanes.out < driveway.kerb);
  const middle = (driveway.west + driveway.east) / 2;
  const { open } = yards.find((yard) => yard.name === 'parking');
  assert.ok(open(middle, driveway.kerb + 0.7) && !open(driveway.west - 3, driveway.kerb + 2) && !open(driveway.east + 3, driveway.kerb + 2));
  // Lyngbyvej has a kerb all along the block.
  for (let z = -82; z < -24; z += 2) assert.ok(!open(-8.4, z), `a car could leave for Lyngbyvej at ${z}`);
});
