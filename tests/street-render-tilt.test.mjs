import assert from 'node:assert/strict';
import test from 'node:test';
import { garage } from '../lib/street/chassis.ts';
import { CREASE, FALL, flat, land } from '../lib/street/land.ts';
import { interact, traffic } from '../lib/street/model.ts';
import { asBicycle, seated } from '../lib/street/model/bicycles.ts';
import { asBus } from '../lib/street/model/buses.ts';
import { walker } from '../lib/street/model/people.ts';
import { carried } from '../lib/street/model/rescue.ts';
import { asCar, blinkers, doorPanel, parkedCar } from '../lib/street/model/vehicles.ts';
import { Cast as Actors, StreetPhysics } from '../lib/street/physics.ts';
import { Model } from '../lib/street/render.ts';
import { Cast, drawActor, gather, POSE } from '../lib/street/render/actors.ts';
import { Lens } from '../lib/street/render/lens.ts';
import { Raster, Shades } from '../lib/street/render/raster.ts';
import { atmosphere } from '../lib/street/weather.ts';
import { close, corners } from './helpers/meshes.mjs';

const lens = new Lens(1);
lens.aim({ x: 0, z: 22, height: 5, angle: 0, pitch: 0.2, c: 1, s: 0 });
const raster = new Raster(lens, new Uint32Array(lens.width * lens.height), new Shades(atmosphere('clear', 'day')));
// What there is to draw of some actors on this land, each with the numbers of its pose.
function posed(actors, land) {
  const cast = new Cast(), stage = { lens, raster, ground: () => 0, land, hidden: () => false };
  gather(stage, actors, cast);
  return Array.from({ length: cast.count }, (_, i) => ({ mesh: cast.meshes[i], pose: [...cast.poses.subarray(i * POSE, (i + 1) * POSE)] }));
}
// Where a corner of a mesh is in the street, as `place` in lib/street/render/actors.ts has it.
function at([px, py, pz], [x, y, z, angle, spin, pitch, roll, pivot]) {
  let u = Math.cos(spin) * px - Math.sin(spin) * py, v = Math.sin(spin) * px + Math.cos(spin) * py, w = pz;
  const ahead = u;
  if (!pivot && roll) [v, w] = [Math.cos(roll) * v + Math.sin(roll) * w, Math.cos(roll) * w - Math.sin(roll) * v];
  const above = v - pivot, lean = pivot ? roll : 0;
  u -= pitch * above;
  v += pitch * ahead + lean * w;
  w -= lean * above;
  return [x + u * Math.cos(angle) - w * Math.sin(angle), y + v, z + u * Math.sin(angle) + w * Math.cos(angle)];
}

const ride = () => ({ speed: 0, distance: 0.4, curvature: 0.05, pitch: 0, roll: 0 });
const vehicle = (make, angle) => Object.assign({ x: 0.6, y: 0, z: 1, angle, ride: ride() }, make);
const kinds = {
  car: (angle) => { const a = vehicle({ paint: 3 }, angle); asCar(a); return [a]; },
  bus: (angle) => { const a = vehicle({}, angle); asBus(a, { x: 0.6, z: 1, angle, line: '164', direction: 'west' }, 1); return [a]; },
  bicycle: (angle) => { const a = vehicle({}, angle); asBicycle(a, seated(2, 3), 2); return [a]; },
  'parked car': (angle) => { const list = []; parkedCar(list, new Model([]).at(0.6, 0, 1, angle), 5); return list; },
  'car with its door open': (angle) => {
    const a = vehicle({ paint: 3 }, angle), door = { y: 0, aboard: a }, lights = { x: a.x, y: 0, z: a.z, angle, aboard: a };
    asCar(a, true);
    doorPanel(door, a, 3, 0.8);
    lights.mesh = blinkers(a, 0);
    return [a, door, lights];
  },
  'truck with a car on it': (angle) => {
    const cast = new Actors(), unit = Object.assign(cast.place(), vehicle({ paint: garage.tow[0], key: 'unit' }, angle));
    asCar(unit, true);
    for (const up of [0.5, 1]) carried(cast, unit, 3, up);
    for (const a of cast.close()) if (a !== unit) a.aboard = unit;
    return cast.list;
  },
};

test('all of a vehicle is as high above a slope as above a level road, and stays in one piece', () => {
  // What is up on the ramps of a truck is steep already, and two small angles are not quite
  // their sum.
  const slack = (name) => (name.startsWith('truck') ? 0.035 : 0.012);
  // As steep as the steepest road there is, and more than that across.
  for (const [east, south] of [[0.065, 0], [0, -0.05], [0.04, 0.05]]) for (const angle of [0, 0.7, 2.6, -1.9]) for (const [name, make] of Object.entries(kinds)) {
    if (name === 'bicycle' && Math.abs(south * Math.cos(angle) - east * Math.sin(angle)) > 1e-9) continue;
    const hill = (x, z) => 3 + east * x + south * z, level = posed(make(angle), flat), tilted = posed(make(angle), hill);
    assert.equal(tilted.length, level.length, name);
    assert.ok(level.length, name);
    for (const [i, { mesh, pose }] of level.entries()) {
      assert.equal(tilted[i].mesh, mesh);
      for (const p of corners(mesh)) {
        const [x, y, z] = at(p, pose), [u, v, w] = at(p, tilted[i].pose);
        close(v - hill(u, w), y, slack(name) + 0.012 * y, `${name}, ${i}: how high above the road`);
        close(Math.hypot(u - x, w - z), Math.hypot(east, south) * y, name.startsWith('truck') ? 0.06 : 0.03, `${name}, ${i}: how far it goes with the slope`);
      }
    }
  }
});

test('a bicycle climbs a hill and does not lean on one beside it', () => {
  for (const [land, climbs] of [[(x) => 0.06 * x, 0.06], [(x, z) => 0.06 * z, 0]]) for (const { pose } of posed(kinds.bicycle(0), land)) {
    // The front wheel is turned a little.
    close(pose[5], climbs, 0.001, 'climbs');
    assert.equal(pose[6], 0);
  }
});

test('its axles are on the road where that bends, and nothing jumps on the way over', () => {
  let last;
  for (let x = CREASE + 9; x > CREASE - 9; x -= 0.25) {
    const a = vehicle({}, Math.PI);
    asBus(a, { x, z: 1, angle: Math.PI, line: '164', direction: 'west' });
    // The camera goes along.
    lens.aim({ x, z: 22, height: 5, angle: 0, pitch: 0.2, c: 1, s: 0 });
    const { pose } = posed([a], land).find(({ mesh }) => mesh.beams), { front, rear } = a.axles;
    for (const axle of [front, rear]) {
      const [u, v, w] = at([axle, 0, 0], pose);
      close(v, land(u, w), 0.005, 'an axle at ' + x);
    }
    if (last) assert.ok(Math.abs(pose[5] - last[5]) < 0.0015 && Math.abs(pose[1] - last[1]) < 0.012, 'at ' + x);
    last = pose;
  }
  close(last[5], -FALL, 1e-9, 'down the other side');
  lens.aim({ x: 0, z: 22, height: 5, angle: 0, pitch: 0.2, c: 1, s: 0 });
});

test('people stand upright on any slope', () => {
  const [{ pose }] = posed([{ mesh: walker(4, 8), x: 1, y: 0.1, z: 2, angle: 0.5 }], (x, z) => 0.06 * x + 0.05 * z);
  assert.deepEqual(pose.slice(4, 7), [0, 0, 0]);
  close(pose[1], 0.26, 1e-9, 'as high as the ground');
});

test('a car on a slope looks the same to a camera that is tilted along with it', () => {
  // Up a slope of six in a hundred, seen from the side: as many pixels as on the level, give
  // or take, so none of it is taken for its far side and left out.
  const count = (land) => {
    const cast = new Cast(), stage = { lens, raster, ground: () => 0, land, hidden: () => false };
    raster.depth.fill(0);
    raster.untouched();
    gather(stage, kinds.car(0), cast);
    for (let i = 0; i < cast.count; i++) drawActor(stage, raster, cast, i);
    return raster.depth.reduce((sum, near) => sum + (near > 0 ? 1 : 0), 0);
  };
  const level = count(flat), tilted = count((x) => 0.06 * x);
  assert.ok(level > 300 && Math.abs(tilted / level - 1) < 0.05, `${tilted} and ${level}`);
});

test('in the street every vehicle has its axles, and what is fixed to one lies with it', () => {
  const physics = new StreetPhysics();
  let fixed = 0, wheeled = 0;
  // For as long as it takes until somebody with something fixed to them comes by.
  for (let i = 0; i < 60 * 15 * 4 && !(i >= 60 * 15 && fixed > 5); i++) {
    const actors = traffic(i / 15, [], false, 0, i * 67, physics);
    interact(physics, i / 15, actors, []);
    for (const a of actors) {
      // Those on the motorway have a paint and nothing that can be bumped into.
      if (a.kind === 'car' || a.kind === 'bike' || (!a.kind && a.paint !== undefined)) {
        assert.ok(a.axles, a.key);
        wheeled++;
      } else assert.equal(a.axles, undefined, a.key);
      if (!a.parentKey || !actors.some(({ key }) => key === a.parentKey)) continue;
      assert.equal(a.aboard?.key, a.parentKey);
      fixed++;
    }
  }
  assert.ok(wheeled > 1000 && fixed > 5, `${wheeled}, ${fixed}`);
});
