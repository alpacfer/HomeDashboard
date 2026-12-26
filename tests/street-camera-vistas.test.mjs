import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { depthOf, judge, livesIn, sees, spotOf } from '../lib/street/camera/compose.ts';
import { Finder } from '../lib/street/camera/finder.ts';
import { beyond, places, nearestPlace } from '../lib/street/camera/journey.ts';
import { Shown } from '../lib/street/camera/shown.ts';
import { look, Subject } from '../lib/street/camera/stage.ts';
import { moved, vista, vistaOffers, vistas } from '../lib/street/camera/vistas.ts';
import { Clearance } from '../lib/street/camera/clearance.ts';
import { space, stages } from './helpers/street-stage.mjs';

const stage = (actors, more) => ({ t: 1, ahead: 0, actors, space, trips: [], now: 0, light: 'day', ...more });
const open = new Clearance([]);
open.ready();

test('there are many places to look from, in every part of the street, and each of them is free', () => {
  assert.ok(vistas.length > 90 && vistaOffers.length === vistas.length);
  assert.equal(new Set(vistas.map(({ name }) => name)).size, vistas.length);
  const near = new Map(places.map(({ name }) => [name, 0]));
  for (const one of vistas) {
    const rig = vista(one, 3);
    let was;
    for (let age = 0; age < rig.length; age += 0.5) {
      const { camera } = rig.at(stage([]), age, 0.5) ?? assert.fail(one.name + ' is in something at ' + age);
      assert.ok(camera.height > land(camera.x, camera.z) + 0.5 && !beyond(camera), one.name);
      // One slow move, and it looks the same way all the time.
      if (was) assert.ok(Math.hypot(camera.x - was.x, camera.z - was.z) < 0.4 && Math.abs(Math.atan2(Math.sin(camera.angle - was.angle), Math.cos(camera.angle - was.angle))) < 0.03, one.name);
      was = camera;
    }
    const { name } = nearestPlace({ x: one.from[0], z: one.from[1] });
    near.set(name, near.get(name) + 1);
  }
  for (const [name, count] of near) assert.ok(count >= 4, name + ' ' + count);
});

test('each move goes the way it says, and what it looks at stays in the picture', () => {
  const view = [0, 0, 5, 0, -20, 1];
  for (const [move, x, z, up] of [['in', 0, -1, 0], ['out', 0, 1, 0], ['left', -1, 0, 0], ['right', 1, 0, 0], ['up', 0, 0, 1], ['down', 0, 0, -1]]) {
    const to = moved(view, move, 2);
    [2 * x, 2 * z, 5 + 2 * up].forEach((v, i) => assert.ok(Math.abs(to[i] - v) < 1e-9, move));
    assert.ok(Math.hypot(to[3] - view[3], to[4] - view[4]) < 1.5);
  }
});

test('a picture knows where everybody is in it, who can be seen, and what that is worth', () => {
  const x = -200, z = -600, y = land(x, z), eye = look({ x, z, y: y + 1.7 }, { x: x + 10, z, y: y + 1.7 }), at = spotOf(eye, x + 10, z, y + 1.7);
  assert.ok(Math.abs(at.x) < 1e-6 && Math.abs(at.y) < 1e-6 && Math.abs(at.far - 10) < 1e-6);
  assert.ok(spotOf(eye, x + 10, z + 3, y).x > 0 && spotOf(eye, x - 5, z, y).far < 0);
  const somebody = (dx, dz = 0) => ({ key: 'person:' + dx, kind: 'walker', x: x + dx, z: z + dz, y: 0, look: 3, step: 0, angle: 0, length: 0.4, width: 0.4 });
  const flat = stage([somebody(8)], { space: open, eye }), empty = stage([], { space: open, eye });
  assert.ok(sees(flat, eye, flat.actors[0]) && !sees(flat, eye, somebody(-8)));
  assert.ok(livesIn(flat, eye) > 0.3 && livesIn(empty, eye) === 0 && livesIn(flat, eye, flat.actors[0]) === 0);
  // Whoever comes into it in a moment counts for later.
  const comes = stage([somebody(8, 40)], { space: open, eye });
  assert.ok(livesIn(comes, eye) === 0 && livesIn(comes, eye, undefined, 4, () => ({ vx: 0, vz: -10 })) > 0.3);
  assert.equal(depthOf(flat, eye), 1);
  // One of somebody who is out of it, and one with nobody in it at all.
  const rig = (subject) => ({ name: 'a', family: 'behind', length: 9, subject, at() {} });
  assert.ok(judge(flat, rig(new Subject(flat.actors[0])), eye) > judge(flat, rig(new Subject(somebody(-8))), eye) + 20);
  assert.ok(judge(flat, rig(), eye) > judge(empty, rig(), eye) + 20);
});

test('by itself it finds places with somebody in them and ways along them, and no place that it was at before', () => {
  const found = (shown) => {
    const finder = new Finder(3), traces = new Map(), all = [];
    for (const at of stages({ seed: 3, seconds: 24 })) {
      const pace = (key) => traces.get(key)?.pace;
      for (const { key, x, z } of at.actors) if (key) {
        const was = traces.get(key);
        traces.set(key, { x, z, pace: was && { vx: (x - was.x) * 30, vz: (z - was.z) * 30 } });
      }
      finder.look({ ...at, eye: look({ x: 4, z: 6, y: land(4, 6) + 5 }, { x: -12, z: -10, y: land(-12, -10) + 1 }) }, shown, ({ x, z }) => Math.hypot(x - 8, z - 2) < 60, pace);
      for (const one of [...finder.finds, ...finder.ways]) if (!all.includes(one)) all.push(one);
    }
    const offers = [];
    finder.offers(offers);
    return { finder, all, offers };
  };
  const { finder, all, offers } = found(new Shown()), stills = all.filter(({ from }) => from), ways = all.filter(({ eyes }) => eyes);
  assert.ok(stills.length > 12 && ways.length > 3, `${stills.length} places and ${ways.length} ways`);
  assert.ok(finder.finds.length <= 7 && finder.ways.length <= 4 && offers.length === finder.finds.length + finder.ways.length);
  for (const { from: [x, z, high] } of stills) assert.ok(space.free(x, z, land(x, z) + high, 0.6));
  for (const { eyes, seconds } of ways) {
    const long = Math.hypot(eyes[2].x - eyes[0].x, eyes[2].z - eyes[0].z);
    assert.ok(eyes.every(({ x, z, y }) => space.free(x, z, y, 0.4)) && long / seconds < 3.2 && seconds >= 15);
  }
  // Everywhere has been looked from already.
  const stale = new Shown();
  stale.stale = () => 9;
  assert.ok(found(stale).all.length < all.length / 3);
});
