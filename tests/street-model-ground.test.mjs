import assert from 'node:assert/strict';
import test from 'node:test';
import { interact, neighbourhood, traffic } from '../lib/street/model.ts';
import { footing, groundOf } from '../lib/street/model/ground.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { LEVEL } from '../lib/street/plan/paving.ts';
import { islands } from '../lib/street/traffic.ts';

const assets = [];
neighbourhood(false, assets);
const ground = groundOf(assets), near = (a, b, by = 0.012) => Math.abs(a - b) < by;

test('the ground is read off the block that the things stand on, and is level without one', () => {
  assert.equal(groundOf([])(3, 4), 0);
  assert.equal(groundOf(assets)(0, -30), ground(0, -30));
  assert.ok(near(ground(0, 40), LEVEL.road, 0.02), 'the road');
  assert.ok(near(ground(islands[2].x, islands[2].z), LEVEL.island), 'the island on the bridge');
});

test('somebody at a kerb is between the two, and not in one step up', () => {
  const step = (x) => (x > 0 ? 0.15 : 0);
  let last = 0, most = 0;
  for (let x = -1; x <= 1; x += 0.05) {
    const y = footing(step, x, 0, 0);
    most = Math.max(most, y - last);
    assert.ok(y >= last - 1e-9);
    last = y;
  }
  assert.equal(last.toFixed(3), '0.150');
  assert.ok(most < 0.1, `${most.toFixed(3)} m at once`);
  // Along the kerb there is nothing to climb.
  assert.equal(footing(step, -0.1, 0, Math.PI / 2), 0);
});

test('what lies or stands in the street is as high as the ground under it', () => {
  const physics = new StreetPhysics();
  let crates = [];
  // They come off a lorry once nobody is in the way of them.
  for (let i = 0; i <= 60 * 10 && crates.length < 4; i++) {
    const actors = traffic(i / 10, [], false, 47129, 0, physics);
    interact(physics, i / 10, actors, assets);
    crates = actors.filter((a) => a.kind === 'crate');
  }
  assert.equal(crates.length, 4);
  for (const { x, y, z, angle } of crates) assert.ok(near(y, footing(physics.surface, x, z, angle), 0.03), `${y.toFixed(3)} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
});
