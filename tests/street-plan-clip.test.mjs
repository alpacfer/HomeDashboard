import assert from 'node:assert/strict';
import test from 'node:test';
import { area, boxOf, heightOn, inner, outside, turning, within, without } from '../lib/street/plan/clip.ts';

const square = (x, z, side, y = 0) => [[x, y, z], [x + side, y, z], [x + side, y, z + side], [x, y, z + side]];
const covers = (shape, x, z) => shape.every((a, i) => inner(a, shape[(i + 1) % shape.length], x, z) > 0);

test('a square goes round one way, and the other way about it is turned', () => {
  assert.ok(turning(square(0, 0, 2)) > 0);
  assert.ok(turning([...square(0, 0, 2)].reverse()) < 0);
  assert.equal(area(square(3, -4, 2)), 4);
  assert.deepEqual([...boxOf(square(3, -4, 2))], [3, -4, 5, -2]);
});

test('what is left round a hole covers all but the hole, and no place twice', () => {
  const whole = square(0, 0, 10), hole = [[3, 0, 2], [7, 0, 3], [6, 0, 8], [2, 0, 6]];
  const pieces = without(whole, hole);
  assert.ok(Math.abs(pieces.reduce((sum, p) => sum + area(p), 0) - (100 - area(hole))) < 1e-9);
  for (let x = 0.13; x < 10; x += 0.41) for (let z = 0.17; z < 10; z += 0.43)
    assert.equal(pieces.filter((p) => covers(p, x, z)).length, covers(hole, x, z) ? 0 : 1, `at ${x}, ${z}`);
});

test('a shape that a hole does not reach stays the very same one', () => {
  const whole = square(0, 0, 10), away = without(whole, square(20, 0, 3));
  assert.equal(away.length, 1);
  assert.equal(away[0], whole);
  assert.equal(without(square(1, 1, 2), square(0, 0, 10)).length, 0);
});

test('a slope keeps its height where it is cut', () => {
  const slope = [[0, 0, 0], [10, 1, 0], [10, 1, 10], [0, 0, 10]];
  assert.ok(Math.abs(heightOn(slope, 4, 5) - 0.4) < 1e-9);
  for (const piece of without(slope, square(3, 3, 2))) for (const [x, y] of piece) assert.ok(Math.abs(y - x / 10) < 1e-9);
});

test('the part of a line in a shape, and the parts that are in none', () => {
  const [from, to] = within(square(2, -1, 4), [0, 0, 0], [10, 0, 0]);
  assert.ok(Math.abs(from - 0.2) < 1e-9 && Math.abs(to - 0.6) < 1e-9);
  assert.ok(!within(square(2, 5, 4), [0, 0, 0], [10, 0, 0]));
  assert.deepEqual(outside([[0, 1]], [0.2, 0.6]), [[0, 0.2], [0.6, 1]]);
  assert.deepEqual(outside([[0, 0.5]], [0, 1]), []);
});
