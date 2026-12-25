import test from 'node:test';
import assert from 'node:assert/strict';
import { land, flat, CREASE, TOP } from '../lib/street/land.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { aim } from '../lib/street/camera/framing.ts';
import { LEVEL } from '../lib/street/plan/paving.ts';

test('the ground climbs towards Copenhagen and falls towards the lake', () => {
  assert.equal(land(0, 0), 0);
  // About two metres in a hundred along Lyngbyvej, on both halves of it alike.
  assert.ok(land(0, 100) > 1.6 && land(0, 100) < 2.1);
  assert.equal(land(0, 60), land(39.4, 60));
  // The far end of Ellegårdsvej is metres below the square.
  assert.ok(land(-120, -40) < -3.5);
  assert.equal(flat(-120, -40), 0);
});

test('there is no step in the ground, neither at the crease nor where the climb ends', () => {
  for (const [a, b] of [[[CREASE - 0.01, 30], [CREASE + 0.01, 30]], [[0, TOP - 0.01], [0, TOP + 0.01]]])
    assert.ok(Math.abs(land(...a) - land(...b)) < 0.001);
  assert.equal(land(0, TOP + 50), land(0, TOP));
});

test('the block is built on the slope and the camera stands on it', () => {
  const mesh = neighbourhood(false);
  // The road and its lines lie just above the ground at either end of the street.
  for (const end of [-1, 1]) {
    const heights = mesh.flatMap((f) => f.points.filter(([x, , z]) => x > -5 && x < 1.5 && z * end > 120 && z * end < 180).map(([x, y, z]) => y - land(x, z)));
    // The heads of the street lamps hang over the lane as well.
    const lines = heights.filter((y) => y < 5);
    assert.ok(lines.length > 20);
    for (const y of lines) assert.ok(Math.abs(y - LEVEL.road) < 0.001 || Math.abs(y - LEVEL.line) < 0.001);
  }
  const low = aim(0, -80, 2, 0, -40, 1), high = aim(0, 80, 2, 0, 120, 1);
  assert.ok(high.height - low.height > 2.5);
});
