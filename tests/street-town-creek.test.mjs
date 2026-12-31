// The creek behind Kongelysvej: where it and its ways are, how that is drawn, and how
// bicycles come to it and home again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE, land } from '../lib/street/land.ts';
import { Model } from '../lib/street/render.ts';
import { creek, ditch } from '../lib/street/model/town/creek.ts';
import { fromCreek, toCreek } from '../lib/street/physics/bikes/creek.ts';
import { benches, byCreek, DEEP, edgeOf, from, HALF, lamps, onStreet, paths, RIM, runs } from '../lib/street/town/creek.ts';
import { SIDE, tileOf } from '../lib/street/town/tiles.ts';

const long = (line) => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);

test('a way for bicycles and a walk go along the creek for more than half a kilometre, and neither is in the water', () => {
  assert.ok(long(paths.bikeNorth.line) + long(paths.bikeSouth.line) > 600);
  assert.ok(long(paths.gravelNorth.line) + long(paths.gravelSouth.line) > 350);
  for (const [name, { kind, line }] of Object.entries(paths)) {
    // The crossing of bricks is the one place where one gets over it, and it is in a pipe there.
    for (const [x, z] of line) for (const run of runs) assert.ok(from(run, x, z) > (kind === 'bricks' ? 3 : RIM + HALF[kind] - 0.6), `${name} at ${x}, ${z} is ${from(run, x, z).toFixed(1)} m from the water`);
  }
});

test('nothing stands in it or on its ways but its own lamps and benches, which keep to the side', () => {
  assert.ok(lamps.length > 15 && benches.length > 3);
  for (const o of lamps) assert.ok(edgeOf(o.x, o.z) > 0.2, `a lamp at ${o.x}, ${o.z}`);
  for (const o of benches) assert.ok(edgeOf(o.x, o.z) > 0.2, `a bench at ${o.x}, ${o.z}`);
  let seen = 0;
  for (let i = -4; i < -1; i++) for (let j = -3; j < 2; j++) {
    const { houses, trees } = tileOf(`${i},${j}`);
    for (const o of [...houses, ...trees]) {
      seen++;
      assert.ok(edgeOf(o.x, o.z) > 0, `something stands on it at ${o.x}, ${o.z}`);
    }
  }
  assert.ok(seen > 200 && SIDE === 128, `${seen} houses and trees`);
  assert.ok(byCreek(-240, -184) && !byCreek(-100, 0) && !byCreek(-260, 100));
});

test('it is cut into the ground, with water at the bottom, and Merianvej goes over it in one piece', () => {
  const mesh = [];
  creek(new Model(mesh), (x) => x < EDGE, false);
  assert.ok(mesh.length > 500 && mesh.length < 6000, `${mesh.length} faces`);
  let deepest = 0;
  for (const { points } of mesh) for (const [x, y, z] of points) {
    assert.ok(Number.isFinite(x + y + z));
    deepest = Math.min(deepest, y - land(x, z));
  }
  assert.ok(deepest < -DEEP + 0.3 && deepest > -DEEP - 1.2, `${deepest}`);
  const [[x, z]] = runs[1];
  assert.ok(ditch(Math.floor(x / 32) * 32, Math.floor(z / 32) * 32, 32).length > 0);
  assert.equal(ditch(-96, 0, 32).length, 0);
  for (const run of runs) assert.ok(from(run, ...onStreet) > 7, 'the creek is in a pipe under the street');
});

test('whoever rides there turns off Ellegårdsvej to the right, both out and home, without a jump', () => {
  for (const [name, lay] of [['out', toCreek], ['home', fromCreek]]) {
    const line = [];
    lay({ add: (x, z) => line.push([x, z]), bend: () => line.push(undefined) }, 0.5, 7, 0.4);
    const bend = line.indexOf(undefined), before = line[bend - 1], after = line[bend + 1];
    assert.ok(bend > 20 && line.length - bend > 100, name);
    assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 7, `${name}: the bend is ${Math.hypot(before[0] - after[0], before[1] - after[1])} m`);
    for (let i = 1; i < line.length; i++) if (line[i] && line[i - 1]) assert.ok(Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) < 0.75, `${name} at ${i}`);
    const [a, b] = [line[bend - 8], before], [c, d] = [after, line[bend + 8]];
    assert.ok((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]) > 0, `${name}: to the right`);
    // On the asphalt, and on the right half of it.
    const way = name === 'out' ? line.slice(bend + 20) : line.slice(0, bend - 20), path = name === 'out' ? paths.bikeNorth.line : paths.bikeSouth.line;
    for (const [x, z] of way) assert.ok(from(path, x, z) < HALF.bike - 0.2, `${name}: ${from(path, x, z).toFixed(2)} m from the middle at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});
