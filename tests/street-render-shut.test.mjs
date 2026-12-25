import test from 'node:test';
import assert from 'node:assert/strict';
import { makes } from '../lib/street/chassis.ts';
import { CYCLISTS, LOOKS, POSE } from '../lib/street/who.ts';
import { flat } from '../lib/street/land.ts';
import { busOf } from '../lib/street/model/buses.ts';
import { seated } from '../lib/street/model/bicycles.ts';
import { WHEELS } from '../lib/street/model/buses/body.ts';
import { car } from '../lib/street/model/cars.ts';
import { shapeOf } from '../lib/street/model/cars/shape.ts';
import { walker } from '../lib/street/model/people.ts';
import { isTruck } from '../lib/street/model/trucks.ts';
import { Cast, drawActor, gather } from '../lib/street/render/actors.ts';
import { Lens } from '../lib/street/render/lens.ts';
import { facesOf, packOf } from '../lib/street/render/pack.ts';
import { Raster, Shades } from '../lib/street/render/raster.ts';
import { hull } from '../lib/street/render/shut.ts';
import { atmosphere } from '../lib/street/weather.ts';
import { built } from './helpers/meshes.mjs';

const shades = new Shades(atmosphere('clear', 'day')), cast = new Cast();
const lens = new Lens(2), size = lens.width * lens.height;
const picture = () => new Raster(lens, new Uint32Array(size), shades);
// One mesh, `off` metres away and from this side, drawn into a raster of its own.
function draw(mesh, { off, angle, height, ...pose }) {
  lens.aim({ x: 0, z: 0, height, angle: 0, pitch: Math.atan2(height - 0.9, off), c: 1, s: 0 });
  const raster = picture(), stage = { lens, raster, ground: () => 0, land: flat, hidden: () => false };
  raster.untouched();
  gather(stage, [{ mesh, x: 0, y: 0, z: -off, angle, ...pose }], cast);
  for (let i = 0; i < cast.count; i++) drawActor(stage, raster, cast, i);
  return raster;
}
// From all sides, so many metres from its end, from the height of a kerb to that of a roof,
// level and as a car leans in a bend.
const views = (half, offs, turns = 6) => offs.flatMap((more, n) => [0.42, 1.2, 3.4].flatMap((height, h) => Array.from({ length: turns }, (_, i) =>
  ({ off: half + more, height, angle: ((i + 0.37 + n / 7 + h / 5) * Math.PI * 2) / turns, ...(i % 3 === 1 && { pitch: 0.05, roll: -0.07 }) }))));

// Draws a mesh from everywhere with and without what looks away. Says how many pixels are
// another colour, and how many of those are holes: the background inside its outline.
function compare(mesh, some) {
  packOf(mesh).faces = undefined;
  const faces = facesOf(mesh), whole = { ...faces, floors: faces.floors.map(() => Infinity) };
  let wrong = 0, holes = 0;
  for (const view of some) {
    packOf(mesh).faces = faces;
    const few = draw(mesh, view);
    packOf(mesh).faces = whole;
    const all = draw(mesh, view);
    for (let k = 0; k < size; k++) if (all.pixels[k] !== few.pixels[k]) {
      wrong++;
      if (!few.materials[k] && [-1, 1, -lens.width, lens.width].every((to) => all.materials[k + to])) holes++;
    }
  }
  packOf(mesh).faces = undefined;
  return { wrong, holes: holes / some.length, closed: faces.outs.reduce((sum, out) => sum + Math.abs(out), 0) / mesh.length };
}
// Through the arches one is meant to see, when no wheel is there.
const plug = (m, { wheels, arch, top, floor, half }) => {
  for (const x of wheels) m.box(x - arch - 0.02, floor, 0.06 - half, 2 * arch + 0.04, top - floor + 0.02, 2 * half - 0.12, 0x111111);
};
function sound(mesh, half, what, closed) {
  const near = compare(mesh, views(half, [1, 2.5])), far = compare(mesh, views(half, [6, 14]));
  assert.ok(near.holes < 3, `${what}: ${near.holes} holes a picture close by`);
  assert.ok(far.holes < 0.4, `${what}: ${far.holes} holes a picture across the street`);
  assert.ok(near.closed >= closed, `${what}: only ${near.closed} of its faces have a side that nobody sees`);
}

// Every make is drawn once, however many wear its paint.
const makesOf = [...new Map(makes.map((make, paint) => [make.style + make.length, paint])).values()];
test('no car has a hole where its far side is left out', () => {
  for (const paint of makesOf) {
    const { style, length } = makes[paint], open = style === 'pickup' || style === 'beetle' || isTruck(paint);
    for (const near of [true, false]) {
      const mesh = built((m) => {
        car(m, paint, { near, open: false });
        if (near && !isTruck(paint)) plug(m, shapeOf(paint));
      });
      sound(mesh, length / 2, `${near ? 'near' : 'parked'} ${paint}, a ${style}`, open ? 0 : 0.25);
    }
  }
});
test('with a door open one looks inside', () => {
  for (const paint of makesOf.filter((paint) => !isTruck(paint))) {
    const mesh = built((m) => car(m, paint, { near: true, open: true }));
    assert.equal(compare(mesh, views(makes[paint].length / 2, [1, 6])).holes, 0, makes[paint].style);
  }
});
test('no bus has a hole', () => {
  for (const modern of [true, false]) {
    const { near, far } = busOf('184', modern);
    sound([...near, ...built((m) => plug(m, { wheels: [WHEELS.rear, WHEELS.front], arch: 0.53, top: 1, floor: 0.3, half: 1.29 }))], 6, 'near', 0.3);
    sound([...far], 6, 'far', 0.3);
  }
});
test('people and bicycles are the same to the pixel', () => {
  const some = views(0.4, [2, 9], 3), exact = (mesh, what) => {
    const { wrong, closed } = compare(mesh, some);
    assert.equal(wrong, 0, what);
    assert.ok(closed > 0.2, `${what}: ${closed}`);
  };
  for (let who = 0; who < LOOKS; who += 7) for (const pose of [POSE.walk + 1, POSE.sit]) exact(walker(who, pose), `${who} in pose ${pose}`);
  for (let rider = 0; rider < CYCLISTS; rider += 7) exact(seated(rider, 3), 'rider ' + rider);
});

test('a box is closed, and one without a wall, a tent and a sheet are not', () => {
  const outs = (draw) => facesOf(built(draw)).outs, box = (m) => m.box(-1, 0.5, -1, 2, 1, 2, 0x888888);
  assert.ok(outs(box).every((out) => out), 'the box');
  assert.ok(outs((m) => { box(m); m.mesh.splice(1, 1); }).every((out) => !out), 'without a wall');
  assert.ok(outs((m) => m.wall(0, 0, 0, 2, 2, 0x888888)).every((out) => !out), 'the sheet');
  // And from under a box without an underside all of it is there.
  const mesh = built(box);
  assert.ok(facesOf(mesh).floors.every((floor) => floor === -Infinity || Math.abs(floor - 0.5) < 1e-9));
  assert.equal(compare(mesh, [{ off: 3, height: 0.1, angle: 0.4 }, { off: 3, height: 0.7, angle: 0.4, roll: 0.3 }]).wrong, 0);
});
test('a hull leaves out what is bent, cut out or a wire', () => {
  const mesh = built((m) => hull(m.mesh, 0.2, () => {
    m.wall(-1, 0.2, 1, 2, 1, 0x888888);
    m.wall(-1, 0.2, -1, 2, 1, 0x888888);
    m.wire([-1, 1, 1], [1, 1, 1], 0x888888);
    m.face([[-1, 1.2, -1], [1, 1.2, -1], [1, 1.6, 1], [-1, 1.2, 1]], 0x888888);
  }));
  assert.deepEqual(mesh.map(({ skin }) => !!skin), [true, true, false, false]);
  assert.equal(mesh[0].skin.out, -mesh[1].skin.out);
  assert.equal(mesh[0].skin.floor, 0.2);
});
