// What carries the camera: its weight, the way from one shot to the next, and what keeps it
// out of everything that stands or drives there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { Guard, postAt, within } from '../lib/street/camera/guard.ts';
import { along } from '../lib/street/camera/keys.ts';
import { Operator } from '../lib/street/camera/operator.ts';
import { passage } from '../lib/street/camera/passage.ts';
import { Slender } from '../lib/street/camera/slender.ts';
import { space } from './helpers/street-stage.mjs';

const STEP = 1 / 30, eye = (x, z, height, angle = 0, pitch = 0.1) => ({ x, z, height, angle, pitch, tele: 1 });
const apart = (a, b) => Math.hypot(a.x - b.x, a.height - b.height, a.z - b.z);

test('told to be somewhere else it goes there, softly, and is there in the end', () => {
  const operator = new Operator(), to = eye(30, -12, 9, 2, 0.4);
  let was = operator.begin(eye(0, 0, 2)), pace = 0, turns = 0, longest = 0;
  for (let i = 0; i < 30 * 14; i++) {
    const now = operator.move(to, STEP), speed = apart(now, was) / STEP, spin = Math.abs(now.angle - was.angle) / STEP;
    assert.ok(speed < 15 && Math.abs(speed - pace) / STEP < 18, 'a jerk at ' + i);
    assert.ok(spin < 1 && Math.abs(spin - turns) / STEP < 5);
    [was, pace, turns, longest] = [now, speed, spin, Math.max(longest, speed)];
  }
  assert.ok(longest > 3 && apart(was, to) < 0.05 && Math.abs(was.angle - 2) < 0.02);
});

test('fixed to a car it stays with it, and let go of it does not leap', () => {
  const operator = new Operator();
  operator.begin(eye(0, 0, 1.4));
  let x = 0, was;
  for (let i = 0; i < 90; i++) was = operator.move(eye((x += 12 * STEP), 0, 1.4), STEP, true);
  assert.ok(Math.abs(was.x - x) < 0.3);
  const speed = 12, stands = eye(x + 6, 0, 1.4);
  let before = speed;
  for (let i = 0; i < 90; i++) {
    const now = operator.move(stands, STEP), pace = (now.x - was.x) / STEP;
    assert.ok(Math.abs(pace - before) / STEP < 20, `${before} to ${pace}`);
    [was, before] = [now, pace];
  }
});

test('let go of a car that brakes hard, it is not thrown past it', () => {
  const operator = new Operator();
  operator.begin(eye(0, 0, 1.4));
  let x = 0, speed = 12, now;
  for (let i = 0; i < 90; i++) now = operator.move(eye((x += speed * STEP), 0, 1.4), STEP, true);
  // The car is hit, and in the next moment the shot is another one.
  for (let i = 0; i < 6; i++) now = operator.move(eye((x += (speed += 0.4) * STEP), 0, 1.4), STEP, true);
  let most = 0;
  for (let i = 0; i < 90; i++) {
    now = operator.move(eye((x += 8 * STEP), 0, 1.4), STEP);
    most = Math.max(most, now.x - x);
  }
  assert.ok(most < 4 && Math.abs(now.x - x) < 0.6, `${most.toFixed(1)} m past it`);
});

test('it goes into nothing that there is no room in, however hard it is told to', () => {
  const operator = new Operator(), wall = (x, z, y, r) => x + r < 10;
  let now = operator.begin(eye(0, 0, 2));
  for (let i = 0; i < 300; i++) {
    now = operator.move(eye(40, 3, 2), STEP, false, wall);
    assert.ok(now.x < 10, 'through the wall at ' + i);
  }
  assert.ok(now.x > 7);
});

test('the way to the next shot begins the way it goes already, ends where that is by then, and is clear', () => {
  // Along the avenue, and across the motorway to the other side.
  for (const [from, to] of [[eye(-12, 16, land(-12, 16) + 2, 0.4), eye(8, -40, land(8, -40) + 3, 1.2)], [eye(2, 99, land(2, 99) + 4, 1), eye(60, 50, land(60, 50) + 9, -1)]]) {
    const speed = [1.5, 0, -0.5], leg = passage(space, from, speed, to, [0, 0, 0]);
    assert.ok(leg && leg.takes > 3 && leg.takes < 20);
    let was = leg.at(0, to), top = 0, spin = 0;
    assert.ok(apart(was, from) < 1e-6);
    for (let t = STEP; t <= leg.takes + STEP; t += STEP) {
      const now = leg.at(t, to);
      if (t < 2 * STEP) {
        const [x, z] = [(now.x - was.x) / STEP, (now.z - was.z) / STEP];
        assert.ok(x > 0.3 && x < 1.6 && Math.abs(z / x + 1 / 3) < 0.05);
      }
      assert.ok(space.free(now.x, now.z, now.height, 0.3), 'in something at ' + t.toFixed(1));
      top = Math.max(top, apart(now, was) / STEP);
      spin = Math.max(spin, Math.abs(Math.atan2(Math.sin(now.angle - was.angle), Math.cos(now.angle - was.angle))) / STEP);
      was = now;
    }
    assert.ok(apart(was, to) < 1e-6 && top < 17 && spin < 0.7, `${top.toFixed(1)} m/s ${spin.toFixed(2)} rad/s`);
  }
});

test('over a house it goes, not through it, and into one there is no way', () => {
  const closed = { free: () => false, stands: () => true }, open = { free: () => true }, wall = { free: (x, z, y) => Math.abs(x - 10) > 2 || y > 9 };
  const from = eye(0, 0, 2), to = eye(20, 0, 2);
  assert.equal(passage(closed, from, [0, 0, 0], to, [0, 0, 0]), undefined);
  assert.equal(passage(open, from, [0, 0, 0], to, [0, 0, 0]).lift, 0);
  const over = passage(wall, from, [0, 0, 0], to, [0, 0, 0]);
  assert.ok(over.lift > 7);
  // Out of somebody's head it goes up first in any case.
  assert.ok(passage(open, from, [0, 0, 0], to, [0, 0, 0], 14, { up: true }).lift > 1);
});

test('the guard lifts it over whoever drives by, and knows whom it is in', () => {
  const x = 2, z = -4, y = land(x, z), car = { key: 'car:1', kind: 'car', x, z, y: 0, angle: 0, length: 4.4, width: 1.8, mesh: [] }, guard = new Guard(), low = eye(x, z, y + 1);
  const free = { ...space, free: () => true, stands: () => false };
  let kept;
  for (let i = 0; i < 60; i++) kept = guard.keep({ space: free, actors: [car], eye: low }, low, [0, 0, 0], STEP);
  assert.ok(kept.height > y + 1.6);
  assert.equal(within([car], low), car);
  assert.equal(within([car], eye(x + 9, z, y + 1)), undefined);
  assert.equal(new Guard().keep({ space: free, actors: [], eye: low }, eye(x, z, y + 3), [0, 0, 0], STEP).height, y + 3);
  assert.equal(postAt([], x, z, y + 1, 1), undefined);
});

test('a post is one thing however many sides it has, and there is room beside it and over it', () => {
  const posts = new Slender();
  for (const side of [0, 0.05, -0.05]) posts.mark(5 + side, 7, 0, 6);
  assert.equal(posts.free(5.3, 7, 3, 0.4), false);
  assert.equal(posts.free(6.5, 7, 3, 0.4), true);
  assert.equal(posts.free(5, 7, 8, 0.4), true);
});

test('a line through some places passes each of them in time, and rests at both ends', () => {
  const keys = [[0, 1, 5], [2, 3, 5], [3, 9, 2], [6, 9, 0]];
  for (const [t, ...values] of keys) along(keys, t).forEach((v, i) => assert.ok(Math.abs(v - values[i]) < 1e-9));
  assert.deepEqual(along(keys, -1), [1, 5]);
  assert.deepEqual(along(keys, 99), [9, 0]);
  assert.ok(Math.abs(along(keys, 0.02)[0] - 1) < 0.002);
  let was = along(keys, 0);
  for (let t = 0.01; t < 6; t += 0.01) {
    const now = along(keys, t);
    assert.ok(Math.abs(now[0] - was[0]) < 0.12, 'a corner at ' + t);
    was = now;
  }
});
