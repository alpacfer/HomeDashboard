import test from 'node:test';
import assert from 'node:assert/strict';
import { Services } from '../lib/street/services.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { interact, responders } from '../lib/street/model.ts';
import { ashore } from '../lib/street/services/routes.ts';
import { CROSS, EAST, NORTH } from '../lib/street/traffic.ts';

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

test('a delayed driver backs out, passes a parked car and rejoins without help', () => {
  for (const hz of [15, 30]) {
    const fleet = new Services(), physics = new StreetPhysics();
    fleet.prepare(0);
    fleet.update(0, [driver(0)]);
    let reversed = false, passed = false, car;
    for (let i = 1; i <= 12 * hz; i++) {
      const t = i / hz;
      fleet.prepare(t);
      const actors = [{ ...driver(0, 'obstacle'), kind: 'parked', z: 6.8 }];
      responders(fleet, t, actors);
      fleet.update(t, interact(physics, t, actors, []));
      car = fleet.incidents.get('stream:1').car;
      reversed ||= car.intent === 'reverse' && car.ride.speed < -1;
      passed ||= car.intent === 'bypass' && car.x < -2.5 && car.z > 7;
      assert.equal(fleet.calls.size + fleet.pickups.size, 0);
    }
    assert.ok(reversed && passed && car.z > 20 && Math.abs(car.x) < 0.3);
    assert.equal(physics.impact, undefined);
  }
});

test('a mechanic pushes at the bonnet, stops for a pedestrian behind and lets the driver leave', () => {
  const fleet = new Services(), physics = new StreetPhysics();
  fleet.prepare(0);
  fleet.update(0, [driver(0)]);
  let pushed = false, stopped = false, job;
  for (let i = 1; i <= 28 * 30; i++) {
    const t = i / 30;
    fleet.prepare(t);
    const actors = t < 21 ? [
      { ...driver(0, 'block'), kind: 'parked', z: 6.8 },
      { ...driver(0, 'beside'), kind: 'parked', x: -3.5, z: 5 },
    ] : [];
    if (t >= 18 && t < 21) actors.push({ key: 'walker', kind: 'walker', x: 0, z: -3.9,
      width: 0.5, length: 0.45, angle: 0 });
    responders(fleet, t, actors);
    fleet.update(t, interact(physics, t, actors, []));
    job = fleet.incidents.get('stream:1');
    if (job.car.pushed) {
      assert.ok(Math.abs(job.mechanic.z - job.car.z - 2.67) < 0.4);
      pushed ||= job.car.ride.speed < -0.5;
      stopped ||= t > 18.5 && Math.abs(job.car.ride.speed) < 0.1;
    }
    assert.equal(fleet.pickups.size, 0);
  }
  assert.ok(pushed && stopped && job.car.z > 20 && !job.mechanic);
});

test('slow progress keeps a long queue on the ground, even after several minutes', () => {
  const fleet = new Services();
  fleet.prepare(0);
  fleet.update(0, [driver(0.1)]);
  fleet.prepare(0.2);
  fleet.reconcile([]);
  const { car } = fleet.incidents.get('stream:1');
  for (let i = 1; i <= 1000; i++) {
    const t = 0.2 + i / 5;
    fleet.prepare(t);
    car.z = 0.1 * t;
    fleet.update(t, [car]);
    assert.equal(fleet.calls.size + fleet.pickups.size, 0);
    assert.ok(!car.disabled && !car.pushed);
  }
});

test('a flatbed approaches a two-way road from the clear end', () => {
  const fleet = new Services();
  fleet.prepare(0);
  const wreck = { ...driver(0), angle: 0, x: 30, z: NORTH + 1.75, impactSpeed: 12 };
  fleet.update(0, [wreck, { ...driver(0, 'queue'), angle: 0, x: 19, z: NORTH + 1.75 }]);
  const truck = fleet.calls.get('tow');
  assert.equal(truck.dir, -1);
  assert.ok(truck.unit.x > wreck.x);
});

test('only the head of a motionless queue gets a tow attempt and eventual extraction', () => {
  const fleet = new Services();
  const front = driver(0), behind = { ...driver(0, 'stream:2'), z: -6 };
  fleet.prepare(0);
  fleet.update(0, [front, behind]);
  fleet.prepare(0.1);
  fleet.reconcile([]);
  const cars = [...fleet.incidents.values()].map(job => job.car);
  // Hold the truck outside the scene to simulate an unreachable crash.
  for (let i = 1; i <= 610; i++) {
    const t = i / 5;
    fleet.prepare(t);
    cars[0].z = 0;
    cars[1].z = -6;
    fleet.update(t, cars);
    if (t === 40) assert.equal(fleet.calls.get('tow')?.wreck, cars[0]);
    if (t <= 120) assert.equal(fleet.pickups.size, 0);
  }
  assert.deepEqual([...fleet.pickups.keys()], [front.key]);
  assert.ok(!cars[1].disabled);
});

test('a worker reaches loose cargo before carrying it back to the kerb', () => {
  const fleet = new Services();
  const box = { key: 'cargo:1', kind: 'crate', x: -3, z: 4, angle: 0 };
  fleet.prepare(0);
  responders(fleet, 0, [box]);
  for (let i = 1; i <= 200; i++) {
    const actors = [];
    fleet.prepare(i / 10);
    responders(fleet, i / 10, actors);
    if (i < 35) assert.ok(actors.includes(box));
    if (i === 70) {
      assert.ok(actors.some(a => a.key === 'porter:cargo:1'));
      assert.ok(actors.some(a => a.x < 0 && a.z === 4 && a.y > 0.6 && a.y < 1));
    }
    assert.equal(fleet.pickups.size, 0);
    if (i === 200) assert.equal(actors.length, 0);
  }
});

test('an unreachable crate gets a lift only after the ground crew fails to reach it', () => {
  const fleet = new Services();
  const box = { key: 'cargo:1', kind: 'crate', x: 0, z: 4, angle: 0 };
  fleet.prepare(0);
  fleet.clearProp(box, 0);
  for (let i = 1; i <= 600; i++) {
    fleet.prepare(i / 10);
    fleet.cleanup.get(box.key).worker.x = -10;
    assert.equal(fleet.pickups.size, 0);
  }
  fleet.prepare(60.1);
  assert.equal(fleet.pickups.get(box.key).load, box);
  assert.equal(fleet.cleanup.size, 0);
});

test('a blocked road diverts new traffic only and reopens when the queue clears', () => {
  const fleet = new Services();
  const old = driver(5, 'stream:old'), arrival = driver(5, 'stream:new');
  fleet.prepare(0);
  fleet.update(0, [old, ...[0, 7, 14].map(z => ({ ...driver(0, 'wreck:' + z), z, impactSpeed: 8 }))]);
  fleet.prepare(0.1);
  const actors = [old, arrival];
  responders(fleet, 0.1, actors);
  assert.ok(actors.includes(old) && !actors.includes(arrival));
  fleet.incidents.clear();
  fleet.prepare(0.3);
  fleet.update(0.3, [old]);
  const next = driver(5, 'stream:next');
  const reopened = [old, arrival, next];
  responders(fleet, 0.3, reopened);
  assert.deepEqual(reopened, [old, next]);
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

test('an ambulance does not wait for ever for a medic who cannot get back to it', () => {
  const fleet = new Services();
  const crash = { a: 'stream:1', b: 'pole', time: 0, speed: 13, angle: 0, x: 0, z: 0 };
  fleet.prepare(0);
  fleet.update(0, [driver(0)], crash);
  const call = fleet.calls.get('ambulance');
  let returning = 0, left = 0;
  for (let i = 1; i < 5 * 150 && !left; i++) {
    const t = i / 5;
    fleet.prepare(t);
    // Beside the patient from the start, and the medic behind a row of cars.
    if (call.phase === 'respond') {
      Object.assign(call.unit, { x: call.point.x, z: call.point.z - 7 });
      call.unit.ride.speed = 0;
    }
    if (call.medic) Object.assign(call.medic, { x: call.point.x + 12, z: call.point.z });
    fleet.update(t, [driver(0), call.unit]);
    if (call.returning && !returning) returning = t;
    if (call.phase === 'leave') left = t;
  }
  assert.ok(returning > 50 && returning < 60, 'returning at ' + returning);
  assert.ok(left > returning + 20 && left < 100, 'left at ' + left);
});

test('the lift comes more often when many wait for it, and for a unit that blocks the road first', () => {
  // `count` drivers far apart, each at the head of a queue and none of them able to leave.
  const lifts = (count, unit) => {
    const fleet = new Services(), crash = { a: 'stream:1', b: 'pole', time: 0, speed: 13, angle: 0, x: 0, z: 0 };
    fleet.prepare(0);
    fleet.update(0, [driver(0)], unit ? crash : undefined);
    const call = fleet.calls.get('ambulance');
    fleet.prepare(0.1);
    fleet.update(0.1, Array.from({ length: count }, (_, i) => ({ ...driver(0, 'stream:' + (10 + i)), z: -110 + i * 11 })));
    fleet.prepare(0.2);
    fleet.reconcile([]);
    if (unit) call.phase = 'leave';
    const held = [...fleet.incidents.values()].filter((job) => job.car.key !== crash.a), places = held.map(({ car }) => car.z);
    assert.equal(held.length, count);
    const lifted = [], recover = fleet.recover.bind(fleet);
    let t = 0;
    fleet.recover = (load, ...rest) => {
      lifted.push([load.key, Math.round(t)]);
      return recover(load, ...rest);
    };
    for (let i = 2; i < 5 * 215; i++) {
      t = i / 5;
      fleet.prepare(t);
      held.forEach(({ car }, k) => Object.assign(car, { x: 0, z: places[k] }));
      if (unit) Object.assign(call.unit, { x: 0, z: 90 }).ride.speed = 0;
      fleet.update(t, [...held.map(({ car }) => car), ...(unit ? [call.unit] : [])]);
    }
    return { lifted, key: call?.key };
  };
  const times = (list) => list.map(([, at]) => at), gaps = (list) => times(list).slice(1).map((at, i) => at - times(list)[i]);
  // Two in need: the pace of an ordinary day.
  const calm = lifts(2, false).lifted;
  assert.equal(calm.length, 2);
  assert.ok(gaps(calm)[0] >= 30, gaps(calm).join(' '));
  const { lifted, key } = lifts(16, true);
  assert.ok(lifted.length > 10, lifted.length + ' lifted');
  assert.ok(Math.min(...gaps(lifted)) >= 6, gaps(lifted).join(' '));
  const turn = lifted.findIndex(([name]) => name === key);
  assert.ok(turn > 0 && lifted[turn][1] <= 158, 'the unit at ' + lifted[turn]?.[1]);
  assert.ok(lifted.length > turn + 3, 'nobody else was waiting');
});

test('a flatbed follows the car it was sent for when that is hit again, and goes home when it is gone', () => {
  for (const gone of [false, true]) {
    const fleet = new Services();
    fleet.prepare(0);
    fleet.update(0, [driver(0)]);
    fleet.prepare(0.1);
    fleet.reconcile([]);
    const [first] = [...fleet.incidents.values()].map((job) => job.car);
    let t = 0.1;
    const run = (seconds, more = {}) => {
      for (const end = t + seconds; t < end;) {
        fleet.prepare((t += 0.2));
        const job = fleet.incidents.get(first.key);
        if (job) Object.assign(job.car, { x: 0, z: 0 });
        fleet.update(t, [...(job ? [{ ...job.car, ...more }] : []), ...(fleet.calls.has('tow') ? [fleet.calls.get('tow').unit] : [])]);
      }
    };
    run(37);
    const truck = fleet.calls.get('tow');
    assert.equal(truck.wreck, first);
    if (gone) fleet.incidents.delete(first.key);
    else run(0.1, { impactSpeed: 12 });
    run(0.5);
    const job = fleet.incidents.get(first.key);
    if (gone) assert.equal(truck.phase, 'leave');
    else assert.notEqual(job.car, first);
    assert.equal(truck.wreck, job?.car);
  }
});

test('a car whose way ends behind a parked one is not taken for a queue for ever', () => {
  const fleet = new Services();
  const front = { ...driver(0, 'pizza-parked'), z: 5.6 }, stuck = driver(0);
  fleet.prepare(0);
  fleet.update(0, [front, stuck]);
  fleet.prepare(0.1);
  fleet.reconcile([]);
  const { car } = fleet.incidents.get(stuck.key);
  let freed;
  for (let i = 1; i < 5 * 240 && !freed; i++) {
    const t = i / 5;
    fleet.prepare(t);
    car.z = 0;
    fleet.update(t, [front, car]);
    if (fleet.pickups.has(car.key) || fleet.calls.get('tow')?.wreck === car) freed = t;
  }
  assert.ok(freed > 14, 'freed at ' + freed);
});

test('a mechanic never steps out over the motorway', () => {
  const off = ashore({ x: 24, z: 24 * Math.tan(CROSS) + 16, angle: 1 });
  assert.ok(Math.abs(off.z - off.x * Math.tan(CROSS)) * Math.cos(CROSS) < 8.9);
  assert.ok(Math.abs(ashore({ x: 24, z: NORTH - 12, angle: 0 }).z - NORTH) < 6.6);
  assert.deepEqual(ashore({ x: EAST + 9, z: 3, angle: 0 }), { x: EAST + 9, z: 3, angle: 0 });
});

test('a truck that rocks back and forth in a jam is lifted out in the end', () => {
  const fleet = new Services();
  let t = 0.25;
  fleet.prepare(0);
  fleet.update(0, [{ ...driver(0), impactSpeed: 14 }]);
  fleet.prepare(t);
  fleet.update(t, []);
  const call = fleet.calls.get('tow'), { x, z } = call.unit;
  call.phase = 'leave';
  const since = t;
  for (let i = 0; !fleet.pickups.size && t < since + 240; i++) {
    // Half a metre forwards, and half a metre back.
    const sway = 0.5 * Math.sin(i / 3);
    Object.assign(call.unit, { x: x + Math.cos(call.unit.angle) * sway, z: z + Math.sin(call.unit.angle) * sway });
    call.unit.ride.speed = 1.5 * Math.cos(i / 3);
    fleet.prepare((t += 0.2));
    fleet.update(t, [call.unit]);
  }
  assert.ok(fleet.pickups.has(call.key), 'still there after ' + (t - since) + ' s');
});
