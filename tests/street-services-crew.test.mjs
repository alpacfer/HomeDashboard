import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../lib/street/people.ts';
import { chassis, makes } from '../lib/street/chassis.ts';
import { hingeOf } from '../lib/street/model/cars.ts';
import { isTruck } from '../lib/street/model/trucks.ts';
import { DOES, createHand, seatOf, seated, stoop, tend, vehicleOf, workplace } from '../lib/street/services/crew.ts';

const vehicle = (x, z, more = {}) => {
  const o = { key: 'car', kind: 'car', x, z, angle: 0, length: 4.24, width: 1.86, vx: 0, vz: 0, lift: 0, speed: 0, seat: 0.12, ...more };
  return { ...o, c: Math.cos(o.angle), s: Math.sin(o.angle), radius: Math.hypot(o.length, o.width) / 2 };
};
// How far a place is outside a vehicle, and less than 0 inside it.
const outside = (o, { x, z }) => {
  const dx = x - o.x, dz = z - o.z;
  return Math.max(Math.abs(dx * o.c + dz * o.s) - o.length / 2, Math.abs(dz * o.c - dx * o.s) - o.width / 2);
};
// Out of the car, to work for `lasts` seconds, and back in, among the other cars.
function job(others, lasts = 4, seconds = 60) {
  const car = vehicle(0, 0), scene = new Scene(0), hand = createHand('mechanic:car', 'car'), goal = { x: 0, z: 0, angle: 0 };
  scene.vehicles.push(car, ...others);
  scene.dt = 1 / 30;
  const seen = [];
  let work = 0;
  for (let i = 0; i < seconds * 30; i++) {
    scene.time += scene.dt;
    const back = work >= lasts, there = tend(hand, car, back ? undefined : workplace(hand, car, scene, goal), scene);
    if (!back && there) work += scene.dt;
    const { x, z, angle, guided } = hand.body;
    seen.push({ x, z, angle, guided, there: there && !back, stoop: stoop(hand) });
    if (back && seated(hand)) return { seen, work, time: i / 30, car };
  }
  return { seen, work, time: Infinity, car };
}

test('a driver gets out by the door, works at the car, and gets back in, without a jump on the way', () => {
  const { seen, time, car } = job([]);
  assert.ok(time > 6 && time < 20, time + ' s');
  // They begin and end bent down in the seat, and never go through the car in between.
  assert.ok(seen.findLast((p) => p.stoop > 0.5) && outside(car, seen.at(-1)) < 0);
  for (let i = 1; i < seen.length; i++) {
    const a = seen[i - 1], b = seen[i], step = Math.hypot(b.x - a.x, b.z - a.z), turn = Math.abs(Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle)));
    if (i > 20) assert.ok(step < 0.08, `${step} m at ${i / 30} s`);
    if (b.guided && a.guided) assert.ok(turn < 0.21, `turns by ${turn} at ${i / 30} s`);
    if (!b.guided) assert.ok(outside(car, b) > 0.15, `in the car at ${i / 30} s`);
  }
  assert.ok(seen.some((p) => p.there));
});

test('with a car against the bonnet they work somewhere else, and by the door that has room', () => {
  const near = vehicle(4.5, 0, { key: 'front' }), beside = vehicle(0, -2.1, { key: 'beside' });
  const { seen, time, work } = job([near, beside]);
  assert.ok(time < 45, time + ' s');
  assert.ok(work >= 4);
  const at = seen.find((p) => p.there);
  assert.ok(at.x < 1.7 && at.z > -1, JSON.stringify(at));
  for (const p of seen) if (!p.guided) for (const o of [near, beside]) assert.ok(outside(o, p) > 0.1);
});

test('nobody opens the door in front of a car that goes by, or where there is no room for it', () => {
  const car = vehicle(0, 0), scene = new Scene(0), hand = createHand('mechanic:car', 'car'), goal = { x: 3, z: 0, angle: 0 };
  scene.dt = 1 / 30;
  const boxed = [vehicle(0, -2.1, { key: 'left' }), vehicle(0, 2.1, { key: 'right' })];
  scene.vehicles.push(car, ...boxed);
  for (let i = 0; i < 60; i++) tend(hand, car, goal, scene);
  assert.ok(seated(hand));
  scene.vehicles.splice(1, 2, vehicle(-12, -2.6, { key: 'left', vx: 9 }), vehicle(-12, 2.6, { key: 'right', vx: 9 }));
  tend(hand, car, goal, scene);
  assert.ok(seated(hand));
  scene.vehicles.length = 1;
  tend(hand, car, goal, scene);
  assert.ok(!seated(hand));
  assert.equal(hand.does, DOES.nothing);
});

test('nobody gets out while the car still rolls', () => {
  const car = vehicle(0, 0, { speed: 2 }), scene = new Scene(0), hand = createHand('mechanic:car', 'car');
  scene.dt = 1 / 30;
  scene.vehicles.push(car);
  const goal = { x: 3, z: 0, angle: 0 };
  tend(hand, car, goal, scene);
  assert.ok(seated(hand));
  car.speed = 0;
  tend(hand, car, goal, scene);
  assert.ok(!seated(hand));
});

test('everybody gets out where the door of their own vehicle is', () => {
  for (const { paint, style, length } of makes) {
    const seat = seatOf(style), hinge = hingeOf(paint).x;
    // Somewhere in the opening behind the hinge.
    if (!isTruck(paint)) assert.ok(hinge - seat > 0.4 && hinge - seat < 0.75, `${style}: ${hinge - seat}`);
    else assert.ok(seat < length / 2 && seat > 0, style);
  }
  const state = { x: 3, z: 4, angle: 0.5 }, car = vehicleOf({ key: 'a', make: chassis(0), speed: 1, state });
  assert.deepEqual({ ...car }, { ...state, key: 'a', length: chassis(0).length, width: chassis(0).width, speed: 1, seat: seatOf(chassis(0).style) });
});
