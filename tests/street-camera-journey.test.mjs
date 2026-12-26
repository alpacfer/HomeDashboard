import test from 'node:test';
import assert from 'node:assert/strict';
import { beyond, busiest, Journey, nearestPlace, placeOf, places, towards, whereOf } from '../lib/street/camera/journey.ts';
import { Rests } from '../lib/street/camera/rests.ts';
import { hover, travel } from '../lib/street/camera/rigs/roam.ts';
import { land } from '../lib/street/land.ts';
import { space } from './helpers/street-stage.mjs';

const STEP = 1 / 30;

test('every place can be got to from every other one, by the ones next door', () => {
  for (const from of places) {
    for (const name of from.next) assert.ok(placeOf(name).next.includes(from.name), from.name + ' and ' + name);
    for (const to of places) {
      let at = from, steps = 0;
      while (at !== to) {
        const next = towards(at, to);
        assert.ok(at.next.includes(next.name) && ++steps < places.length, `${from.name} to ${to.name}`);
        at = next;
      }
    }
    assert.equal(nearestPlace(from), from);
    assert.ok(!beyond(from));
  }
});

test('it stays in a place for a while, then wants to go next door, and sees nearly all of them in an hour', () => {
  const seen = new Set();
  for (const seed of [1, 2, 3]) {
    const journey = new Journey(seed);
    let here = places[0], came = 0;
    for (let t = 0; t < 3600; t++) {
      if (journey.at(t, here, [])) came = t;
      seen.add(journey.place.name);
      if (!journey.to) continue;
      assert.ok(t - came > 0.5 * journey.place.stays[0], `${journey.place.name} for ${t - came} s`);
      assert.ok(journey.place.next.includes(journey.to.name));
      // Whoever goes there takes it along, and nobody who comes from there.
      const { place, to } = journey, dx = to.x - place.x, dz = to.z - place.z;
      assert.ok(journey.leads(place, dx, dz) && !journey.leads(place, -dx, -dz));
      if (journey.waited(t) > 20) here = to;
    }
  }
  assert.ok(seen.size > 7, [...seen].join(' '));
});

test('what is about to happen somewhere draws it there, and something here keeps it', () => {
  const start = placeOf('Kærvangen'), goals = (lure) => Array.from({ length: 40 }, (_, seed) => {
    const journey = new Journey(seed);
    journey.lure = lure;
    journey.at(0, start, []);
    journey.linger(0, 500);
    for (let t = 1; t < 499; t++) journey.at(t, start, []);
    assert.equal(journey.to, undefined);
    journey.at(502, start, []);
    if (journey.goal?.name === 'station') assert.equal(journey.to.name, 'Vangede avenue');
    return journey.goal?.name;
  }).filter((name) => name === 'station').length;
  const [often, seldom] = [goals('station'), goals(undefined)];
  assert.ok(often >= 1.5 * seldom && often >= 10, `${often} and ${seldom}`);
});

test('where most goes on is found, and where a shot is about is known', () => {
  const walker = (x, z, key) => ({ key, kind: 'walker', x, z }), { x, z } = places[0];
  const crowd = [walker(x + 20, z, 'a'), walker(x + 22, z, 'b'), walker(x + 21, z + 2, 'c'), walker(x - 30, z, 'd')], spot = busiest(crowd, places[0]);
  assert.ok(Math.abs(spot.x - x - 21) < 2);
  assert.equal(busiest([], places[0]), undefined);
  assert.deepEqual(whereOf({ where: { x: 1, z: 2 } }, new Map()), { x: 1, z: 2 });
  assert.equal(whereOf({ about: 'd' }, new Map([['d', crowd[3]]])), crowd[3]);
});

test('the still shots go round, and none comes again soon', () => {
  const rests = new Rests(), last = [];
  for (let i = 0; i < 40; i++) {
    const { camera } = rests.next([], i * 77), name = [camera.x, camera.z, camera.height].join();
    assert.ok(!last.slice(-6).includes(name));
    last.push(name);
  }
  assert.ok(new Set(last).size > 9);
});

test('with nobody to follow it hangs in the air and looks at one of them, or flies on, and neither begins with a jump', () => {
  const x = 4, z = 6, from = { x, z, height: land(x, z) + 8, angle: 0.3, pitch: 0.2, tele: 1 }, stage = (t) => ({ t, ahead: 0, actors: [{ key: 'bus:1', kind: 'bus', x: x - 20, z: z - 12, y: 0, length: 12, width: 2.5, angle: 0 }], space, trips: [], now: 0, light: 'day' });
  for (const rig of [hover(from, [1, 0, 0], places[0], space), travel(from, placeOf('pizzeria'), 3), travel(from, placeOf('station'), 3)]) {
    let was = rig.at(stage(0), 0, 0).camera;
    assert.ok(Math.hypot(was.x - x, was.z - z) < 0.5 && Math.abs(was.height - from.height) < 1.5, rig.name);
    for (let t = STEP; t < 10; t += STEP) {
      const { camera } = rig.at(stage(t), t, STEP);
      assert.ok(Math.hypot(camera.x - was.x, camera.z - was.z) / STEP < 16, rig.name);
      assert.ok(camera.height > land(camera.x, camera.z) + 2);
      was = camera;
    }
    if (rig.name === 'travel') assert.ok(Math.hypot(was.x - x, was.z - z) > 15);
  }
});
