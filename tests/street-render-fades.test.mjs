import test from 'node:test';
import assert from 'node:assert/strict';
import { aim } from '../lib/street/camera/framing.ts';
import { ALL, Model, PlateMaker, shown, StreetView } from '../lib/street/render.ts';
import { dotsOf, dotsOn, fadesOf } from '../lib/street/render/fades.ts';

const count = (dots) => dots.toString(2).replaceAll('0', '').length;

test('something comes in dot by dot, and what it takes the place of goes by the same ones', () => {
  let before = 16;
  for (let away = 10; away < 25; away += 0.05) {
    const near = shown(0, 20, away), far = shown(20, 90, away);
    assert.equal(near & far, 0, String(away));
    assert.equal(near | far, ALL, String(away));
    // Never more than one dot of the sixteen for a step of five centimetres.
    assert.ok(before - count(near) >= 0 && before - count(near) <= 1, String(away));
    before = count(near);
  }
  assert.equal(shown(0, 20, 16), ALL);
  assert.equal(shown(0, 20, 20), 0);
  assert.equal(shown(20, 90, 95), 0);
});

test('the dots of a thing are the same as numbers and as faces, and no group is left out too soon', () => {
  const camera = aim(0, 9, 1.6, 0, 0, 1), fades = [undefined, { x: 0, y: 1, z: 0, from: 0, to: 10 }, { x: 0, y: 1, z: -40, from: 20, to: 60 }];
  const mesh = Array.from({ length: 40 }, (_, i) => ({ fade: fades[i % 3] })), spheres = new Float32Array([0, 0, 0, 5, 30, 0, 0, 5, 0, 0, 0, 5]);
  const found = fadesOf(mesh, 16, spheres);
  mesh.forEach(({ fade }, i) => assert.equal(dotsOf(found, found.of[i], camera), fade ? dotsOn(fade, camera) : ALL, String(i)));
  assert.deepEqual([...found.reach], [Infinity, Infinity, Infinity]);
  const alone = fadesOf(mesh.slice(0, 16).map(() => ({ fade: fades[1] })), 16, new Float32Array([30, 1, 0, 5]));
  assert.equal(alone.reach[0], 40);
  assert.equal(fadesOf([{}, {}], 16, spheres), undefined);
});

// Two walls in one place, of which each camera sees the one or the other, or some of both.
test('neither of the two ways to draw it leaves a gap where one takes the place of the other', () => {
  const mesh = [], m = new Model(mesh);
  m.floor(-60, 0, -60, 120, 120, 0x6f8a4a);
  const swap = { x: 0, y: 1, z: 0 };
  m.wall(-3, 0, 0, 6, 4, 0xb03a2e);
  mesh.at(-1).fade = { ...swap, from: 0, to: 20 };
  m.wall(-3, 0, 0, 6, 4, 0x2f5fb0);
  mesh.at(-1).fade = { ...swap, from: 20, to: 90 };
  const pixels = ({ data }) => new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const redder = (colour) => (colour & 255) > (colour >> 16 & 255) + 20, bluer = (colour) => (colour >> 16 & 255) > (colour & 255) + 20;
  for (const [away, some] of [[12, 'red'], [18.4, 'both'], [30, 'blue']]) {
    const view = new StreetView(1), camera = aim(0, away, 1.6, 0, 0, 1.6), still = pixels(view.draw(camera, 'day', mesh, [], null, 1)).slice();
    const moving = pixels(new PlateMaker(() => mesh).make({ ...view.order(camera, 1), id: 1, zoom: 1 }).frame);
    for (const picture of [still, moving]) {
      let red = 0, blue = 0, other = 0;
      for (let y = 176; y < 184; y++) for (let x = 312; x < 328; x++) {
        const colour = picture[y * 640 + x];
        if (redder(colour)) red++;
        else if (bluer(colour)) blue++;
        else other++;
      }
      assert.equal(other, 0, `${away}: ${other} of neither`);
      assert.ok(some === 'both' ? red > 16 && blue > 16 : some === 'red' ? !blue : !red, `${away}: ${red} and ${blue}`);
    }
  }
});
