import assert from 'node:assert/strict';
import test from 'node:test';
import { pedal } from '../lib/street/chassis.ts';
import { worn } from '../lib/street/render/mesh.ts';
import { asBicycle, parkedBike, riders } from '../lib/street/model/bicycles.ts';
import { cyclists } from '../lib/street/model/people/cyclists.ts';
import { DYES } from '../lib/street/model/people/shape.ts';
import { CYCLISTS } from '../lib/street/who.ts';

const drawn = (mesh) => mesh.map(({ points, colour }) => points.flat().map((n) => n.toFixed(4)) + ' ' + worn(mesh, colour)).join('|');

test('every rider is somebody else, with a picture for each of the 16 positions of the pedals', () => {
  assert.equal(riders.length, cyclists.length);
  assert.equal(riders.length, CYCLISTS);
  for (const [i, poses] of riders.entries()) {
    assert.equal(poses.length, 16);
    assert.equal(new Set(poses.map(drawn)).size, 16);
    for (const mesh of poses) {
      assert.equal(mesh.dyes.length, DYES);
      assert.ok(mesh.length < 200, i + ' has ' + mesh.length);
      for (const { points, colour } of mesh) {
        assert.ok(worn(mesh, colour) > 0, 'rider ' + i + ' wears a colour nobody chose: ' + colour);
        for (const p of points) assert.ok(p.every(Number.isFinite) && p[1] > 0 && p[1] < 2.2);
      }
    }
  }
  assert.equal(new Set(riders.map(([mesh]) => drawn(mesh))).size, riders.length);
  // The six that come by most differ in what is seen from across the street.
  assert.equal(new Set(cyclists.slice(0, 6).map(({ dyes }) => dyes[4])).size, 6);
});

test('the shoes stay on the pedals', () => {
  for (const poses of riders) for (const [step, mesh] of poses.entries()) for (const side of [-1, 1]) {
    const { x, y } = pedal(step, side), shoe = mesh.filter(({ colour, points }) => colour === 10 && points.every((p) => p[2] * side > 0));
    const middle = shoe.flatMap(({ points }) => points).reduce((sum, p) => [sum[0] + p[0], sum[1] + p[1]], [0, 0]).map((n) => n / shoe.length / 4);
    assert.ok(Math.hypot(middle[0] - x, middle[1] - y) < 0.06, step + ': ' + middle);
  }
});

test('the bicycle that waits outside is the one the pizzas go out on', () => {
  const faces = new Set(riders[0][0]);
  assert.ok(parkedBike.every((face) => faces.has(face)));
  assert.equal(parkedBike.dyes, riders[0][0].dyes);
  const a = { id: 'bike', x: 0, z: 0, angle: 0 };
  asBicycle(a, parkedBike);
  assert.deepEqual([a.kind, a.length, a.width, a.stands, a.key], ['bike', 1.8, 0.54, true, 'bike']);
  assert.equal(a.assemble(() => 0, true).filter((part) => part.mesh === parkedBike).length, 1);
});
