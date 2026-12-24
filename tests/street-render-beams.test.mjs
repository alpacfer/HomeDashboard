import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, StreetView } from '../lib/street/render.ts';
import { motorwayCars } from '../lib/street/model/vehicles.ts';

const block = [];
new Model(block).floor(-80, 0, -80, 160, 160, 0x777078);
const look = (x, z, height, tx, tz) => {
  const angle = Math.atan2(x - tx, z - tz);
  return { x, z, height, angle, c: Math.cos(angle), s: Math.sin(angle), pitch: Math.atan2(height, Math.hypot(tx - x, tz - z)) };
};
const above = look(0, 24, 18, 0, 0);
const unlit = Object.assign([...motorwayCars[1]], { beams: undefined });
const picture = (camera, light, mesh, angle = 0, more = {}) => {
  const view = new StreetView(2);
  view.doubled = false;
  view.draw(camera, light, block, [{ mesh, x: 0, y: 0, z: 0, angle, ...more }], null, 1);
  return new Uint32Array(view.frame.data.buffer).slice(0, 320 * 180);
};
const bright = (p) => (p & 255) + ((p >> 8) & 255) + ((p >> 16) & 255);
// The pixels that headlights change, as the columns and rows they are in.
const lit = (camera, light, angle, more) => {
  const without = picture(camera, light, unlit, angle, more), cells = [];
  picture(camera, light, motorwayCars[1], angle, more).forEach((p, i) => {
    if (p !== without[i]) cells.push({ column: i % 320, row: Math.floor(i / 320), more: bright(p) - bright(without[i]) });
  });
  return cells;
};

test('headlights light the road ahead of a car, at night only', () => {
  const right = lit(above, 'night', 0), left = lit(above, 'night', Math.PI);
  assert.ok(right.length > 200 && left.length > 200);
  assert.ok(right.every(({ column, more }) => column > 160 && more > 0));
  assert.ok(left.every(({ column, more }) => column < 160 && more > 0));
  assert.equal(lit(above, 'day', 0).length, 0);
  assert.equal(lit(above, 'night', 0, { broken: true }).length, 0, 'a broken lamp gives light');
});

test('a car that drives past, over or away from the camera lights what it should', () => {
  // The camera stands in the light, so part of the fan is behind it.
  const inside = lit(look(6, 0.5, 1.6, 30, 0.5), 'night', 0);
  assert.ok(inside.length > 100 && inside.every(({ more }) => more > 0));
  // With its back to the car, and with the fan ending behind it.
  assert.equal(lit(look(30, 0, 1.6, 60, 0), 'night', 0).length, 0);
  assert.equal(lit(look(0, 160, 40, 0, 0), 'night', 0).length, 0, 'too far away to see');
});
