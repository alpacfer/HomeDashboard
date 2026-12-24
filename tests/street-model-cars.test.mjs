import assert from 'node:assert/strict';
import test from 'node:test';
import { makes } from '../lib/street/chassis.ts';
import { car, door, far, hingeOf, lamps } from '../lib/street/model/cars.ts';
import { lookOf } from '../lib/street/model/cars/look.ts';
import { shapeOf } from '../lib/street/model/cars/shape.ts';
import { isTruck } from '../lib/street/model/trucks.ts';
import { asCar, blinkers, distantCars, motorwayCars, turnSignals } from '../lib/street/model/vehicles.ts';
import { away, built, close, corners, reach, triangles } from './helpers/meshes.mjs';

const paints = makes.map((_, paint) => paint);
// Those that cars.ts draws from an outline, and those that are a cab with something behind it.
const [trucks, bodies] = [paints.filter(isTruck), paints.filter((paint) => !isTruck(paint))];
const name = (paint) => `${paint}, a ${makes[paint].style}`;
const whole = (paint) => built((m) => car(m, paint, { near: false, open: false }));
const near = (paint, open = false) => built((m) => car(m, paint, { near: true, open }));
// With lights on the roof, and stripes that go over the doors.
const onDuty = new Set(['police', 'patrol', 'ambulance']);
const parts = (paint, more = {}) => {
  const a = { paint, x: 0, y: 0, z: 0, angle: 0, ride: { speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 }, ...more };
  asCar(a);
  return a.assemble(() => 0, true);
};

test('every body is as long, as wide and as high as the physics believes', () => {
  for (const paint of bodies) {
    const { length, width, height, extra } = makes[paint], mesh = whole(paint), [tail, nose] = reach(mesh, 0);
    close(nose, length / 2, 0.05, `the nose of ${name(paint)}`);
    if (extra !== 'bikes') close(tail, -length / 2, 0.05, `the tail of ${name(paint)}`);
    // Below the mirrors.
    const low = corners(mesh).filter(([, y]) => y < 0.75).map(([, , z]) => z);
    close(Math.max(...low), width / 2, 0.03, `the right side of ${name(paint)}`);
    close(Math.min(...low), -width / 2, 0.03, `the left side of ${name(paint)}`);
    // The lights are what is highest on a van in blue and yellow.
    const top = reach(mesh, 1)[1], roof = Math.max(...shapeOf(paint).roof.map(([, y]) => y));
    close(lookOf(paint).body === 'patrol' || lookOf(paint).body === 'medic' ? top : roof, height, 0.011, `the roof of ${name(paint)}`);
    if (!extra || extra === 'black' || extra === 'white')
      if (!onDuty.has(makes[paint].style) && !lookOf(paint).stripe) close(top, height, 0.03, `the top of ${name(paint)}`);
  }
  for (const paint of trucks) {
    const { length, width, height } = makes[paint], mesh = whole(paint);
    close(reach(mesh, 0)[1], length / 2, 0.06, `the nose of ${name(paint)}`);
    close(reach(mesh, 0)[0], -length / 2, 0.1, `the tail of ${name(paint)}`);
    close(reach(mesh.filter(({ points }) => points.length > 2), 1)[1], height, 0.05, `the top of ${name(paint)}`);
    close(Math.max(...corners(mesh).filter(([, y]) => y < 0.75).map(([, , z]) => z)), width / 2, 0.06, `the side of ${name(paint)}`);
  }
});

test('the wheels stand on the road under the arches, and the metal leaves them room', () => {
  for (const paint of paints) {
    const { front, rear, track } = makes[paint];
    const wheels = parts(paint).slice(0, 8);
    for (const [i, x, z] of [[0, -rear, -track], [2, -rear, track], [4, front, -track], [6, front, track]]) {
      const tyre = wheels[i];
      close(tyre.x, x, 1e-9, `an axle of ${name(paint)}`);
      close(Math.abs(tyre.z), Math.abs(z), 1e-9, `the track of ${name(paint)}`);
      close(tyre.y + reach(tyre.mesh, 1)[0], 0, 0.01, `a tyre of ${name(paint)}`);
    }
  }
  for (const paint of bodies) {
    const { front, rear, radius, width } = makes[paint], { from, to, tail, arch } = shapeOf(paint);
    // The body narrows towards its ends, but not before it is past the wheels. Those
    // of the beetle are out in its wings.
    if (makes[paint].style !== 'beetle') assert.ok(to >= front + arch && (from === tail || from <= -rear - arch), `${name(paint)} narrows over a wheel`);
    for (const [x, y, z] of corners(near(paint))) {
      if (Math.abs(z) < width / 2 - 0.19) continue;
      for (const axle of [-rear, front])
        assert.ok(Math.hypot(x - axle, y - radius) > radius, `${name(paint)} has metal in a wheel, at ${x.toFixed(2)}, ${y.toFixed(2)}`);
    }
  }
});

// How high a vehicle is from its tail to its nose, in steps of 10 cm.
function outline(paint) {
  const mesh = whole(paint).filter(({ points }) => points.length > 2), line = [];
  for (let x = -3; x <= 3; x += 0.1) {
    let top = 0;
    for (const { points } of mesh) points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      if ((a[0] - x) * (b[0] - x) > 0) return;
      const t = a[0] === b[0] ? 1 : (x - a[0]) / (b[0] - a[0]);
      top = Math.max(top, a[1] + (b[1] - a[1]) * t);
    });
    line.push(top);
  }
  return line;
}

test('no two styles have the same outline, and no two vehicles look the same', () => {
  const first = new Map();
  for (const paint of paints) {
    const { style, extra } = makes[paint];
    if (!first.has(style) || (!extra && makes[first.get(style)].extra)) first.set(style, paint);
  }
  const lines = [...first].map(([style, paint]) => [style, outline(paint)]);
  for (const [i, [a, line]] of lines.entries()) for (const [b, other] of lines.slice(i + 1)) {
    // The police drive an estate, and wear something else.
    if ([a, b].sort().join() === 'estate,police') continue;
    const apart = line.reduce((sum, y, k) => sum + Math.abs(y - other[k]), 0) / line.length;
    assert.ok(apart > 0.03, `${a} and ${b} are ${(apart * 100).toFixed(1)} cm apart`);
  }
  for (const draw of [whole, near, (paint) => motorwayCars[paint]])
    assert.equal(new Set(paints.map((paint) => JSON.stringify(draw(paint).map(({ points, colour }) => [points, colour])))).size, makes.length);
});

test('what a car carries shows on its roof or behind it', () => {
  for (const paint of bodies) {
    const { extra, height, length } = makes[paint];
    if (!extra) continue;
    for (const mesh of [near(paint), motorwayCars[paint]]) {
      if (extra === 'bikes') assert.ok(reach(mesh, 0)[0] < -length / 2 - 0.15, name(paint));
      else if (extra === 'black' || extra === 'white')
        assert.ok(mesh.some(({ points, colour }) => colour !== makes[paint].colour && points.length === 4 &&
          points.every(([, y]) => y > height - 0.2)), name(paint));
      // Rails are thinner than a pixel from the bridge.
      else if (extra !== 'rails' || mesh !== motorwayCars[paint]) assert.ok(reach(mesh, 1)[1] > height + 0.03, `${name(paint)} with ${extra}`);
    }
  }
});

test('every lamp that goes on lies on the body, at the end and on the side it speaks for', () => {
  for (const paint of paints) {
    const body = near(paint), { length, width } = makes[paint];
    const lit = (kind) => built((m) => lamps(m, paint, kind));
    for (const kind of ['brake', 'reverse', [-1], [1]]) {
      const mesh = lit(kind);
      assert.ok(mesh.length, `${name(paint)}: ${kind}`);
      for (const { points, colour } of mesh) {
        assert.ok(colour > 0xffffff, 'a lamp gives light of its own');
        const middle = [0, 1, 2].map((axis) => points.reduce((sum, p) => sum + p[axis], 0) / points.length);
        assert.ok(away(middle, body) < 0.12, `${name(paint)}: ${kind} hangs ${away(middle, body).toFixed(2)} m off, at ${middle.map((v) => v.toFixed(2))}`);
        if (typeof kind === 'string') assert.ok(middle[0] < 0, `${name(paint)}: ${kind} is at the back`);
        else assert.ok(middle[2] * kind[0] > width / 4, `${name(paint)}: an indicator in the middle`);
      }
      if (typeof kind === 'string') continue;
      const [tail, nose] = reach(mesh, 0);
      assert.ok(tail < -length / 2 + 0.4 && nose > length / 2 - 0.65, `${name(paint)}: an indicator at each end`);
    }
    // The other side is the same, seen in a mirror.
    const [left, right] = [-1, 1].map((hand) => corners(lit([hand])).map(([x, y, z]) => [x, y, z * hand].map((v) => v.toFixed(3)).join()).sort());
    assert.deepEqual(left, right, name(paint));
    assert.ok(blinkers({ paint }, 1) === turnSignals[2][paint]);
  }
});

test('the lamps of a car come on over its body, and go off again', () => {
  for (const paint of [1, 10, 41]) {
    const plain = parts(paint).length;
    assert.equal(parts(paint, { braking: true }).length, plain + 1);
    assert.equal(parts(paint, { ride: { speed: -1, distance: 0, curvature: 0, pitch: 0, roll: 0 } }).length, plain + 1);
  }
});

test('the open door closes the hole it leaves', () => {
  for (const paint of bodies) {
    const closed = near(paint), open = near(paint, true), hinge = hingeOf(paint), mesh = built((m) => door(m, paint));
    const { door: [from, to] } = shapeOf(paint);
    close(hinge.x, to, 1e-9, name(paint));
    // Hung in its frame, its outer skin is where the skin of the closed car is.
    const outer = mesh[0].points.map(([x, y, z]) => [x + hinge.x, y, z - hinge.z]);
    for (const p of outer) assert.ok(away(p, closed) < 0.09, `the door of ${name(paint)} is ${away(p, closed).toFixed(2)} m off`);
    // And with the door away there is nothing where it was. The police stay in
    // theirs, whose livery goes over the door.
    const middle = [(from + to) / 2, 0.66, -shapeOf(paint).half];
    if (makes[paint].style !== 'beetle' && !onDuty.has(makes[paint].style)) assert.ok(away(middle, open) > away(middle, closed) + 0.05, name(paint));
  }
});

test('a vehicle is cheap to draw, the more so the further away it is', () => {
  const mean = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;
  const near = paints.map((paint) => parts(paint, { braking: true }).reduce((sum, part) => sum + triangles(part.mesh), 0));
  const cost = {
    near: mean(near),
    distant: mean(paints.map((paint) => triangles(distantCars[paint]))),
    motorway: mean(paints.map((paint) => triangles(motorwayCars[paint]))),
  };
  for (const paint of paints) assert.ok(near[paint] < 730, `${name(paint)} is ${near[paint]} triangles`);
  assert.ok(cost.near < 500, `near by ${cost.near}`);
  assert.ok(cost.distant < 200, `far away ${cost.distant}`);
  assert.ok(cost.motorway < 64.5, `on the motorway ${cost.motorway}`);
});

test('a mesh is made once, and the renderer can take every face of it', () => {
  for (const paint of paints) {
    // Not assert.equal, which would write out both of them.
    assert.ok(distantCars[paint] === distantCars[paint]);
    assert.ok(distantCars[paint].distant === motorwayCars[paint]);
    for (const mesh of [whole(paint), near(paint), near(paint, true), built((m) => far(m, paint))]) for (const { points } of mesh) {
      assert.ok(points.length <= 8, `${name(paint)} has a face of ${points.length} corners`);
      assert.ok(points.every((p) => p.every(Number.isFinite)), name(paint));
    }
  }
});
