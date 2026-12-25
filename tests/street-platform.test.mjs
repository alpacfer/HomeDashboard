import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRY, EXIT, localPose, platform } from '../lib/street/platform.ts';
import { People } from '../lib/street/people.ts';
import { DO, guided } from '../lib/street/people/person.ts';
import { STOPS, streetBuses } from '../lib/street/traffic.ts';
import { traffic } from '../lib/street/model.ts';
import { overlaps } from '../lib/street/plan.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';

test('only a bus that stands at its stop opens its doors, and they are shut before it goes', () => {
  for (const [direction, stop] of Object.entries(STOPS)) {
    const bus = { ...stop, direction, line: '164', due: 30000, dwell: 12 };
    assert.equal(platform(bus, 17900).opening, 0);
    const there = platform(bus, 19000);
    assert.deepEqual([there.opening, there.docked, there.until], [1, true, 11]);
    const behind = platform({ ...bus, x: bus.x + 13 }, 19000);
    assert.deepEqual([behind.opening, behind.docked], [0, false]);
    assert.equal(platform(bus, 29999).opening, 0);
  }
});

test('people get off a bus and on it, one after the other, and are never left on the step', () => {
  const people = new People(0), bus = { ...STOPS.south, direction: 'south', line: '164', dwell: 12, speed: 0 };
  const door = (x) => localPose(bus, x, 0.72);
  let off = 0, on = 0;
  const last = new Map();
  for (let i = 0; i < 700 * 15; i++) {
    const t = i / 15, due = Math.ceil(t / 60) * 60;
    people.step(t, due - t < 12 ? [{ ...bus, due: due * 1000 }] : [], t * 1000);
    const through = { [DO.board]: 0, [DO.alight]: 0 };
    for (const p of people.list) {
      // Those out in the town have stops of their own.
      if (p.town) continue;
      const before = last.get(p.index);
      if (p.state === DO.alight && before !== DO.alight) {
        off++;
        const { x, z } = door(EXIT);
        assert.ok(Math.hypot(p.x - x, p.z - z) < 0.1);
      }
      if (p.state === DO.away && before === DO.board) {
        on++;
        const { x, z } = door(ENTRY);
        assert.ok(Math.hypot(p.x - x, p.z - z) < 1.6, `${Math.hypot(p.x - x, p.z - z)} m from the door`);
      }
      if (guided(p) && p.state in through) assert.ok(++through[p.state] <= 2, 'they push');
      last.set(p.index, p.state);
    }
    if (due - t > 13 && due - t < 47) assert.equal(through[DO.board], 0, 'on the step of a bus that has gone');
  }
  assert.ok(off > 4 && on > 2, `${off} got off and ${on} on`);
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
