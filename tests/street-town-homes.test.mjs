import test from 'node:test';
import assert from 'node:assert/strict';
import { findHomes, lineOf } from '../scripts/build-homes.mjs';
import { land } from '../lib/street/land.ts';
import { planOf, CELL, sizes } from '../lib/street/town/details.ts';
import { DRIVE, homes, kerbOf } from '../lib/street/town/homes.ts';
import { parked, zebras } from '../lib/street/town/places.ts';
import { halfAt, nearest, roads, TRACK, WALK } from '../lib/street/town/roads.ts';

const whole = (steps) => {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
};
const from = (a, b, x, z) => {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
};

test('the table is what the map says today: npm run town:homes', () => {
  const found = findHomes();
  assert.equal(found.length, homes.length);
  assert.deepEqual(found.map(lineOf), homes.map(lineOf));
});

test('people live all along the way, and round the Lidl', () => {
  assert.ok(homes.length >= 20);
  for (const [road, least] of [['avenue', 10], ['allé', 3], ['north', 2], ['south', 1]]) assert.ok(homes.filter((o) => o.road.name === road).length >= least, road);
  assert.equal(new Set(homes.map((o) => o.house.x + ',' + o.house.z)).size, homes.length);
});

test('a drive begins right behind the pavement, goes away from the road, and holds a car', () => {
  for (const { index, road, at, side, drive } of homes) {
    const { d, off } = nearest(road, drive.x, drive.z), end = nearest(road, drive.x + drive.length * Math.cos(drive.angle), drive.z + drive.length * Math.sin(drive.angle));
    assert.ok(Math.abs(d - at) < 0.1 && Math.sign(off) === side, String(index));
    assert.ok(Math.abs(Math.abs(off) - halfAt(road, at) - TRACK - WALK) < 0.6, String(index));
    assert.ok(Math.abs(end.off) - Math.abs(off) > drive.length * 0.9 && drive.length > 5.3, String(index));
    const kerb = kerbOf(homes[index]);
    assert.ok(Math.hypot(kerb.x - drive.x, kerb.z - drive.z) < TRACK + WALK + 0.8);
    // And is not so steep that nobody would leave a car there.
    const up = land(drive.x + drive.length * Math.cos(drive.angle), drive.z + drive.length * Math.sin(drive.angle)) - land(drive.x, drive.z);
    assert.ok(Math.abs(up) / drive.length < 0.16, `${index}: ${up.toFixed(2)}`);
  }
});

test('one can walk from the pavement to every door, and nothing small stands in the way', () => {
  for (const { index, drive, door, walk } of homes) {
    assert.ok(walk.length >= 3, String(index));
    assert.ok(Math.hypot(walk[0].x - drive.x, walk[0].z - drive.z) < 1.5);
    // The last of it is straight in front of the door, clear of the steps.
    const last = walk.at(-1), dx = last.x - door.x, dz = last.z - door.z, out = dx * Math.cos(door.angle) + dz * Math.sin(door.angle);
    assert.ok(Math.abs(dz * Math.cos(door.angle) - dx * Math.sin(door.angle)) < 0.1 && out > 1.4 + door.foot && out < 3.6, `${index}: ${out.toFixed(2)}`);
    const items = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) items.push(...whole(planOf(Math.floor(door.x / CELL) + i, Math.floor(door.z / CELL) + j)));
    for (const o of items) if (o.kind !== 'tuft' && o.kind !== 'litter') {
      const r = Math.min(sizes[o.kind].w, sizes[o.kind].d) / 2;
      for (let i = 1; i < walk.length; i++) assert.ok(from(walk[i - 1], walk[i], o.x, o.z) > r + 0.25, `${index}: ${o.kind} on the way, ${from(walk[i - 1], walk[i], o.x, o.z).toFixed(2)}`);
      const c = Math.cos(drive.angle), s = Math.sin(drive.angle), t = (o.x - drive.x) * c + (o.z - drive.z) * s, off = (o.z - drive.z) * c - (o.x - drive.x) * s;
      assert.ok(t < 0 || t > drive.length || Math.abs(off) > DRIVE / 2, `${index}: ${o.kind} in the drive`);
    }
  }
});

test('nobody is parked across a drive that is used, and no zebra ends in one', () => {
  for (const { index, road, at, side } of homes) if (road === roads.avenue) {
    for (const o of parked) if (o.side === side) assert.ok(Math.abs(o.at - at) >= 7, String(index));
    for (const d of zebras) assert.ok(Math.abs(d - at) > 3.5, String(index));
  }
});
