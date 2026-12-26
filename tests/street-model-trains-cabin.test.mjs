import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { walker } from '../lib/street/model/people.ts';
import { bodyOf, cabinOf, crowdOf, DOOR, EYES, PLACES, ride, ROOM, sittersOf, trains } from '../lib/street/model/trains.ts';
import { cabinLeaf } from '../lib/street/model/trains/cabin-doors.ts';
import { screens } from '../lib/street/model/trains/cabin.ts';
import { panesOf, within } from '../lib/street/model/trains/places.ts';
import { createActor } from '../lib/street/physics/cast.ts';
import { FOCAL, HEIGHT, WIDTH } from '../lib/street/render.ts';
import { NEAR } from '../lib/street/render/lens.ts';
import { locate } from '../lib/street/town/rail.ts';
import { carOn, Railway } from '../lib/street/trains.ts';
import { POSE } from '../lib/street/who.ts';
import { built } from './helpers/meshes.mjs';

const ENDS = [-1, 0, 1], leaves = (full) => [-1, 1].flatMap((half) => built((m) => cabinLeaf(m, -1, half, full)));

test('a car one stands in is a few hundred faces, the others of its train a quarter of that, and each is made once', () => {
  for (const end of ENDS) {
    const full = cabinOf(end, true), far = cabinOf(end, false);
    assert.ok(full.length + leaves(true).length <= 370 && full.length <= 350, `${end}: ${full.length} faces`);
    assert.ok(far.length <= 100, `${end}: ${far.length} faces from afar`);
    assert.equal(cabinOf(end, true), full);
    assert.equal(cabinOf(end, false), far);
    for (let fill = 0; fill < 6; fill++) {
      assert.ok(crowdOf(end, fill).length < 60);
      assert.equal(crowdOf(end, fill), crowdOf(end, fill + 6));
    }
    for (const { points, shade, colour } of [...full, ...far]) {
      assert.ok(points.flat().every(Number.isFinite) && shade > 0);
      assert.ok(colour > 0xffffff, 'the lamps are always on, also in a tunnel');
    }
  }
});

// Whether a line from one place to another goes through a triangle.
function hits([p, q], a, b, c) {
  const sub = (u, v) => [0, 1, 2].map((k) => u[k] - v[k]), cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], way = sub(q, p), e = sub(b, a), f = sub(c, a), h = cross(way, f), det = dot(e, h);
  if (Math.abs(det) < 1e-12) return false;
  const s = sub(p, a), u = dot(s, h) / det, g = cross(s, e), v = dot(way, g) / det, t = dot(f, g) / det;
  return u >= 0 && v >= 0 && u + v <= 1 && t >= 0 && t <= 1;
}
const through = (line, mesh) => mesh.filter(({ points }) => points.slice(2).some((_, i) => hits(line, points[0], points[i + 1], points[i + 2])));

test('one sees the world through every window, also through both walls of the car', () => {
  for (const end of ENDS) for (const full of [true, false]) {
    const cabin = [...cabinOf(end, full), ...leaves(full)], shell = bodyOf(end, 'close', false);
    for (const hand of [-1, 1]) for (const half of [-1, 1]) {
      for (const [a, b] of panesOf(end === half ? 1 : 0)) for (const u of [0.13, 0.35, 0.5, 0.65, 0.87]) for (const y of [1.76, 1.9, 2.1, 2.3, 2.45, 2.62, 2.75]) {
        // The corners are round, and folding seats stand along the walls of an end car.
        if (((u < 0.2 || u > 0.8) && (y < 1.9 || y > 2.6)) || (end && y < 1.9)) continue;
        const x = half * (a + u * (b - a)), line = [[x, y, hand * 1.48], [x, y, hand * 1.9]];
        assert.deepEqual(through(line, cabin).map(({ colour }) => colour.toString(16)), [], `the window at ${x.toFixed(2)}, ${y}, ${hand}`);
        assert.equal(through(line, shell).length, 0);
      }
      const line = [[half * 0.43, 2.2, hand * 1.48], [half * 0.43, 2.2, hand * 1.9]];
      assert.equal(through(line, cabin).length, 0, 'the window of a door');
      if (hand > 0) assert.equal(through(line, shell).length, 0);
    }
  }
});

test('one looks along the whole train, but not into the cab', () => {
  for (const end of ENDS) for (const full of [true, false]) for (const half of [-1, 1]) for (const z of [-0.55, 0, 0.55]) for (const y of [1.3, 2, EYES.sitting, EYES.standing]) {
    const met = through([[half * 3.4, y, z], [half * 5.3, y, z]], cabinOf(end, full));
    assert.equal(met.length > 0, half === end, `${end} ${half}: ${y} up, ${z} aside`);
  }
});

// The part of a shape nearer than the lens takes in anything, of what is in its picture.
function cutOpen(mesh, { x, y, z, pitch }, turn) {
  const c = Math.cos(turn), s = Math.sin(turn), cp = Math.cos(pitch), sp = Math.sin(pitch), wide = WIDTH / 2 / FOCAL, tall = HEIGHT / 2 / FOCAL;
  const planes = [(p) => p[2] - 0.001, (p) => p[2] * wide - p[0], (p) => p[2] * wide + p[0], (p) => p[2] * tall - p[1], (p) => p[2] * tall + p[1]];
  return mesh.filter(({ points }) => {
    if (points.length < 3) return false;
    let shape = points.map(([px, py, pz]) => {
      const u = px - x, v = py - y, w = pz - z, ahead = u * c + w * s;
      return [w * c - u * s, sp * ahead + cp * v, cp * ahead - sp * v];
    });
    for (const inside of planes) shape = shape.flatMap((a, i) => {
      const b = shape[(i + 1) % shape.length], from = inside(a), to = inside(b), cross = a.map((v, k) => v + ((b[k] - v) * from) / (from - to));
      return [...(from >= 0 ? [a] : []), ...(from * to < 0 ? [cross] : [])];
    });
    return shape.some((p) => p[2] < NEAR);
  });
}
test('from every good place nothing in the picture is so near that it would be cut open', () => {
  assert.ok(cutOpen(cabinOf(0, true), { ...PLACES.window, z: 1.35 }, 0.5).length > 0, 'too near to the wall, and it was not found');
  for (const [name, place] of Object.entries(PLACES)) {
    const end = place.car === 'front' ? 1 : 0;
    assert.ok(within(place.x, place.y, place.z, end) && Math.abs(place.x) < ROOM.half.x && Math.abs(place.z) < ROOM.half.z && place.y < ROOM.ceiling - 0.25, name);
    const mesh = [...cabinOf(end, true), ...leaves(true), ...built((m) => screens(m, end, 'NÆSTE STATION', 'DYSSEGÅRD'))];
    for (let fill = 0; fill < 6; fill++) for (const { x, z, turn, who } of sittersOf(end, fill)) mesh.push(...built((m) => {
      const p = m.at(x, ROOM.floor, z, turn);
      for (const { points } of walker(who, POSE.sit)) p.face(points.map(([a, b, c]) => [a, b, c]), 1);
    }));
    for (const swing of [-1, -0.5, 0, 0.5, 1]) assert.deepEqual(cutOpen(mesh, place, place.turn + swing * place.swing).map(({ points }) => points.map((p) => p.slice(0, 3).map((v) => +v.toFixed(2)).join(' ')).join(' | ')), [], `${name}, turned by ${swing * place.swing}`);
  }
});

test('nobody sits where a camera does, two on one seat or twice in a train', () => {
  const seats = Object.values(PLACES).filter(({ y, car }) => y === EYES.sitting && car === 'middle');
  assert.ok(seats.length >= 2);
  for (let id = 0; id < 6; id++) {
    const everybody = [];
    for (let car = 0; car < 8; car++) {
      const end = car === 0 ? 1 : car === 7 ? -1 : 0, here = sittersOf(end, id + car * 5);
      assert.ok(here.length >= 4, 'an empty car');
      assert.equal(new Set(here.map(({ x, z }) => x + ' ' + z)).size, here.length);
      if (!end) {
        everybody.push(...here.map(({ who }) => who));
        for (const p of here) for (const s of seats) assert.ok(Math.hypot(p.x - s.x, p.z - s.z) > 1.2);
      }
    }
    assert.equal(new Set(everybody).size, everybody.length);
  }
});

// A train at the platform with its doors open, and what is drawn of it for a camera.
const until = Date.parse('2026-12-23T07:15:44Z') / 1000;
const railway = new Railway(1);
for (let s = until - 200; s <= until; s += 1 / 30) railway.step(s, s * 1000);
const train = railway.trains.find(({ way }) => way > 0);
function seen(eye) {
  Object.assign(railway, { eyeX: eye.x, eyeZ: eye.z, eyeY: eye.y });
  const actors = [];
  trains({ place: () => (actors.push(createActor()), actors[actors.length - 1]) }, railway, until, false);
  return new Map(actors.filter(({ key }) => key?.startsWith('train:')).map((a) => [a.key, a.assemble(land, true).map(({ mesh }) => mesh)]));
}
const shells = new Set(ENDS.flatMap((end) => ['far', 'near', 'close'].map((detail) => bodyOf(end, detail, false)[0].points)));
const outside = (meshes) => meshes.some((mesh) => mesh[0] && shells.has(mesh[0].points));
const at = (car, x, z, y = EYES.standing) => ride(train, car, { ...PLACES.ahead, x, y, z }, {});

test('one gets in and out through an open door, and in there the whole train is open', () => {
  assert.ok(train && train.doing === 'standing' && train.opening === 1);
  for (const car of [0, 3, 7]) {
    for (const z of [-3, -2.2, -1.75]) for (const meshes of seen(at(car, 0, z)).values()) assert.ok(outside(meshes));
    for (const z of [-1.65, -1.2, 0, 1.4]) {
      const all = [...seen(at(car, 0, z))].filter(([key]) => key.startsWith('train:farum:'));
      assert.equal(all.length, train.cars);
      for (const [key, meshes] of all) assert.ok(!outside(meshes) && meshes.every((mesh) => mesh.indoors), key);
    }
    // Beside the door one already sees all that will be there a step on.
    const names = (meshes) => meshes.filter((mesh) => mesh.length > 200).map((mesh) => mesh[0].points);
    const key = 'train:farum:' + car;
    assert.deepEqual(names(seen(at(car, 0, -2)).get(key)), names(seen(at(car, 0, -1.6)).get(key)));
  }
  // Another train, a camera on a bridge over this one, and one that nobody gave a height.
  for (const [key, meshes] of seen(at(3, 0, 0))) if (!key.startsWith('train:farum:')) assert.ok(outside(meshes));
  for (const y of [5, undefined]) for (const meshes of seen({ ...at(3, 0, 0), y: y && at(3, 0, 0, y).y }).values()) assert.ok(outside(meshes));
});

test('nothing is made anew for another frame', () => {
  const eye = at(3, 1.6, 0.7, EYES.sitting), first = [...seen(eye).values()].flat(), again = [...seen(eye).values()].flat();
  assert.equal(first.length, again.length);
  first.forEach((mesh, i) => assert.equal(again[i], mesh));
  const faces = first.reduce((sum, mesh) => sum + mesh.length, 0);
  assert.ok(faces < 2700, `${faces} faces in a whole train`);
});

test('a place in a car is where that car is, and looks where it says', () => {
  const spot = {};
  for (const car of [1, 6]) for (const place of Object.values(PLACES)) {
    const out = ride(train, car, place, {}), climb = carOn(train, car, spot), way = spot.angle + place.turn;
    assert.ok(Math.abs(Math.hypot(out.x - spot.x, out.z - spot.z) - Math.hypot(place.x, place.z)) < 1e-9);
    assert.ok(Math.abs(out.y - spot.y - place.y) <= Math.abs(climb) * 5 + 1e-9);
    assert.ok(Math.abs(Math.atan2(out.atZ - out.z, out.atX - out.x) - Math.atan2(Math.sin(way), Math.cos(way))) < 1e-9);
  }
  // The platform is on the left of whoever looks ahead.
  const middle = at(3, 0, 0), door = at(3, DOOR.x, DOOR.z), away = (p) => Math.abs(locate(p.x, p.z).off);
  assert.ok(away(door) < away(middle));
});
