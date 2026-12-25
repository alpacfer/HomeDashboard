import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE, land } from '../lib/street/land.ts';
import { along, floor, halfAt, LANE, nearest, NEXT, roads, TRACK, WALK } from '../lib/street/town.ts';
import { offLane } from '../lib/street/weather/lanes.ts';
import { kept } from '../lib/street/weather/maps.ts';
import { ROAD, PAVEMENT } from '../lib/street/weather.ts';

const spot = new Float64Array(4);
const off = (x, z) => {
  spot[0] = x;
  spot[1] = z;
  return offLane(spot);
};

test('the lanes of the town are where the cars drive, bends and all', () => {
  for (const road of Object.values(roads)) for (let d = 24; d < road.length - 24; d += 7.3) for (const side of [-1, 1]) {
    const { x, z } = along(road, d, side * LANE), { x: u, z: v } = along(road, d, side * (LANE + 1.2));
    assert.ok(off(x, z) < 0.12, `${road.name} at ${d}: ${off(x, z).toFixed(2)} from the lane`);
    if (halfAt(road, d) < 6.5) assert.ok(Math.abs(off(u, v) - 1.2) < 0.15, `${road.name} at ${d}: ${off(u, v).toFixed(2)}, not 1.2`);
  }
  // Where there are two each way, the outer one as well.
  const wide = along(roads.bridge, 40, LANE + NEXT);
  assert.ok(halfAt(roads.bridge, 40) > 7 && off(wide.x, wide.z) < 0.15);
  // In the gardens, and outside of the world, nobody drives.
  for (const [x, z] of [[-400, -250], [-5000, 0], [500, 9000]]) assert.ok(off(x, z) > 20);
});

test('wheels keep the snow off the lanes of the town, but not off the rest of the road', () => {
  const share = (x, z, surface = ROAD) => kept(surface, x, z, 0, 0, 0.5);
  for (const d of [60, 180, 330, 560]) {
    // A wheel is 0.76 m from the middle of the lane.
    const wheel = along(roads.avenue, d, LANE + 0.76), middle = along(roads.avenue, d, 0.02);
    assert.ok(share(wheel.x, wheel.z) < 0.35 && share(middle.x, middle.z) > 0.9, `${d}: ${share(wheel.x, wheel.z)}, ${share(middle.x, middle.z)}`);
    assert.equal(share(wheel.x, wheel.z, PAVEMENT), 1);
  }
  // They begin little by little, since at the edge the square has none.
  const start = along(roads.avenue, 1, LANE + 0.76);
  assert.ok(start.x < EDGE + 0.5 && share(start.x, start.z) > 0.85);
});

test('the floor of the town is that of its roads', () => {
  for (const d of [80, 300, 700]) {
    const road = roads.avenue, half = halfAt(road, d), walk = along(road, d, half + TRACK + WALK / 2), lane = along(road, d, LANE);
    assert.ok(floor(walk.x, walk.z) > floor(lane.x, lane.z) && floor(lane.x, lane.z) >= 0);
    assert.ok(Math.abs(nearest(road, lane.x, lane.z).off - LANE) < 0.1 && Number.isFinite(land(lane.x, lane.z)));
  }
});
