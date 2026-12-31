import test from 'node:test';
import assert from 'node:assert/strict';
import { BAND, chunks, CLOTHS, copies, DEEPEST, facing, GROUND, LANES, LEVELS, LIT, moved, pack, panorama, Reaches, SHARPER, SIDE, Skins, STACK, STARTS, stepOf, steps, STRIDE, Supply, TALL, TEXEL, Wardrobe, WIDE, woods, WORN } from '../lib/street/gpu.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { solid, texture } from '../lib/street/render.ts';
import { atmosphere } from '../lib/street/weather.ts';

const face = (points, more = {}) => ({ points: points.map((p) => [...p, 0, 0].slice(0, 5)), colour: 0x336699, texture: solid, shade: 1, surface: 0, ...more });
const wall = (x0, x1, z = 0, more) => face([[x0, 0, z], [x1, 0, z], [x1, 3, z], [x0, 3, z]], more);

test('of two faces in one plane the later one lies behind, and nothing else is touched', () => {
  const first = wall(0, 10), poster = wall(2, 3, 0, { colour: 1 }), beside = wall(10, 20, 0, { colour: 2 }), before = wall(2, 3, 0.05, { colour: 3 }), third = wall(1, 4, 0, { colour: 4 });
  const back = [...steps([first, poster, beside, before, third])];
  assert.deepEqual(back, [0, 1, 0, 0, 2]);
  assert.equal(stepOf(third), 2);
  const many = Array.from({ length: 20 }, (_, i) => wall(0, 1, 0, { colour: i }));
  assert.ok(Math.max(...steps(many)) <= DEEPEST);
  // A plain wall that is there twice looks the same whichever is in front.
  assert.deepEqual([...steps([wall(0, 1), wall(0, 1)])], [0, 0]);
});

test('no two faces of the real square fight for a pixel', () => {
  const mesh = neighbourhood(false);
  steps(mesh);
  // Whoever is in the same plane, and over the other, has another step: asked again from the start.
  const again = steps(mesh);
  assert.ok(again.some((n) => n > 0), 'there are posters on the walls');
  assert.ok(mesh.every((one, i) => stepOf(one) === again[i]), 'it settles');
});

test('faces come as corners and triangles, what has holes last, and small enough to stay exact', () => {
  const skins = new Skins(STACK), reaches = new Reaches(), fade = { x: 1, y: 0, z: 0, from: 0, to: 40 };
  const list = [wall(0, 1, 0, { fade }), wall(5, 9), face([[0, 5, 0], [4, 5, 3]]), face([[0, 0, 0], [1, 0, 0], [0, 1, 0]], { colour: 0x1ffffff })];
  const { vertices, indices, whole, corners } = pack(list, skins, reaches);
  assert.equal(corners, 4 + 4 + 4 + 3);
  assert.equal(vertices.byteLength, corners * STRIDE);
  assert.equal(indices.length, 6 + 6 + 6 + 3);
  assert.equal(whole, 15, 'the one that comes and goes is not first');
  assert.ok(indices.every((n) => n < corners));
  const bytes = new Uint8Array(vertices), floats = new Float32Array(vertices);
  assert.equal(floats[0], 5);
  assert.deepEqual([...bytes.slice(20, 24)], [0x33, 0x66, 0x99, 0]);
  assert.equal(bytes[8 * STRIDE + 23], LIT);
  assert.equal(new Int8Array(vertices)[11 * STRIDE + 31], 1, 'its reach');
  assert.deepEqual(reaches.list[1], [0, 40]);
  assert.equal(pack(list, skins, reaches, 0, undefined, WORN).vertices.byteLength, corners * WORN);
  assert.ok(BAND > 0 && SHARPER > 1);
});

test('a face looks to the side that its points go round, also with three of them in a line', () => {
  assert.deepEqual(facing([[0, 0, 0], [1, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]]).map(Math.abs), [0, 0, 127]);
  assert.deepEqual(facing([[0, 0, 0], [1, 0, 0]]), [0, 0, 0]);
  const [x, y, z] = facing([[0, 0, 0], [3, 0, 0], [3, 3, 3]]);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 127) < 1.5);
});

test('every face is in one square of the ground, and inside its box', () => {
  const list = Array.from({ length: 60 }, (_, i) => wall(i * 3, i * 3 + 1, i)), cut = chunks(list, 28, new Skins(STACK), new Reaches());
  assert.ok(cut.length > 5);
  assert.equal(cut.reduce((sum, { corners }) => sum + corners, 0), 240);
  for (const { vertices, corners, box } of cut) {
    const floats = new Float32Array(vertices);
    for (let i = 0; i < corners; i++) for (let k = 0; k < 3; k++) assert.ok(floats[(i * STRIDE) / 4 + k] >= box[2 * k] - 1e-3 && floats[(i * STRIDE) / 4 + k] <= box[2 * k + 1] + 1e-3);
  }
});

test('from far off a texture is the middle of its texels, and the black behind a hole is in none of them', () => {
  const chess = Uint8Array.from({ length: SIDE * SIDE }, (_, i) => ((i + (i >> 7)) & 1 ? 20 : 12));
  const all = copies(chess);
  assert.equal(all.length, STARTS[LEVELS] * TEXEL);
  for (let level = 1; level < LEVELS; level++) assert.equal(all[STARTS[level] * TEXEL], 128, 'copy ' + level);
  const hedge = copies(Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (i % 4 ? 16 : 0)));
  for (let level = 0; level < LEVELS; level++) assert.equal(hedge[STARTS[level] * TEXEL], 128);
  assert.equal(hedge[STARTS[LEVELS - 1] * TEXEL + 1], Math.round(0.75 * 255));
});

test('a stack of textures that is full gives the plain one', () => {
  const skins = new Skins(3), some = Array.from({ length: 5 }, (_, i) => texture(SIDE, () => 10 + i));
  assert.deepEqual(some.map((one) => skins.of(one)), [1, 2, 0, 0, 0]);
  assert.equal(skins.of(some[1]), 2);
  assert.equal(skins.fresh().length, 3);
  assert.equal(skins.fresh().length, 0, 'each is sent once');
});

test('the sky has every pixel, comes round to where it began, and the woods stand under it', () => {
  for (const light of ['day', 'dusk', 'night']) {
    const sky = panorama(atmosphere('partly', light));
    assert.equal(sky.length, WIDE * TALL * 4);
    // How much the columns change from one to the next, there and everywhere else.
    const change = (a, b) => { let sum = 0; for (let y = 0; y < TALL; y++) for (let k = 0; k < 3; k++) sum += Math.abs(sky[(y * WIDE + a) * 4 + k] - sky[(y * WIDE + b) * 4 + k]); return sum; };
    const usual = Array.from({ length: WIDE - 1 }, (_, x) => change(x, x + 1));
    assert.ok(change(WIDE - 1, 0) <= Math.max(...usual), light + ' has a seam');
  }
  const rows = woods();
  assert.equal(rows.length, WIDE * 4);
  assert.ok(rows.some((n, i) => i % 4 === 2 && n === 255), 'a lit window');
});

test('the street is sent from the camera outwards, each part once, and what is left behind is let go', () => {
  const supply = new Supply((night, loose) => neighbourhood(night, loose ? undefined : [])), outlook = { x: 0, z: 0, light: 'day', kind: 'clear', wet: false, white: false };
  assert.equal(supply.next(), undefined, 'nobody has said where the camera is');
  supply.look(outlook);
  const keys = new Set();
  let ready = 0, sky = 0, corners = 0;
  const take = (most, until = () => false) => {
    const dropped = [];
    for (let i = 0; i < most && !until(); i++) {
      const sent = supply.next();
      if (!sent) return dropped;
      if (sent.sky) sky++;
      if (sent.ready) ready = sent.ready;
      if (sent.piece) {
        const name = sent.piece.set + ' ' + sent.piece.key;
        assert.ok(!keys.has(name), name + ' came twice');
        keys.add(name);
        for (const { corners: n } of sent.piece.chunks) corners += n;
        assert.ok(moved(sent).every((one) => one instanceof ArrayBuffer));
      }
      for (const key of sent.drop?.keys ?? []) {
        assert.ok(keys.delete(sent.drop.set + ' ' + key), 'let go what was never there');
        dropped.push(key);
      }
    }
    return dropped;
  };
  take(1500, () => ready);
  assert.equal(sky, 1);
  assert.equal(ready, 1);
  assert.ok(corners > 50_000, corners + ' corners');
  // Far from the square nobody needs its chairs.
  supply.look({ ...outlook, x: -500, z: -400 });
  const gone = take(4000);
  assert.ok(gone.length > 0, 'nothing was let go');
  assert.equal(supply.next(), undefined, 'and then it is done');
});

test('rain asks for the puddles once, and snow for the tracks of the wheels', () => {
  const supply = new Supply(() => Object.assign([wall(0, 4)], { land: () => 0 }));
  supply.look({ x: 0, z: 0, light: 'day', kind: 'snow', wet: true, white: true });
  let ground = 0, lanes = 0;
  for (let i = 0; i < 200; i++) {
    const sent = supply.next();
    if (!sent) break;
    if (sent.ground) assert.equal(sent.ground.length, GROUND * GROUND * 4, 'x' + ground++);
    if (sent.lanes) assert.equal(sent.lanes.cells.length, LANES.cells ** 2, 'x' + lanes++);
  }
  assert.equal(ground, 1);
  assert.equal(lanes, LANES.squares ** 2);
});

test('clothes are sent once, and forgotten only when nobody has had them for long', () => {
  const wardrobe = new Wardrobe(), mesh = () => Array.from({ length: 500 }, (_, i) => wall(i, i + 1)), first = mesh();
  const id = wardrobe.mesh(first), row = wardrobe.dyes([0xff0000, 0x1ffffff]);
  assert.equal(wardrobe.mesh(first), id);
  const sent = wardrobe.send();
  assert.equal(sent.meshes.length, 1);
  assert.deepEqual([...sent.dyes[0].colours.slice(0, 8)], [255, 0, 0, 0, 255, 255, 255, 255]);
  assert.equal(sent.dyes[0].row, row);
  assert.equal(wardrobe.send(), undefined);
  // Hours of people who walk by, each in a pose of their own.
  const worn = new Set([id]), always = mesh();
  let most = 0;
  for (let i = 0; i < 1500; i++) {
    const kept = wardrobe.mesh(always), one = i % 2 ? undefined : wardrobe.mesh(mesh()), { drop = [], meshes = [] } = wardrobe.send() ?? {};
    for (const { id: n } of meshes) worn.add(n);
    for (const n of drop) assert.ok(worn.delete(n) && n !== kept && n !== one);
    most = Math.max(most, worn.size);
  }
  assert.ok(most < 330, most + ' meshes at once');
  assert.ok(CLOTHS > 100);
});
