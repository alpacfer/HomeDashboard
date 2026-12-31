// The way from one shot to the next is one gesture: it takes up the speed that the camera has, turns
// once, and never goes where the shot itself has not been thought through.
import test from 'node:test';
import assert from 'node:assert/strict';
import { driven, Guard } from '../lib/street/camera/guard.ts';
import { land } from '../lib/street/land.ts';
import { Operator } from '../lib/street/camera/operator.ts';
import { lasting, passage, sweeps } from '../lib/street/camera/passage.ts';

const STEP = 1 / 30, STILL = [0, 0, 0], eye = (x, z, height, angle = 0, pitch = 0.1) => ({ x, z, height, angle, pitch, tele: 1 });
const open = { free: () => true };
const played = (leg, to) => Array.from({ length: Math.ceil(leg.takes / STEP) + 1 }, (_, i) => leg.at(i * STEP, to));
// How many times it turns back, for more than a hair.
function backs(list) {
  let way = 0, turns = 0, far = 0;
  for (let i = 1; i < list.length; i++) {
    const by = list[i] - list[i - 1];
    if (!way || by * way >= 0) [way, far] = [way || Math.sign(by), 0];
    else if ((far += Math.abs(by)) > 0.03) [way, turns, far] = [Math.sign(by), turns + 1, 0];
  }
  return turns;
}

test('a head that turns already goes on from that, and ends where it was to end', () => {
  for (const [by, spin] of [[1, 0.4], [1, -0.4], [0.05, 0.5], [-2, 0.3], [0, 0.2]]) {
    const takes = 6, lasts = lasting(by, spin, takes), at = (t) => sweeps(by, spin, t / takes, takes, lasts);
    assert.ok(Math.abs((at(1e-4) - at(0)) / 1e-4 - spin) < 0.01, 'sets out at another speed');
    assert.ok(Math.abs(at(takes) - by) < 1e-9);
    assert.ok(Math.abs(at(takes) - at(takes - 0.01)) < 1e-3, 'does not come to rest');
  }
});

test('it turns and tilts once on its way, whatever it comes from', () => {
  for (const angle of [0, 0.6, 1.4, 2.6, -1, -2.9]) for (const [x, z] of [[20, 0], [-14, 18], [3, -40]]) {
    const from = eye(0, 0, 4), to = eye(x, z, 9, angle, 0.3), leg = passage(open, from, [1, 0, 0.4], to, STILL), way = played(leg, to);
    let whole = from.angle;
    const angles = way.map((one, i) => (i ? (whole += Math.atan2(Math.sin(one.angle - way[i - 1].angle), Math.cos(one.angle - way[i - 1].angle))) : whole));
    assert.ok(backs(angles) <= 1, `turns back ${backs(angles)} times`);
    // It may nod a little past both of its ends, and no more.
    assert.ok(way.every(({ pitch }) => pitch > from.pitch - 0.08 && pitch < to.pitch + 0.08));
  }
});

test('it sets out exactly as fast as it goes, however long the way is', () => {
  for (const far of [8, 40, 70]) {
    const to = eye(far, 0, 6), leg = passage(open, eye(0, 0, 6), [0, -3, 5], to, STILL), a = leg.at(0, to), b = leg.at(1e-3, to);
    assert.ok(Math.abs((b.z - a.z) / 1e-3 - 5) < 0.1 && Math.abs((b.height - a.height) / 1e-3 + 3) < 0.1, `${far} m`);
  }
});

test('round a tree it goes, and over a long wall', () => {
  const tree = { free: (x, z, y) => Math.hypot(x - 15, z) > 2.2 || y > 14 }, wall = { free: (x, z, y) => Math.abs(x - 15) > 1 || y > 7 };
  const from = eye(0, 0, 3), to = eye(30, 0, 3), round = passage(tree, from, STILL, to, STILL);
  assert.ok(round.lift < 4 && Math.max(...played(round, to).map(({ z }) => Math.abs(z))) > 2);
  assert.ok(passage(wall, from, STILL, to, STILL).lift >= 6);
});

test('it goes where nobody will be driving', () => {
  const from = eye(0, 0, 2), to = eye(24, 0, 2), bus = { free: () => true, driven: (x, z, y, soon) => Math.abs(x - 12) < 3 && Math.abs(z) < 8 && y < 4.5 && soon < 6 };
  assert.ok(passage(bus, from, STILL, to, STILL).lift >= 3.5);
});

test('a shot that comes down while the camera is on its way does not take it under the ground', () => {
  const from = eye(0, 0, 2), leg = passage(open, from, STILL, eye(30, 0, 40), STILL);
  for (let t = 0; t < leg.takes; t += STEP) assert.ok(leg.at(t, eye(30, 0, Math.max(3, 40 - 12 * t))).height > 1.9);
});

test('whoever is driving is known by where they will be', () => {
  const car = { key: 'car:1', kind: 'car', x: 0, z: 0, y: 0, angle: 0, length: 4.4, width: 1.8, mesh: [] }, y = (x) => land(x, 0) + 0.8;
  const comes = driven([car], () => ({ vx: 10, vz: 0 }));
  assert.ok(comes(0, 0, y(0), 0) && !comes(20, 0, y(20), 0));
  assert.ok(comes(20, 0, y(20), 2) && !comes(0, 0, y(0), 2));
  // Further ahead nobody knows, and whom it goes to sit with is not in the way.
  assert.ok(!comes(90, 0, y(90), 9) && !driven([car], () => undefined, 'car:1')(0, 0, y(0), 0));
});

test('what it was lifted by it comes down softly, into a car as well', () => {
  const guard = new Guard(), space = { free: () => true, stands: () => false }, x = 2, z = -4, low = eye(x, z, land(x, z) + 1), car = { key: 'car:1', kind: 'car', x, z, y: 0, angle: 0, length: 4.4, width: 1.8, mesh: [] };
  let was;
  for (let i = 0; i < 60; i++) was = guard.keep({ space, actors: [car], eye: low }, low, STILL, STEP).height;
  assert.ok(was > low.height + 1);
  for (let i = 0; i < 90; i++) {
    const now = guard.keep({ space, actors: [], eye: low }, low, STILL, STEP, true).height;
    assert.ok(was - now < 0.25 && now <= was);
    was = now;
  }
  assert.ok(was - low.height < 0.02);
});

test('the road does not stop a camera that is low and sinks a little, and a wall does', () => {
  const road = (x, z, y) => y > 0.5, wall = (x, z, y) => y > 0.5 && x < 12;
  const drive = (fits) => {
    const operator = new Operator();
    operator.begin(eye(-30, 0, 1.6));
    let slowest = Infinity, x = -30;
    for (let i = 0; i < 90; i++) {
      x += 13 * Math.min(1, i / 45) * STEP;
      operator.move(eye(x, 0, i < 60 ? 1.6 : 0.3), STEP, false, fits);
      if (i > 62) slowest = Math.min(slowest, operator.speed[0]);
    }
    return { slowest, seen: operator.seen };
  };
  const { slowest, seen } = drive(road);
  assert.ok(slowest > 11, 'brakes for the road: ' + slowest.toFixed(1));
  assert.ok(seen.height >= 0.5);
  assert.ok(drive(wall).seen.x < 12);
});
