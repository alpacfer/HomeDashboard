// Thinking out how to get in and out of somewhere with a car, and where to leave it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chassis } from '../lib/street/chassis.ts';
import { byGear, lay, lengthOf, longOf, rolled, turnedBack } from '../lib/street/physics/cars/arcs.ts';
import { createDriver } from '../lib/street/physics/cars/driver.ts';
import { crossable, groundOf, lot } from '../lib/street/physics/cars/ground.ts';
import { lapOf, lotWay } from '../lib/street/physics/cars/lot.ts';
import { Search } from '../lib/street/physics/cars/manoeuvre.ts';
import { between, comesBy, think, thoughts } from '../lib/street/physics/cars/parking.ts';
import { wayFrom, wayHome } from '../lib/street/physics/cars/routes.ts';
import { read } from '../lib/street/physics/cars/ways.ts';
import { homes } from '../lib/street/town/homes.ts';
import { ordinary } from '../lib/street/town/places.ts';
import { paintOf } from './helpers/road.mjs';

const nobody = { count: 0, who: [] }, owned = homes.filter(crossable), make = chassis(paintOf('hatch'));
const search = new Search();
// Thinks to the end, as the street does in many frames.
function plan(ground, way, { x, z, a }, { into = false, crowd = nobody, around = 24 } = {}) {
  const near = comesBy(way, x, z, 0, 30);
  search.begin('somebody', { ground, make, line: { way, from: near - around, to: near + around }, x, z, a, into, spare: 0.2, lock: 0.53, crowd, self: undefined, claimed: [] });
  while (!search.step(9));
  return search.found;
}
// Where the back axle is when the middle of the car is so far into the drive.
const inDrive = ({ drive: { x, z, angle } }, far, back = false) => {
  const c = Math.cos(angle), s = Math.sin(angle), by = far + (back ? make.rear : -make.rear);
  return { x: x + by * c, z: z + by * s, a: angle + (back ? Math.PI : 0) };
};
// Every half metre of a plan, as the box of the car.
function* boxes(arcs) {
  for (const arc of arcs) for (let far = 0; far <= arc.length; far += 0.5) {
    const { x, z, a } = rolled(arc, far);
    yield { x: x + make.rear * Math.cos(a), z: z + make.rear * Math.sin(a), angle: a, length: make.length, width: make.width };
  }
}

test('there is a way out of every drive, and it ends along the road', () => {
  assert.ok(owned.length > 12);
  for (const home of owned) for (const back of [false, true]) {
    const way = wayFrom(home, 'lidl', 0), found = plan(groundOf(home), way, inDrive(home, make.length / 2 + 0.6, back));
    assert.ok(found, `home ${home.index} ${back ? 'backed in' : 'nose in'}`);
    const last = found.arcs.at(-1), end = { ...rolled(last, last.length) }, road = read(way, found.at);
    assert.ok(Math.hypot(end.x - road.x, end.z - road.z) < 0.2, `home ${home.index} beside the line`);
    assert.ok(Math.cos(end.a) * road.c + Math.sin(end.a) * road.s > 0.999, `home ${home.index} askew`);
    for (const box of boxes(found.arcs)) for (const thing of groundOf(home).things) assert.ok(between(box, thing) > 0, `home ${home.index} through something`);
    assert.equal(found.arcs[0].gear, back ? 1 : -1);
  }
});

test('a way in ends at the very place it was thought out for', () => {
  const [home] = owned, at = inDrive(home, 4, true), way = wayHome(home, 0), found = plan(groundOf(home), way, at, { into: true });
  const legs = byGear(found.arcs.map(turnedBack).reverse()).map((arcs) => lay('in', [arcs], 2)), last = legs.at(-1), end = read(last, longOf(last));
  assert.ok(Math.hypot(end.x - at.x, end.z - at.z) < 1e-3);
  assert.ok(Math.cos(at.a) * end.c + Math.sin(at.a) * end.s > 0.99999);
  assert.equal(last.gear, -1);
  // Each part begins where the last one ended.
  legs.reduce((a, b) => {
    const { x, z } = read(a, longOf(a));
    assert.ok(Math.hypot(x - b.x[0], z - b.z[0]) < 1e-3);
    return b;
  });
  assert.ok(Math.abs(lengthOf(found.arcs) - legs.reduce((sum, leg) => sum + longOf(leg), 0)) < 1e-6);
});

test('nobody thinks of a way through a car, or into one', () => {
  const [home] = owned, way = wayFrom(home, 'lidl', 0), here = inDrive(home, 3), { x, z, angle } = home.drive;
  const car = (far) => ({ kind: 'parked', x: x + far * Math.cos(angle), z: z + far * Math.sin(angle), angle, length: 4.2, width: 1.8, vx: 0, vz: 0 });
  assert.ok(!plan(groundOf(home), way, here, { crowd: { count: 1, who: [car(-2)] } }));
  assert.ok(!plan(groundOf(home), way, here, { into: true, crowd: { count: 1, who: [car(3)] } }));
  assert.ok(plan(groundOf(home), way, here, { crowd: { count: 1, who: [{ ...car(-2), vx: 3 }] } }), 'somebody who drives by');
});

const driver = (seed, way, paint = ordinary[seed % ordinary.length]) => {
  const d = createDriver('own:' + seed, chassis(paint), way, seed * 97, 0);
  d.at = lapOf(way)?.enters ?? 0;
  return d;
};
test('everybody likes another place in the car park, and all of them can be stood at', () => {
  const way = lotWay('avenue'), spots = new Set(), angles = new Set(), out = { x: 0, z: 0, angle: 0, worse: 0, at: 0 };
  for (let seed = 1; seed < 25; seed++) {
    const d = driver(seed, way), best = { worse: Infinity };
    for (let n = 0; n < thoughts(); n++) if (think(n, d, undefined, way, nobody, [], out) && out.worse < best.worse) Object.assign(best, out);
    assert.ok(best.worse < Infinity);
    const box = { ...best, length: d.make.length, width: d.make.width };
    for (const thing of lot.things) assert.ok(between(box, thing) > 0);
    spots.add(Math.round(best.x / 2) + ' ' + Math.round(best.z / 2));
    angles.add(Math.round(best.angle * 50));
  }
  assert.ok(spots.size > 8, `${spots.size} places`);
  assert.ok(angles.size > 8, `${angles.size} angles`);
});

test('where somebody stands or is about to, nobody else wants to', () => {
  const way = lotWay('avenue'), out = { x: 0, z: 0, angle: 0, worse: 0, at: 0 }, taken = [];
  for (let seed = 1; seed < 20; seed++) {
    const d = driver(seed, way), best = { worse: Infinity };
    for (let n = 0; n < thoughts(); n++) if (think(n, d, undefined, way, nobody, taken, out) && out.worse < best.worse) Object.assign(best, out);
    if (best.worse === Infinity) continue;
    const box = { ...best, length: d.make.length, width: d.make.width };
    for (const other of taken) assert.ok(between(box, other) > 0.1);
    taken.push(box);
  }
  // Many stand there already, and still most of nineteen find a place.
  assert.ok(taken.length > 11, String(taken.length));
});

test('at home there are the drive and the kerb', () => {
  const out = { x: 0, z: 0, angle: 0, worse: 0, at: 0 }, depths = new Set();
  for (const home of owned) {
    const way = wayHome(home, 0.1), d = driver(home.index + 1, way, paintOf('city'));
    let some = 0;
    for (let n = 0; n < thoughts(home); n++) if (think(n, d, home, way, nobody, [], out)) {
      some++;
      depths.add(Math.round(Math.hypot(out.x - home.drive.x, out.z - home.drive.z)));
      for (const thing of groundOf(home).things) assert.ok(between({ ...out, length: d.make.length, width: d.make.width }, thing) > 0);
    }
    assert.ok(some > 5, `home ${home.index}: ${some}`);
  }
  assert.ok(depths.size > 5);
});
