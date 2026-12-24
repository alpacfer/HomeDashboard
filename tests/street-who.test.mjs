import assert from 'node:assert/strict';
import test from 'node:test';
import { CREW, CREW_POSES, LOOKS, POSE, POSES, childOf, grownUp, isChild, isSenior, loadOf } from '../lib/street/who.ts';

test('any number makes somebody, and a child is never an adult', () => {
  for (const n of [-900, -1, 0, 7, 55, 56, 63, 64, 4e9, 12.7]) {
    assert.ok(grownUp(n) >= 0 && grownUp(n) < LOOKS && !isChild(grownUp(n)));
    assert.ok(childOf(n) >= 0 && childOf(n) < LOOKS && isChild(childOf(n)));
    assert.ok(Number.isInteger(grownUp(n)) && Number.isInteger(childOf(n)));
  }
  const all = Array.from({ length: LOOKS }, (_, who) => who);
  assert.ok(all.some(isSenior) && all.some(isChild));
  assert.ok(!all.some((who) => isSenior(who) && isChild(who)));
});

test('the poses do not overlap, and each walk is eight pictures long', () => {
  for (const [poses, count, long] of [
    [POSE, POSES, { walk: 8, bag: 8, box: 8, umbrella: 8, crate: 8, eat: 4 }],
    [CREW, CREW_POSES, { walk: 8, work: 2 }],
  ]) {
    const taken = new Set();
    for (const [name, first] of Object.entries(poses)) for (let i = 0; i < (long[name] ?? 1); i++) {
      assert.ok(!taken.has(first + i), name);
      taken.add(first + i);
    }
    assert.equal(taken.size, count);
  }
});

test('what somebody carries is known from any step of the walk', () => {
  for (const load of ['walk', 'bag', 'box', 'umbrella', 'crate']) for (let i = 0; i < 8; i++)
    assert.equal(loadOf(POSE[load] + i), POSE[load]);
  for (const still of ['stand', 'phone', 'sit', 'tell', 'shelter', 'look', 'heave']) assert.equal(loadOf(POSE[still]), POSE.walk);
});
