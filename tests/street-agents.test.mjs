import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetPhysics } from '../lib/street/physics.ts';
import { branch, follow, motorway, shopper, stream, walkersAt } from '../lib/street/agents.ts';
import {
  bridgeLane, chainage, islands, junctions, northSignal, signal, streetLights, EAST, SKEW, NORTH,
} from '../lib/street/traffic.ts';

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

test('no journey over a bridge touches an island, not even with a corner of the car', () => {
  for (const seed of [0, 8, 58, 177]) for (let i = 0; i < 480 * 5; i++) {
    const t = i / 5, cars = [];
    for (const side of [1, -1]) {
      cars.push(...stream(t, seed, side, true, false, []), ...stream(t, seed, side, true, false, [], true));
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

test('whoever has crossed walks on along the pavement for a while, and nobody jumps', () => {
  let left = 0;
  for (const j of junctions.filter((o) => !o.north)) for (const arm of [-1, 0, 1]) {
    const last = new Map();
    for (let i = 0; i < 300 * 10; i++) {
      const now = new Map(walkersAt(i / 10, 5, j, arm).map((a) => [a.key, { x: a.x, z: a.z }]));
      assert.ok(now.size <= 6);
      for (const [key, p] of last) {
        const q = now.get(key);
        if (q) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.45, key + ' jumps at ' + i / 10);
        // Gone, but only well away from the crossing.
        else {
          left++;
          assert.ok(Math.hypot(p.x - j.x, p.z - j.z) > 24, `${key} vanishes ${Math.hypot(p.x - j.x, p.z - j.z)} m away`);
        }
      }
      last.clear();
      for (const [key, p] of now) last.set(key, p);
    }
  }
  assert.ok(left > 20);
});

test('whoever turns along the road over the bridge keeps off the cycle track, and out of the lamp posts', () => {
  let seen = 0;
  for (const j of junctions.filter((o) => !o.north)) for (let i = 0; i < 900 * 2; i++) for (const a of walkersAt(i / 2, 5, j, 0)) {
    const { along, off } = chainage(a.x, a.z), middle = chainage(j.walkX, j.mid).along;
    if (j.side * (middle - along) < 11 || Math.abs(off) > 12) continue;
    seen++;
    const lane = bridgeLane(along, Math.sign(off)), track = chainage(lane.x, lane.z).off;
    assert.ok(Math.abs(off) - Math.abs(track) > 1.1, `${a.key} rides along at ${along}, ${off}`);
    assert.ok(Math.abs(off) < 10.65, `${a.key} is off the pavement at ${along}, ${off}`);
    for (const post of streetLights) assert.ok(Math.hypot(post.x - a.x, post.z - a.z) > 0.35, `${a.key} walks through a post at ${along}, ${off}`);
  }
  assert.ok(seen > 100);
});

test('the timetable of a car waits while the driver is held up, and lets go of one that is stuck', () => {
  const at = (t, late) => stream(t, 0, 1, false, false, [], false, { late: () => late, chooseExit: (_, _key, turn) => turn }).find((a) => a.id === 'driver1');
  const t = 130;
  assert.ok(at(t, 0) && at(t, 5));
  const { x, z } = at(t - 5, 0), later = at(t, 5);
  assert.ok(Math.hypot(later.x - x, later.z - z) < 1e-9);
  assert.equal(at(t, -Infinity), undefined);
});

test('nobody waits for a leader they may have passed, or is pushed back by one who is ahead of time', () => {
  // The first of each wave is `late` seconds late, everybody else is on time.
  const leads = (key) => (Number(key.split(':')[1]) - 331) % 7919 === 0;
  const goals = (t, late) => {
    const planner = { late: (key) => leads(key) ? late : 0, chooseExit: (_, _key, turn) => turn };
    return new Map(stream(t, 0, 1, false, false, [], false, planner).map((a) => [a.key, a.z]));
  };
  let followers = 0;
  for (let t = 100; t < 160; t += 0.5) {
    const plain = goals(t, 0);
    for (const late of [6, -6]) {
      const now = goals(t, late), next = goals(t + 0.5, late);
      for (const [key, z] of now) {
        if (leads(key) || !plain.has(key) || !next.has(key)) continue;
        followers++;
        assert.ok(next.get(key) >= z - 1e-6, `${key} goes back at ${t} with a leader ${late} s late`);
        assert.ok(z > plain.get(key) - 1, `${key} waits at ${t} for a leader ${late} s late`);
      }
    }
  }
  assert.ok(followers > 100);
});
