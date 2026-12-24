import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetPhysics } from '../lib/street/physics.ts';
import { branch, follow, motorway, shopper, stream, walkersAt } from '../lib/street/agents.ts';
import { junctions, northSignal, signal, EAST, SKEW, NORTH } from '../lib/street/traffic.ts';

test('drivers match a slower leader and steer away from a nearby bus', () => {
  assert.equal(follow(12, 30, 6, 4), 12);
  assert.equal(follow(30, 23, 6, 4), 17);
  const first = (traffic) => stream(7, 0, 1, false, false, traffic).find((a) => a.id === 'driver1');
  const p = first([]);
  assert.ok(first([{ x: -3.55, z: p.z + 6, angle: Math.PI / 2 }]).x > p.x);
  assert.deepEqual(first([{ x: -3.55, z: p.z + 70, angle: Math.PI / 2 }]), p);
});

test('both through directions cross the two sets of lights on green', () => {
  for (const side of [1, -1])
    for (const bike of [false, true]) {
      for (const [across, north] of [[false, false], [true, false], ...(bike ? [] : [[true, true]])]) {
        const seen = new Set();
        for (let i = 0; i < 3600; i++) {
          const t = i / 10;
          const group = stream(t, 0, side, across, bike, [], north);
          const extra = !across && !bike && branch(t, 0, side);
          if (extra) group.push(extra);
          for (const p of group) {
            if (p.turning) continue;
            for (const end of [false, true]) {
              const distance = across ? p.x - (end ? EAST : 0) : p.z - (end ? NORTH : side > 0 ? 0 : EAST * SKEW);
              if (Math.abs(distance) > 0.48) continue;
              const colour = (across ? north : end)
                ? northSignal(t, across ? end : side < 0, across)
                : signal(t, across).colour;
              assert.equal(colour, 'green', JSON.stringify({ t, side, across, bike, north, p }));
              seen.add(end);
            }
          }
        }
        assert.equal(seen.size, 2);
      }
    }
});

test('successive trips choose different destinations while a replay keeps the same choices', () => {
  const choices = new Set(),
    riders = new Set(),
    customers = new Set();
  for (let n = 0; n < 24; n++) {
    const t = n * 60 + 21;
    const car = branch(t, 0, 1);
    if (car) choices.add(car.turning);
    riders.add(stream(t, 0, 1, false, true, []).some((a) => a.turning && a.x < -12));
    customers.add(shopper(t, 1, 2.3, -4.5, 3, 6).paint);
    assert.deepEqual(motorway(t, 0, 1), motorway(t, 0, 1));
  }
  assert.equal(choices.size, 2);
  assert.equal(riders.size, 2);
  assert.ok(customers.size > 2);
});

test('opposing pedestrians give each other space and do not march in sync', () => {
  for (const j of junctions.slice(0, 2)) {
    const offsets = new Set();
    for (let i = 0; i < 200; i++) {
      const [a, b] = walkersAt(i / 10, 0, j, 0);
      if (!a || !b) continue;
      offsets.add(a.step - b.step);
      if (Math.abs(a.z - b.z) < 1) assert.ok(Math.abs(a.x - b.x) > 0.65);
    }
    assert.ok(offsets.size > 3);
  }
});

test('driver temperament persists through braking and launch and changes actual acceleration', () => {
  const launches = new Map();
  for (let n = 0; n < 100; n++) {
    const lead = (phase) => stream(n * 60 + phase, 0, 1, false, false, []).find((a) => a.id === 'driver1');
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

test('a reckless driver pulls out from behind a slower car and gets ahead', () => {
  // Passing is decided by the live driver, so run the actual solver.
  for (const blocked of [false, true]) {
    const physics = new StreetPhysics();
    let ahead = false;
    for (let i = 0; i <= 150; i++) {
      const t = 125 + i / 15;
      const pair = stream(t, 0, 1, false, false, [], false, physics).filter(a => a.id)
        .map(a => ({ ...a, kind: 'car', length: 4.24, width: 1.86 }));
      const [slow, fast] = pair;
      if (blocked) pair.push({ key: 'barrier', kind: 'wall', length: 170, width: 0.3, x: -3.5, z: 70, angle: Math.PI / 2 });
      physics.step(t - 53, pair);
      if (!i) {
        assert.equal(fast.style, 'reckless');
        assert.ok(fast.z < slow.z && Math.abs(fast.x) < 1);
      }
      if (fast.x < -2.6 && fast.z > slow.z) ahead = true;
      if (blocked) assert.notEqual(fast.intent, 'pass');
      if (!blocked && i === 150) assert.ok(fast.z > slow.z && Math.abs(fast.x) < 1);
    }
    assert.equal(ahead, !blocked);
  }
});

test('the crossing mixes lone walkers, companions, idle gestures and different outfits', () => {
  const looks = new Set(),
    gestures = new Set(),
    counts = new Set();
  for (let n = 0; n < 60; n++) {
    const waiting = walkersAt(n * 60 + 1, 0, junctions[0], 0);
    for (const a of waiting) {
      looks.add(a.paint);
      gestures.add(a.step);
    }
    const crossing = walkersAt(n * 60 + 8, 0, junctions[0], 0);
    counts.add(crossing.length);
    for (const a of crossing) assert.ok(a.step >= 0 && a.step < 8);
  }
  assert.equal(looks.size, 12);
  assert.ok(gestures.has(8) && gestures.has(9));
  assert.deepEqual(counts, new Set([2, 3]));
});

test('motorway includes each car body, police, vans, freight and ambulances and families cross together', () => {
  const paints = new Set();
  let family = false,
    senior = false;
  for (let i = 0; i < 90; i++) {
    for (const car of motorway(3 * i, 0, 1)) paints.add(car.paint);
    const people = walkersAt(i * 60 + 8, 0, junctions[0], 0);
    family ||= people.some((p) => p.child) && people.some((p) => !p.child);
    senior ||= people.some((p) => !p.child && p.paint === 4);
  }
  assert.deepEqual(paints, new Set(Array.from({ length: 18 }, (_, i) => i)));
  assert.ok(family && senior);
});
