// The simpler forms that take over far from the camera: as tall, as wide and of the same
// colours as the near ones, and a fraction of the work.
import assert from 'node:assert/strict';
import test from 'node:test';
import { asBicycle, left, parkedBike, seated } from '../lib/street/model/bicycles.ts';
import { farBicycle, farCyclist, farSeat } from '../lib/street/model/bicycles/far.ts';
import { cycleRim, fork, whirling } from '../lib/street/model/bicycles/wheels.ts';
import { homeLeaf, sliding, windowLeaves } from '../lib/street/model/building.ts';
import { deadSignal, lamps, streetLamps } from '../lib/street/model/furniture.ts';
import { cyclists } from '../lib/street/model/people/cyclists.ts';
import { levels } from '../lib/street/model/shapes.ts';
import { under } from '../lib/street/model/trains/light.ts';
import { Model } from '../lib/street/render.ts';
import { facesOf } from '../lib/street/render/pack.ts';
import { worn } from '../lib/street/render/mesh.ts';
import { CYCLISTS, SEAT, SEATS } from '../lib/street/who.ts';
import { built, close, reach } from './helpers/meshes.mjs';

// A pixel at the distance where it changes, in metres: a metre is 360 of them at one.
const same = (near, far, until, what) => {
  for (const axis of [0, 1, 2]) for (const end of [0, 1])
    close(reach(far, axis)[end], reach(near, axis)[end], (1.5 * until) / 360, `${what}, axis ${axis}`);
};
const posts = [];
streetLamps(new Model([]), true, posts);
const fixed = { lamp: posts.map(({ mesh }) => mesh), signal: [...lamps, deadSignal], window: windowLeaves.flat(), door: [homeLeaf, ...sliding.flat()] };

test('what stands in the street keeps its size, with less than half of the faces', () => {
  for (const [name, list] of Object.entries(fixed)) for (const near of new Set(list)) {
    const { distant: far, until } = near;
    assert.ok(until >= 45 && until <= 60, name + ' changes at ' + until);
    assert.ok(far.length * 2 <= near.length + 1, `${name}: ${far.length} faces of ${near.length}`);
    assert.ok(facesOf(far).groups <= facesOf(near).groups * 0.7, `${name}: ${facesOf(far).groups} groups of ${facesOf(near).groups}`);
    same(near, far, until, name);
  }
});

test('a traffic light shows the same lamps from afar, and one without power none', () => {
  // A colour above 24 bits shines by itself.
  const lit = (mesh) => mesh.filter(({ colour }) => colour > 0xffffff).map(({ colour, points }) => colour + ' at ' + (points.reduce((sum, p) => sum + p[1], 0) / points.length).toFixed(1)).sort();
  // The one on the road, and the one for people on foot, on both sides.
  for (const mesh of lamps) {
    assert.equal(lit(mesh).length, 3);
    assert.deepEqual(lit(mesh.distant), lit(mesh));
  }
  assert.deepEqual([lit(deadSignal), lit(deadSignal.distant)], [[], []]);
});

test('a wheel gets simpler twice and stays as large', () => {
  const chain = [cycleRim, cycleRim.distant, cycleRim.distant.distant];
  assert.deepEqual(chain.map(({ until }) => until), [14, 36, undefined]);
  const [whole, flat, line] = chain.map((mesh) => facesOf(mesh).groups);
  assert.ok(whole <= 27 && flat <= 5 && line === 1, [whole, flat, line].join());
  same(cycleRim, chain[1], 14, 'rim');
  same(cycleRim, chain[2], 36, 'line');
  for (const mesh of [fork, whirling]) {
    assert.ok(mesh.distant.length < mesh.length / 2);
    same(mesh, mesh.distant, mesh.until, 'part of a wheel');
  }
});

test('whoever rides is one mesh from across the square, with both wheels and the same clothes', () => {
  for (let rider = 0; rider < CYCLISTS; rider++) for (let seat = 0; seat < SEATS; seat++) {
    const near = seated(rider, seat), far = farCyclist(cyclists[rider], farSeat(seat)), what = `rider ${rider}, seat ${seat}`;
    // 23 of them are the lines of the bicycle, which cost next to nothing.
    assert.ok(far.length - far.filter(({ points }) => points.length === 2).length <= 45, what + ' has ' + far.length);
    assert.ok(facesOf(far).groups < facesOf(near).groups, what);
    assert.equal(far.dyes, near.dyes);
    // Hats and hair differ by a hand's breadth, and the wheels reach down to the road.
    close(reach(far, 1)[1], reach(near, 1)[1], 0.2, what + ', height');
    close(reach(far, 1)[0], 0.02, 0.03, what + ', road');
    close(reach(far, 0)[1] - reach(far, 0)[0], 1.76, 0.12, what + ', length');
    for (const { colour, points } of far) {
      assert.ok(worn(far, colour) > 0, what + ' wears a colour nobody chose: ' + colour);
      for (const p of points) assert.ok(p.every(Number.isFinite), what);
    }
  }
});

test('an arm that is held out is held out from afar, to the same side', () => {
  for (const [seat, side] of [[SEAT.armLeft, 0], [SEAT.armRight, 1]]) {
    const far = farCyclist(cyclists[5], seat), near = seated(5, seat);
    close(reach(far, 2)[side], reach(near, 2)[side], 0.1, 'the hand');
    assert.ok(Math.abs(reach(far, 2)[1 - side]) < 0.4);
  }
});

test('a bicycle is put together of parts near by and drawn as one from afar', () => {
  const ride = { speed: 5, distance: 3, curvature: 0, pitch: 0, roll: 0.1 };
  const rider = { id: 'a', x: 3, z: -2, angle: 0.4, step: 5, ride }, alone = { id: 'b', x: 0, z: 0, angle: 0 }, flat = () => 0.12;
  asBicycle(rider, seated(4, 5), 4);
  assert.equal(rider.assemble(flat, true, false).length, 7);
  assert.equal(rider.assemble(flat, false, false).length, 5);
  const [whole, ...rest] = rider.assemble(flat, false, true);
  assert.equal(rest.length, 0);
  assert.deepEqual([whole.x, whole.y, whole.z, whole.angle, whole.roll, whole.pivot], [3, 0.12, -2, 0.4, 0.1, 0]);
  // Made once, and the same one for two places of the pedals that are next to each other.
  rider.step = 4;
  assert.equal(rider.assemble(flat, false, true)[0].mesh, whole.mesh);
  asBicycle(alone, left(7));
  assert.equal(alone.assemble(flat, false, true)[0].mesh, left(7).distant);
  assert.equal(parkedBike.distant.length, farBicycle(cyclists[0]).length);
});

test('a copy in another light changes where the first one does', () => {
  const box = (size) => built((m) => m.box(0, 0, 0, size, 1, 1, 0x445566));
  const mesh = levels(box(2), 30, levels(box(1), undefined, box(0.5))), dark = under(mesh, 'dark');
  assert.deepEqual([dark.until, dark.distant.until, dark.distant.distant.length], [30, undefined, mesh.length]);
});
