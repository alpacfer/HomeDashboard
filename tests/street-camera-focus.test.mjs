import test from 'node:test';
import assert from 'node:assert/strict';
import { Focus, gaitOf, kindOf } from '../lib/street/camera/focus.ts';
import { Subject } from '../lib/street/camera/stage.ts';
import { space } from './helpers/street-stage.mjs';

const FRAME = 1 / 30;
const walker = (key, x, z) => ({ key, kind: 'walker', mesh: [], x, z, y: 0, angle: 0, length: 0.44, width: 0.5 });
const car = (key, x, z) => ({ key, kind: 'car', mesh: [], x, z, y: 0, angle: 0, length: 4.5, width: 1.8 });
const stage = (actors, t) => ({ t, ahead: 0, actors, space, trips: [], now: 0, light: 'day' });

test('somebody who gets into their car is followed into it, with no leap', () => {
  const me = walker('me', 0, 12), ride = car('car', 2, 13);
  const focus = new Focus(new Subject(me), ({ actors }) => actors.find((a) => a.key === (inside ? 'car' : 'me')));
  let inside = false, last;
  for (let i = 0; i < 150; i++) {
    const t = i * FRAME;
    // For a moment there is neither of the two: who moves them takes the one away first.
    inside = t > 1.2;
    const actors = [...(t < 1 ? [me] : []), ride];
    if (t > 1.2) ride.x += 5 * FRAME;
    assert.ok(focus.follow(stage(actors, t)), 'lost at ' + t);
    if (last) assert.ok(Math.hypot(focus.x - last.x, focus.z - last.z) < 0.4, 'a leap at ' + t);
    last = { x: focus.x, z: focus.z };
    if (!i) assert.equal(kindOf(focus), 'foot');
  }
  assert.equal(kindOf(focus), 'car');
  assert.equal(focus.changing, false);
  assert.ok(Math.abs(focus.x - ride.x) < 0.01 && Math.abs(focus.length - 4.5) < 0.01);
});

test('it lets go of somebody who is gone, but not at once', () => {
  const me = walker('me', 0, 12), focus = new Focus(new Subject(me), ({ actors }) => actors[0]);
  assert.ok(focus.follow(stage([me], 0)));
  assert.ok(focus.follow(stage([], 0.2)));
  assert.equal(focus.follow(stage([], 0.8)), false);
});

test('the camera turns from a car to the cyclist it passes, and both are followed on the way', () => {
  const one = car('car', 0, 12), other = { ...car('bike', 8, 14), kind: 'bike', length: 1.8, width: 0.6 }, focus = new Focus(new Subject(one, 9, 0));
  let last;
  for (let i = 0; i < 180; i++) {
    one.x += 9 * FRAME;
    other.x += 5 * FRAME;
    if (i === 30) focus.change(new Subject(other, 5, 0), i * FRAME, 3, true);
    assert.ok(focus.follow(stage([one, other], i * FRAME)));
    const speed = last === undefined ? 5 : (focus.x - last) / FRAME;
    assert.ok(speed > 2 && speed < 13, 'at ' + i + ' it went ' + speed);
    last = focus.x;
  }
  assert.equal(kindOf(focus), 'bike');
  assert.equal(gaitOf(focus), 'going');
  assert.ok(Math.abs(focus.x - other.x) < 0.01);
});
