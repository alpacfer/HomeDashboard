// What one knows the way to the Lidl by, and what is round the back of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { away } from '../lib/street/people/ground.ts';
import { townBlocks } from '../lib/street/people/town/blocks.ts';
import { townNodes, townPieces } from '../lib/street/people/town/net.ts';
import { dalstroget } from '../lib/street/model/town/dalstroget.ts';
import { carPark, parkedIn } from '../lib/street/model/town/lidlpark.ts';
import { lidlBays } from '../lib/street/town/carpark.ts';
import { bumps, nursery, pitch, waiting } from '../lib/street/town/dalstroget.ts';
import { LIDL } from '../lib/street/town/places.ts';
import { halfAt, nearest, roads } from '../lib/street/town/roads.ts';
import { wayside } from '../lib/street/town/wayside.ts';

const inside = (list, x, z) => list.reduce((odd, [a, b], i) => {
  const [c, d] = list[(i + 1) % list.length];
  return b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a ? !odd : odd;
}, false);

test('the trees along the way stand beside the roads and the footpaths', () => {
  assert.ok(wayside.length > 60);
  for (const { x, z } of wayside) {
    for (const road of Object.values(roads)) {
      const { d, off } = nearest(road, x, z);
      if (d > 1 && d < road.length - 1) assert.ok(Math.abs(off) > halfAt(road, d), `in ${road.name} at ${d.toFixed(0)}`);
    }
    for (const { from, to } of townPieces) {
      const a = townNodes[from], b = townNodes[to], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      assert.ok(Math.hypot(a.x + t * dx - x, a.z + t * dz - z) > 0.4, `on a footpath at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
});

test('nothing at the back of the shop stands in the shop, nor one car in another', () => {
  for (const o of [...bumps, ...nursery, pitch, ...waiting]) assert.ok(!inside(LIDL, o.x, o.z), `${o.x}, ${o.z}`);
  const box = ({ x, z, angle }) => ({ x, z, length: 2.1, width: 0.85, c: Math.cos(angle), s: Math.sin(angle) });
  waiting.forEach((car, i) => waiting.slice(i + 1).forEach((other) => assert.ok(away(box(car), other.x, other.z) > 0.5, `${car.x}, ${car.z}`)));
  assert.ok(townBlocks.length > waiting.length);
});

test('it is built in steps, and the cars of the car park are those in its bays', () => {
  assert.ok(dalstroget.length > 1 && carPark.length > 1);
  assert.equal(parkedIn(() => true).length, lidlBays.filter((o) => o.make !== undefined).length);
  assert.equal(parkedIn(() => false).length, 0);
});
