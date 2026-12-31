import test from 'node:test';
import assert from 'node:assert/strict';
import { asphalt, clipped, DEEP, lamps, lidlBays, PITCH, racks, round, stand, wayIn, wayOut } from '../lib/street/town/carpark.ts';
import { floor } from '../lib/street/town/crossings.ts';
import { lidl, LIDL } from '../lib/street/town/places.ts';
import { crossings } from '../lib/street/town/roads.ts';

const within = (list, x, z) => {
  let signs = 0;
  for (const [i, [a, b]] of list.entries()) {
    const [c, d] = list[(i + 1) % list.length];
    signs += Math.sign((c - a) * (z - b) - (d - b) * (x - a));
  }
  return Math.abs(signs) === list.length;
};
const paved = (x, z) => asphalt.some((piece) => within(piece, x, z));
const inBay = (o, x, z, room = 0) => Math.abs(x - o.x) < DEEP / 2 + room && Math.abs(z - o.z) < PITCH / 2 + room;

test('many stand there, and there is room for whoever comes: most bays are free, and all are on the asphalt', () => {
  const taken = lidlBays.filter((o) => o.make !== undefined);
  assert.ok(taken.length >= 4 && taken.length < lidlBays.length * 0.45, `${taken.length} of ${lidlBays.length}`);
  for (const o of lidlBays) assert.ok(paved(o.x, o.z), `${o.x},${o.z}`);
});

test('one drives in and out at the low kerb, on the right, and across from the crossing', () => {
  const middle = crossings.lidl;
  for (const [o, way] of [[wayIn, 1], [wayOut, -1]]) {
    const dx = o.x - middle.x, dz = o.z - middle.z;
    assert.ok(way * (dx * Math.cos(o.angle) + dz * Math.sin(o.angle)) > 0, 'away from the crossing on the way in, towards it on the way out');
    assert.ok(floor(o.x, o.z) < 0.08, `a kerb of ${floor(o.x, o.z)}`);
  }
  // Who comes in has those who go out on their left.
  assert.ok((wayOut.z - wayIn.z) * Math.cos(wayIn.angle) - (wayOut.x - wayIn.x) * Math.sin(wayIn.angle) < -2.5);
});

test('the way round it is clear of the bays, the lamps and the hedges, and a car can take it', () => {
  const corners = [[wayIn.x, wayIn.z], ...round, [wayOut.x, wayOut.z]], legs = [...corners.slice(1).map((b, i) => [corners[i], b]), [round.at(-1), round[0]]];
  for (const [[ax, az], [bx, bz]] of legs) {
    const far = Math.hypot(bx - ax, bz - az);
    for (let d = 0.5; d < far; d += 0.5) {
      const x = ax + ((bx - ax) * d) / far, z = az + ((bz - az) * d) / far;
      assert.ok(paved(x, z), `off the asphalt at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      for (const o of lidlBays) assert.ok(!inBay(o, x, z, 1), `in a bay at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      for (const [u, v] of lamps) assert.ok(Math.hypot(u - x, v - z) > 1.4, `a lamp at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      for (const o of clipped) assert.ok(Math.abs(x - o.x) > o.w / 2 + 1.2 || Math.abs(z - o.z) > o.d / 2 + 1.2, `a hedge at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
});

test('the stand for bicycles has places left, near the door and not in the way', () => {
  assert.equal(racks.length, stand.count);
  assert.ok(racks.filter((o) => !o.stays).length >= 4);
  for (const o of racks) {
    assert.ok(Math.hypot(o.x - lidl.door.x, o.z - lidl.door.z) < 18);
    assert.ok(!paved(o.x, o.z));
    for (const [x, z] of LIDL) assert.ok(Math.hypot(o.x - x, o.z - z) > 1);
  }
});
