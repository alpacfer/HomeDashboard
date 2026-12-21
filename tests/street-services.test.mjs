import test from 'node:test';
import assert from 'node:assert/strict';
import { Services } from '../lib/street-services.ts';
import { StreetPhysics } from '../lib/street-physics.ts';
import { interact, responders } from '../lib/street-model.ts';

function driver(speed, key = 'stream:1') {
  return { kind: 'car', key, x: 0, z: 0, angle: Math.PI / 2, paint: 4, length: 4.24, width: 1.86,
    ride: { speed, curvature: 0, roll: 0, pitch: 0, distance: 0 } };
}

test('police react to actual speeding, lose a departed target and clear stale dispatches on wake', () => {
  const fleet = new Services();
  fleet.prepare(0);
  fleet.update(0, [driver(10)]);
  assert.equal(fleet.calls.size, 0);
  fleet.prepare(0.2);
  fleet.update(0.2, [driver(22), driver(21, 'stream:2')]);
  assert.equal(fleet.calls.size, 1);
  const police = fleet.calls.get('police');
  assert.equal(police.target, 'stream:1');
  fleet.prepare(0.4);
  fleet.update(0.4, [police.unit]);
  assert.equal(police.phase, 'leave');
  fleet.prepare(100);
  assert.equal(fleet.calls.size, 0);
});

test('a rear siren changes a nearby driver’s response according to temperament', () => {
  for (const style of ['steady', 'reckless']) {
    const physics = new StreetPhysics();
    for (let i = 0; i < 10; i++) {
      const car = { ...driver(10), style, z: i / 2 };
      const patrol = { ...driver(10, 'patrol'), z: car.z - 14, service: 'police', urgent: true, pursuit: car.key };
      physics.step(i / 20, [car, patrol]);
      assert.equal(car.intent, style === 'steady' ? 'yield' : 'hurry');
    }
  }
});

test('simultaneous wrecks survive a missed dispatch and a clock gap without duplicate cars', () => {
  const fleet = new Services();
  fleet.prepare(0);
  fleet.update(0, []);
  fleet.prepare(0.03);
  const a = driver(0), b = { ...driver(0, 'branch:2'), z: 8 };
  fleet.update(0.03, [{ ...a, impactSpeed: 14 }, { ...b, impactSpeed: 11 }]);
  assert.equal(fleet.incidents.size, 2);
  fleet.prepare(0.25);
  fleet.update(0.25, []);
  assert.ok(fleet.calls.get('tow').wreck);
  fleet.prepare(81);
  const actors = [a];
  responders(fleet, 81, actors);
  for (const key of [a.key,b.key]) {
    const kept = actors.filter(o => o.key === key);
    assert.equal(kept.length, 1);
    assert.ok(kept[0].disabled);
  }
  fleet.update(81, actors);
  assert.ok([...fleet.incidents.values()].every(j => j.mechanic && !j.work));
});

test('a mechanic reaches the bumper, repairs on site and the same car drives away after its trip expires', () => {
  const fleet = new Services(), physics = new StreetPhysics();
  fleet.prepare(0);
  fleet.update(0, [{ ...driver(0), impactSpeed: 7.8 }]);
  const job = fleet.incidents.get('stream:1');
  let attended = false;
  for (let i = 1; i < 16 * 30; i++) {
    const t = i / 30;
    fleet.prepare(t);
    const actors = [];
    responders(fleet, t, actors);
    assert.ok(actors.includes(job.car));
    const bodies = interact(physics,t,actors,[]);
    fleet.update(t,bodies);
    if (job.work && job.car.disabled) {
      attended = true;
      assert.ok(Math.hypot(job.car.x-job.mechanic.x,job.car.z-job.mechanic.z) < 3.2);
    }
    if (t < 5) assert.ok(job.car.disabled);
  }
  assert.ok(attended);
  assert.ok(!job.car.disabled && job.car.z > 10);
  assert.equal(job.mechanic, undefined);
});

test('delayed traffic continues on the first frame after the scheduled trip ends', () => {
  const fleet = new Services();
  fleet.prepare(0);
  fleet.update(0, [driver(2)]);
  fleet.prepare(0.05);
  const actors = [];
  responders(fleet, 0.05, actors);
  assert.equal(actors.length, 1);
  assert.equal(actors[0].key, 'stream:1');
  assert.equal(actors[0].disabled, false);
  assert.equal(actors[0].ride.speed, 2);
});

test('expired cargo stays on the road until a lift reaches it and then rises out of view', () => {
  const fleet = new Services();
  const box = { key: 'cargo:1', kind: 'crate', x: 2, z: 4, angle: 0 };
  fleet.prepare(0);
  responders(fleet, 0, [box]);
  for (let i = 1; i <= 150; i++) {
    const actors = [];
    fleet.prepare(i / 10);
    responders(fleet, i / 10, actors);
    if (i < 30) assert.ok(actors.includes(box));
    if (i === 40) assert.ok(actors.some(a => a.x === 2 && a.z === 4 && a.y > 0.2 && a.y < 4));
    if (i === 150) assert.equal(actors.length, 0);
  }
});

test('medics reach a collision before the flatbed removes the actual wreck', () => {
  const fleet = new Services(), physics = new StreetPhysics();
  const crash = { a: 'stream:1', b: 'pole', time: 0, speed: 13, angle: 0, x: 0, z: 0 };
  fleet.prepare(0);
  fleet.update(0, [driver(0)], crash);
  assert.equal(fleet.calls.size, 2);
  let treated = false, collected = false;
  for (let i = 1; i < 35 * 15; i++) {
    const t = i / 15;
    fleet.prepare(t);
    const actors = [driver(0)];
    responders(fleet, t, actors);
    const bodies = interact(physics, t, actors, []);
    fleet.update(t, bodies, crash);
    const truck = fleet.calls.get('tow');
    const ambulance = fleet.calls.get('ambulance');
    if (ambulance?.work >= 3) treated = true;
    if (truck?.loaded !== undefined) {
      assert.ok(treated);
      assert.equal(truck.loaded, 4);
      if (collected) {
        assert.ok(!actors.some(a => a.key === crash.a));
        break;
      }
      collected = true;
    }
  }
  assert.ok(collected);
});
