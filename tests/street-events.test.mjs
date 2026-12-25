import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetEvents, originX, originZ, spill } from '../lib/street/events.ts';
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

test('the load comes off the lorry where nobody drives, and never onto somebody or right before them', () => {
  // The first load of this street, and on which side of it.
  const plain = new StreetEvents();
  let t = 0;
  while (!plain.cargo) plain.update((t += 0.5), 1);
  const side = plain.cargo, from = spill.from(side);
  const at = (z, speed, kind = 'car', x = 0) => ({ kind, x: originX(side) - side * x, z: originZ(side) + side * z, angle: 0, vx: 0, vz: side * speed });
  const falls = (...road) => {
    const e = new StreetEvents();
    for (let s = 0; s <= t; s += 0.5) e.update(s, 1, road);
    return e;
  };
  assert.equal(falls().cargo, side);
  for (const [who, what] of [[at(from + 2, 9), 'under it'], [at(from - 20, 12), 'driving up to it'], [at(from - 6, 0), 'standing before it'], [at(from + 3, 4, 'bike', 6), 'a cyclist']])
    assert.equal(falls(who).cargo, 0, what);
  for (const [who, what] of [[at(from + 30, 9), 'past it'], [at(from - 70, 12), 'far away'], [at(from + 2, 0, 'walker'), 'on foot'], [at(from + 2, 9, 'car', 30), 'in another street']])
    assert.equal(falls(who).cargo, side, what);
  // Once it is down it stays, whoever comes along, and it does fall as soon as the road is clear.
  const e = falls(at(from + 2, 9));
  e.update(t + 1, 1, []);
  assert.equal(e.cargo, side);
  e.update(t + 1.5, 1, [at(from + 2, 9)]);
  assert.equal(e.cargo, side);
});
