// What drivers do at a junction: the lights, those who have the right of way, and
// whether there is any room on the other side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetPhysics } from '../lib/street/physics.ts';
import { choices } from '../lib/street/physics/cars/network.ts';
import { approaches } from '../lib/street/physics/junctions.ts';
import { SIGNAL_OFFSET, signal } from '../lib/street/traffic.ts';
import { Road, abandoned } from './helpers/road.mjs';

const green = (t) => signal(t + SIGNAL_OFFSET, false).colour === 'green';
// The first moment from `t` on at which the service road has that light.
const when = (t, open) => {
  while (green(t) !== open) t += 1 / 30;
  return t;
};
const named = (name) => Object.values(choices).flat().find((c) => c.name === name).way();
const south = named('south'), gate = south.gates.find((g) => !g.way.north), steady = { nerve: 0.5, care: 1, eager: 1 };

test('a driver stops at the line for a red light, waits there, and drives on at the next green', () => {
  for (let seed = 0; seed < 6; seed++) {
    const road = new Road(), red = when(when(0, true), false) + 3, next = when(red, true);
    road.time = red;
    const d = road.add(south, { at: gate.line - 70, speed: 11, seed, mood: steady });
    road.run(next - red, () => assert.ok(d.at + d.nose < gate.line + 0.3, 'over the line'));
    assert.ok(d.stood > 1 && gate.line - d.at - d.nose < 2.5, `stands ${(gate.line - d.at - d.nose).toFixed(1)} m before it`);
    assert.ok(road.run(12, () => d.at > gate.clear), 'and goes at green');
  }
});

test('nobody enters a junction on green while the road behind it is full', () => {
  const road = new Road(), start = when(when(0, false), true) + 1;
  road.time = start;
  // Both lanes are blocked further down, and there is a queue in each.
  const block = [0, -3.55].map((x) => abandoned(x, 46, 0, Math.PI / 2));
  road.things.push(...block);
  for (const lane of [0, 3.55]) for (let i = 0; i < 4; i++) road.add(south, { key: `queue:${lane}:${i}`, at: gate.clear + 22 - i * 7, lane });
  const d = road.add(south, { key: 'late', at: gate.line - 45, speed: 9, mood: { ...steady, think: 1e9 } });
  road.run(14, () => assert.ok(d.at + d.nose < gate.line + 0.3, 'stands in the junction'));
  assert.ok(green(road.time) && d.stood > 1);
  road.things.length = 0;
  const free = when(when(road.time, false), true);
  assert.ok(road.run(free - road.time + 20, () => d.at > gate.clear), 'until it has drained');
});

test('whoever turns right lets the cyclist go first', () => {
  const way = named('south-west'), turn = way.gates.find((g) => g.turn === 1), start = when(when(0, false), true) + 2;
  assert.ok(turn && turn.foes.some((f) => f.bikes));
  for (const seed of [1, 2, 3]) {
    const road = new Road();
    road.time = start;
    const d = road.add(way, { at: turn.line - 28, speed: 7, seed, mood: { ...steady, blind: false } });
    let nearest = Infinity, passed = 0, crossed = 0;
    road.others = (t) => [{ key: 'rider', kind: 'bike', x: -6.15, z: -34 + 5.2 * (t - start), angle: Math.PI / 2, length: 1.8, width: 0.51,
      ride: { speed: 5.2, distance: 0, pitch: 0, roll: 0, curvature: 0 } }];
    road.run(16, (t) => {
      const rider = road.physics.states.get('rider');
      nearest = Math.min(nearest, Math.hypot(rider.x - d.state.x, rider.z - d.state.z));
      if (rider.z > 6) passed ||= t;
      if (d.state.x < -9) crossed ||= t;
    });
    assert.ok(nearest > 1.6 && !road.physics.impact, `seed ${seed}: ${nearest.toFixed(1)} m`);
    assert.ok(crossed && passed && crossed > passed - 1.5, `seed ${seed} turns at ${(crossed - start).toFixed(1)}, the rider is past at ${(passed - start).toFixed(1)}`);
  }
});

test('a rider who is late waits at a red light, and rides on at the next green', () => {
  const start = when(when(0, true), false) - 1, next = when(start + 2, true);
  const p = new StreetPhysics(), trail = [], line = -approaches[0][0].stop;
  for (let i = 0; i < (next - start + 14) * 30; i++) {
    const t = i / 30, one = { key: 'late', kind: 'bike', x: -6.15, z: -44 + 6 * t, angle: Math.PI / 2, length: 1.8, width: 0.51,
      ride: { speed: 6, distance: 0, pitch: 0, roll: 0, curvature: 0 } };
    p.step(start + t, [one]);
    trail.push({ t: start + t, z: one.z, speed: one.ride.speed });
  }
  const held = trail.filter((o) => o.t > start + 10 && o.t < next);
  assert.ok(held.length > 60);
  for (const o of held) assert.ok(o.z < line + 1.2, 'over the line at ' + o.z);
  assert.ok(Math.abs(held.at(-1).speed) < 0.05 && held.at(-1).z > line - 5);
  assert.ok(trail.at(-1).z > 0);
});
