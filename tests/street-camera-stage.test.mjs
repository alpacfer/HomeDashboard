import test from 'node:test';
import assert from 'node:assert/strict';
import { Clearance } from '../lib/street/camera/clearance.ts';
import { Boom, head, Subject, vehicle } from '../lib/street/camera/stage.ts';
import { land } from '../lib/street/land.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { Model } from '../lib/street/render.ts';

const FRAME = 1 / 30;
// A wall across the way at x = 4, three metres high, and nothing else.
function walled() {
  const mesh = [];
  new Model(mesh).box(4, 0, -10, 0.3, 3, 20, 0x808080);
  const space = new Clearance(mesh);
  while (!space.ready());
  return space;
}
const open = new Clearance([]);
open.ready();
const stage = (actors, t, space = open, ahead = 0) => ({ t, ahead, actors, space, trips: [], now: 0, light: 'day' });

test('the map of what stands in the way is made in bits, and is the same as one made at once', () => {
  const mesh = neighbourhood(false, []), whole = new Clearance(mesh), bits = new Clearance(mesh);
  assert.equal(whole.ready(Infinity), true);
  let turns = 1;
  while (!bits.ready()) turns++;
  assert.ok(turns > 20);
  let walls = 0;
  for (let i = 0; i < 4000; i++) {
    const x = ((i * 37) % 300) - 150, z = ((i * 91) % 300) - 150, y = land(x, z) + 1 + (i % 6);
    assert.equal(whole.stands(x, z, y), bits.stands(x, z, y));
    assert.equal(whole.roof(x, z, 3), bits.roof(x, z, 3));
    walls += whole.stands(x, z, y);
  }
  assert.ok(walls > 20 && walls < 2000);
});

test('one can see over a wall, but not through it', () => {
  const space = walled();
  assert.ok(space.stands(4.1, 0, 1));
  assert.ok(!space.stands(4.1, 0, 4) && !space.stands(2, 0, 1));
  assert.equal(space.reach(0, 0, 4, 8, 0, 4), 1);
  const way = space.reach(0, 0, 1, 8, 0, 1);
  assert.ok(way > 0.3 && way < 0.55, String(way));
  assert.ok(space.roof(4, 0, 1) >= 3 && space.roof(-30, 0) < 1);
  // Off the map there is nothing.
  assert.ok(!space.stands(900, 0, 1));
});

test('whoever is followed is where they will be when the picture is on screen', () => {
  const actor = { key: 'car:1', kind: 'car', x: 0, z: 0, y: 0, angle: 0, length: 4 };
  const subject = new Subject(actor, 9, 0);
  for (let i = 0; i < 60; i++) {
    actor.x = i * 9 * FRAME;
    assert.ok(subject.follow(stage([actor], i * FRAME, open, 0.2)));
  }
  assert.ok(Math.abs(subject.x - (actor.x + 1.8)) < 0.05, 'off by ' + (subject.x - actor.x - 1.8));
  assert.ok(Math.abs(subject.speed - 9) < 0.1);
  const { x, z } = subject.from(2, 1);
  assert.ok(Math.abs(x - subject.x - 2) < 1e-9 && Math.abs(z - subject.z - 1) < 1e-9);
  // How fast they are goes by the moment they are where they are, and not by the clock.
  const late = new Subject(actor, 9, 0), x0 = actor.x;
  for (let i = 0; i < 30; i++) {
    const moment = 5 + i * FRAME + (i % 3) * 0.01;
    actor.x = x0 + (moment - 5) * 9;
    late.follow({ ...stage([actor], 5 + i * FRAME, open, 0.2), moment });
  }
  assert.ok(Math.abs(late.speed - 9) < 1e-6 && Math.abs(late.x - actor.x - 1.8) < 1e-6);
  actor.x = x0;
  // Somebody else has the same name and is far away.
  assert.equal(subject.follow(stage([{ ...actor, x: 90 }], 60 * FRAME)), false);
});

test('whoever has no name is known by where they must be', () => {
  // The actors on the motorway are new objects in every frame.
  const lane = (i, z) => ({ x: 20, z: z + i * 20 * FRAME, y: 0, angle: Math.PI / 2, length: 4 });
  const subject = new Subject(lane(0, -100), 0, 20);
  for (let i = 0; i < 90; i++)
    assert.ok(subject.follow(stage([lane(i, -112), lane(i, -100), lane(i, -91)], i * FRAME)), 'lost after ' + i);
  assert.ok(Math.abs(subject.z - (-100 + 89 * 20 * FRAME)) < 0.01);
});

test('the arm comes in before a wall gets between, and says so when nothing can be seen', () => {
  const space = walled(), boom = new Boom();
  let last, shortest = Infinity;
  for (let i = 0; i < 150; i++) {
    // The camera is to the right of somebody who walks up to the wall.
    const x = -8 + i * 0.075, pivot = { x: Math.min(3, x), z: 0, y: 1.4 }, eye = { x: pivot.x + 5, z: 0, y: 1.6 };
    const at = boom.hold(stage([], i * FRAME, space), i ? FRAME : 0, pivot, eye);
    if (last) assert.ok(Math.abs(at.x - last.x) < 0.7, 'a leap of ' + (at.x - last.x));
    assert.ok(!space.stands(at.x, at.z, at.y) || boom.hidden < 1);
    shortest = Math.min(shortest, at.x - pivot.x);
    last = at;
  }
  assert.ok(shortest < 2.2);
  assert.ok(boom.blind() && boom.hidden > 0.5);
});

test('the camera is lifted over a car that stands where it would be', () => {
  const boom = new Boom(), van = { key: 'van', kind: 'car', x: 5, z: 0, y: 0, angle: 0, length: 5, width: 2.2 };
  const at = boom.hold(stage([van], 0), 0, { x: 0, z: 0, y: 1.4 }, { x: 5, z: 0, y: 1.6 });
  const top = vehicle([van], 5, 0, 0);
  assert.ok(top >= 3 && at.y > top + land(5, 0));
  assert.equal(vehicle([van], 0, 0, 0), -Infinity);
  assert.equal(vehicle([van], 5, 0, 0, van), -Infinity);
});

test('a head on a tripod turns no faster than anybody can follow', () => {
  const turned = head(2), eye = (angle) => ({ x: 0, z: 0, height: 2, angle, pitch: 0 });
  assert.equal(turned(eye(0), 0).angle, 0);
  assert.ok(Math.abs(turned(eye(3), FRAME).angle - 2 * FRAME) < 1e-9);
  // The short way round.
  const other = head(2);
  other(eye(3), 0);
  assert.ok(other(eye(-3), FRAME).angle > 3);
});
