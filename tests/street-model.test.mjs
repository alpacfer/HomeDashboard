import assert from 'node:assert/strict';
import test from 'node:test';
import { Model } from '../lib/street/render.ts';
import { letters } from '../lib/street/model/materials.ts';
import { kinds, sign, signPosts, signsOn } from '../lib/street/model/signs.ts';
import { blinkers, turnSignals } from '../lib/street/model/vehicles.ts';
import { interact, neighbourhood, traffic } from '../lib/street/model.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { roadHalf, chainage, islands, junctions, roadPose, streetLights, zebra, EAST, SKEW } from '../lib/street/traffic.ts';
import { asCar, doorPanel } from '../lib/street/model/vehicles.ts';

const across = (post, at) => {
  const dx = post.x - at.x, dz = post.z - at.z, c = Math.cos(at.angle), s = Math.sin(at.angle);
  return [dx * c + dz * s, dz * c - dx * s];
};

test('every sign has a front to read and a back, and hangs clear of who walks under it', () => {
  for (const kind of kinds) {
    const mesh = [];
    sign(new Model(mesh), kind, 2.72);
    const heights = mesh.flatMap((face) => face.points ?? []).map((p) => p[1]);
    assert.ok(mesh.length >= 4, kind);
    for (const y of heights) assert.ok(y > 1.8, `${kind} reaches down to ${y}`);
  }
});

test('the signs meant for a street lamp have found one', () => {
  assert.equal(signsOn.length, streetLights.length);
  const hung = signsOn.filter((signs) => signs.length);
  assert.equal(hung.length, 18, 'a lamp was moved or taken away: see `hung` in model/signs.ts');
  // One under the other, never through each other.
  for (const signs of hung) for (let i = 1; i < signs.length; i++) assert.ok(signs[i - 1][1] - signs[i][1] > 0.6);
});

test('the islands lie between the lanes, with a post at each end where nobody walks', () => {
  for (const island of islands) {
    const posts = signPosts.filter((post) => {
      const [u, v] = across(post, island);
      return Math.abs(u) < island.length / 2 && Math.abs(v) < island.width / 2;
    });
    assert.equal(posts.length, island.length < 10 ? 1 : 2);
    for (const post of posts) assert.ok(Math.abs(across(post, island)[1]) < 1e-6);
  }
  // Along the deck, not along the map: the two sides of a refuge have the same
  // room for a car.
  for (const j of junctions.filter((j) => !j.north)) {
    const refuge = islands.find((one) => Math.hypot(one.x - j.walkX, one.z - j.mid) < 2);
    for (const end of [-1, 1]) {
      const x = refuge.x + (end * refuge.length / 2) * Math.cos(refuge.angle);
      const z = refuge.z + (end * refuge.length / 2) * Math.sin(refuge.angle);
      const s = j.side > 0 ? x / Math.cos(refuge.angle) : x * Math.hypot(1, SKEW);
      const lane = roadPose(s, 0);
      assert.ok(Math.hypot(lane.x - x, lane.z - z) < 0.25, `${x},${z} is off the middle of the road`);
    }
  }
  assert.ok(islands.every(({ x }) => x > -20 && x < EAST + 20));
  for (const j of junctions) for (const post of signPosts) for (let along = -10; along <= 10; along += 0.5) {
    const p = zebra(j, 0, along);
    assert.ok(Math.hypot(p.x - post.x, p.z - post.z) > 2, 'a post on a zebra');
  }
});

test('nothing that stands still stands in a lane or on the cycle track of Kildegårds Plads', () => {
  const still = [];
  neighbourhood(false, still);
  assert.ok(still.length > 50);
  for (const o of still) {
    const { along, off } = chainage(o.x, o.z);
    if (Math.abs(off) > roadHalf(along) + 1.84 || along < -200 || along > 200) continue;
    // Only the islands' posts, the railings and the corner posts by the zebras.
    const zebraNear = junctions.some((j) => !j.north && Math.abs(along - chainage(j.walkX, j.mid).along) < 9);
    const post = signPosts.some((p) => Math.hypot(p.x - o.x, p.z - o.z) < 0.5);
    const deck = o.x > -9 && o.x < EAST + 9;
    assert.ok(zebraNear || post || deck, `something stands at ${along}, ${off} (${o.x}, ${o.z})`);
  }
});

test('words come in fewer pixels when there is no room for them', () => {
  const { words, pixels } = letters('KØBENHAVN');
  assert.deepEqual(words.map(({ rows }) => rows), [7, 5, 0]);
  assert.equal(words[0].pixels, pixels);
  assert.ok(words[0].columns > words[1].columns);
  for (const { pixels } of words) assert.ok(pixels.some((texel) => texel) && pixels.some((texel) => !texel));
});

test('a car says that it is going to turn, and shows when it brakes', () => {
  const physics = new StreetPhysics();
  let turning = 0, slowing = 0, wrong = 0, frames = 0;
  for (let i = 0; i < 30 * 200; i++) {
    const t = i / 30, actors = traffic(t, [], false, 3, t * 1000, physics);
    interact(physics, t, actors, []);
    for (const a of actors) {
      if (turnSignals[2].includes(a.mesh)) {
        const car = actors.find((b) => b.kind === 'car' && b.x === a.x && b.z === a.z);
        // Its driver says so, or its way home leads through a gate.
        assert.ok(car.signal === 1 || (car.turning && Math.abs(Math.sin(car.angle)) > 0.8), car.key);
        assert.ok(a.mesh === turnSignals[2][car.paint], car.key);
        turning++;
      }
      if (a.kind !== 'car' || a.disabled || !a.ride) continue;
      const o = physics.states.get(a.key);
      frames++;
      if (a.braking) slowing++;
      // Pulling away with the lights on would be the wrong way round.
      if (a.braking && Math.abs(a.ride.speed) > 0.5 && o.thrust * a.ride.speed > 0) wrong++;
    }
  }
  assert.ok(turning > 60, `${turning} frames with a turn signal`);
  assert.ok(slowing > frames * 0.02 && slowing < frames * 0.8, `${slowing} of ${frames} braking`);
  assert.equal(wrong, 0);
  // Only the two on the right, a side of the car that has no driver.
  const all = blinkers({ paint: 0 }, 0), right = blinkers({ paint: 0 }, 1);
  assert.equal(right.length * 2, all.length);
  for (const face of right) for (const [, , z] of face.points) assert.ok(z > 0.6);
});

test('every kind of car can have its door open', () => {
  for (let paint = 0; paint < 16; paint++) {
    const car = { paint }, panel = {};
    asCar(car, true);
    doorPanel(panel, { x: 0, z: 0, angle: 0 }, paint, 0.7);
    for (const { mesh } of [car, panel]) assert.ok(mesh?.length > 5, 'paint ' + paint);
    assert.ok(car.length > 3 && Number.isFinite(panel.x + panel.z));
  }
});
