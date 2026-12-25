import test from 'node:test';
import assert from 'node:assert/strict';
import { chassis, drivePose, pedal, steer, spring, tread } from '../lib/street/chassis.ts';
import { neighbourhood, traffic } from '../lib/street/model.ts';
import { LEVEL } from '../lib/street/plan/paving.ts';
import { roadSurface } from '../lib/street/render.ts';
import { CUT } from '../lib/street/traffic.ts';
import { live } from './helpers/road.mjs';
import { stages } from './helpers/street-stage.mjs';

test('rear tyres follow a circular track and front tyres share its turn centre', () => {
  const path = (s) => ({ x: 6 * Math.sin(s / 6), z: 6 * (1 - Math.cos(s / 6)) });
  const { rear, front, track } = chassis(1);
  const { x, z, angle, ride } = drivePose(1, path, 5, 4, -3);
  assert.ok(Math.abs(Math.hypot(x - rear * Math.cos(angle), z - rear * Math.sin(angle) - 6) - 6) < 1e-6);
  assert.ok(ride.pitch < 0 && ride.roll > 0);
  for (const side of [-track, track]) {
    const angle = steer(ride, front + rear, side);
    assert.ok(Math.abs((front + rear) / Math.tan(angle) + side - 6) < 0.02);
  }
});
test('road contact follows the road mesh with a damped rebound', () => {
  const ground = roadSurface(neighbourhood(false));
  assert.ok(Math.abs(ground(-30, -76) - 0.06) < 1e-6);
  assert.ok(Math.abs(ground(-3, -48) - LEVEL.road) < 1e-6);
  const response = [0, 1, 2, 3, 4, 5].map((i) => spring(1, 1, (d) => Number(d <= i * 0.07)));
  assert.ok(response[0] > 0 && response[0] < response[1] && response[3] > 1);
  assert.ok(Math.abs(response[5] - 1) < 1e-6);
  // One that turns a corner, somewhere in the street.
  let car;
  for (const { actors } of stages({ seed: 3, seconds: 60 })) {
    car = actors.find((a) => a.driver && Math.abs(a.driver.wheel) > 0.25 && a.length < 5 && Math.abs(a.x) < 90 && Math.abs(a.z) < 90);
    if (car) break;
  }
  assert.ok(car, 'nobody has turned a corner in a minute');
  const parts = car.assemble(ground, true);
  for (const wheel of [0, 2, 4, 6]) {
    const p = parts[wheel];
    assert.ok(Math.abs(p.y - ground(p.x, p.z) - car.driver.make.radius) < 1e-6);
  }
  assert.ok(Math.abs(parts[4].angle - parts[0].angle) > 0.1);
});
test('the wheels of a parked car stand still, and turn back when it backs out', () => {
  let stood = 0, back = 0;
  const last = new Map();
  live(177, 300, (fleet) => {
    for (const { driver: d, stands } of fleet.visits.live) {
      const was = last.get(d);
      if (was !== undefined && stands) {
        assert.equal(d.rolled, was);
        stood++;
      } else if (d.speed < -0.2 && d.rolled < was) back++;
      last.set(d, d.rolled);
    }
    return stood > 300 && back > 30;
  });
  assert.ok(stood > 300 && back > 30, `${stood} frames parked, ${back} backwards`);
});
test('a wheel goes up a kerb in a curve and not in a jump, and lies on level ground', () => {
  const kerb = (x) => (x > 0 ? 0.13 : 0), radius = 0.31;
  let last = tread(kerb, -1, 0, 1, 0, radius), most = 0;
  assert.equal(last, 0);
  for (let x = -1; x <= 1; x += 0.01) {
    const y = tread(kerb, x, 0, 1, 0, radius);
    assert.ok(y > last - 1e-3 && y >= kerb(x) - 1e-9, `${y.toFixed(3)} at ${x.toFixed(2)}`);
    most = Math.max(most, y - last);
    last = y;
  }
  assert.ok(Math.abs(last - 0.13) < 1e-9);
  assert.ok(most < 0.05, `${most.toFixed(3)} m in a centimetre`);
  // It touches the edge before it is there, but not from beside it.
  assert.ok(tread(kerb, -0.1, 0, 1, 0, radius) > 0.02);
  assert.equal(tread(kerb, -0.1, 0, 0, 1, radius), 0);
});

test('the crank travels forward at the top and down at the front', () => {
  assert.ok(pedal(13, 1).x > pedal(12, 1).x);
  assert.ok(pedal(1, 1).y < pedal(0, 1).y);
  for (let i = 0; i < 16; i++) assert.equal(pedal(i, 1).x, -pedal(i, -1).x);
});
test('sunken traffic uses one rigid mesh without suspension or road sampling', () => {
  const cars = traffic(18, []).filter((p) => p.y === CUT.floor);
  assert.ok(cars.length > 20);
  for (const car of cars) assert.ok(!car.assemble && !car.ride);
});
