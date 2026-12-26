import test from 'node:test';
import assert from 'node:assert/strict';
import { HIGHEST, ridges, ROUND, skyline } from '../lib/street/render/skyline.ts';
import { HEIGHT, Lens, WIDTH } from '../lib/street/render/lens.ts';
import { atmosphere } from '../lib/street/weather.ts';

const column = Int16Array.from({ length: WIDTH }, (_, x) => Math.round((Math.atan((x - WIDTH / 2) / 386) * ROUND) / (2 * Math.PI)));
function drawn({ angle = 0, x = 0, pitch = 0, light = 'day', from = 0, to = HEIGHT, near } = {}) {
  const lens = new Lens(1), pixels = new Uint32Array(WIDTH * HEIGHT), depth = new Float32Array(WIDTH * HEIGHT);
  lens.aim({ x, z: 0, height: 5, angle, c: Math.cos(angle), s: Math.sin(angle), pitch, tele: 1 });
  if (near) depth.fill(1, 0, WIDTH * near);
  skyline(pixels, depth, atmosphere('clear', light), from, to, lens, column);
  return pixels;
}
const rows = (pixels) => Array.from({ length: HEIGHT }, (_, y) => pixels.subarray(y * WIDTH, (y + 1) * WIDTH).reduce((sum, p) => sum + (p ? 1 : 0), 0));

test('the horizon goes all the way round, with something on it everywhere and no seam', () => {
  for (const ridge of ridges) {
    assert.equal(ridge.length, ROUND);
    for (let i = 0; i < ROUND; i++) assert.ok(ridge[i] >= 1 && ridge[i] <= HIGHEST && Math.abs(ridge[i] - ridge[(i + 1) % ROUND]) <= 3, String(i));
  }
});

test('it lies along the horizon, a few pixels high, behind whatever is nearer', () => {
  const filled = rows(drawn()), middle = HEIGHT / 2;
  assert.ok(filled[middle - 1] === WIDTH && filled[middle + 5] === WIDTH);
  assert.ok(filled.slice(0, middle - HIGHEST - 1).every((n) => n === 0) && filled.slice(middle + 40).every((n) => n === 0));
  // Looking down it goes up, and out of the picture in the end.
  assert.ok(rows(drawn({ pitch: 0.2 }))[middle - 80] > 0);
  assert.ok(rows(drawn({ pitch: 0.9 })).every((n) => n === 0));
  assert.equal(rows(drawn({ near: middle + 2 }))[middle - 1], 0);
});

test('it is as far off from anywhere, goes round with the camera, and is the same in bands of rows', () => {
  assert.deepEqual(drawn({ x: 300 }), drawn());
  assert.notDeepEqual(drawn({ angle: 1 }), drawn());
  const whole = drawn({ light: 'night' }), bands = drawn({ light: 'night', to: 178 });
  drawn({ light: 'night', from: 178 }).forEach((p, i) => p && (bands[i] = p));
  assert.deepEqual(bands, whole);
});
