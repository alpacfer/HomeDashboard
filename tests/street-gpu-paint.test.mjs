import test from 'node:test';
import assert from 'node:assert/strict';
import { chunks, Reaches, Skins, STRIDE } from '../lib/street/gpu.ts';
import { laid, LANES, markOf, meetings, PAINTS } from '../lib/street/gpu/paint.ts';
import { cycleStencil } from '../lib/street/model/markings.ts';
import { asphalt, letters, white } from '../lib/street/model/materials.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { cutAway, Model, solid } from '../lib/street/render.ts';

const flat = () => 0;
const whatIs = (face, land = flat) => laid(face, face.texture.pixels === solid.pixels, cutAway(face.texture), land), isPaint = (face, land) => whatIs(face, land) === 'mark';
const floor = (x, y, z, w, d, colour = white, texture = solid) => { const m = new Model([]); m.floor(x, y, z, w, d, colour, texture); return m.mesh[0]; };

test('paint is what is white and flat on the ground, and the stones of a kerb', () => {
  assert.ok(PAINTS.has(white));
  assert.ok(isPaint(floor(0, 0.03, 0, 3, 0.12)) && isPaint(floor(0, 0.03, 0, 2, 2, white, cycleStencil)));
  assert.ok(isPaint(floor(0, 0.15, 0, 3, 0.15, 0xbdb7a8, { ...solid, overlay: true })));
  // The road, a sill on the first floor, and a wall.
  assert.ok(!isPaint(floor(0, 0.03, 0, 3, 3, 0x777078, asphalt)) && !isPaint(floor(0, 3, 0, 3, 0.12)));
  assert.ok(!isPaint({ ...floor(0, 0.03, 0, 3, 0.12), points: [[0, 0, 0, 0, 0], [1, 0, 0, 0, 0], [1, 0.2, 0, 0, 0], [0, 0.2, 0, 0, 0]] }));
  // How high it is counts from the land.
  assert.ok(isPaint(floor(0, 3, 0, 3, 0.12), () => 2.97));
});

test('the blue of a lane is under the paint, and the letters of a shop over everything', () => {
  for (const blue of LANES) assert.equal(whatIs(floor(0, 0.03, 0, 2, 30, blue, asphalt)), 'lane');
  // One that is no parallelogram cannot be told by its middle and two ways.
  const skewed = floor(0, 0.03, 0, 2, 30, [...LANES][0], asphalt);
  skewed.points[2][0] += 0.5;
  assert.equal(whatIs(skewed), undefined);
  const shop = new Model([]);
  shop.wall(0, 2, 0, 3, 0.5, white, letters('LULU MARKET'), true);
  assert.equal(whatIs(shop.mesh[0]), 'word');
  assert.equal(whatIs({ ...shop.mesh[0], fade: { x: 0, y: 0, z: 0, from: 0, to: 9 } }), undefined, 'it comes and goes');
});

test('a mark is where its corners were, and an arrow the half of its box', () => {
  const line = markOf([[0, 0, 0], [0, 0, 0.2], [4, 0, 0.2], [4, 0, 0]]);
  assert.ok(Math.abs(line.long - 2) < 1e-9 && Math.abs(line.wide - 0.1) < 1e-9 && !line.pointed);
  // The longer way is from its start to its end, whichever corner comes first.
  const turned = markOf([[0, 0, 0], [4, 0, 0], [4, 0, 0.2], [0, 0, 0.2]]);
  assert.ok(Math.abs(turned.long - 2) < 1e-9 && Math.abs(turned.wide - 0.1) < 1e-9);
  const head = markOf([[0, 0, -0.3], [0, 0, 0.3], [0.6, 0, 0]]);
  assert.ok(head.pointed);
  for (const mark of [line, turned, head]) {
    const middle = [0, 1, 2].map((k) => mark.corners.reduce((sum, { at }) => sum + at[k] / 4, 0));
    for (const { at, along, across } of mark.corners) for (const k of [0, 1, 2])
      assert.ok(Math.abs(middle[k] + along * mark.long * mark.end[k] + across * mark.wide * mark.side[k] - at[k]) < 1e-9);
  }
  assert.deepEqual(head.corners.filter(({ along }) => along < 0).map(({ at }) => at), [[0, 0, -0.3], [0, 0, 0.3]]);
});

test('where one line goes on into the next neither grows fainter', () => {
  const faces = [floor(0, 0.03, 0, 3, 0.12), floor(3, 0.03, 0, 3, 0.12), floor(9, 0.03, 0, 3, 0.12), floor(0, 0.15, 5, 3, 0.15, 0xbdb7a8, { ...solid, overlay: true })], meets = meetings(faces, () => true);
  assert.deepEqual(faces.map((face) => meets(face).filter(Boolean).length), [1, 1, 0, 2]);
});

test('the paint of the square lies in a run of its own, between what is whole and what has holes', () => {
  const mesh = neighbourhood(false, []), land = mesh.land ?? flat, wanted = ['lane', 'mark', 'word'].map((what) => mesh.filter((face) => whatIs(face, land) === what).length), found = [0, 0, 0];
  for (const { vertices, indices, runs, whole, counts } of chunks(mesh, 28, new Skins(250), new Reaches(), land)) {
    runs.slice(1, 4).forEach((n, k) => (found[k] += n / 6));
    const cut = runs.at(-1), end = whole + runs[1] + runs[2];
    const signed = new Int8Array(vertices), floats = new Float32Array(vertices);
    assert.equal(runs.reduce((sum, n) => sum + n, 0), indices.length);
    assert.ok(counts.whole[0] <= whole && counts.cut[0] <= cut);
    for (const i of indices.subarray(whole, end)) {
      const at = i * STRIDE;
      // A sign or a word has its texture instead.
      if (signed[at + 31]) assert.ok(floats[at / 4 + 3] >= floats[at / 4 + 4] * 0.999 || Math.abs(signed[at + 35]) === 2, 'the long way first');
    }
  }
  assert.deepEqual(found, wanted);
  assert.ok(wanted[0] >= 4 && wanted[1] > 500 && wanted[2] > 50, wanted + ' of them');
});
