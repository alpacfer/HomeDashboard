import assert from 'node:assert/strict';
import test from 'node:test';
import { garage, makes } from '../lib/street/chassis.ts';
import { Cast } from '../lib/street/physics.ts';
import { flashes, lightBar } from '../lib/street/model/cars/beacons.ts';
import { beacon, bedHeight, bedPlace, carried, pickup, winch } from '../lib/street/model/rescue.ts';
import { BED } from '../lib/street/model/trucks/plans.ts';
import { asCar, distantCars } from '../lib/street/model/vehicles.ts';
import { away, built, close, reach, triangles } from './helpers/meshes.mjs';

const units = Object.values(garage).flat(), ordinary = makes.filter((m) => m.length < 5.2 && m.style !== 'police').map((m) => m.paint);
const name = (paint) => `${paint}, a ${makes[paint].style}`;
const place = { x: 12, z: -7, angle: 0.9 };
const stage = (paint, ride = { speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 }) => {
  const cast = new Cast(), unit = Object.assign(cast.place(), place, { paint, key: 'unit', ride });
  return { cast, unit };
};
const flat = () => 0.105;
// Where an actor is when it is drawn, as seen from the truck: ahead, up, and aside.
function seen(a) {
  const part = a.assemble ? a.assemble(flat, true)[0] : a, dx = part.x - place.x, dz = part.z - place.z;
  const c = Math.cos(place.angle), s = Math.sin(place.angle);
  return { x: dx * c + dz * s, y: part.y - 0.105, z: dz * c - dx * s, pitch: part.pitch ?? 0, mesh: part.mesh };
}

test('every unit has its lights on its roof, and they shine by turns', () => {
  for (const paint of units) {
    const { cast, unit } = stage(paint);
    asCar(unit);
    const bar = built((m) => lightBar(m, paint, true));
    for (const hand of [-1, 1]) for (const { points, colour } of built((m) => flashes(m, paint, hand))) {
      const middle = [0, 1, 2].map((axis) => points.reduce((sum, p) => sum + p[axis], 0) / points.length);
      assert.ok(colour > 0xffffff && middle[2] * hand > 0, name(paint));
      assert.ok(away(middle, bar) < 0.03, `${name(paint)}: a light ${away(middle, bar).toFixed(2)} m off its lamp`);
      assert.ok(away(middle, unit.mesh) < 0.03, `${name(paint)}: a light ${away(middle, unit.mesh).toFixed(2)} m off its body`);
      const blue = (colour & 255) > ((colour >> 16) & 255);
      assert.equal(blue, !garage.tow.includes(paint), `${name(paint)} is ${blue ? 'blue' : 'amber'}`);
    }
    const [a, b, again] = [0, 0.2, 0.4].map((seconds) => beacon(cast, unit, seconds));
    assert.ok(a.mesh !== b.mesh && a.mesh === again.mesh);
    assert.equal(a.parentKey, 'unit');
    const { x, y, z } = seen(a);
    for (const v of [x, y, z]) close(v, 0, 1e-9, name(paint));
  }
});

test('a car goes up from the road behind the truck to its place on the bed', () => {
  for (const truck of garage.tow) for (const paint of ordinary) {
    const { front, rear, length } = makes[paint];
    let last = -Infinity;
    for (let up = 0; up <= 1; up += 0.05) {
      const { cast, unit } = stage(truck), car = carried(cast, unit, paint, up), { x, y, z, pitch, mesh } = seen(car);
      assert.ok(mesh === distantCars[paint] && car.parentKey === 'unit');
      close(z, 0, 1e-9, 'aside');
      assert.ok(x >= last - 1e-9, 'never back');
      last = x;
      if (up === 0) {
        close(y, 0, 1e-9, 'on the road');
        close(pitch, 0, 1e-9, 'level');
        close(x, -pickup(truck, paint), 1e-9, 'behind the truck');
        assert.ok(x + front < BED.tail, 'its wheels are off the bed');
      }
      // No wheel is ever inside the bed, and on the ramps both touch them.
      for (const wheel of [front, -rear]) {
        const height = y + pitch * wheel;
        assert.ok(height > -1e-9 && (x + wheel < BED.tail || height > BED.height - 1e-6), `${name(paint)} at ${up.toFixed(2)}: ${height.toFixed(2)}`);
      }
    }
    const { cast, unit } = stage(truck), { x, y, pitch } = seen(carried(cast, unit, paint, 1));
    close(x, bedPlace(paint), 1e-9, 'its place');
    close(y, bedHeight, 1e-9, 'its height');
    close(pitch, 0, 1e-9, 'level');
    assert.ok(x - rear > BED.tail && x + front < BED.head + 0.1, `the wheels of ${name(paint)} are on the bed`);
    assert.ok(x + length / 2 < 1.3, `${name(paint)} is not in the cab`);
  }
});

test('what is on the bed leans with the truck', () => {
  const { cast, unit } = stage(garage.tow[0], { speed: 0, distance: 0, curvature: 0, pitch: 0.04, roll: 0.05 });
  const car = seen(carried(cast, unit, 3, 1)), along = bedPlace(3);
  close(car.y, bedHeight + 0.04 * along, 1e-9, 'the bed there');
  close(car.x, along - 0.04 * (bedHeight - 0.54), 1e-9, 'and forward');
  close(car.z, -0.05 * (bedHeight - 0.54), 1e-9, 'and aside');
});

test('the ramps are down and the cable is out while a car is on its way, and nothing is built twice', () => {
  const [flatbed, , crane] = garage.tow;
  const count = (truck, up) => {
    const { cast, unit } = stage(truck);
    carried(cast, unit, 8, up);
    return cast.list.slice(1, cast.size);
  };
  assert.equal(count(flatbed, 1).length, 1);
  const half = count(flatbed, 0.5);
  assert.equal(half.length, 3);
  // Both arms, the straps and the car, and at last only the first arm over it.
  assert.equal(count(crane, 0).length, 4);
  assert.equal(count(crane, 1).length, 2);
  for (const [i, a] of count(flatbed, 0.5).entries()) assert.ok(a.mesh === half[i].mesh);
  // From the tail of the truck to the bumper of the wreck, a hand's breadth into it.
  for (const [back, angle] of [[9, 0.9], [11, 1.4], [10, 0.9 + Math.PI]]) {
    const { cast, unit } = stage(flatbed), wreck = { x: unit.x - back * Math.cos(0.9), z: unit.z - back * Math.sin(0.9), angle, paint: 8 };
    const cable = winch(cast, unit, wreck), long = -reach(cable.mesh, 0)[0], c = Math.cos(cable.angle), s = Math.sin(cable.angle);
    const end = { x: cable.x - long * c, z: cable.z - long * s }, half = makes[8].length / 2;
    const gap = Math.min(...[-1, 1].map((k) => Math.hypot(end.x - wreck.x - k * half * Math.cos(angle), end.z - wreck.z - k * half * Math.sin(angle))));
    assert.ok(gap < 0.4, `the cable ends ${gap.toFixed(2)} m from the bumper`);
    assert.ok(cable.mesh.length === 1 && cable.parentKey === 'unit');
    close(cable.y - 0.105 - cable.pitch * long, 0.42, 0.1, 'as low as a tow hook');
  }
});

test('a truck with a car on its way up is not much more to draw', () => {
  for (const truck of garage.tow) for (const up of [0, 0.4, 1]) {
    const { cast, unit } = stage(truck);
    beacon(cast, unit, 0);
    carried(cast, unit, 8, up);
    asCar(unit, true);
    const cost = cast.list.slice(0, cast.size).flatMap((a) => a.assemble(flat, true)).reduce((sum, part) => sum + triangles(part.mesh), 0);
    assert.ok(cost < 900, `${cost} triangles`);
  }
});
