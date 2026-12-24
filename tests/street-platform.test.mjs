import test from 'node:test';
import assert from 'node:assert/strict';
import { platform } from '../lib/street/platform.ts';
import { STOPS, streetBuses } from '../lib/street/traffic.ts';
import { traffic } from '../lib/street/model.ts';
import { overlaps } from '../lib/street/plan.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';

test('passengers wait for a docked bus, alight, board and clear the doors before departure', () => {
  for (const [direction, stop] of Object.entries(STOPS)) {
    const bus = { ...stop, direction, line: '164', due: 30000, dwell: 12 };
    const queue = platform(bus, 15000);
    assert.equal(queue.opening, 0);
    assert.ok(queue.people.length >= 2 && queue.people.every((p) => p.action === 'wait'));
    assert.equal(platform({ ...bus, x: bus.x + 13 }, 19000).opening, 0);
    const arrival = platform(bus, 19000);
    assert.equal(arrival.opening, 1);
    assert.ok(arrival.people.some((p) => p.action === 'exit'));
    assert.ok(platform(bus, 22000).people.some((p) => p.action === 'board'));
    const leave = platform(bus, 29999);
    assert.equal(leave.opening, 0);
    assert.ok(leave.people.every((p) => p.action === 'exit'));
  }
});

test('surface cars clear buses when multiple lines arrive together', () => {
  for (const seed of [0, 5, 12, 22]) {
    const data = demoTransitData(0);
    for (const board of Object.values(data.boards))
      Object.assign(board[0], { expected: 85000 - seed * 1100, cancelled: false });
    let samples = 0;
    for (let i = 0; i < 260; i++) {
      const now = i * 400,
        seconds = now / 1000 + seed * 9;
      const buses = streetBuses(data, now, [], seconds);
      if (!buses.length) continue;
      const actors = traffic(seconds, buses, false, seed, now);
      for (const bus of buses)
        for (const car of actors) {
          if (
            !car.ride ||
            !car.assemble ||
            car.paint === undefined ||
            Math.abs(car.x - bus.x) > 10 ||
            Math.abs(car.z - bus.z) > 10
          )
            continue;
          samples++;
          assert.ok(
            !overlaps([car.x, car.z, 4.2, 1.88, car.angle], [bus.x, bus.z, 12, 2.6, bus.angle], 0),
            bus.direction + ' at ' + seconds,
          );
        }
    }
    assert.ok(samples > 0);
  }
});
