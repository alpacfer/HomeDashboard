import test from 'node:test';
import assert from 'node:assert/strict';
import { Slender, slender } from '../lib/street/camera/slender.ts';

test('a mast, a bollard and the head of a lamp are in the way, and a paving stone is not', () => {
  assert.ok(slender(0.1, 0.1, 6, 0));
  assert.ok(slender(0.3, 0.2, 0.92, 0.1));
  assert.ok(slender(0.7, 0.7, 0, 3.2));
  assert.ok(!slender(0.5, 0.5, 0, 0.05));
  // Nor is a twig, or the arm that a lamp hangs from.
  assert.ok(!slender(0.6, 0.05, 0.1, 5));
});

test('there is no room beside one of them, and there is over it', () => {
  const posts = new Slender();
  posts.mark(-353.3, -148.5, -7.9, -7);
  assert.equal(posts.free(-353.3, -148.3, -7.5, 0.2), false);
  assert.equal(posts.free(-353.3, -148.3, -6.5, 0.2), true);
  assert.equal(posts.free(-351.5, -148.5, -7.5, 0.2), true);
});
