// Bicycles that belong to somebody: the way from their drive to the stand by the Lidl and back,
// where they are left, and that they get there whether anybody looks or not.
import assert from 'node:assert/strict';
import test from 'node:test';
import { townBlocks } from '../lib/street/people/town/blocks.ts';
import { comesTo, floor, stand, underWay } from '../lib/street/physics/bikes/cycles.ts';
import { BESIDE, armOf, aside, straight } from '../lib/street/physics/bikes/mouths.ts';
import { passing } from '../lib/street/physics/bikes/parking.ts';
import { ON } from '../lib/street/physics/bikes/rider.ts';
import { rideHome, rideOut, rideable } from '../lib/street/physics/bikes/rides.ts';
import { STEP } from '../lib/street/physics/bikes/tracks.ts';
import { between } from '../lib/street/physics/cars/parking.ts';
import { racks } from '../lib/street/town/carpark.ts';
import { DRIVE, homes } from '../lib/street/town/homes.ts';
import { Road } from './helpers/road.mjs';

const owned = homes.filter(rideable), FAR = { x: 300, z: 0, height: 5, c: 1, s: 0, pitch: 0 };

test('every way to the stand and home again is clear of what stands there, and can be ridden', () => {
  assert.ok(owned.length > 9);
  for (const home of owned) for (const way of [rideOut(home), rideHome(home)]) {
    const last = way.count - 1, box = { x: 0, z: 0, angle: 0, length: 1.8, width: 0.55 };
    for (let i = 0; i < way.count; i++) {
      assert.ok(Math.abs(way.bend[i]) < 0.62, `${way.name} bends ${way.bend[i]} at ${i * STEP}`);
      if (i) assert.ok(Math.hypot(way.x[i] - way.x[i - 1], way.z[i] - way.z[i - 1]) < STEP + 0.1, `${way.name} has a hole at ${i * STEP}`);
      Object.assign(box, { x: way.x[i] + 0.54 * way.c[i], z: way.z[i] + 0.54 * way.s[i], angle: Math.atan2(way.s[i], way.c[i]) });
      for (const b of townBlocks) if (Math.abs(b.x - box.x) < 2 + b.length / 2 && Math.abs(b.z - box.z) < 2 + b.length / 2) assert.ok(between(box, b) > 0.2, `${way.name} at ${box.x.toFixed(1)}, ${box.z.toFixed(1)}`);
    }
    // From the house to the row, or the other way about.
    const [door, shop] = way === rideOut(home) ? [0, last] : [last, 0];
    assert.ok(Math.hypot(way.x[door] - home.drive.x, way.z[door] - home.drive.z) < home.drive.length + 3, way.name);
    assert.ok(Math.hypot(way.x[shop] - racks[3].x, way.z[shop] - racks[3].z) < 12, way.name);
    // Over the wide roads with the lights, and over the others with a look round.
    assert.ok(way.lights.every((light, i) => light.clear > light.line && (!i || light.line > way.lights[i - 1].line)));
    assert.ok(way.lights.length, way.name);
  }
});

test('over the mouth of a road they keep a line of their own beside the lanes', () => {
  for (const crossing of ['lidl', 'station']) assert.ok(Object.values(straight[crossing] ?? straight).length);
  const pose = { x: 10, z: 20, angle: 0 }, p = aside(pose, BESIDE, 3);
  assert.ok(Math.abs(p.x - 13) < 1e-9 && Math.abs(Math.abs(p.z - 20) - BESIDE) < 1e-9);
  assert.equal(armOf('lidl', 'allé').road.name, 'allé');
});

test('the places by the shop are those that are not always taken, and all of them can be got to', () => {
  assert.equal(stand.length, racks.filter((rack) => !rack.stays).length);
  assert.equal(new Set([...stand, ...floor].map(({ x, z }) => `${x} ${z}`)).size, stand.length + floor.length);
  for (const spot of [...stand, ...floor]) {
    const way = rideOut(owned[0]), at = passing(way, spot);
    assert.ok(at > 0 && at < (way.count - 1) * STEP, `${spot.x}, ${spot.z} at ${at}`);
  }
});

// Whoever leaves one on the ground turns it round by hand before riding off, and there it once hung
// on the next one for good, with everybody else waiting behind it.
test('a bicycle on the ground can be turned round without touching the others', () => {
  const box = (x, z, angle) => ({ x, z, angle, length: 1.8, width: 0.55 });
  for (const spot of floor) {
    const others = [...floor, ...stand].filter((one) => one !== spot);
    for (let u = 0; u <= 1; u += 0.05) {
      const turned = box(spot.stopX, spot.stopZ, spot.angle + u * Math.atan2(Math.sin(spot.turns - spot.angle), Math.cos(spot.turns - spot.angle)));
      const pushed = box(spot.x + u * (spot.stopX - spot.x), spot.z + u * (spot.stopZ - spot.z), spot.angle);
      for (const one of others) for (const mine of [turned, pushed]) assert.ok(between(mine, box(one.x, one.z, one.angle)) > 0.1, `${spot.x.toFixed(1)} by ${one.x.toFixed(1)}`);
    }
  }
});

// Three of them at once, alone in the town: there and back.
function away(watched) {
  const road = new Road(), { physics } = road, { riders } = physics, stood = [];
  const list = [owned[0], owned[owned.length >> 1], owned.at(-1)].map((home, i) => riders.own('cycle:' + home.index, i, 7 + i, home));
  const been = new Map(list.map((cycle) => [cycle, []])), last = new Map();
  const done = road.run(900, () => {
    if (!watched) physics.look(FAR, FAR);
    riders.cycles.step((spot) => riders.isFree(spot));
    for (const cycle of list) {
      const { rider: d, key } = cycle, o = d.state, seen = been.get(cycle), was = last.get(key);
      if (!o) continue;
      assert.ok(!o.shock, `${key} runs into something at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
      if (was) assert.ok(Math.hypot(o.x - was.x, o.z - was.z) < 0.6, `${key} jumps`);
      last.set(key, { x: o.x, z: o.z });
      const what = d.doing === ON.away ? 'stands' : comesTo(cycle) ? 'comes' : underWay(cycle) ? 'rides' : 'fetched';
      if (seen.at(-1) !== what) seen.push(what);
      if (d.doing !== ON.away) continue;
      // Somebody gets off, pushes it into its place, and in a while comes back for it.
      d.afoot = true;
      if (Math.hypot(o.x - d.spot.x, o.z - d.spot.z) > 0.03) continue;
      if (seen.length > 1 && !stood.some((one) => one.key === key && one.at === cycle.at)) stood.push({ key, at: cycle.at, x: o.x, z: o.z, angle: o.angle, spot: d.spot });
      if (cycle.at === 'lidl' ? !riders.cycles.isBusy(cycle) : seen.length === 1) riders.cycles.go(cycle, cycle.at === 'lidl' ? 'home' : 'lidl');
    }
    return stood.length === 6;
  });
  assert.ok(done, JSON.stringify(stood.map(({ key, at }) => key + ' ' + at)));
  return { stood, been };
}
for (const watched of [true, false]) test(`they ride to the Lidl and home again ${watched ? 'while somebody looks' : 'and nobody sees it'}`, () => {
  const { stood, been } = away(watched);
  for (const { key, at, x, z, angle, spot } of stood) {
    assert.ok(Math.cos(angle - spot.angle) > 0.97, `${key} stands askew`);
    if (at === 'lidl') assert.ok(stand.includes(spot) || floor.includes(spot), key + ' is not in the stand');
    else {
      // Anywhere in their own drive.
      const { drive } = homes[Number(key.split(':')[1])], c = Math.cos(drive.angle), s = Math.sin(drive.angle), dx = x - drive.x, dz = z - drive.z;
      assert.ok(dx * c + dz * s > 0.5 && dx * c + dz * s < drive.length && Math.abs(dz * c - dx * s) < DRIVE / 2, key);
    }
  }
  // Nobody else could have stood there at home, and in the row there are not so many places.
  assert.ok(new Set(stood.map(({ x, z }) => x.toFixed(1) + z.toFixed(1))).size > 3);
  for (const seen of been.values()) assert.ok(seen.join(' ').startsWith('stands fetched rides comes stands'), seen.join(' '));
});
