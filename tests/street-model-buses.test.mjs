import assert from 'node:assert/strict';
import test from 'node:test';
import { bus } from '../lib/street/chassis.ts';
import { ENTRY, EXIT } from '../lib/street/platform.ts';
import { asBus, busLeaf, busOf, busSignals, isModern, lines } from '../lib/street/model/buses.ts';
import { WHEELS, busBody, busLamps } from '../lib/street/model/buses/body.ts';
import { blinkers } from '../lib/street/model/vehicles.ts';
import { away, built, close, corners, reach, triangles } from './helpers/meshes.mjs';

const both = lines.flatMap((line) => [false, true].map((modern) => ({ line, modern })));
const still = { speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 };
const at = (trip = {}, more = {}, opening = 0) => {
  const a = { ride: { ...still }, ...more };
  asBus(a, { x: 0, z: 0, angle: 0, line: '184', direction: 'south', ...trip }, opening);
  return a;
};
const parts = (a, near = true) => a.assemble(() => 0, near);
const leaves = (list) => list.filter((part) => part.mesh === busLeaf);

test('a bus is as long and as wide as the physics believes, old or new', () => {
  for (const { line, modern } of both) for (const near of [true, false]) {
    const mesh = built((m) => busBody(m, { line, modern }, near)), low = corners(mesh).filter(([, y, z]) => y < 1 && Math.abs(z) < 1.33);
    close(reach(mesh, 0)[0], -bus.length / 2, 0.09, `the back of a ${line}`);
    close(Math.max(...low.map(([x]) => x)), bus.length / 2, 0.05, `the front of a ${line}`);
    close(Math.max(...low.map(([, , z]) => z)), bus.width / 2, 0.05, `the side of a ${line}`);
    close(reach(mesh, 1)[1], bus.height, 0.25, `the roof of a ${line}`);
    for (const { points } of mesh) assert.ok(points.length <= 8 && points.every((p) => p.every(Number.isFinite)));
  }
});

test('people walk through the same two doorways as ever, and the leaves close them', () => {
  for (const { line, modern } of both) {
    const mesh = built((m) => busBody(m, { line, modern }, true));
    for (const x of [ENTRY, EXIT]) {
      const hole = mesh.find(({ points }) => points.every(([, , z]) => Math.abs(z - 1.333) < 1e-9) && Math.abs(points[0][0] - x + 0.69) < 1e-9);
      assert.ok(hole, `the doorway at ${x} of a ${line}`);
      assert.deepEqual(reach([hole], 1).map((y) => y.toFixed(2)), ['0.31', '2.85']);
    }
  }
  for (const near of [true, false]) {
    const shut = leaves(parts(at(), near)), open = leaves(parts(at({}, {}, 1), near));
    assert.deepEqual(shut.map(({ x }) => x.toFixed(3)), [ENTRY - 0.334, ENTRY + 0.334, EXIT - 0.334, EXIT + 0.334].map((x) => x.toFixed(3)));
    assert.deepEqual(open.map(({ x }) => x.toFixed(3)), [ENTRY - 0.984, ENTRY + 0.984, EXIT - 0.984, EXIT + 0.984].map((x) => x.toFixed(3)));
    for (const { z } of [...shut, ...open]) close(z, 1.37, 1e-9, 'a leaf');
  }
  // Nobody trips over a wheel.
  for (const [axle, door] of [[WHEELS.rear, EXIT], [WHEELS.front, ENTRY]]) assert.ok(Math.abs(axle - door) > 0.69 + WHEELS.radius);
});

test('its wheels roll and steer, and its doors lean along with it', () => {
  const list = parts(at({}, { ride: { speed: 6, distance: 2, curvature: 0.08, pitch: 0.03, roll: 0.05 } }));
  const wheels = list.filter((part) => part.spin);
  assert.equal(wheels.length, 4);
  for (const wheel of wheels) {
    close(wheel.y, WHEELS.radius, 1e-9, 'a wheel');
    const turned = Math.abs(Math.sin(wheel.angle));
    assert.ok(wheel.x > 0 ? turned > 0.3 : turned < 1e-9);
  }
  // Wherever the hole goes, the leaf goes too.
  const body = list.find((part) => part.mesh.length > 100), [front] = leaves(list);
  assert.equal(front.pitch, body.pitch);
  close(front.y - body.y, 0.03 * front.x + 0.05 * 1.37, 1e-9, 'the height of a leaf');
});

test('the lamps of a bus lie on its body, and each side has its own', () => {
  for (const modern of [false, true]) {
    const body = built((m) => busBody(m, { line: '184', modern }, true));
    for (const kind of ['brake', 'reverse', [-1], [1]]) for (const { points, colour } of built((m) => busLamps(m, modern, kind))) {
      const middle = [0, 1, 2].map((axis) => points.reduce((sum, p) => sum + p[axis], 0) / points.length);
      assert.ok(colour > 0xffffff);
      assert.ok(away(middle, body) < 0.08, `${kind} of the ${modern ? 'new' : 'old'} one is ${away(middle, body).toFixed(2)} m off`);
      if (typeof kind === 'string') assert.ok(middle[0] < -5.9);
      else assert.ok(middle[2] * kind[0] > 0.7);
    }
  }
  const plain = parts(at()).length;
  assert.equal(parts(at({}, { braking: true })).length, plain + 1);
  assert.equal(parts(at({}, { ride: { ...still, speed: -1 } })).length, plain + 1);
  const a = at();
  for (const side of [-1, 0, 1]) assert.ok(blinkers(a, side) === busSignals(a.mesh, side) && blinkers(a, side).length);
});

test('there are old ones and new ones, and every line has its colours', () => {
  const colours = (line, modern) => new Set(busOf(line, modern).near.map(({ colour }) => colour));
  assert.ok(colours('150S', true).has(0x2674bc) && !colours('184', true).has(0x2674bc) && !colours('164', false).has(0x2674bc));
  assert.deepEqual(['south', 'north', 'west'].map((to) => isModern('184', to)), [true, false, false]);
  assert.deepEqual(['south', 'north', 'west'].map((to) => isModern('150S', to)), [true, true, true]);
  assert.ok(busOf('184', false) === busOf('184', false) && busOf('184', false).near !== busOf('184', true).near);
  assert.equal(busOf('6A', true), undefined);
});

test('a bus is cheap to draw, and more so from afar', () => {
  const cost = (list) => list.reduce((sum, part) => sum + triangles(part.mesh), 0);
  for (const direction of ['north', 'south']) for (const line of lines) {
    const near = cost(parts(at({ line, direction }, { braking: true }))), far = cost(parts(at({ line, direction }), false));
    assert.ok(near < 900 && far < 240, `a ${line} is ${near} triangles, and ${far} from afar`);
    assert.equal(at({ line, direction }).mesh.beams, 6);
  }
});
