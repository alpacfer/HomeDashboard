import test from 'node:test';
import assert from 'node:assert/strict';
import { Model } from '../lib/street/render.ts';
import { land } from '../lib/street/land.ts';
import { draw } from '../lib/street/model/details.ts';
import { details } from '../lib/street/model/details/cell.ts';
import { house, tree as closer } from '../lib/street/model/details/closer.ts';
import { leaves } from '../lib/street/model/materials.ts';
import { crownOf } from '../lib/street/model/town/gardens.ts';
import { kinds, sizes } from '../lib/street/town/details.ts';
import { keys, tileOf } from '../lib/street/town/tiles.ts';

const make = (kind, seed, rich, night = false) => {
  const mesh = [];
  draw(new Model(mesh), kind, seed, rich, night);
  return mesh;
};
const points = (mesh) => mesh.flatMap((f) => f.points);
const shape = (mesh) => mesh.map((f) => f.points.map((p) => p.map((v) => v.toFixed(3)).join()).join(' '));
const seeds = [3, 12345, 987654321], many = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
const whole = (steps) => {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
};

test('everything has a plain form and a rich one, and keeps to its room in both', () => {
  for (const kind of kinds) for (const seed of many) {
    const { w, d, h } = sizes[kind], plain = make(kind, seed, false), rich = make(kind, seed, true);
    assert.ok(plain.length > 0 && plain.length <= 70, `${kind}: ${plain.length} plain`);
    assert.ok(rich.length >= plain.length && rich.length <= 200, `${kind}: ${rich.length} rich, ${plain.length} plain`);
    for (const mesh of [plain, rich]) for (const [x, y, z] of points(mesh)) {
      // Over one's head there is room for a parasol, and for a flag above the roofs.
      const over = y > 6 ? 2.8 : y > 1.7 ? 1.1 : 0.35;
      assert.ok(Math.abs(x) <= w / 2 + over && Math.abs(z) <= d / 2 + over, `${kind} ${seed}: ${x.toFixed(2)}, ${z.toFixed(2)}`);
      assert.ok(y <= h + 0.25 && y > -0.6, `${kind} ${seed}: ${y.toFixed(2)} high`);
    }
  }
});

test('from the same seed it is the same again, by night as well, and from another it is not', () => {
  for (const kind of kinds) for (const rich of [false, true]) {
    const once = make(kind, 777, rich);
    assert.deepEqual(shape(make(kind, 777, rich)), shape(once), kind);
    assert.deepEqual(shape(make(kind, 777, rich, true)), shape(once), kind + ' by night');
  }
  const differs = kinds.filter((kind) => new Set(seeds.map((seed) => JSON.stringify(make(kind, seed, true).map((f) => [f.points, f.colour])))).size > 1);
  assert.ok(differs.length > kinds.length * 0.75, kinds.filter((kind) => !differs.includes(kind)).join());
});

test('both forms are the same size, so that one can take the place of the other', () => {
  for (const kind of kinds) for (const seed of seeds) {
    const [a, b] = [false, true].map((rich) => Math.max(...points(make(kind, seed, rich)).map((p) => p[1])));
    assert.ok(Math.abs(a - b) < 0.12 + 0.22 * Math.max(a, b), `${kind} ${seed}: ${a.toFixed(2)} and ${b.toFixed(2)} high`);
  }
});

test('no face has more corners than the renderer can take', () => {
  for (const kind of kinds) for (const f of make(kind, 5, true)) assert.ok(f.points.length >= 2 && f.points.length <= 8, kind);
});

test('every layer is built in small steps, and each of its faces comes and goes', () => {
  for (const [n, { side, over, reach, holds, build }] of details(false).entries()) {
    let cells = 0;
    for (let j = Math.floor(-640 / side); j * side < 0; j++) for (let i = Math.floor(-640 / side); i * side < -140; i++) {
      if (!holds(i, j)) continue;
      const mesh = whole(build(i, j));
      cells += mesh.length > 0;
      assert.equal(mesh.land, land);
      assert.ok(mesh.length < 1500, `${n} at ${i}, ${j}: ${mesh.length}`);
      for (const { fade, points } of mesh) {
        assert.ok(fade.to <= reach && fade.from < fade.to, `${n} at ${i}, ${j}`);
        for (const [x, y, z] of points) {
          assert.ok(Number.isFinite(x + y + z), `${n} at ${i}, ${j}`);
          assert.ok(x > i * side - over && x < i * side + side + over && z > j * side - over && z < j * side + side + over, `${n} at ${i}, ${j}: ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      }
    }
    assert.ok(cells > 20, `${n}: ${cells}`);
  }
});

test('a thing has both of its forms at one place, and one goes where the other comes', () => {
  const fades = details(false).map(({ side, build }) => {
    const found = new Map();
    for (let j = Math.floor(-512 / side); j * side < -384; j++) for (let i = Math.floor(-640 / side); i * side < -512; i++)
      for (const { fade } of whole(build(i, j))) found.set([fade.x, fade.y, fade.z].map((v) => v.toFixed(3)).join(), fade);
    return found;
  });
  const plain = [...fades[0], ...fades[1], ...fades[2]];
  assert.ok(plain.length > 100, String(plain.length));
  for (const [key, { from }] of plain) assert.equal(fades[3].get(key)?.to, from, key);
});

test('a house is the same by night, with some of its windows lit', () => {
  for (const o of tileOf('-4,-3').houses.concat(tileOf('-3,-2').houses)) {
    const [day, night] = [false, true].map((dark) => {
      const mesh = [], note = [];
      house(new Model(mesh), o, dark, note);
      return { mesh, note };
    });
    assert.equal(day.note.length, night.note.length);
    // By night a lit window has no curtains drawn, so there may be fewer faces, never others.
    const there = new Set(shape(day.mesh));
    for (const face of shape(night.mesh)) assert.ok(there.has(face), `${o.x}, ${o.z}: ${face}`);
  }
});

test('the closer leaves of a tree stay in the round of its crown, in one of its own colours', () => {
  const list = keys.flatMap((key) => tileOf(key).trees).filter(({ kind }) => kind !== 'spruce' && kind !== 'column');
  for (const o of list) {
    const { wide, low, colour } = crownOf(o), middle = (o.height * (1 + low)) / 2, up = (o.height * (1 - low)) / 2, mesh = [];
    closer(new Model(mesh), o);
    const clusters = mesh.filter(({ texture }) => texture === leaves);
    assert.equal(clusters.length, wide > 9 ? 11 : 6);
    for (const face of clusters) {
      const c = [0, 1, 2].map((k) => (face.points[0][k] + face.points[2][k]) / 2), r = Math.hypot(face.points[1][0] - face.points[0][0], face.points[1][2] - face.points[0][2]) / 2;
      const out = Math.hypot(Math.hypot(c[0] - o.x, c[2] - o.z) / (wide / 2 + 0.13), (c[1] - middle) / (up + 0.13)) + Math.max(r / (wide / 2 + 0.13), (r * 0.9) / (up + 0.13));
      assert.ok(out <= 1.0001, `${o.kind} of ${o.height} m at ${o.x}, ${o.z}: ${out.toFixed(3)}`);
      assert.equal(face.colour, colour);
    }
  }
});
