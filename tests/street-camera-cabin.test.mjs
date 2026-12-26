import test from 'node:test';
import assert from 'node:assert/strict';
import { PASSENGER, drawCabin, pour, projected } from '../lib/street/camera/cabin.ts';
import { cameraDetails } from '../lib/street/camera.ts';
import { blinksOf } from '../lib/street/model.ts';
import { createFrame, fillPolygon } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';
import { HEIGHT, Lens, WIDTH } from '../lib/street/render/lens.ts';

const drawn = (night, left) => {
  const frame = createFrame(WIDTH, HEIGHT);
  drawCabin(frame, night, left);
  return frame;
};
const solid = ({ data }, x, y) => data[4 * (y * WIDTH + x) + 3] > 0;

test('the bus is where the street would see it, through the same lens', () => {
  const { turn, pitch, tele, y, z } = PASSENGER, lens = new Lens(1);
  lens.aim({ x: 0, z: 0, height: y, angle: 0, c: 1, s: 0, pitch, tele });
  // Ahead of the passenger along their gaze, level with their eyes: over the middle.
  const spot = (far, up) => [far * Math.cos(turn), y + up, z + far * Math.sin(turn)];
  const [middle] = projected([spot(3, 0), spot(3, 0.1), spot(3.1, 0)]);
  assert.ok(Math.abs(middle[0] - WIDTH / 2) < 1e-6);
  assert.ok(Math.abs(middle[1] - (HEIGHT / 2 - Math.tan(pitch) * lens.focal)) < 1e-6);
});

test('nothing is drawn off the screen or from behind the passenger', () => {
  for (const [x, y] of projected([[-9, 0, -9], [9, 0, -9], [9, 0, 9], [-9, 0, 9]])) assert.ok(x > -1e-6 && x < WIDTH + 1e-6 && y > -1e-6 && y < HEIGHT + 1e-6);
  assert.equal(projected([[-3, 1, 0], [-3, 2, 0], [-3, 2, -1]]).length, 0);
});

test('a shape is filled with the pixels that fillPolygon would give it, on the screen and over its edges', () => {
  for (let i = 0; i < 60; i++) {
    const x = 20 + 11 * i, y = 6 * i, r = 3 + i * 1.7, corners = 3 + (i % 5);
    const shape = Array.from({ length: corners }, (_, k) => [x + r * Math.cos(i + (2 * Math.PI * k) / corners), y + 0.6 * r * Math.sin(i + (2 * Math.PI * k) / corners)]);
    const [a, b] = [pour, fillPolygon].map((fill) => {
      const frame = createFrame(WIDTH, HEIGHT);
      fill(frame, shape, PALETTE.amber);
      return Buffer.from(frame.data.buffer);
    });
    assert.ok(a.equals(b), 'shape ' + i);
  }
});

test('there is a bus all round, and a large window to see the street through', () => {
  for (const night of [false, true]) for (const left of [false, true]) {
    const frame = drawn(night, left), across = (x) => (left ? WIDTH - 1 - x : x);
    let open = 0;
    // The board with the buses begins at row 268.
    for (let y = 0; y < 262; y++) for (let x = 0; x < WIDTH; x++) open += !solid(frame, x, y);
    assert.ok(open > 0.4 * 262 * WIDTH && open < 0.65 * 262 * WIDTH, 'open: ' + open / 262 / WIDTH);
    // The ceiling, and the floor and the seats: nothing of the road shows under the bus.
    for (const [x, y] of [[60, 40], [20, 250], [150, 250], [300, 255], [40, 355], [330, 355]]) assert.ok(solid(frame, across(x), y), x + ' ' + y);
    // And the street, by the passenger and through the windscreen.
    for (const [x, y] of [[480, 120], [600, 200], [30, 130]]) assert.ok(!solid(frame, across(x), y), x + ' ' + y);
  }
});

test('it is painted in the colours of the palette, and otherwise at night', () => {
  const palette = new Set(Object.values(PALETTE).map((colour) => colour.join())), seen = [];
  for (const night of [false, true]) {
    const { data } = drawn(night, false), used = new Set();
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) used.add(data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
    for (const colour of used) assert.ok(palette.has(colour), colour);
    seen.push([...used].sort().join(' '));
  }
  assert.notEqual(seen[0], seen[1]);
});

test('it goes over a picture and leaves the windows as they were', () => {
  const frame = createFrame(WIDTH, HEIGHT);
  new Uint32Array(frame.data.buffer).fill(0xff123456);
  cameraDetails(frame, 'seatRight', 0, false);
  const inside = drawn(false, false), a = new Uint32Array(frame.data.buffer), b = new Uint32Array(inside.data.buffer);
  assert.ok(a.every((pixel, i) => pixel === (b[i] || 0xff123456)));
});

test('behind the wheel the arrow on the side that the car turns to lights up, in time with the lamps outside', () => {
  const lit = (blinks) => {
    const frame = createFrame(WIDTH, HEIGHT), dark = createFrame(WIDTH, HEIGHT), sides = [0, 0];
    cameraDetails(frame, 'wheel', 1, false, blinks);
    cameraDetails(dark, 'wheel', 1, false);
    for (let i = 0; i < frame.data.length; i += 4) if ([0, 1, 2].some((k) => frame.data[i + k] !== dark.data[i + k])) sides[+((i / 4) % WIDTH > 264)]++;
    return sides;
  };
  const [[left, none], [gone, right], both] = [-1, 1, 0].map(lit);
  assert.ok(left > 50 && right > 50 && !none && !gone);
  assert.deepEqual(both, [left, right]);
  assert.deepEqual(lit(undefined), [0, 0]);
  const car = { kind: 'car', x: 0, z: 0, angle: 0 }, on = (more) => [0.1, 0.4].map((t) => blinksOf({ ...car, ...more }, t));
  assert.deepEqual(on({ signal: -1 }), [undefined, -1]);
  assert.deepEqual(on({ signal: 1, disabled: true }), [undefined, 0]);
  assert.deepEqual(on({}), [undefined, undefined]);
  assert.deepEqual(on({ signal: 1, kind: 'bike' }), [undefined, undefined]);
});
