import test from 'node:test';
import assert from 'node:assert/strict';
import { AMBULANCE, FREIGHT, makes } from '../lib/street/chassis.ts';
import { branch, follow, motorway, stream } from '../lib/street/agents.ts';
import {
  islands, northSignal, signal, EAST, SKEW, NORTH,
} from '../lib/street/traffic.ts';

test('drivers match a slower leader and steer away from a nearby bus', () => {
  assert.equal(follow(12, 30, 6, 4), 12);
  assert.equal(follow(30, 23, 6, 4), 17);
  const first = (traffic) => stream(7, 0, 1, false, traffic).find((a) => a.id === 'driver1');
  const p = first([]);
  assert.ok(first([{ x: -3.55, z: p.z + 6, angle: Math.PI / 2 }]).x > p.x);
  assert.deepEqual(first([{ x: -3.55, z: p.z + 70, angle: Math.PI / 2 }]), p);
});

test('both through directions cross the two sets of lights on green', () => {
  for (const side of [1, -1])
    for (const [across, north] of [[false, false], [true, false], [true, true]]) {
      const seen = new Set();
      for (let i = 0; i < 3600; i++) {
        const t = i / 10;
        const group = stream(t, 0, side, across, [], north);
        const extra = !across && branch(t, 0, side);
        if (extra) group.push(extra);
        for (const p of group) {
          if (p.turning) continue;
          for (const end of [false, true]) {
            const distance = across ? p.x - (end ? EAST : 0) : p.z - (end ? NORTH : side > 0 ? 0 : EAST * SKEW);
            if (Math.abs(distance) > 0.48) continue;
            const colour = (across ? north : end)
              ? northSignal(t, across ? end : side < 0, across)
              : signal(t, across).colour;
            assert.equal(colour, 'green', JSON.stringify({ t, side, across, north, p }));
            seen.add(end);
          }
        }
      }
      assert.equal(seen.size, 2);
    }
});

test('successive trips choose different destinations while a replay keeps the same choices', () => {
  const choices = new Set();
  for (let n = 0; n < 24; n++) {
    const t = n * 60 + 21;
    const car = branch(t, 0, 1);
    if (car) choices.add(car.turning);
    assert.deepEqual(motorway(t, 0, 1), motorway(t, 0, 1));
  }
  assert.equal(choices.size, 2);
});

test('driver temperament persists through braking and launch and changes actual acceleration', () => {
  const launches = new Map();
  for (let n = 0; n < 100; n++) {
    const lead = (phase) => stream(n * 60 + phase, 0, 1, false, []).find((a) => a.id === 'driver1');
    const before = lead(-11.6),
      stopped = lead(-1),
      moving = lead(2);
    assert.equal(stopped.style, moving.style);
    assert.equal(before.style, moving.style);
    assert.ok(stopped.braking && !moving.braking);
    if (before.style === 'reckless') assert.equal(before.braking, false);
    if (before.style === 'cautious') assert.equal(before.braking, true);
    launches.set(moving.style, moving.z - stopped.z);
  }
  assert.equal(launches.size, 4);
  assert.ok(launches.get('reckless') > launches.get('cautious') * 2);
});

test('motorway includes all sorts of cars, vans, freight and ambulances', () => {
  const paints = new Set();
  for (let i = 0; i < 1500; i++) for (const car of motorway(3 * i, 0, 1)) paints.add(car.paint);
  for (const { paint, common, style } of makes) if (common >= 0.4) assert.ok(paints.has(paint), `never a ${style} (${paint})`);
  assert.ok(paints.has(FREIGHT) && paints.has(AMBULANCE));
});

test('no journey over a bridge touches an island, not even with a corner of the car', () => {
  for (const seed of [0, 8, 58, 177]) for (let i = 0; i < 480 * 5; i++) {
    const t = i / 5, cars = [];
    for (const side of [1, -1]) {
      cars.push(...stream(t, seed, side, true, []), ...stream(t, seed, side, true, [], true));
      const extra = branch(t, seed, side);
      if (extra) cars.push(extra);
    }
    for (const a of cars) for (const o of islands) {
      const c = Math.cos(o.angle), s = Math.sin(o.angle), dx = a.x - o.x, dz = a.z - o.z;
      const u = Math.abs(Math.cos(a.angle - o.angle)), v = Math.abs(Math.sin(a.angle - o.angle));
      const along = Math.abs(dx * c + dz * s) - o.length / 2 - (u * 4.24 + v * 1.86) / 2;
      const beside = Math.abs(dz * c - dx * s) - o.width / 2 - (v * 4.24 + u * 1.86) / 2;
      assert.ok(along > 0 || beside > -0.02, `${a.key} at ${t}: ${beside}`);
    }
  }
});
