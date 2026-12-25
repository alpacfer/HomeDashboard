import test from 'node:test';
import assert from 'node:assert/strict';
import { BED, edgeAt, halfAt, LENGTH, locate, PLATFORM, railAt, TUNNEL } from '../lib/street/town/rail.ts';
import { carAt, carOn, Railway } from '../lib/street/trains.ts';
import { arriving, createTrain, gone, run, settle, stopOf, TOP } from '../lib/street/trains/run.ts';
import { calls, dayAndMinute, headway, nextCalls, ways } from '../lib/street/trains/timetable.ts';

const WEDNESDAY = Date.parse('2026-12-23T07:00:00Z');

test('trains call as often as line B does', () => {
  assert.equal(headway(2, 8 * 60), 10);
  assert.equal(headway(2, 20 * 60), 20);
  assert.equal(headway(6, 12 * 60), 20);
  assert.equal(headway(2, 3 * 60), 0);
  assert.equal(headway(5, 3 * 60), 30);
  for (const way of ways) {
    let n = 0;
    for (let minute = 0; minute < 24 * 60; minute++) if (calls(way, 2, minute)) n++;
    // Thirteen hours of six, seven of three, and none at night.
    assert.equal(n, 13 * 6 + 7 * 3);
  }
});

test('the next trains are found over midnight, over the nights without any, and in summer time', () => {
  for (const [from, hours] of [['2026-12-23T22:50:00Z', 1], ['2026-12-23T00:30:00Z', 4], ['2026-07-01T08:01:00+02:00', 1], ['2026-03-29T00:20:00Z', 1], ['2026-10-25T00:20:00Z', 1]]) {
    const now = Date.parse(from);
    for (const way of ways) {
      const next = nextCalls(way, now, 3);
      assert.equal(next.length, 3);
      assert.ok(next[0].at >= now && next[0].at - now < hours * 3_600_000 + 1_800_000, `${from}: ${new Date(next[0].at).toISOString()}`);
      for (let i = 1; i < 3; i++) assert.ok(next[i].at - next[i - 1].at > 4 * 60_000);
      for (const call of next) {
        const { day, minute } = dayAndMinute(call.id * 60_000);
        assert.ok(calls(way, day, minute));
        const late = call.at - call.id * 60_000;
        assert.ok(late >= -20_000 && late <= 180_000);
      }
      // Whoever asks gets the same answer.
      assert.deepEqual(nextCalls(way, now, 3), next);
    }
  }
});

test('a train brakes for its mark, waits, and is gone after a while', () => {
  for (const way of ways) for (const cars of [4, 8]) {
    const train = createTrain({ id: 5, way, at: 0, cars }), wait = { ready: true, clear: true };
    let speed = TOP, t = 0;
    for (; !gone(train); t += 1 / 30) {
      run(train, 1 / 30, wait);
      // Nobody falls over: no more than it can do, and never backwards.
      if (speed > 0.15) assert.ok(Math.abs(train.speed - speed) * 30 < 1.35, `${way}, ${cars}: ${((train.speed - speed) * 30).toFixed(2)}`);
      assert.ok(train.speed >= 0 && train.speed <= TOP);
      speed = train.speed;
      if (train.doing === 'standing') assert.ok(Math.abs(train.d - stopOf(way, cars)) < 0.5);
    }
    assert.ok(t > 60 && t < 200, `${t}`);
    assert.ok(Math.abs(arriving(way, cars) - (way > 0 ? 55 : 40)) < 20);
  }
});

test('doors open again for somebody who stands in them, and the train waits', () => {
  const train = createTrain({ id: 5, way: 1, at: 0, cars: 8 }), wait = { ready: true, clear: true };
  while (!train.closing) run(train, 0.1, wait);
  while (train.opening > 0.5) run(train, 0.1, wait);
  wait.clear = false;
  run(train, 20, wait);
  assert.equal(train.doing, 'standing');
  assert.equal(train.opening, 1);
  wait.clear = true;
  run(train, 8, wait);
  assert.equal(train.doing, 'leaving');
  assert.equal(train.opening, 0);
});

test('for an hour trains run both ways on their tracks, touch nothing, and move with their doors shut', () => {
  const railway = new Railway(1), stood = new Map(), pose = { x: 0, y: 0, z: 0, angle: 0 };
  let both = 0;
  for (let i = 0; i < 3600 * 10; i++) {
    const t = i / 10;
    railway.step(t, WEDNESDAY + t * 1000);
    assert.ok(railway.trains.length <= 2);
    if (railway.trains.length === 2 && railway.trains.every(({ doing }) => doing === 'standing')) both++;
    for (const train of railway.trains) {
      if (train.speed > 0) assert.equal(train.opening, 0, 'moves with its doors open');
      if (train.doing === 'standing') {
        stood.set(train.key, train.way);
        assert.ok(Math.abs(train.d - stopOf(train.way, train.cars)) < 0.5);
      }
      if (i % 5) continue;
      for (let car = 0; car < train.cars; car++) {
        const middle = carAt(train, car);
        if (middle < 8 || middle > LENGTH - 8) continue;
        const climb = carOn(train, car, pose);
        assert.ok(Math.abs(climb - (train.way * (railAt(middle + 7) - railAt(middle - 7))) / 14) < 0.003, 'climbs like its rails');
        const { d, off } = locate(pose.x, pose.z), c = Math.cos(pose.angle), s = Math.sin(pose.angle);
        assert.ok(Math.abs(off - train.way * halfAt(d)) < 0.05, `${train.key}, car ${car} at ${d.toFixed(0)}: ${(off - train.way * halfAt(d)).toFixed(3)}`);
        assert.ok(Math.abs(pose.y - railAt(d)) < 0.05);
        // Along either side of it, doors and all.
        for (const u of [-5.2, -2.6, 0, 2.6, 5.2]) for (const v of [-1.82, 1.78]) {
          const at = locate(pose.x + u * c - v * s, pose.z + u * s + v * c), out = Math.abs(at.off);
          if (at.d > PLATFORM.from && at.d < TUNNEL.from) assert.ok(out > edgeAt(at.d), `${at.d.toFixed(1)}: into the platform`);
          assert.ok(at.off * train.way > 0.2, `${at.d.toFixed(1)}: over the middle, ${(at.off * train.way).toFixed(2)}`);
          assert.ok(out < halfAt(at.d) + BED - 0.5, `${at.d.toFixed(1)}: against the wall`);
        }
      }
    }
  }
  const count = (way) => [...stood.values()].filter((one) => one === way).length;
  assert.ok(count(1) >= 5 && count(-1) >= 5, `${count(1)} and ${count(-1)} trains`);
  assert.ok(both > 50, 'the two never stand there together');
});

test('a train is where it would be, whenever one starts to look', () => {
  const all = new Railway(1);
  for (let t = 0; t < 900; t += 0.1) all.step(t, WEDNESDAY + t * 1000);
  for (const after of [170, 200, 230, 260]) {
    const late = new Railway(2), whole = new Railway(1);
    for (let t = 0; t <= after; t += 0.05) whole.step(t, WEDNESDAY + t * 1000);
    late.step(0, WEDNESDAY + after * 1000);
    assert.deepEqual(late.trains.map(({ key }) => key).sort(), whole.trains.map(({ key }) => key).sort(), `${after}`);
    for (const train of late.trains) {
      const same = whole.trains.find(({ key }) => key === train.key);
      assert.ok(Math.abs(train.d - same.d) < 15, `${after}, ${train.key}: ${train.d.toFixed(0)} and ${same.d.toFixed(0)}`);
    }
  }
});

test('the axles keep their distance, also where the line bends', () => {
  const train = createTrain({ id: 1, way: 1, at: 0, cars: 8 });
  for (train.d = 120; train.d < LENGTH - 10; train.d += 23) {
    settle(train);
    for (let i = 1; i < train.axles.length; i++) {
      const a = train.axles[i - 1], b = train.axles[i];
      const far = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(Math.abs(far - 10.47) < 0.18, `${train.d}, ${i}: ${far.toFixed(2)}`);
    }
  }
});
