import test from 'node:test';
import assert from 'node:assert/strict';
import { visitors, errand, shopsAfterFuel } from '../lib/street/drives.ts';
import { bayZ, driveway, lanes, lot, parkingBay } from '../lib/street/plan/lot.ts';
import { stations, overlaps } from '../lib/street/plan.ts';
import { CROSS, roadPose, cyclist, SIGNAL_OFFSET } from '../lib/street/traffic.ts';

function car(name, t, n = 0) {
  return visitors(t + n * 60).find((v) => v.minute === n && v.destination === name);
}

test('each visitor arrives by road, stops and returns to the road in the same car', () => {
  for (const [name, start, arrival, end] of [
    ['parking', 0, 34, 115],
    ['circle', 0, 31, 86],
    ['shell', 13, 59, 107],
  ]) {
    const parked = car(name, arrival);
    assert.deepEqual(parked, car(name, arrival + 6));
    let p = car(name, start);
    assert.ok(Math.hypot(p.x, p.z) > 255);
    for (let i = 1; i <= (end - start) * 15; i++) {
      const q = car(name, start + i / 15);
      assert.equal(q.paint, parked.paint);
      // The limit on Lyngbyvej is 50 km/h.
      assert.ok(Math.hypot(q.x - p.x, q.z - p.z) * 15 < 50 / 3.6);
      assert.ok(Math.cos(q.angle - p.angle) > 0.996);
      p = q;
    }
    assert.ok(Math.hypot(p.x, p.z) > 255);
    assert.equal(car(name, end + 1), undefined);
  }
});
test('parking alternates empty bays, reverses and clears parked neighbours and the cycle track', () => {
  for (const n of [0, 1]) {
    assert.equal(car('parking', 40, n).x, parkingBay(n ? 8 : 4));
    assert.ok(car('parking', 50, n).z < car('parking', 49, n).z);
    assert.ok(car('parking', 50, n).angle > 1.5);
    for (let i = 14 * 15; i < 82 * 15; i++) {
      const t = i / 15,
        p = car('parking', t, n);
      const box = [p.x, p.z, 4.2, 1.8, p.angle];
      assert.ok(Math.cos(p.angle - car('parking', t + 1 / 15, n).angle) > 0.996);
      for (let j = 0; j < 11; j++)
        if (j % 4) assert.ok(!overlaps(box, [parkingBay(j), bayZ, 4.2, 1.8, Math.PI / 2], 0.03));
      for (const clock of [t, t + 60])
        for (let rank = 0; rank < 3; rank++) {
          const rider = cyclist(clock + SIGNAL_OFFSET, 1, false, rank);
          assert.ok(!overlaps(box, [rider.x, rider.z, 1.8, 0.6, rider.angle], 0), 'rider at ' + t);
        }
    }
  }
});
test('the car park is entered and left by its driveway in Kongelysvej, never from Lyngbyvej', () => {
  for (const n of [0, 1]) {
    let entered = 0, left = 0, last;
    for (let i = 14 * 15; i < 82 * 15; i++) {
      const p = car('parking', i / 15, n), inside = p.z > driveway.kerb && p.x < lot.east;
      if (inside !== last && last !== undefined) {
        assert.ok(p.x > driveway.west + 0.9 && p.x < driveway.east - 0.9, 'over the kerb at ' + p.x);
        if (inside) entered++;
        else left++;
      }
      last = inside;
    }
    assert.deepEqual([entered, left], [1, 1]);
    // It waits for the light on the right-hand side of the street.
    assert.ok(Math.abs(car('parking', 73, n).z - lanes.out) < 0.3);
  }
});
test('both forecourt routes clear the pump islands, shop walls and the price signs', () => {
  for (const [i, name] of ['circle', 'shell'].entries()) {
    const s = stations[i],
      direction = i ? -1 : 1;
    const middle = [s.x + direction * s.forecourt[0], s.z + direction * s.forecourt[1]];
    const c = roadPose(...middle);
    const parked = car(name, i ? 66 : 34);
    assert.ok(Math.hypot(parked.x - c.x, parked.z - c.z) < 5.5);
    for (let k = 0; k < 107 * 10; k++) {
      const p = car(name, k / 10);
      if (!p) continue;
      const box = [p.x, p.z, 4.2, 1.8, p.angle];
      for (const side of [-1, 1]) {
        const d = side * s.canopy * 0.31;
        const pump = roadPose(middle[0] + (i ? 0 : d), middle[1] + (i ? d : 0));
        assert.ok(!overlaps(box, [pump.x, pump.z, 1.54, 4.8, CROSS + (i * Math.PI) / 2], 0.03));
      }
      const shop = roadPose(s.x, s.z - (direction * s.depth) / 2),
        sign = roadPose(s.x + direction * s.sign[0], s.z + direction * s.sign[1]);
      assert.ok(!overlaps(box, [shop.x, shop.z, s.width, s.depth, CROSS], 0.1));
      assert.ok(!overlaps(box, [sign.x, sign.z, 2.7, 0.64, CROSS], 0.05));
      // Over the cycle track of Kildegårdsvej only when nobody is on it.
      for (const clock of [k / 10, k / 10 + 60])
        for (let rank = 0; rank < 3; rank++) {
          const rider = cyclist(clock + SIGNAL_OFFSET, i ? 1 : -1, true, rank);
          assert.ok(!overlaps(box, [rider.x, rider.z, 1.8, 0.6, rider.angle], 0), name + ' meets a rider at ' + k / 10);
        }
    }
  }
});

test('owners get out and back into the same stationary car, with the hose removed before departure', () => {
  const actions = new Set();
  for (const name of ['parking', 'circle', 'shell']) {
    for (let n = 0; n < 6; n++) {
      const outfits = new Set();
      let parked,
        opened = false,
        inside = false,
        fuel = false,
        returned = false;
      for (let frame = 0; frame < 105 * 15; frame++) {
        const t = frame / 15,
          vehicle = car(name, t, n);
        if (!vehicle) continue;
        const stop = errand(vehicle, t + n * 60);
        if (stop.driver || stop.door || stop.fuel) {
          parked ??= vehicle;
          assert.deepEqual(vehicle, parked);
        }
        if (stop.door > 0.6) opened = true;
        if (stop.fuel) {
          assert.equal(stop.driver.step, 10);
          fuel = true;
        }
        if (stop.opening > 0.9 && !stop.driver) inside = true;
        if (stop.driver) {
          assert.ok(opened);
          if (inside) returned = true;
          outfits.add(stop.driver.paint);
          if (name === 'shell' && inside) assert.ok(stop.driver.step >= 11);
        }
        if (parked && Math.hypot(vehicle.x - parked.x, vehicle.z - parked.z) > 1) {
          assert.ok(!stop.door && !stop.driver && !stop.fuel);
        }
      }
      assert.equal(outfits.size, 1);
      assert.equal(fuel, name !== 'parking');
      assert.equal(inside, name === 'parking' || (name === 'shell' && shopsAfterFuel(n, 0)));
      assert.equal(returned, inside);
      if (name === 'shell') actions.add(inside);
    }
  }
  assert.equal(actions.size, 2);
});
test('drivers vary approach and departure while preserving the same destination', () => {
  for (const [name, approach, stop, exit] of [
    ['parking', 23, 38, 51],
    ['circle', 23, 34, 41],
    ['shell', 50, 70, 84],
  ]) {
    const sample = (t, seed) => visitors(t, seed).find((v) => v.destination === name && v.minute === 0);
    assert.deepEqual(sample(stop, 0), sample(stop, 19));
    for (const t of [approach, exit]) assert.notDeepEqual(sample(t, 0), sample(t, 19));
  }
});
test('a trip planned a little on every frame is the trip planned at once', () => {
  const trip = () => Array.from({ length: 60 }, (_, i) => visitors(60 * 41 + i * 0.97, 12));
  for (let t = 60 * 40; t < 60 * 41; t += 1 / 30) visitors(t, 12);
  const ahead = trip();
  // A clock that jumps away and back leaves no time to prepare.
  visitors(60 * 900, 12);
  assert.deepEqual(trip(), ahead);
  // Nor does one that comes back halfway through the planning.
  visitors(60 * 900, 12);
  for (let t = 60 * 41 - 3; t < 60 * 41; t += 1 / 30) visitors(t, 12);
  assert.deepEqual(trip(), ahead);
});

test('a visitor who is held up has a timetable that waits, errand and all', () => {
  const find = (list) => list.find((v) => v.destination === 'parking' && v.minute === 4);
  const held = (late) => ({ late: (key) => (key === 'parking4' ? late : 0) });
  for (const t of [20, 30, 45, 60, 90]) {
    const on = find(visitors(240 + t, 7)), late = find(visitors(248 + t, 7, [], [], held(8)));
    assert.deepEqual([late.x, late.z, late.angle], [on.x, on.z, on.angle]);
    assert.equal(late.key, 'parking4');
    assert.deepEqual(errand(late, 248 + t, 7), errand(on, 240 + t, 7));
  }
  // Somebody who cannot go on is taken off the timetable, and others see to it.
  assert.equal(find(visitors(270, 7, [], [], held(-Infinity))), undefined);
  // In a car park they put up with more than on the road, where 10 s are enough.
  visitors(270, 7, [], [], { late: (_, patience) => (assert.ok(patience > 30), 0) });
});
