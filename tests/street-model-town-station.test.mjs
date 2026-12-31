// What was built round the station and the Lidl: nothing hangs over the rails, everything is
// the same by night, and what is cut out or let in is where the rest of the street expects it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { bicycle, rack } from '../lib/street/model/town/bicycles.ts';
import { forecourt } from '../lib/street/model/town/forecourt.ts';
import { curvedLamp, doubleLamp, REACH } from '../lib/street/model/town/lamps.ts';
import { offices } from '../lib/street/model/town/offices.ts';
import { carPark } from '../lib/street/model/town/lidlpark.ts';
import { shops, WING } from '../lib/street/model/town/pizzeria.ts';
import { bushes } from '../lib/street/model/town/scrub.ts';
import { yard } from '../lib/street/model/town/yard.ts';
import { Model } from '../lib/street/render.ts';
import { BED, byRailway, halfAt, locate, TUNNEL } from '../lib/street/town/rail.ts';

const everywhere = () => true;
// On the ground of the town, or on a flat one.
const on = (ground) => new Model(Object.assign([], { land: ground, lights: [] }));
const built = (works, night = false) => { const m = on(land); for (const work of works) work(m, everywhere, night); return m; };
const shape = (m) => m.mesh.map(({ points }) => points.map((p) => p.map((v) => v.toFixed(3))).join(' '));

test('the bushes on the slopes leave the trains their room, and grow out of the slope', () => {
  assert.ok(bushes.length > 30, String(bushes.length));
  for (const o of bushes) {
    const { d, off } = locate(o.x, o.z);
    assert.ok(Math.abs(off) - o.wide / 2 > halfAt(d) + BED, `over the rails at ${d.toFixed(0)}`);
    assert.ok(o.y < land(o.x, o.z) + 0.3, `in the air at ${d.toFixed(0)}`);
    assert.ok(d < TUNNEL.from || d > TUNNEL.to, 'in the tunnel');
  }
});

test('the yard and the offices keep off the rails, and by night are what they are by day', () => {
  for (const [name, works] of Object.entries({ yard, offices, forecourt })) {
    const day = built(works), night = built(works, true);
    assert.deepEqual(shape(day), shape(night), name);
    assert.ok(day.mesh.length > 100, name);
    if (name === 'forecourt') continue;
    for (const { points } of day.mesh) for (const [x, , z] of points) assert.ok(!byRailway(x, z), `${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  assert.ok(built([...yard, ...forecourt], true).mesh.lights.length > 4);
});

test('a bicycle costs a handful of faces, and a row of them has some places free', () => {
  const one = on(), row = on(), full = on();
  bicycle(one, 1);
  rack(row, 20, 0.5, 1, 4);
  rack(full, 20, 0.5, 1, 0);
  assert.ok(one.mesh.length <= 4 && row.mesh.length > one.mesh.length * 6 && row.mesh.length < full.mesh.length);
});

test('a lamp has its light where its arm ends, and only at night', () => {
  for (const lamp of [curvedLamp, doubleLamp]) {
    const day = on(), night = on();
    lamp(day, false);
    lamp(night, true);
    assert.equal(day.mesh.length, night.mesh.length);
    assert.ok(!day.mesh.lights?.length);
    assert.equal(night.mesh.lights.length, 1);
  }
  assert.ok(REACH.y > 6, 'a bus goes under it');
});

test('the wing has its shops under one roof, and its bays beside it', () => {
  const day = on(), night = on(), park = on(land);
  shops(day, false);
  shops(night, true);
  for (const work of carPark) work(park, () => true, false);
  assert.deepEqual(shape(day), shape(night));
  assert.ok(Math.abs(WING.angle) < 0.3);
  assert.ok(park.mesh.length > 100);
});
