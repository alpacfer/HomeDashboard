import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { houseDoors } from '../lib/street/model/town/leaves.ts';
import { homes } from '../lib/street/town/homes.ts';

const draw = (ajar) => {
  const placed = [];
  houseDoors({ place: () => (placed.push({}), placed.at(-1)) }, ajar);
  return placed;
};

test('a door that is shut is only part of its house', () => {
  assert.equal(draw(() => 0).length, 0);
  assert.equal(draw((i) => (i === 3 ? 0.5 : 0)).length, 2);
});

test('an open one swings out over its step, with the hall behind it, at the height of the sill', () => {
  for (const [i, { door }] of homes.entries()) {
    const [hall, half] = draw((n) => (n === i ? 0.5 : 0)), [, wide] = draw((n) => (n === i ? 1 : 0)), u = Math.cos(door.angle), w = Math.sin(door.angle);
    // How far the free edge of the leaf is in front of the wall.
    const out = ({ x, z, angle }) => (x + Math.cos(angle) - door.x) * u + (z + Math.sin(angle) - door.z) * w;
    assert.ok(out(half) > 0.6 && out(wide) > out(half) && out(wide) < 1.15, `${i}: ${out(half).toFixed(2)}, ${out(wide).toFixed(2)}`);
    assert.ok(Math.hypot(hall.x - door.x, hall.z - door.z) < 0.12);
    const sill = land(door.x + 1.1 * u, door.z + 1.1 * w) + door.foot;
    for (const o of [hall, half, wide]) assert.ok(Math.abs(land(o.x, o.z) + o.y - sill) < 0.01 && o.mesh.length > 0);
  }
});
