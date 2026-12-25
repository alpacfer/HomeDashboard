// What drivers do at a junction: the lights, those who have the right of way, and
// whether there is any room on the other side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { choices as tracks } from '../lib/street/physics/bikes/tracks.ts';
import { choices } from '../lib/street/physics/cars/network.ts';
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
  const track = tracks.south[0].way(), along = (z) => track.step * track.z.findIndex((v) => v >= z);
  for (const seed of [1, 2, 3]) {
    const road = new Road();
    road.time = start;
    const d = road.add(way, { at: turn.line - 28, speed: 7, seed, mood: { ...steady, blind: false } });
    const rider = road.ride(track, { at: along(-34), speed: 5.2, seed, mood: { cruise: 5.2 } });
    let nearest = Infinity, passed = 0, crossed = 0;
    road.run(16, (t) => {
      nearest = Math.min(nearest, Math.hypot(rider.state.x - d.state.x, rider.state.z - d.state.z));
      if (rider.state.z > 6) passed ||= t;
      if (d.state.x < -9) crossed ||= t;
    });
    assert.ok(nearest > 1.6 && !road.physics.impact, `seed ${seed}: ${nearest.toFixed(1)} m`);
    assert.ok(crossed && passed && crossed > passed - 1.5, `seed ${seed} turns at ${(crossed - start).toFixed(1)}, the rider is past at ${(passed - start).toFixed(1)}`);
  }
});
