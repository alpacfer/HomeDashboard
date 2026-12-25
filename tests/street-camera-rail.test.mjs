import test from 'node:test';
import assert from 'node:assert/strict';
import { arrival, boarding, cab, cutting, frontCar, portal, shotsOf } from '../lib/street/camera/rigs/rail.ts';
import { Subject } from '../lib/street/camera/stage.ts';
import { createActor } from '../lib/street/physics/cast.ts';
import { trains } from '../lib/street/model/trains.ts';
import { GATE, trackAt, railAt } from '../lib/street/town/rail.ts';
import { Railway } from '../lib/street/trains.ts';

const space = { ready: () => true, reach: () => 1, stands: () => false, roof: () => -Infinity }, STEP = 1 / 30;
const START = Date.parse('2026-12-23T07:13:00Z') / 1000;

// Plays the railway for six minutes, and films each train the first time a shot suits it.
function takes(salt) {
  const railway = new Railway(1), running = [], seen = new Set(), all = [];
  for (let t = 0; t < 300; t += STEP) {
    railway.step(t, (START + t) * 1000);
    const actors = [];
    trains({ place: () => (actors.push(createActor()), actors[actors.length - 1]) }, railway, t, false);
    for (const train of railway.trains) for (const make of shotsOf(train)) {
      const front = actors.find(({ key }) => key === frontCar(train));
      if (!front) continue;
      const rig = make(new Subject(front), salt), name = rig.name + train.key;
      if (seen.has(name)) continue;
      seen.add(name);
      const one = { rig, born: t, pictures: [] };
      running.push(one);
      all.push(one);
    }
    for (const one of [...running]) {
      const age = t - one.born, picture = age < one.rig.length && one.rig.at({ t, ahead: 0, actors, space, trips: [], now: 0, light: 'day' }, age, age ? STEP : 0);
      if (picture) one.pictures.push(picture);
      else running.splice(running.indexOf(one), 1);
    }
  }
  return all;
}

test('every shot of the railway comes up, lasts, moves without a jerk and stays out of the ground', () => {
  const names = new Set();
  for (const salt of [1, 6, 23]) for (const { rig, pictures } of takes(salt)) {
    names.add(rig.name);
    assert.ok(pictures.length > 90, `${rig.name}: ${pictures.length} pictures`);
    pictures.forEach(({ camera: p, hide }, i) => {
      assert.ok(Number.isFinite(p.x + p.z + p.height + p.angle + p.pitch));
      const { d } = trackAt(p.x, p.z);
      assert.ok(d < GATE.from && p.height > railAt(d) + 1.4, `${rig.name}: in the ground`);
      assert.equal(!!hide, rig.name === 'cab');
      if (!i) return;
      const q = pictures[i - 1].camera, moved = Math.hypot(p.x - q.x, p.z - q.z), spin = Math.abs(Math.atan2(Math.sin(p.angle - q.angle), Math.cos(p.angle - q.angle)));
      assert.ok(moved < 1.7 && spin < 0.06, `${rig.name}, ${i}: ${moved.toFixed(2)} m, ${spin.toFixed(3)}`);
    });
  }
  assert.deepEqual([...names].sort(), ['arrival', 'boarding', 'cab', 'cutting', 'portal']);
});

test('each of them gives up when its train is gone', () => {
  const front = Object.assign(createActor(), { key: 'train:farum:0' }), stage = (t, actors) => ({ t, ahead: 0, actors, space, trips: [], now: 0, light: 'day' });
  for (const make of [cab, portal, cutting, (subject, salt) => arrival(subject, salt, 1, 8)]) {
    const rig = make(new Subject(front), 2);
    rig.at(stage(0, [front]), 0, 0);
    assert.equal(rig.at(stage(STEP, []), STEP, STEP), undefined);
  }
  assert.equal(typeof boarding({ key: '', way: 1, cars: 8, d: 1000 }, 1).at({}, 0, 0).camera.x, 'number');
});
