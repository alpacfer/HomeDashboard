import assert from 'node:assert/strict';
import test from 'node:test';
import { FREIGHT, garage, makes } from '../lib/street/chassis.ts';
import { farTruck, isTruck, truck } from '../lib/street/model/trucks.ts';
import { widthAt } from '../lib/street/model/trucks/cab.ts';
import { BED, CRANE, planOf } from '../lib/street/model/trucks/plans.ts';
import { RAMP, ramps } from '../lib/street/model/trucks/recovery.ts';
import { asCar } from '../lib/street/model/vehicles.ts';
import { built, close, corners, reach, triangles } from './helpers/meshes.mjs';

const trucks = makes.map((m) => m.paint).filter(isTruck);
const name = (paint) => `${paint}, a ${makes[paint].style}`;
const near = (paint, open = false) => built((m) => truck(m, paint, { near: true, open }));

test('a truck is a cab with something behind it, and everything else has a body of its own', () => {
  assert.deepEqual(trucks.map((paint) => makes[paint].style), ['freight', 'ambulance', 'lorry', 'lorry', 'tow', 'tow', 'crane']);
  for (const paint of trucks) {
    const { cab } = planOf(paint), { front, length } = makes[paint], [back] = cab.line[0], [nose] = cab.line.at(-1);
    assert.ok(back < front && nose > front && nose <= length / 2, `the cab of ${name(paint)} is over its front axle`);
    assert.ok(widthAt(cab, 9) < cab.half && cab.half * 2 <= makes[paint].width, name(paint));
    assert.ok(cab.door[0] > back && cab.door[1] < cab.line[cab.glass + 1][0], `${name(paint)} has its door before the windscreen`);
  }
});

test('no metal of a truck is in the way of its wheels', () => {
  for (const paint of trucks) {
    const { front, rear, radius, width } = makes[paint];
    for (const { points } of near(paint)) {
      // The rims of the axle that does not turn are where they are.
      if (paint === FREIGHT && points.length === 8) continue;
      for (const [x, y, z] of points) if (Math.abs(z) > width / 2 - 0.2 && Math.abs(z) < width / 2 + 0.05)
        for (const axle of [-rear, front]) assert.ok(Math.hypot(x - axle, y - radius) > radius, `${name(paint)} at ${x.toFixed(2)}, ${y.toFixed(2)}`);
    }
  }
});

test('the bed is flat and clear, with ramps that reach from its tail to the road', () => {
  for (const paint of garage.tow) {
    const { radius, rear } = makes[paint];
    assert.ok(BED.height > radius * 2 && BED.tail < -rear - radius, name(paint));
    // Nothing stands where a car will.
    for (const [x, y, z] of corners(near(paint, true)))
      assert.ok(y <= BED.height + 0.051 || x > BED.head - 0.4 || Math.abs(z) > 1.2, `${name(paint)} at ${x.toFixed(2)}, ${y.toFixed(2)}`);
  }
  const [foot, tail] = reach(ramps, 0);
  close(tail, BED.tail, 1e-9, 'the top of the ramps');
  close(foot, BED.tail - RAMP, 1e-9, 'their foot');
  close(reach(ramps, 1)[0], 0, 0.02, 'on the road');
  close(reach(ramps, 1)[1], BED.height, 0.04, 'level with the bed');
});

test('a crane at work has left its arms to whoever lifts with it', () => {
  const [paint] = garage.tow.filter((p) => makes[p].style === 'crane'), post = CRANE.x - 0.3;
  const over = (mesh) => corners(mesh).filter(([x, y]) => y > 2 && x < post).length;
  assert.ok(over(near(paint)) > 20);
  assert.equal(over(near(paint, true)), 0);
  const a = { paint, x: 0, y: 0, z: 0, angle: 0 };
  asCar(a, true);
  assert.equal(over(a.mesh), 0);
  // It drives off like that, with its lamps on. The others have nothing to put away.
  const list = Object.assign(a, { braking: true, ride: { speed: 5, distance: 0, curvature: 0, pitch: 0, roll: 0 } }).assemble(() => 0, true);
  assert.ok(a.mesh.beams > 3 && list.length === 11);
  const flatbed = { paint: garage.tow[0] };
  asCar(flatbed);
  const { mesh } = flatbed;
  asCar(flatbed, true);
  assert.ok(flatbed.mesh === mesh);
});

test('from the bridge a truck costs a fifth of what it does near by', () => {
  for (const paint of trucks) {
    const far = built((m) => farTruck(m, paint));
    assert.ok(triangles(far) < 100, `${name(paint)} is ${triangles(far)} triangles`);
    const [tail, nose] = reach(far, 0), { length } = makes[paint];
    close(nose - tail, length, 0.12, name(paint));
  }
});
