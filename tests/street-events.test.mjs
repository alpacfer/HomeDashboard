import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetEvents } from '../lib/street/events.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { traffic } from '../lib/street/model.ts';
import { choices } from '../lib/street/physics/cars/network.ts';
import { Road } from './helpers/road.mjs';

// Down Lyngbyvej, where z is how far it is to the first junction.
const south = choices.south[0].way(), along = (z) => z - south.z[0];

function car(z, speed = 10, x = 0) {
  return { kind: 'car', key: 'stream:1', angle: Math.PI / 2, x, z, width: 1.86, length: 4.24,
    style: 'reckless', ride: { speed, pitch: 0, roll: 0, distance: z, curvature: 0 } };
}

test('independent events overlap and can be sampled after sleep without replay', () => {
  const e = new StreetEvents();
  for (let i = 0; i <= 420; i++) e.update(i / 30, 47129);
  const resumed = new StreetEvents();
  resumed.update(14, 47129);
  assert.deepEqual(resumed, e);
  assert.ok(e.surge && e.cargo);
  const p = new StreetPhysics();
  const scene = traffic(14, [], false, 47129, 14000, p);
  assert.equal(scene.filter(a => a.kind === 'crate').length, 4);
  assert.ok(!traffic(196, [], false, 47129, 196000, p).some(a => a.kind === 'crate'));
});

test('a car knocks cargo away', () => {
  const p = new StreetPhysics();
  let crate;
  for (let i = 0; i <= 75; i++) {
    crate = { key: 'box', kind: 'crate', x: 0, z: 29, width: 0.86, length: 0.86, angle: 0 };
    p.step(i / 30, [car(i * 18 / 30, 18), crate]);
  }
  assert.ok(crate.z > 30);
});

test('a hard strike trips the local signal circuit and queued traffic moves until repairs', () => {
  const p = new StreetPhysics();
  const pole = { key: 'signal:1', kind: 'pole', circuit: 1, x: 0, z: 2, angle: 0, width: 0.18, length: 0.18 };
  p.events.update(0, 1);
  p.step(0, [car(0, 14), pole]);
  assert.ok(pole.broken && p.events.dark(1));
  // The lights are red, and out: up to the line, a look, and across.
  const road = new Road(), d = road.add(south, { at: along(-32), speed: 6 });
  road.time = 32;
  const crosses = (dark) => {
    road.physics.events.update(road.time, 1);
    if (dark) road.physics.events.tripBreaker(1, road.time);
    return road.run(14, (t) => { road.physics.events.update(t, 1); return d.at > along(8); });
  };
  assert.ok(crosses(true), `waits at ${(d.at + south.z[0]).toFixed(0)}`);
  for (let i = 3; i <= 50; i += 0.25) p.events.update(i, 1);
  assert.ok(!p.events.dark(1));
});
