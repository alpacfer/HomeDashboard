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

test('what stands or drives in the street is as high as the ground under it', () => {
  const physics = new StreetPhysics(), raised = { car: 0, bike: 0 };
  for (let i = 0; i <= 200; i++) {
    const actors = traffic(i / 10, [], false, 0, 0, physics);
    interact(physics, i / 10, actors, assets);
    for (const { kind, x, y, z, angle } of actors) {
      if (!(kind in raised)) continue;
      assert.ok(near(y, footing(physics.surface, x, z, angle), 0.03), `${kind} at ${y.toFixed(3)} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      if (y > 0.1) raised[kind]++;
    }
  }
  // Some of them on the pavement or the bridge, and not all on the road.
  assert.ok(raised.car > 50 && raised.bike > 50, JSON.stringify(raised));
});
