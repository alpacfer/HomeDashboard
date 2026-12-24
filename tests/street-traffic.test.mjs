import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bridgeCar,
  islands,
  keepRight,
  northSignal,
  NORTH,
  NORTH_BENDS,
  norm,
  roadPose,
  EAST,
  SKEW,
  signal,
  queue,
  crossing,
  cyclist,
  cycleLane,
  junctions,
  zebra,
  trackWidth,
  streetBuses,
  STOPS,
} from '../lib/street/traffic.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { BOARD_EXPIRED_MS } from '../lib/data/transit.ts';

test('each bridge landing has two service-road crossings and one outer zebra beside the cycle path', () => {
  assert.equal(junctions.length, 4);
  for (const j of junctions) {
    for (const arm of [-1, 1]) {
      const a = zebra(j, arm, -5.3),
        b = zebra(j, arm, 5.3);
      assert.ok(Math.abs((b.z - a.z) / (b.x - a.x) - j.slope) < 1e-6);
      assert.ok(arm * (a.z - j.z) > 5 && arm * (b.z - j.z) > 5);
    }
    const outer = zebra(j, 0, 0);
    assert.ok((outer.x - j.x) * j.side < 0);
    assert.ok(Math.abs(outer.x - cycleLane(outer.z, j.side)) > trackWidth / 2 + 1);
  }
});

test('bicycles wait on the approach and cross both junctions on green in each direction', () => {
  for (const side of [-1, 1])
    for (const across of [false, true])
      for (const rank of [0, 1, 2]) {
        let waited = false;
        const seen = new Set();
        for (let n = 0; n < 1200; n++) {
          const t = n / 10,
            p = cyclist(t, side, across, rank);
          if (!p.moving) {
            const next = cyclist(t + 0.01, side, across, rank);
            if (next.moving) continue;
            assert.equal(p.x, next.x);
            assert.equal(p.z, next.z);
            assert.equal(p.step, next.step);
            waited = true;
          }
          if (across) {
            for (const x of [0, EAST])
              if (Math.abs(p.x - x) < 0.4) {
                assert.equal(signal(t, true).colour, 'green');
                seen.add(x);
              }
          } else {
            assert.equal(p.x, cycleLane(p.z, side));
            if (Math.abs(p.z - NORTH) < 0.4) {
              assert.equal(northSignal(t, side < 0, false), 'green');
              seen.add(NORTH);
            }
            if (Math.abs(p.z - (side > 0 ? 0 : EAST * SKEW)) < 0.4) {
              assert.equal(signal(t, false).colour, 'green');
              seen.add(0);
            }
          }
        }
        assert.equal(waited, rank < 2);
        assert.equal(seen.size, 2);
      }
  for (const [side, stop] of [
    [1, STOPS.south],
    [-1, STOPS.north],
  ]) {
    assert.ok(Math.abs(stop.x - cycleLane(stop.z, side)) > 4.16 + trackWidth / 2);
  }
});

test('cars and buses follow the bends without jumping between lane offsets', () => {
  for (const north of [true, false])
    for (const bend of north ? NORTH_BENDS : [0]) {
      for (const lane of [-5.7, -1.72, 1.72]) {
        let prev = roadPose(bend - 12, lane, north);
        for (let i = -119; i <= 120; i++) {
          const next = roadPose(bend + i / 10, lane, north);
          assert.ok(Math.hypot(next.x - prev.x, next.z - prev.z) < 0.14);
          assert.ok(Math.abs(next.angle - prev.angle) < 0.01);
          prev = next;
        }
      }
    }
});

test('perpendicular routes never get green together and queues hold before the line', () => {
  for (const across of [false, true]) {
    const start = across ? 30 : 0;
    for (let i = 0; i < 4; i++) {
      const t = start + 1.6 * i;
      assert.equal(queue(t - 4, across, i), queue(t, across, i));
      assert.ok(queue(t + 0.5, across, i) > queue(t, across, i));
      assert.equal(signal(t, across).colour, 'green');
      const walk = start + 1.2 + 1.17 * i;
      assert.equal(crossing(walk - 1, across, i).moving, false);
      assert.equal(crossing(walk + 0.1, across, i).moving, true);
      assert.equal(signal(walk, across).walk, true);
      assert.ok(crossing(start + 24, across, i).distance > 8);
    }
    for (let t = -60; t < 60; t += 0.25) {
      if (signal(t, across).colour !== 'red') assert.equal(signal(t, !across).colour, 'red');
      if (signal(t, across).walk) assert.equal(signal(t, !across).colour, 'red');
    }
  }
});

test('each bus uses its own kerb, waits for expected departure, then leaves even after board refresh', () => {
  const now = 1000000;
  for (const [key, direction] of [
    ['184:north', 'north'],
    ['150S:south', 'south'],
    ['164:west', 'west'],
  ]) {
    const data = demoTransitData(now);
    const trip = data.boards[key][0];
    trip.expected = now;
    trip.scheduled = now - 120000;
    const atStop = streetBuses(data, now);
    assert.equal(atStop.length, 1);
    const { x, z, angle } = atStop[0];
    assert.deepEqual({ x, z, angle }, STOPS[direction]);
    assert.deepEqual(streetBuses(data, now - 11000), atStop);
    assert.notDeepEqual(streetBuses(data, now - 15000), atStop);
    trip.cancelled = true;
    assert.deepEqual(streetBuses(data, now + 2000, atStop), []);
    data.boards[key] = [];
    const leaving = streetBuses(data, now + 3000, atStop);
    assert.equal(leaving.length, 1);
    assert.ok(Math.hypot(leaving[0].x - x, leaving[0].z - z) > 3);
    assert.deepEqual(streetBuses(data, now + 20000, leaving), []);
  }
});

test('no train, cancelled trip, unavailable or expired data produces a bus', () => {
  const data = demoTransitData(0);
  assert.deepEqual(streetBuses(data, 120000), []);
  data.boards['A:north'][0].expected = 0;
  assert.deepEqual(streetBuses(data, 0), []);
  assert.deepEqual(streetBuses(null, 0), []);
  data.boards['164:west'][0].expected = BOARD_EXPIRED_MS + 1;
  assert.deepEqual(streetBuses(data, BOARD_EXPIRED_MS + 1), []);
});

test('two buses with the same time queue at the shared kerb', () => {
  const data = demoTransitData(0);
  data.boards['150S:north'][0].expected = 0;
  data.boards['184:north'][0].expected = 0;
  const [first, second] = streetBuses(data, 0, [], 30);
  assert.equal(first.z, STOPS.north.z);
  assert.equal(second.z - first.z, 13);
});

test('the approach uses a green before the departure even for adverse signal timing', () => {
  const data = demoTransitData(0);
  data.boards['184:north'][0].expected = 85000;
  for (let offset = 0; offset < 60; offset++) {
    let entered = false;
    for (let i = 0; i < 850; i++) {
      const [trip] = streetBuses(data, i * 100, [], offset + i / 10);
      if (!trip || trip.z > 31.17) continue;
      assert.equal(signal(offset + i / 10 + 53, false).colour, 'green');
      entered = true;
      break;
    }
    assert.ok(entered);
  }
});

test('Kongelysvej traffic stops, traverses the deck in both directions and clears each crossing during green', () => {
  for (const side of [-1, 1]) {
    const east = side < 0;
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(bridgeCar(24, side, i), bridgeCar(27, side, i));
      const passed = new Set();
      for (let n = 280; n < 410; n++) {
        const p = bridgeCar(n / 10, side, i);
        if (p.x >= 0 && p.x <= EAST) assert.equal(p.z, NORTH + side * 1.72);
        for (const x of [0, EAST])
          if (Math.abs(p.x - x) < 0.51) {
            assert.equal(northSignal(n / 10, x === EAST, true), 'green');
            passed.add(x);
          }
      }
      assert.equal(passed.size, 2);
    }
    for (let n = 0; n < 600; n++) {
      const t = n / 10;
      if (northSignal(t, east, true) !== 'red') assert.equal(northSignal(t, east, false), 'red');
      for (let i = 0; i < 5; i++) {
        const z = (east ? EAST * SKEW : 0) + side * queue(t, false, i);
        if (Math.abs(z - NORTH) < 0.5) assert.equal(northSignal(t, east, false), 'green');
      }
    }
  }
});

test('norm is Math.hypot to the last digit', () => {
  let n = 1;
  const next = () => (n = (n * 48271) % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < 20000; i++) {
    const x = next() * 10 ** (next() * 12), z = next() * 10 ** (next() * 12);
    assert.equal(norm(x, z), Math.hypot(x, z));
  }
  assert.equal(norm(0, 0), 0);
  assert.equal(norm(-3, 0), 3);
});

test('a pose that is filled in is the same as a new one', () => {
  const out = { x: 9, z: 9, angle: 9 };
  for (const north of [false, true])
    for (let s = -130; s <= 160; s += 1.7) {
      assert.equal(roadPose(s, 1.75, north, out), out);
      assert.deepEqual(out, roadPose(s, 1.75, north));
    }
});

test('the lane widens beside every island, smoothly, and is itself again further on', () => {
  for (const o of islands) {
    const p = roadPose(o.at, 0, o.far);
    assert.deepEqual([o.x, o.z, o.angle], [p.x, p.z, p.angle]);
    // Half a car, and a hand's breadth, from end to end.
    for (let u = -o.length / 2; u <= o.length / 2; u += 0.5)
      assert.ok(keepRight(o.at + u, 1.4, o.far) >= o.width / 2 + 0.93 + 0.15);
  }
  for (const far of [false, true]) {
    assert.equal(keepRight(-60, 1.4, far), 1.4);
    assert.equal(keepRight(120, 1.4, far), 1.4);
    for (let d = -60, last = 1.4; d < 120; d += 0.25) {
      const lane = keepRight(d, 1.4, far);
      assert.ok(Math.abs(lane - last) < 0.03, 'a kink at ' + d);
      last = lane;
    }
  }
});
