import test from 'node:test';
import assert from 'node:assert/strict';
import { chassis, drivePose, pedal, pedalStep, steer, spring, tread } from '../lib/street/chassis.ts';
import { neighbourhood, traffic } from '../lib/street/model.ts';
import { LEVEL } from '../lib/street/plan/paving.ts';
import { roadSurface } from '../lib/street/render.ts';
import { visitors } from '../lib/street/drives.ts';
import { CUT } from '../lib/street/traffic.ts';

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
  const car = traffic(22.4, []).find((a) => a.id === 'parking0');
  const parts = car.assemble(ground, true);
  for (const wheel of [0, 2, 4, 6]) {
    const p = parts[wheel];
    assert.ok(Math.abs(p.y - ground(p.x, p.z) - chassis(6).radius) < 1e-6);
  }
  assert.ok(Math.abs(parts[4].angle - parts[0].angle) > 0.1);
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

test('wheel travel stops with the owner away and changes sign in reverse', () => {
  const car = (t) => visitors(t).find((a) => a.destination === 'parking' && a.minute === 0);
  assert.deepEqual(car(39), car(46));
  assert.ok(car(50).ride.distance > car(51).ride.distance);
  assert.ok(car(56).ride.distance < car(57).ride.distance);
});

test('bike leans inward and crank travels forward at the top and down at the front', () => {
  const path = (s) => ({ x: 6 * Math.sin(s / 6), z: 6 * (1 - Math.cos(s / 6)) });
  const { ride } = drivePose(0, path, 5, 4, 0, true);
  assert.ok(ride.roll < 0 && steer(ride, 1.1, 0) > 0);
  assert.ok(pedal(13, 1).x > pedal(12, 1).x);
  assert.ok(pedal(1, 1).y < pedal(0, 1).y);
  assert.equal(pedalStep(4.8), 0);
  for (let i = 0; i < 16; i++) assert.equal(pedal(i, 1).x, -pedal(i, -1).x);
});
test('sunken traffic uses one rigid mesh without suspension or road sampling', () => {
  const cars = traffic(18, []).filter((p) => p.y === CUT.floor);
  assert.ok(cars.length > 20);
  for (const car of cars) assert.ok(!car.assemble && !car.ride);
});
