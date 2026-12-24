import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetPhysics } from '../lib/street/physics.ts';
import { approaches } from '../lib/street/physics/junctions.ts';
import { SIGNAL_OFFSET, signal } from '../lib/street/traffic.ts';

const car = (key, z, speed, more = {}) => ({
  key, kind: 'car', x: 0, z, length: 4.24, width: 1.86, angle: Math.PI / 2, style: 'steady',
  ride: { speed, distance: z, pitch: 0, roll: 0, curvature: 0 }, ...more,
});
const green = (t) => signal(t + SIGNAL_OFFSET, false).colour === 'green';
// The first moment from `t` on at which the service road has that light.
const when = (t, open) => {
  while (green(t) !== open) t += 1 / 30;
  return t;
};
// Drive one car, whose journey does not wait for lights, towards the first junction.
function approach(start, seconds, others = () => [], more) {
  const p = new StreetPhysics(), trail = [];
  for (let i = 0; i < seconds * 30; i++) {
    const t = i / 30, one = car('late', -60 + 9 * t, 9, more);
    p.step(start + t, [one, ...others(t, start + t)]);
    trail.push({ t: start + t, z: one.z, speed: one.ride.speed });
  }
  return trail;
}
const line = -approaches[0][0].stop;

test('a driver who is late waits at a red light, and drives on at the next green', () => {
  const start = when(when(0, true), false) - 1, next = when(start + 2, true);
  const trail = approach(start, next - start + 12);
  const held = trail.filter((o) => o.t > start + 8 && o.t < next);
  assert.ok(held.length > 60);
  for (const o of held) assert.ok(o.z < line + 1.2, 'over the line at ' + o.z);
  assert.ok(Math.abs(held.at(-1).speed) < 0.05 && held.at(-1).z > line - 3);
  assert.ok(trail.at(-1).z > 0);
});

test('nobody enters a junction on green while the road behind it is full', () => {
  // A row of cars that stands on the other side, until it drives away.
  const start = when(when(0, false), true) - 3;
  const row = (t) => [13, 19.5, 26].map((z, i) => car('queue' + i, t < 14 ? z : z + 10 * (t - 14), t < 14 ? 0 : 10));
  const trail = approach(start, 26, row);
  const full = trail.filter((o) => o.t > start + 7 && o.t < start + 13);
  for (const o of full) assert.ok(o.z < line + 1.2, 'stands in the junction at ' + o.z);
  assert.ok(green(start + 7) && green(start + 12));
  // One that has broken down there is an obstacle, and not a queue.
  const wreck = () => [car('queue0', 13, 0, { disabled: true })];
  assert.ok(approach(start, 13, wreck).some((o) => o.z > line + 4));
});

test('two cars nose to nose in one lane get out of it by themselves', () => {
  const p = new StreetPhysics();
  let done;
  for (let i = 0; i < 30 * 90 && !done; i++) {
    const t = i / 30;
    // On the northern bridge, where there is no other lane to use.
    const a = { ...car('stream:1', 0, 8), x: 18 + 8 * t, z: -91.25, angle: 0, cruise: 8, laneError: 0 };
    const b = { ...car('stream:2', 0, 8), x: 32 - 8 * t, z: -94.75, angle: Math.PI, cruise: 8, laneError: 0 };
    if (!i) a.z = b.z = -93.6;
    const one = p.states.get('stream:1'), two = p.states.get('stream:2');
    for (const [o, body, z] of [[one, a, -91.25], [two, b, -94.75]]) if (o) {
      const way = Math.cos(body.angle);
      Object.assign(body, { x: o.x + way * 8 / 30, z: o.z, laneError: (z - o.z) * way });
    }
    p.step(t, [a, b]);
    done = one && one.x > 34 && two.x < 16 && t;
  }
  assert.ok(done, 'they never got past each other');
});
