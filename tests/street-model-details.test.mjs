import test from 'node:test';
import assert from 'node:assert/strict';
import { Model } from '../lib/street/render.ts';
import { land } from '../lib/street/land.ts';
import { draw } from '../lib/street/model/details.ts';
import { buildCell } from '../lib/street/model/details/cell.ts';
import { house } from '../lib/street/model/details/closer.ts';
import { kinds, sizes } from '../lib/street/town/details.ts';
import { tileOf } from '../lib/street/town/tiles.ts';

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

test('a cell has more in it the nearer one is, and is built in small steps', () => {
  let cells = 0;
  for (let j = -20; j < 0; j++) for (let i = -20; i < -5; i++) {
    const by = [1, 2, 3].map((level) => whole(buildCell(i, j, level, false)));
    if (!by[2].length) continue;
    cells++;
    assert.ok(by[0].length <= by[1].length && by[1].length < by[2].length, `${i},${j}`);
    assert.ok(by[0].length < 400 && by[1].length < 560 && by[2].length < 3600, `${i},${j}: ${by.map((m) => m.length)}`);
    assert.equal(by[2].land, land);
    // Nothing is a number that is none.
    for (const f of by[2]) for (const p of f.points) assert.ok(p.every(Number.isFinite), `${i},${j}`);
  }
  assert.ok(cells > 80, String(cells));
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
