import test from 'node:test';
import assert from 'node:assert/strict';
import { drone, escort, hasMast, mast, setting, settings } from '../lib/street/camera/rigs/route.ts';
import { Subject } from '../lib/street/camera/stage.ts';
import { land } from '../lib/street/land.ts';
import { along, roads } from '../lib/street/town.ts';

// An open field, so only the way the camera goes counts.
const space = { ready: () => true, reach: () => 1, stands: () => false, roof: () => -Infinity };
const SPEED = 11, STEP = 1 / 30;
const bus = { kind: 'bus', key: 'bus:1', y: 0, length: 12, width: 2.55 };
const at = (d) => {
  const { x, z, angle } = along(roads.avenue, d, 1.75);
  return Object.assign(bus, { x, z, angle });
};
// A take of the bus on its way up the avenue: every picture of it.
function take(make, from, salt) {
  const actor = at(from), subject = new Subject(actor, SPEED * Math.cos(actor.angle), SPEED * Math.sin(actor.angle)), rig = make(subject, salt), pictures = [];
  for (let age = 0; age < rig.length; age += STEP) {
    const d = from + SPEED * age;
    if (d > roads.avenue.length - 15) break;
    at(d);
    const picture = rig.at({ t: age, ahead: 0, actors: [bus], space, trips: [], now: 0, light: 'day' }, age, age ? STEP : 0);
    if (!picture) break;
    pictures.push({ ...picture.camera, bus: { x: bus.x, z: bus.z } });
  }
  return { rig, pictures };
}
// How far off the middle of the picture the bus is, to the side.
const aside = ({ x, z, angle, bus: to }) => Math.abs(Math.atan2(Math.sin(Math.atan2(x - to.x, z - to.z) - angle), Math.cos(Math.atan2(x - to.x, z - to.z) - angle)));

for (const [name, make] of Object.entries({ escort, drone, mast })) test(name + ' stays with the bus round the bends of the avenue, without a jerk', () => {
  for (const [from, salt] of [[40, 1], [200, 5], [330, 9], [480, 12], [620, 77]]) {
    const { rig, pictures } = take(make, from, salt);
    assert.equal(rig.name, name);
    assert.ok(pictures.length > 150, `${from}: ${pictures.length} pictures`);
    pictures.forEach((p, i) => {
      assert.ok(Number.isFinite(p.x + p.z + p.height + p.angle + p.pitch));
      assert.ok(p.height > land(p.x, p.z) + 1.5, 'in the ground');
      // From right above it comes past the foot of the mast.
      if (Math.hypot(p.x - p.bus.x, p.z - p.bus.z) > 14) assert.ok(aside(p) < 0.6, `${from}, ${i}: ${aside(p).toFixed(2)}`);
      if (!i) return;
      const before = pictures[i - 1], moved = Math.hypot(p.x - before.x, p.z - before.z), spin = Math.abs(Math.atan2(Math.sin(p.angle - before.angle), Math.cos(p.angle - before.angle)));
      assert.ok(moved < 1.6 && spin < 0.09, `${from}, ${i}: ${moved.toFixed(2)} m, ${spin.toFixed(3)}`);
    });
  }
});

test('almost all along the avenue there is a mast to come', () => {
  const without = [];
  for (let d = 10; d < 780; d += 10) {
    const subject = new Subject({ ...at(d) });
    subject.follow({ t: 0, ahead: 0, actors: [] });
    if (!hasMast(subject)) without.push(d);
  }
  assert.ok(without.length < 6, without.join(', '));
});

test('the slow moves go from one place to another above the ground, and take their time', () => {
  assert.equal(new Set(settings.map(({ name }) => name)).size, settings.length);
  for (const one of settings) {
    const rig = setting(one, 3), [a, b] = [0, rig.length].map((age) => rig.at({}, age, 0).camera);
    for (const { x, z, height } of [a, b]) assert.ok(height > land(x, z) + 1.2);
    const far = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(far > 4 && far / rig.length < 5, `${one.name}: ${far.toFixed(1)} m`);
  }
});
