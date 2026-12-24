import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetEvents, RISE } from '../lib/street/events.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { traffic } from '../lib/street/model.ts';
import { choices } from '../lib/street/physics/cars/network.ts';
import { LANE } from '../lib/street/physics/cars/ways.ts';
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
  assert.equal(e.ramp, 1);
  assert.ok(e.surge && e.cargo);
  const p = new StreetPhysics();
  const scene = traffic(14, [], false, 47129, 14000, p);
  assert.equal(scene.filter(a => a.kind === 'crate').length, 4);
  assert.ok(scene.some(a => a.key === 'ramp'));
  assert.ok(!traffic(196, [], false, 47129, 196000, p).some(a => a.key === 'ramp'));
});

test('jump height depends on entry speed and path, gravity lands the car at every display cadence', () => {
  function run(rate, lane, speed) {
    const road = new Road(), { events } = road.physics;
    road.hz = rate;
    events.ramp = 1;
    const d = road.add(south, { at: along(4), speed, lane, mood: { nerve: 0.95, eager: 1, think: 1e9 } });
    let peak = 0;
    road.run(6, () => { peak = Math.max(peak, d.state.lift); });
    assert.equal(d.state.lift, 0);
    assert.ok(d.speed > 5 && d.at > along(40), 'and it drives on');
    return peak;
  }
  for (const rate of [15, 20, 30]) {
    const normal = run(rate, 0, 9);
    assert.ok(normal > RISE);
    assert.ok(run(rate, 0, 14) > normal + 0.25);
    assert.equal(run(rate, LANE, 14), 0);
  }
});

test('a car knocks cargo away and an airborne car can clear the same cargo', () => {
  for (const ramp of [0, 1]) {
    const p = new StreetPhysics();
    p.events.ramp = ramp;
    let crate;
    for (let i = 0; i <= 75; i++) {
      crate = { key: 'box', kind: 'crate', x: 0, z: 29, width: 0.86, length: 0.86, angle: 0 };
      p.step(i / 30, [car(i * 18 / 30, 18), crate]);
    }
    if (ramp) assert.equal(crate.z, 29);
    else assert.ok(crate.z > 30);
  }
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
