import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetEvents, RISE } from '../lib/street/events.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { traffic } from '../lib/street/model.ts';

function car(z, speed = 10, x = 0) {
  return { kind: 'car', key: 'stream:1', angle: Math.PI / 2, x, z, width: 1.86, length: 4.24,
    style: 'reckless', ride: { speed, pitch: 0, roll: 0, distance: z, curvature: 0 } };
}

test('independent events overlap and can be sampled after sleep without replay', () => {
  const e = new StreetEvents();
  for (let i = 0; i <= 420; i++) e.update(i / 30, 47001);
  const resumed = new StreetEvents();
  resumed.update(14, 47001);
  assert.deepEqual(resumed, e);
  assert.equal(e.ramp, 1);
  assert.ok(e.surge && e.cargo);
  const p = new StreetPhysics();
  const scene = traffic(14, [], false, 47001, 14000, p);
  assert.equal(scene.filter(a => a.kind === 'crate').length, 4);
  assert.ok(scene.some(a => a.key === 'ramp'));
  assert.ok(!traffic(196, [], false, 47001, 196000, p).some(a => a.key === 'ramp'));
});

test('jump height depends on entry speed and path, gravity lands the car at every display cadence', () => {
  function run(rate, x, boost) {
    const p = new StreetPhysics();
    p.events.ramp = 1;
    p.events.surge = boost;
    let peak = 0, a;
    for (let i = 0; i <= rate * 5; i++) {
      a = car(i * 10 / rate, 10, x);
      p.step(i / rate, [a]);
      peak = Math.max(peak, a.lift);
    }
    assert.equal(a.lift, 0);
    return peak;
  }
  for (const rate of [15, 20, 30]) {
    const normal = run(rate, 0, false);
    assert.ok(normal > RISE);
    assert.ok(run(rate, 0, true) > normal + 0.7);
    assert.equal(run(rate, 3.5, true), 0);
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
  let waiting;
  for (let i = 1; i < 80; i++) {
    waiting = { ...car(-18, 0), key: 'stream:2' };
    p.events.update(i / 30, 1);
    p.step(i / 30, [waiting]);
  }
  assert.ok(waiting.z > -12);
  for (let i = 3; i <= 50; i += 0.25) p.events.update(i, 1);
  assert.ok(!p.events.dark(1));
});
