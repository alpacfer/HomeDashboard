import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbourhood } from '../lib/street/model.ts';
import { aside, closeBy, keepAside, partSeen, PARTS } from '../lib/street/model/details/aside.ts';
import { land } from '../lib/street/land.ts';
import { Model, roadSurface } from '../lib/street/render.ts';
import { gather, sizes } from '../lib/street/town/details.ts';
import { rounds } from '../lib/street/town/details/room.ts';
import { CLOSE } from '../lib/street/town/details/sizes.ts';
import { square } from '../lib/street/town/details/square.ts';

const assets = [], day = neighbourhood(false, assets), night = neighbourhood(true), ground = roadSurface(day);
const whole = (steps) => {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
};
const roomOf = ({ kind, x, z, angle }) => rounds(sizes[kind].w, sizes[kind].d).map(({ u, v, r }) => [x + Math.cos(angle) * u - Math.sin(angle) * v, z + Math.sin(angle) * u + Math.cos(angle) * v, r]);
const where = (o) => `${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`;

test('nothing in the gardens round the square is on paving, or where anybody walks into it', () => {
  assert.ok(square.length > 250, `${square.length} things`);
  const walls = assets.filter((o) => o.length !== undefined && o.width !== undefined);
  assert.ok(walls.length > 100);
  for (const o of square) for (const [x, z, r] of roomOf(o)) {
    for (let k = 0; k < 8; k++) assert.ok(ground(x + r * Math.cos((k * Math.PI) / 4), z + r * Math.sin((k * Math.PI) / 4)) < 0.001, `${where(o)} stands on paving`);
    for (const a of walls) {
      const dx = x - a.x, dz = z - a.z, c = Math.cos(a.angle), s = Math.sin(a.angle);
      assert.ok(Math.max(Math.abs(dx * c + dz * s) - a.length / 2, Math.abs(dz * c - dx * s) - a.width / 2) >= 0.9 * r, `${where(o)} stands in a ${a.kind}`);
    }
  }
});

test('no two of them stand in each other, and each is in one cell', () => {
  const rooms = square.map(roomOf);
  rooms.forEach((one, i) => rooms.slice(0, i).forEach((other, j) => {
    for (const [x, z, r] of one) for (const [u, v, s] of other) assert.ok(Math.hypot(x - u, z - v) > 0.95 * (r + s), `${where(square[i])} and ${where(square[j])}`);
  }));
  const found = [];
  for (let i = -5; i < 5; i++) for (let j = -6; j < 6; j++) found.push(...whole(gather(i * 32, j * 32, 32)));
  for (const o of square) assert.equal(found.filter((one) => one === o).length, 1, where(o));
});

// The last two layers have what the square was built with.
const cells = ({ close }) => close.slice(-2).map((layer) => {
  const parts = [];
  for (let i = -20; i < 20; i++) for (let j = -20; j < 20; j++) if (layer.holds(i, j)) parts.push([i, j, whole(layer.build(i, j))]);
  return { layer, parts };
});
test('the small parts of the square are in cells, each with where it goes, and none of them is a floor', () => {
  for (const mesh of [day, night]) {
    const [parts, close] = cells(mesh), count = (o) => o.parts.reduce((n, [, , faces]) => n + faces.length, 0);
    assert.ok(count(parts) > 3000 && count(close) > 900, `${count(parts)} and ${count(close)} faces`);
    for (const { layer, parts: all } of [parts, close]) for (const [i, j, faces] of all) {
      assert.ok(faces.length < 1300, `${faces.length} faces in one`);
      for (const { points, fade } of faces) {
        assert.ok(fade && fade.from === 0 && fade.to > 5 && fade.to <= layer.reach);
        for (const [x, , z] of points) assert.ok(x > i * layer.side - layer.over && x < (i + 1) * layer.side + layer.over && z > j * layer.side - layer.over && z < (j + 1) * layer.side + layer.over);
        // The kerbs and the ground under people's feet go by the floors of the big mesh.
        const high = points.map(([x, y, z]) => y - land(x, z));
        assert.ok(Math.max(...high) - Math.min(...high) > 0.01 || high[0] > 0.31 || high[0] < 0, `a floor at ${points[0]}`);
      }
    }
  }
});

test('a model that stands somewhere else each time has all of its parts itself', () => {
  const draw = (m) => {
    const p = m.at(10, 1, 5, 0.4);
    p.box(0, 0, 0, 2, 2, 2, 1);
    aside(p, 0.1, 0.4, (p) => p.box(1, 2, 1, 0.1, 0.4, 0.1, 2));
    closeBy(p, (p) => p.wall(0, 0, 3, 1, 1, 3));
  };
  const plain = [], kept = [], layers = keepAside(kept);
  draw(new Model(plain));
  draw(new Model(kept));
  assert.equal(plain.length, 10);
  assert.equal(kept.length, 5);
  const [parts, close] = layers.map((layer) => whole(layer.build(Math.floor(9.9 / layer.side), Math.floor(7 / layer.side))));
  assert.deepEqual(parts.map((face) => face.points), plain.slice(5).map((face) => face.points));
  assert.equal(close.length, 1);
  assert.equal(close[0].fade.to, CLOSE);
  assert.ok(partSeen(0.1, 0.4) < partSeen(0.2, 0.8) && partSeen(3, 3) === PARTS);
});
